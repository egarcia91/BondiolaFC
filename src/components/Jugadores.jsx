import { useState, useEffect, useMemo, useRef } from 'react'
import { getJugadores, getPartidos, normalizePartidos } from '../services/firestore'
import NuevoJugadorModal from './NuevoJugadorModal'
import AdminEditarJugadorModal from './AdminEditarJugadorModal'
import AdminEliminarJugadorModal from './AdminEliminarJugadorModal'
import JugadorEloChart from './JugadorEloChart'
import JugadorEloComparacionChart from './JugadorEloComparacionChart'
import MedallaIcono from './MedallaIcono'
import PlacaResumenAnualModal from './PlacaResumenAnualModal'
import PlacaResumenOrganizacionModal from './PlacaResumenOrganizacionModal'
import { useOrg } from '../contexts/OrgContext'
import {
  medallasAutomaticas,
  calcularPuestosGoleador,
  calcularMaximoMvp,
  calcularRachasPartidos,
  mejorMedalla,
} from '../constants/medallas'
import { serieEloParaGrafico } from '../utils/eloSerie'
import { aniosConPartidos } from '../utils/resumenOrganizacion'
import { calcularResumenesAnuales, conEstadisticasDePartidos } from '../utils/resumenAnual'
import './Jugadores.css'

const POSICIONES = ['Delantero', 'Defensor', 'Mediocampista', 'Arquero']

/** Órdenes que solo incluyen jugadores con al menos {@link MIN_PARTIDOS_ORDEN_EXIGENTE} partidos. */
const ORDENES_EXIGEN_MIN_PARTIDOS = new Set([
  'ranking',
  'goles_partido',
  'victorias_partido',
  'empates_partido',
  'derrotas_partido',
])
const MIN_PARTIDOS_ORDEN_EXIGENTE = 10

/** Órdenes donde el número de puesto no aporta (no son un ranking). */
const ORDENES_SIN_NUMERO_PUESTO = new Set(['presentes', 'ninguno'])

/** Órdenes por promedio (goles, victorias, empates, derrotas sobre partidos jugados). */
const ORDEN_PROMEDIO_KEYS = new Set([
  'goles_partido',
  'victorias_partido',
  'empates_partido',
  'derrotas_partido',
])

const PROMEDIO_MOVIL_LABEL = {
  goles_partido: ' goles/part.',
  victorias_partido: ' victorias',
  empates_partido: ' empates',
  derrotas_partido: ' derrotas',
}

/** Etiquetas largas para la tarjeta en escritorio (métrica destacada por orden). */
const RATIO_DESKTOP_LABEL = {
  goles_partido: 'Goles por partido',
  victorias_partido: '% de victorias',
  empates_partido: '% de empates',
  derrotas_partido: '% de derrotas',
}

/** Totales V / D / E para mostrar en tarjetas y detalle móvil. */
function formatoRecordVDE(j) {
  const v = j.victorias ?? 0
  const d = j.partidosPerdidos ?? 0
  const e = j.partidosEmpatados ?? 0
  return `${v} / ${d} / ${e}`
}

function ratioPorPartido(j, tipo) {
  const p = j.partidos ?? 0
  if (p <= 0) return 0
  switch (tipo) {
    case 'goles_partido':
      return (j.goles ?? 0) / p
    case 'victorias_partido':
      return (j.victorias ?? 0) / p
    case 'empates_partido':
      return (j.partidosEmpatados ?? 0) / p
    case 'derrotas_partido':
      return (j.partidosPerdidos ?? 0) / p
    default:
      return 0
  }
}

/** Solo filtros por promedio (goles/victorias/empates/derrotas por partido): 2 decimales fijos, ej. 3.00, 2.38. */
function formatMovilDosDecimales(value) {
  const x = Number(value)
  if (!Number.isFinite(x)) return '0.00'
  return (Math.round(x * 100) / 100).toFixed(2)
}

/** Valor mostrado al ordenar por promedio: goles con 2 decimales; victorias/empates/derrotas como porcentaje entero. */
function formatValorOrdenPromedio(jugador, tipo) {
  const x = ratioPorPartido(jugador, tipo)
  if (tipo === 'goles_partido') return formatMovilDosDecimales(x)
  return `${Math.round(x * 100)}%`
}

function accentClassForMetric(clave) {
  switch (clave) {
    case 'ultimos':
      return 'stat-item--accent-presencias'
    case 'partidos':
      return 'stat-item--accent-partidos'
    case 'goles':
      return 'stat-item--accent-goles'
    case 'elo':
      return 'stat-item--accent-elo'
    case 'goles_partido':
      return 'stat-item--accent-goles'
    case 'victorias_partido':
      return 'stat-item--accent-victorias'
    case 'empates_partido':
      return 'stat-item--accent-empates'
    case 'derrotas_partido':
      return 'stat-item--accent-derrotas'
    case 'mvp':
      return 'stat-item--accent-mvp'
    default:
      return ''
  }
}

/** Mapea métrica de comparación → clave para `ratioPorPartido` (promedios). */
const COMPARAR_RATIO_TIPO = {
  victorias: 'victorias_partido',
  derrotas: 'derrotas_partido',
  empates: 'empates_partido',
  goles: 'goles_partido',
}

/** Ícono junto al Elo: sugiere que hay gráfico al hacer clic. */
const COMPARAR_METRICAS = [
  { key: 'partidos', label: 'Partidos', get: (j) => (j ? (j.partidos ?? 0) : null) },
  { key: 'victorias', label: 'Victorias', get: (j) => (j ? (j.victorias ?? 0) : null) },
  { key: 'derrotas', label: 'Derrotas', get: (j) => (j ? (j.partidosPerdidos ?? 0) : null) },
  { key: 'empates', label: 'Empates', get: (j) => (j ? (j.partidosEmpatados ?? 0) : null) },
  { key: 'goles', label: 'Goles', get: (j) => (j ? (j.goles ?? 0) : null) },
  { key: 'elo', label: 'Elo', get: (j) => (j ? (j.elo ?? 900) : null) },
  { key: 'mvp', label: 'MVP', get: (j) => (j ? (j.mvp ?? 0) : null) },
]

/** Sufijo corto en la columna central: totales (n°) vs proporcional por partido (%). */
function etiquetaCompararCentro(labelBase, key, porPartido) {
  const conModo = key === 'partidos' || Boolean(COMPARAR_RATIO_TIPO[key])
  if (!conModo) return labelBase
  if (!porPartido) return `${labelBase} (n°)`
  return `${labelBase}${key === 'goles' ? ' (prom.)' : ' (%)'}`
}

function formatMvpComparar(m) {
  const x = Number(m) || 0
  if (Math.abs(x - Math.round(x)) < 1e-6) return String(Math.round(x))
  return x.toFixed(2)
}

function textoMetricaComparar(key, val, valorEsRatio = false) {
  if (val == null) return '—'
  if (key === 'mvp') return formatMvpComparar(val)
  if (valorEsRatio && COMPARAR_RATIO_TIPO[key]) {
    return key === 'goles' ? formatMovilDosDecimales(val) : `${Math.round(Number(val) * 100)}%`
  }
  return String(val)
}

function formatoDeltaComparar(delta, esRatio, key) {
  const d = Math.abs(delta)
  if (!esRatio) return String(Math.round(d))
  // Victorias/derrotas/empates por partido se muestran en puntos porcentuales; goles con 2 decimales.
  return key === 'goles' ? (Math.round(d * 100) / 100).toFixed(2) : `${Math.round(d * 100)}%`
}

/**
 * Texto “+Δ” en verde si este jugador sale favorecido respecto al otro; si no hay ventaja, null.
 * (Las derrotas van aparte: ver `diffCompararDerrotasPeor`.)
 * @param {boolean} [valorEsRatio] - victorias/goles/… como promedio por partido
 */
function diffCompararFavor(key, valSelf, valOtro, valorEsRatio = false) {
  if (key === 'derrotas' || key === 'empates') return null
  if (valSelf == null || valOtro == null) return null
  const a = Number(valSelf)
  const b = Number(valOtro)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  const iguales = valorEsRatio ? Math.abs(a - b) < 1e-6 : a === b
  if (iguales) return null
  const delta = a - b
  if (delta <= 0) return null
  if (key === 'mvp') {
    const rounded = Math.round(delta * 100) / 100
    const dec = Math.abs(rounded - Math.round(rounded)) >= 1e-6
    const body = dec ? rounded.toFixed(2) : String(Math.round(rounded))
    return `+${body}`
  }
  return `+${formatoDeltaComparar(delta, valorEsRatio, key)}`
}

/**
 * “-Δ” en rojo junto al jugador que tiene más derrotas (totales o por partido).
 */
function diffCompararDerrotasPeor(valSelf, valOtro, valorEsRatio = false) {
  if (valSelf == null || valOtro == null) return null
  const a = Number(valSelf)
  const b = Number(valOtro)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  const peor = valorEsRatio ? a > b + 1e-6 : a > b
  if (!peor) return null
  const delta = a - b
  return `-${formatoDeltaComparar(delta, valorEsRatio, 'derrotas')}`
}

/**
 * Medallas del jugador: las automáticas por hitos (ver `constants/medallas.js`) y las
 * asignadas a mano en Firestore (`jugador.medallas`: [{ id, nombre, icono, descripcion? }]).
 * Si no tiene ninguna, el espacio queda vacío.
 */
/** @param {{ puestosGoleador?: Map<string, number> }} [contexto] - Datos de toda la organización. */
function medallasDeJugador(jugador, contexto) {
  const manuales = Array.isArray(jugador.medallas)
    ? jugador.medallas.filter((m) => m && (m.nombre || m.icono))
    : []
  return [...medallasAutomaticas(jugador, contexto), ...manuales]
}

/** Dibujo de una medalla: SVG para las automáticas, emoji para las asignadas a mano. */
function MedallaDibujo({ medalla, size }) {
  return medalla.material ? (
    <MedallaIcono
      material={medalla.material}
      simbolo={medalla.simbolo}
      numero={medalla.umbral}
      size={size}
      className="jugador-medalla-svg"
    />
  ) : (
    <span className="jugador-medalla-icono" aria-hidden="true">{medalla.icono || '🏅'}</span>
  )
}

/**
 * Solo los dibujos de las medallas. Con `compacto`, muestra únicamente la mejor y
 * la cantidad total (ej. balón de oro x4), como los goles en los partidos.
 */
function JugadorMedallasIconos({ jugador, contexto, size = 18, className = 'jugador-list-medallas', compacto = false }) {
  const lista = medallasDeJugador(jugador, contexto)
  if (lista.length === 0) return null
  const texto = `Medallas: ${lista.map((m) => m.nombre).join(', ')}`
  const mejor = compacto ? mejorMedalla(lista) : null
  return (
    <span className={className} role="img" aria-label={texto} title={texto}>
      {compacto ? (
        <>
          <MedallaDibujo medalla={mejor} size={size} />
          {lista.length > 1 && <span className="jugador-medallas-mult">x{lista.length}</span>}
        </>
      ) : (
        lista.map((m, i) => <MedallaDibujo key={m.id ?? i} medalla={m} size={size} />)
      )}
    </span>
  )
}

function JugadorMedallas({ jugador, contexto }) {
  const lista = medallasDeJugador(jugador, contexto)
  return (
    <div className="jugador-medallas">
      <span className="stat-label">Medallas</span>
      <ul className="jugador-medallas-lista">
        {lista.map((m, i) => (
          <li
            key={m.id ?? i}
            className="jugador-medalla"
            title={m.descripcion ? (m.tipo ? m.descripcion : `${m.nombre}: ${m.descripcion}`) : m.nombre}
          >
            <MedallaDibujo medalla={m} size={30} />
            {m.nombre && <span className="jugador-medalla-nombre">{m.nombre}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Abre la placa con el resumen del último año jugado; no aparece si el jugador no tiene partidos. */
function BotonResumenAnual({ resumenes, onClick }) {
  if (!resumenes?.length) return null
  return (
    <button type="button" className="jugador-btn-resumen" onClick={onClick}>
      Resumen {resumenes[0].anio}
    </button>
  )
}

function IconoEloGrafico() {
  return (
    <svg
      className="jugador-elo-grafico-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M4 19V10M10 19v-6m6 7V5m6 14V9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

const TITLE_EDITAR_JUGADOR_ADMIN = 'Editar nombre, apodo y fecha de nacimiento'
const TITLE_ELIMINAR_JUGADOR_ADMIN = 'Eliminar jugador de la organización'

function IconoLapizEditar() {
  return (
    <svg
      className="jugador-editar-admin-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M17 3a2.85 2.85 0 114 4L8.5 19.5 3 21l1.5-5.5L17 3z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconoBasuraEliminar() {
  return (
    <svg
      className="jugador-eliminar-admin-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M4 7h16M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2m-9 4v9a1 1 0 001 1h8a1 1 0 001-1v-9M10 11v6M14 11v6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Jugadores({ organizacionId, isAdmin }) {
  const [jugadoresGuardados, setJugadoresGuardados] = useState([])
  const [partidos, setPartidos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filtroPosicion, setFiltroPosicion] = useState('')
  /** Menú del filtro de posición (oculto detrás del ícono de embudo). */
  const [filtroPosicionAbierto, setFiltroPosicionAbierto] = useState(false)
  const filtroPosicionRef = useRef(null)
  const [ordenPor, setOrdenPor] = useState('presentes')
  const [modoVista, setModoVista] = useState('listado')
  const [compararIdA, setCompararIdA] = useState('')
  const [compararIdB, setCompararIdB] = useState('')
  /** Comparar jugadores: totales vs promedios por partido (toggle en fila Partidos). */
  const [compararPorPartido, setCompararPorPartido] = useState(false)
  const [expandidoId, setExpandidoId] = useState(null)
  /** Solo un gráfico de Elo abierto a la vez (acordeón). */
  const [eloGraficoJugadorId, setEloGraficoJugadorId] = useState(null)
  const [showNuevoJugadorModal, setShowNuevoJugadorModal] = useState(false)
  const [jugadorEditandoAdmin, setJugadorEditandoAdmin] = useState(null)
  const [jugadorEliminandoAdmin, setJugadorEliminandoAdmin] = useState(null)
  const [resumenJugador, setResumenJugador] = useState(null)
  const [showResumenOrganizacion, setShowResumenOrganizacion] = useState(false)
  const { currentOrg } = useOrg()

  const toggleEloGrafico = (jugadorId) => {
    setEloGraficoJugadorId((actual) => (actual === jugadorId ? null : jugadorId))
  }

  useEffect(() => {
    if (!organizacionId) return
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([getJugadores(organizacionId), getPartidos(organizacionId)])
      .then(([jugadoresData, partidosData]) => {
        if (!cancelled) {
          setJugadoresGuardados(jugadoresData)
          setPartidos(partidosData)
          if (!partidosData.length) {
            setOrdenPor('ninguno')
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Error al cargar jugadores')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [organizacionId])

  const partidosNormalized = useMemo(
    () => normalizePartidos(partidos, jugadoresGuardados),
    [partidos, jugadoresGuardados]
  )

  /** Jugadores con las estadísticas calculadas desde los partidos (ver `conEstadisticasDePartidos`). */
  const jugadores = useMemo(
    () => conEstadisticasDePartidos(jugadoresGuardados, partidosNormalized),
    [jugadoresGuardados, partidosNormalized]
  )

  /** Últimos 10 partidos (o menos si hay menos en la org): presencias por jugadorId para el listado móvil. */
  const { presenciasUltimosMap, ultimosPartidosVentana } = useMemo(() => {
    const n = Math.min(10, partidosNormalized.length)
    const slice = partidosNormalized.slice(0, n)
    const map = new Map()
    for (const j of jugadores) {
      if (!j?.id) continue
      let count = 0
      for (const p of slice) {
        const ids = new Set([
          ...(p.equipoLocal?.jugadores ?? []).map((e) => e?.id).filter(Boolean),
          ...(p.equipoVisitante?.jugadores ?? []).map((e) => e?.id).filter(Boolean),
        ])
        if (ids.has(j.id)) count++
      }
      map.set(j.id, count)
    }
    return { presenciasUltimosMap: map, ultimosPartidosVentana: n }
  }, [partidosNormalized, jugadores])

  /** Lista para selects de comparar (solo posición; incluye todos los jugadores de la org). */
  const jugadoresListaComparar = useMemo(() => {
    let lista = [...jugadores]
    if (filtroPosicion) {
      lista = lista.filter((j) => j.posicion === filtroPosicion)
    }
    lista.sort((a, b) =>
      (a.apodo || a.nombre || '').localeCompare(b.apodo || b.nombre || '', 'es', { sensitivity: 'base' })
    )
    return lista
  }, [jugadores, filtroPosicion])

  const jugadorCompararA = useMemo(
    () => jugadoresListaComparar.find((j) => j.id === compararIdA) ?? null,
    [jugadoresListaComparar, compararIdA]
  )
  const jugadorCompararB = useMemo(
    () => jugadoresListaComparar.find((j) => j.id === compararIdB) ?? null,
    [jugadoresListaComparar, compararIdB]
  )

  const compararListaKey = useMemo(
    () => jugadoresListaComparar.map((j) => j.id).join('|'),
    [jugadoresListaComparar]
  )

  useEffect(() => {
    if (modoVista !== 'comparar') setCompararPorPartido(false)
  }, [modoVista])

  useEffect(() => {
    if (!filtroPosicionAbierto) return
    const cerrarSiAfuera = (e) => {
      if (filtroPosicionRef.current && !filtroPosicionRef.current.contains(e.target)) {
        setFiltroPosicionAbierto(false)
      }
    }
    const cerrarConEscape = (e) => {
      if (e.key === 'Escape') setFiltroPosicionAbierto(false)
    }
    document.addEventListener('mousedown', cerrarSiAfuera)
    document.addEventListener('keydown', cerrarConEscape)
    return () => {
      document.removeEventListener('mousedown', cerrarSiAfuera)
      document.removeEventListener('keydown', cerrarConEscape)
    }
  }, [filtroPosicionAbierto])

  useEffect(() => {
    if (modoVista !== 'comparar') return
    const list = jugadoresListaComparar
    if (!list.length) {
      setCompararIdA('')
      setCompararIdB('')
      return
    }
    setCompararIdA((a) => {
      const nextA = a && list.some((j) => j.id === a) ? a : list[0].id
      setCompararIdB((b) => {
        if (list.length < 2) return ''
        const nextB =
          b && list.some((j) => j.id === b) && b !== nextA
            ? b
            : list.find((j) => j.id !== nextA)?.id ?? ''
        return nextB
      })
      return nextA
    })
  }, [modoVista, compararListaKey])

  /** Los rankings (goleadores, balón de oro, racha) se calculan sobre toda la organización, no sobre la lista filtrada. */
  const resumenesAnuales = useMemo(() => calcularResumenesAnuales(partidosNormalized), [partidosNormalized])

  const aniosOrganizacion = useMemo(() => aniosConPartidos(partidosNormalized), [partidosNormalized])

  const contextoMedallas = useMemo(
    () => ({
      puestosGoleador: calcularPuestosGoleador(jugadores),
      maximoMvp: calcularMaximoMvp(jugadores),
      rachasPartidos: calcularRachasPartidos(partidosNormalized),
    }),
    [jugadores, partidosNormalized]
  )

  const jugadoresFiltradosYOrdenados = useMemo(() => {
    let lista = [...jugadores]
    if (filtroPosicion) {
      lista = lista.filter((j) => j.posicion === filtroPosicion)
    }
    if (ordenPor !== 'ninguno') {
      if (ordenPor === 'presentes' && ultimosPartidosVentana > 0) {
        lista = lista.filter((j) => (presenciasUltimosMap.get(j.id) ?? 0) > 0)
      } else if (ORDENES_EXIGEN_MIN_PARTIDOS.has(ordenPor)) {
        lista = lista.filter((j) => (j.partidos ?? 0) >= MIN_PARTIDOS_ORDEN_EXIGENTE)
      } else {
        lista = lista.filter((j) => (j.partidos ?? 0) > 0)
      }
    }
    if (ordenPor === 'ninguno') {
      // Solo filtro por posición; sin reordenar (orden de Firestore)
    } else if (ordenPor === 'partidos') {
      lista.sort((a, b) => b.partidos - a.partidos)
    } else if (ordenPor === 'goles') {
      lista.sort((a, b) => b.goles - a.goles)
    } else if (ordenPor === 'ranking') {
      lista.sort((a, b) => (b.elo ?? 900) - (a.elo ?? 900))
    } else if (ordenPor === 'presentes' && ultimosPartidosVentana > 0) {
      lista.sort((a, b) => {
        const pa = presenciasUltimosMap.get(a.id) ?? 0
        const pb = presenciasUltimosMap.get(b.id) ?? 0
        if (pb !== pa) return pb - pa
        return (b.partidos ?? 0) - (a.partidos ?? 0)
      })
    } else if (ordenPor === 'goles_partido') {
      lista.sort((a, b) => ratioPorPartido(b, 'goles_partido') - ratioPorPartido(a, 'goles_partido'))
    } else if (ordenPor === 'victorias_partido') {
      lista.sort(
        (a, b) => ratioPorPartido(b, 'victorias_partido') - ratioPorPartido(a, 'victorias_partido')
      )
    } else if (ordenPor === 'empates_partido') {
      lista.sort(
        (a, b) => ratioPorPartido(b, 'empates_partido') - ratioPorPartido(a, 'empates_partido')
      )
    } else if (ordenPor === 'derrotas_partido') {
      lista.sort(
        (a, b) => ratioPorPartido(b, 'derrotas_partido') - ratioPorPartido(a, 'derrotas_partido')
      )
    } else if (ordenPor === 'mvp') {
      lista.sort((a, b) => {
        const ma = Number(a.mvp) || 0
        const mb = Number(b.mvp) || 0
        if (mb !== ma) return mb - ma
        return (b.partidos ?? 0) - (a.partidos ?? 0)
      })
    }
    return lista
  }, [jugadores, partidosNormalized, filtroPosicion, ordenPor, presenciasUltimosMap, ultimosPartidosVentana])

  /** Métrica principal en vista escritorio (tarjetas): clase stat-item--highlight + extras. */
  const metricaDesktopDestacada = useMemo(() => {
    if (ordenPor === 'ninguno') return null
    if (ordenPor === 'presentes') {
      return ultimosPartidosVentana > 0 ? 'ultimos' : 'partidos'
    }
    if (ordenPor === 'partidos') return 'partidos'
    if (ordenPor === 'goles') return 'goles'
    if (ordenPor === 'ranking') return 'elo'
    if (ordenPor === 'mvp') return 'mvp'
    if (ORDEN_PROMEDIO_KEYS.has(ordenPor)) return ordenPor
    return null
  }, [ordenPor, ultimosPartidosVentana])

  const statDesktopClass = (clave) => {
    const base = 'stat-item'
    if (metricaDesktopDestacada && clave === metricaDesktopDestacada) {
      return `${base} stat-item--highlight ${accentClassForMetric(clave)}`.trim()
    }
    return base
  }

  if (loading) {
    return (
      <div className="jugadores-container">
        <div className="jugadores-header">
          <h2 className="section-title">Jugadores</h2>
          {isAdmin && (
            <button type="button" className="jugadores-btn-nuevo" disabled>
              Nuevo jugador
            </button>
          )}
        </div>
        <p className="empty-state">Cargando jugadores…</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="jugadores-container">
        <div className="jugadores-header">
          <h2 className="section-title">Jugadores</h2>
          {isAdmin && (
            <button type="button" className="jugadores-btn-nuevo" onClick={() => setShowNuevoJugadorModal(true)}>
              Nuevo jugador
            </button>
          )}
        </div>
        <p className="empty-state jugadores-error">{error}</p>
        {showNuevoJugadorModal && (
          <NuevoJugadorModal
            organizacionId={organizacionId}
            onClose={() => setShowNuevoJugadorModal(false)}
            onSaved={() => { setShowNuevoJugadorModal(false); getJugadores(organizacionId).then(setJugadoresGuardados).catch(() => {}) }}
          />
        )}
      </div>
    )
  }

  const refreshJugadores = () => {
    if (organizacionId) getJugadores(organizacionId).then(setJugadoresGuardados).catch(() => {})
  }

  const abrirEditarJugadorAdmin = (jugador) => {
    setJugadorEliminandoAdmin(null)
    setJugadorEditandoAdmin(jugador)
  }

  const abrirEliminarJugadorAdmin = (jugador) => {
    setJugadorEditandoAdmin(null)
    setJugadorEliminandoAdmin(jugador)
  }

  const handleJugadorEliminadoAdmin = (jugadorId) => {
    setJugadorEliminandoAdmin(null)
    setJugadorEditandoAdmin((ed) => (ed?.id === jugadorId ? null : ed))
    setCompararIdA((a) => (a === jugadorId ? '' : a))
    setCompararIdB((b) => (b === jugadorId ? '' : b))
    setExpandidoId((e) => (e === jugadorId ? null : e))
    setEloGraficoJugadorId((g) => (g === jugadorId ? null : g))
    refreshJugadores()
  }


  const mostrarNumeroPuesto = !ORDENES_SIN_NUMERO_PUESTO.has(ordenPor)

  /** Tarjeta de un lado de la comparación: el nombre es el selector de jugador. */
  const renderCompararMiniCard = (lado) => {
    const esA = lado === 'a'
    const jugador = esA ? jugadorCompararA : jugadorCompararB
    const idActual = esA ? compararIdA : compararIdB
    const idOtro = esA ? compararIdB : compararIdA
    const setId = esA ? setCompararIdA : setCompararIdB
    const setOtro = esA ? setCompararIdB : setCompararIdA
    return (
      <div className="jugadores-comparar-celda jugadores-comparar-celda--jugador">
        <div className="jugadores-comparar-mini-card">
          <div className="jugadores-comparar-mini-titulo">
            <select
              className="jugador-apodo jugadores-comparar-selector"
              value={idActual}
              aria-label={esA ? 'Jugador de la izquierda' : 'Jugador de la derecha'}
              onChange={(e) => {
                const id = e.target.value
                setId(id)
                if (id && id === idOtro) setOtro('')
              }}
            >
              <option value="">Elegir jugador…</option>
              {jugadoresListaComparar.map((j) => (
                <option key={j.id} value={j.id} disabled={j.id === idOtro}>
                  {j.apodo || j.nombre}
                </option>
              ))}
            </select>
            {jugador?.apodo && <span className="jugador-nombre">{jugador.nombre}</span>}
          </div>
          {jugador && (
            <div className="jugadores-comparar-mini-footer">
              {isAdmin && (
                <div className="jugador-header-acciones-admin">
                  <button
                    type="button"
                    className="jugador-btn-editar-admin"
                    onClick={() => abrirEditarJugadorAdmin(jugador)}
                    aria-label={TITLE_EDITAR_JUGADOR_ADMIN}
                    title={TITLE_EDITAR_JUGADOR_ADMIN}
                  >
                    <IconoLapizEditar />
                  </button>
                  <button
                    type="button"
                    className="jugador-btn-eliminar-admin"
                    onClick={() => abrirEliminarJugadorAdmin(jugador)}
                    aria-label={TITLE_ELIMINAR_JUGADOR_ADMIN}
                    title={TITLE_ELIMINAR_JUGADOR_ADMIN}
                  >
                    <IconoBasuraEliminar />
                  </button>
                </div>
              )}
              <span className="jugador-posicion">{jugador.posicion}</span>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="jugadores-container">
      <div className="jugadores-header">
        <h2 className="section-title">Jugadores</h2>
        <div className="jugadores-header-acciones">
          {aniosOrganizacion.length > 0 && (
            <button type="button" className="jugadores-btn-anio" onClick={() => setShowResumenOrganizacion(true)}>
              El año {aniosOrganizacion[0]}
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              className="jugadores-btn-nuevo"
              onClick={() => setShowNuevoJugadorModal(true)}
            >
              Nuevo jugador
            </button>
          )}
        </div>
      </div>

      {showResumenOrganizacion && (
        <PlacaResumenOrganizacionModal
          org={currentOrg}
          partidos={partidosNormalized}
          jugadores={jugadores}
          anios={aniosOrganizacion}
          onClose={() => setShowResumenOrganizacion(false)}
        />
      )}

      {showNuevoJugadorModal && (
        <NuevoJugadorModal
          organizacionId={organizacionId}
          onClose={() => setShowNuevoJugadorModal(false)}
          onSaved={refreshJugadores}
        />
      )}

      {isAdmin && jugadorEditandoAdmin && (
        <AdminEditarJugadorModal
          key={jugadorEditandoAdmin.id}
          jugador={jugadorEditandoAdmin}
          onClose={() => setJugadorEditandoAdmin(null)}
          onSaved={refreshJugadores}
        />
      )}

      {isAdmin && jugadorEliminandoAdmin && organizacionId && (
        <AdminEliminarJugadorModal
          key={jugadorEliminandoAdmin.id}
          jugador={jugadorEliminandoAdmin}
          organizacionId={organizacionId}
          onClose={() => setJugadorEliminandoAdmin(null)}
          onEliminado={handleJugadorEliminadoAdmin}
        />
      )}

      {jugadores.length > 0 && (
        <div
          className={`jugadores-controles ${modoVista === 'comparar' ? 'jugadores-controles--comparar' : ''}`}
        >
          <div className="jugadores-vista">
            <span id="jugadores-modo-vista-label" className="controles-label">Vista</span>
            <button
              type="button"
              role="switch"
              id="jugadores-modo-vista"
              aria-labelledby="jugadores-modo-vista-label"
              aria-checked={modoVista === 'comparar'}
              className={`vista-switch ${modoVista === 'comparar' ? 'vista-switch--comparar' : ''}`}
              onClick={() => {
                const v = modoVista === 'comparar' ? 'listado' : 'comparar'
                setModoVista(v)
                if (v !== 'comparar') return
                const list = filtroPosicion
                  ? jugadores.filter((j) => j.posicion === filtroPosicion)
                  : [...jugadores]
                list.sort((a, b) =>
                  (a.apodo || a.nombre || '').localeCompare(b.apodo || b.nombre || '', 'es', {
                    sensitivity: 'base',
                  })
                )
                const validIds = new Set(list.map((j) => j.id))
                let nextA = compararIdA
                let nextB = compararIdB
                if (!nextA || !validIds.has(nextA)) nextA = list[0]?.id ?? ''
                if (!nextB || !validIds.has(nextB) || nextB === nextA) {
                  nextB = list.find((j) => j.id !== nextA)?.id ?? ''
                }
                setCompararIdA(nextA)
                setCompararIdB(nextB)
              }}
            >
              <span className="vista-switch-thumb" aria-hidden="true" />
              <span className="vista-switch-opcion vista-switch-opcion--listado">Listado</span>
              <span className="vista-switch-opcion vista-switch-opcion--comparar">Comparar</span>
            </button>
          </div>
          {modoVista === 'listado' ? (
            <div className="jugadores-orden">
              <label htmlFor="filtro-orden" className="controles-label">
                Ordenar por
              </label>
              <select
                id="filtro-orden"
                value={ordenPor}
                onChange={(e) => setOrdenPor(e.target.value)}
                className="controles-select controles-orden-select"
              >
                <option value="presentes">Últimos partidos</option>
                <option value="ninguno">Sin filtros</option>
                <option value="partidos">Más partidos</option>
                <option value="goles">Más goles</option>
                <option value="ranking">Ranking</option>
                <option value="mvp">MVP</option>
                <option value="goles_partido">Goles por partido</option>
                <option value="victorias_partido">Victorias por partido</option>
                <option value="empates_partido">Empates por partido</option>
                <option value="derrotas_partido">Derrotas por partido</option>
              </select>
            </div>
          ) : null}
          <div className="jugadores-filtro-posicion" ref={filtroPosicionRef}>
            <button
              type="button"
              className={`jugadores-filtro-btn ${filtroPosicion ? 'jugadores-filtro-btn--activo' : ''}`}
              aria-label={filtroPosicion ? `Filtrar por posición (${filtroPosicion})` : 'Filtrar por posición'}
              title={filtroPosicion ? `Posición: ${filtroPosicion}` : 'Filtrar por posición'}
              aria-expanded={filtroPosicionAbierto}
              aria-controls="filtro-posicion-menu"
              onClick={() => setFiltroPosicionAbierto((v) => !v)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M3 5h18l-7 8.5V19l-4 2v-7.5L3 5z"
                  fill={filtroPosicion ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {filtroPosicionAbierto && (
              <div id="filtro-posicion-menu" className="jugadores-filtro-menu">
                <label htmlFor="filtro-posicion" className="controles-label">Posición</label>
                <select
                  id="filtro-posicion"
                  value={filtroPosicion}
                  onChange={(e) => {
                    setFiltroPosicion(e.target.value)
                    setFiltroPosicionAbierto(false)
                  }}
                  className="controles-select"
                  autoFocus
                >
                  <option value="">Todas</option>
                  {POSICIONES.map((pos) => (
                    <option key={pos} value={pos}>{pos}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}
      
      {jugadores.length === 0 ? (
        <p className="empty-state">No hay jugadores registrados</p>
      ) : modoVista === 'comparar' ? (
        <div className="jugadores-comparar-vista">
          {jugadoresListaComparar.length < 2 ? (
            <p className="empty-state jugadores-comparar-aviso">
              Para comparar hacen falta al menos dos jugadores
              {filtroPosicion ? ' con la posición elegida' : ''}. Cambiá el filtro o agregá jugadores.
            </p>
          ) : (
            <>
              <div className="jugadores-comparar-grid">
                <div className="jugadores-comparar-row jugadores-comparar-row--cabeceras">
                  {renderCompararMiniCard('a')}
                  <div className="jugadores-comparar-celda jugadores-comparar-celda--centro" aria-hidden="true" />
                  {renderCompararMiniCard('b')}
                </div>
                {COMPARAR_METRICAS.map(({ key, label: labelBase, get }) => {
                  const valorEsRatio = compararPorPartido && Boolean(COMPARAR_RATIO_TIPO[key])
                  const va = valorEsRatio
                    ? jugadorCompararA
                      ? ratioPorPartido(jugadorCompararA, COMPARAR_RATIO_TIPO[key])
                      : null
                    : get(jugadorCompararA)
                  const vb = valorEsRatio
                    ? jugadorCompararB
                      ? ratioPorPartido(jugadorCompararB, COMPARAR_RATIO_TIPO[key])
                      : null
                    : get(jugadorCompararB)
                  const labelCentro = etiquetaCompararCentro(labelBase, key, compararPorPartido)
                  const ambos = jugadorCompararA && jugadorCompararB
                  const esDerrotas = key === 'derrotas'
                  const marcadorIzq = ambos
                    ? esDerrotas
                      ? diffCompararDerrotasPeor(va, vb, valorEsRatio)
                      : diffCompararFavor(key, va, vb, valorEsRatio)
                    : null
                  const marcadorDer = ambos
                    ? esDerrotas
                      ? diffCompararDerrotasPeor(vb, va, valorEsRatio)
                      : diffCompararFavor(key, vb, va, valorEsRatio)
                    : null
                  const classMarcador = esDerrotas
                    ? 'jugadores-comparar-diff-peor'
                    : 'jugadores-comparar-diff-favor'
                  const titleMarcador = esDerrotas
                    ? valorEsRatio
                      ? 'Más derrotas por partido que el otro jugador'
                      : 'Más derrotas que el otro jugador'
                    : 'Ventaja vs el otro jugador'
                  const etiquetaCentral =
                    key === 'partidos' ? (
                      <button
                        type="button"
                        className={`jugadores-comparar-partidos-toggle ${compararPorPartido ? 'jugadores-comparar-partidos-toggle--activo' : ''}`}
                        onClick={() => setCompararPorPartido((v) => !v)}
                        aria-pressed={compararPorPartido}
                        title={
                          compararPorPartido
                            ? 'Mostrar totales (clic)'
                            : 'Mostrar victorias, derrotas, empates y goles por partido (clic)'
                        }
                      >
                        {labelCentro}
                      </button>
                    ) : (
                      labelCentro
                    )
                  return (
                    <div key={key} className="jugadores-comparar-row jugadores-comparar-row--metrica">
                      <div className="jugadores-comparar-celda jugadores-comparar-celda--valor jugadores-comparar-celda--izq">
                        <span className="jugadores-comparar-valor-line jugadores-comparar-valor-line--izq">
                          {marcadorIzq && (
                            <span className={classMarcador} title={titleMarcador}>
                              {marcadorIzq}
                            </span>
                          )}
                          <span className="jugadores-comparar-valor-num">
                            {textoMetricaComparar(key, va, valorEsRatio)}
                          </span>
                        </span>
                      </div>
                      <div className="jugadores-comparar-celda jugadores-comparar-celda--etiqueta">
                        {etiquetaCentral}
                      </div>
                      <div className="jugadores-comparar-celda jugadores-comparar-celda--valor jugadores-comparar-celda--der">
                        <span className="jugadores-comparar-valor-line jugadores-comparar-valor-line--der">
                          <span className="jugadores-comparar-valor-num">
                            {textoMetricaComparar(key, vb, valorEsRatio)}
                          </span>
                          {marcadorDer && (
                            <span className={classMarcador} title={titleMarcador}>
                              {marcadorDer}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  )
                })}
                <div className="jugadores-comparar-row jugadores-comparar-row--metrica">
                  {[jugadorCompararA, null, jugadorCompararB].map((jugador, i) =>
                    i === 1 ? (
                      <div key="etiqueta" className="jugadores-comparar-celda jugadores-comparar-celda--etiqueta">
                        Medallas
                      </div>
                    ) : (
                      <div
                        key={i === 0 ? 'izq' : 'der'}
                        className={`jugadores-comparar-celda jugadores-comparar-celda--valor jugadores-comparar-celda--${i === 0 ? 'izq' : 'der'}`}
                      >
                        {jugador && medallasDeJugador(jugador, contextoMedallas).length > 0 ? (
                          <JugadorMedallasIconos
                            jugador={jugador}
                            contexto={contextoMedallas}
                            size={24}
                            className={`jugadores-comparar-medallas jugadores-comparar-medallas--${i === 0 ? 'izq' : 'der'}`}
                          />
                        ) : (
                          <span className="jugadores-comparar-valor-num">—</span>
                        )}
                      </div>
                    )
                  )}
                </div>
              </div>
              {jugadorCompararA && jugadorCompararB && (
                <JugadorEloComparacionChart
                  valuesA={serieEloParaGrafico(jugadorCompararA, {
                    jugadorId: jugadorCompararA.id,
                    partidosNormalized,
                  })}
                  valuesB={serieEloParaGrafico(jugadorCompararB, {
                    jugadorId: jugadorCompararB.id,
                    partidosNormalized,
                  })}
                  etiquetaA={jugadorCompararA.apodo || jugadorCompararA.nombre}
                  etiquetaB={jugadorCompararB.apodo || jugadorCompararB.nombre}
                  jugadorIdA={jugadorCompararA.id}
                  jugadorIdB={jugadorCompararB.id}
                  partidosNormalized={partidosNormalized}
                />
              )}
            </>
          )}
        </div>
      ) : (
        <>
          {/* Vista desktop: grilla de tarjetas */}
          <div className="jugadores-grid">
            {jugadoresFiltradosYOrdenados.map((jugador, idx) => (
              <div key={jugador.id} className="jugador-card">
                <div className="jugador-header">
                  <div className="jugador-titulo">
                    <h3 className="jugador-apodo">
                      {mostrarNumeroPuesto && <span className="jugador-orden-num">{idx + 1}.</span>}
                      {jugador.apodo || jugador.nombre}
                    </h3>
                    {jugador.apodo && <span className="jugador-nombre">{jugador.nombre}</span>}
                  </div>
                  <div className="jugador-header-derecha">
                    {isAdmin && (
                      <div className="jugador-header-acciones-admin">
                        <button
                          type="button"
                          className="jugador-btn-editar-admin"
                          onClick={() => abrirEditarJugadorAdmin(jugador)}
                          aria-label={TITLE_EDITAR_JUGADOR_ADMIN}
                          title={TITLE_EDITAR_JUGADOR_ADMIN}
                        >
                          <IconoLapizEditar />
                        </button>
                        <button
                          type="button"
                          className="jugador-btn-eliminar-admin"
                          onClick={() => abrirEliminarJugadorAdmin(jugador)}
                          aria-label={TITLE_ELIMINAR_JUGADOR_ADMIN}
                          title={TITLE_ELIMINAR_JUGADOR_ADMIN}
                        >
                          <IconoBasuraEliminar />
                        </button>
                      </div>
                    )}
                    <span className="jugador-posicion">{jugador.posicion}</span>
                  </div>
                </div>
                <div className="jugador-stats">
                  {ordenPor === 'presentes' && ultimosPartidosVentana > 0 && (
                    <div className={statDesktopClass('ultimos')}>
                      <span className="stat-label">
                        Últimos {ultimosPartidosVentana} partidos
                      </span>
                      <span className="stat-value stat-value--sub">
                        {presenciasUltimosMap.get(jugador.id) ?? 0} de {ultimosPartidosVentana}
                      </span>
                    </div>
                  )}
                  <div className={statDesktopClass('partidos')}>
                    <span className="stat-label">Partidos</span>
                    <span className="stat-value">{jugador.partidos}</span>
                  </div>
                  <div
                    className={`stat-item--record ${statDesktopClass(
                      ['victorias_partido', 'empates_partido', 'derrotas_partido'].includes(ordenPor)
                        ? ordenPor
                        : 'victorias'
                    )}`}
                  >
                    <span className="stat-label" title="Victorias / Derrotas / Empates">Vic / Der / Emp</span>
                    <span className="stat-value stat-value--record-vde" title="Victorias / Derrotas / Empates">
                      {formatoRecordVDE(jugador)}
                    </span>
                  </div>
                  <div className={statDesktopClass('goles')}>
                    <span className="stat-label">Goles</span>
                    <span className="stat-value stat-goals">{jugador.goles}</span>
                  </div>
                  <div className={statDesktopClass('elo')}>
                    <button
                      type="button"
                      className="jugador-elo-trigger"
                      onClick={() => toggleEloGrafico(jugador.id)}
                      aria-expanded={eloGraficoJugadorId === jugador.id}
                      aria-controls={`jugador-elo-chart-${jugador.id}`}
                    >
                      <span className="stat-label jugador-elo-label-with-icon">
                        <span>Elo</span>
                        <IconoEloGrafico />
                      </span>
                      <span className="stat-value">{jugador.elo ?? 900}</span>
                    </button>
                  </div>
                  {eloGraficoJugadorId === jugador.id && (
                    <div
                      className="jugador-elo-chart-slot"
                      id={`jugador-elo-chart-${jugador.id}`}
                    >
                      <JugadorEloChart
                        values={serieEloParaGrafico(jugador, {
                          jugadorId: jugador.id,
                          partidosNormalized,
                        })}
                        jugadorId={jugador.id}
                        partidosNormalized={partidosNormalized}
                      />
                    </div>
                  )}
                  <div className={statDesktopClass('mvp')}>
                    <span className="stat-label">MVP</span>
                    <span className="stat-value stat-mvp">{jugador.mvp ?? 0}</span>
                  </div>
                  {ORDEN_PROMEDIO_KEYS.has(ordenPor) && (
                    <div className={statDesktopClass(ordenPor)}>
                      <span className="stat-label">{RATIO_DESKTOP_LABEL[ordenPor]}</span>
                      <span className="stat-value stat-value--ratio">
                        {formatValorOrdenPromedio(jugador, ordenPor)}
                      </span>
                    </div>
                  )}
                </div>
                <JugadorMedallas jugador={jugador} contexto={contextoMedallas} />
                <BotonResumenAnual resumenes={resumenesAnuales.get(jugador.id)} onClick={() => setResumenJugador(jugador)} />
                {(typeof jugador.años === 'number' && jugador.años > 0) || jugador.descripcion ? (
                  <div className="jugador-descripcion">
                    {typeof jugador.años === 'number' && jugador.años > 0 && (
                      <p className="jugador-edad">Edad: {jugador.años}</p>
                    )}
                    {jugador.descripcion && <p>{jugador.descripcion}</p>}
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          {/* Vista móvil: listado compacto expandible */}
          <div className="jugadores-list-mobile">
            {jugadoresFiltradosYOrdenados.map((jugador, idx) => (
              <div
                key={jugador.id}
                className={`jugador-list-item ${expandidoId === jugador.id ? 'expandido' : ''}`}
              >
                <div
                  className={ordenPor === 'ranking' ? 'jugador-list-item-header-row' : undefined}
                >
                  <button
                    type="button"
                    className={
                      ordenPor === 'ranking'
                        ? 'jugador-list-item-header jugador-list-item-header--split'
                        : 'jugador-list-item-header'
                    }
                    onClick={() => setExpandidoId((id) => (id === jugador.id ? null : jugador.id))}
                    aria-expanded={expandidoId === jugador.id}
                  >
                    <span className="jugador-list-apodo">
                      {mostrarNumeroPuesto && <span className="jugador-orden-num">{idx + 1}.</span>}
                      {jugador.apodo || jugador.nombre}
                      <JugadorMedallasIconos jugador={jugador} contexto={contextoMedallas} compacto />
                    </span>
                    {ordenPor !== 'ranking' && (
                      <span
                        className={
                          ordenPor === 'goles'
                            ? 'jugador-list-partidos jugador-list-metric--goles'
                            : ordenPor === 'mvp'
                              ? 'jugador-list-partidos jugador-list-metric--mvp'
                              : ordenPor === 'presentes' && ultimosPartidosVentana > 0
                                ? 'jugador-list-partidos jugador-list-metric--presencias'
                                : ORDEN_PROMEDIO_KEYS.has(ordenPor)
                                  ? 'jugador-list-partidos jugador-list-metric--promedio'
                                  : 'jugador-list-partidos'
                        }
                      >
                        {ordenPor === 'goles' ? (
                          <>
                            <span className="jugador-list-goles-num">{jugador.goles ?? 0}</span>
                            <span className="jugador-list-goles-lbl"> {jugador.goles === 1 ? 'gol' : 'goles'}</span>
                          </>
                        ) : ordenPor === 'mvp' ? (
                          <>
                            <span className="jugador-list-mvp-num">{jugador.mvp ?? 0}</span>
                            <span className="jugador-list-mvp-lbl">
                              {' '}
                              {Number(jugador.mvp) === 1 ? 'MVP' : 'MVPs'}
                            </span>
                          </>
                        ) : ordenPor === 'presentes' && ultimosPartidosVentana > 0 ? (
                          <>
                            <span className="jugador-list-presencias-num">{presenciasUltimosMap.get(jugador.id) ?? 0}</span>
                            <span className="jugador-list-presencias-lbl"> de {ultimosPartidosVentana} partidos</span>
                          </>
                        ) : ORDEN_PROMEDIO_KEYS.has(ordenPor) ? (
                          <>
                            <span className="jugador-list-prom-num">
                              {formatValorOrdenPromedio(jugador, ordenPor)}
                            </span>
                            <span className="jugador-list-prom-lbl">{PROMEDIO_MOVIL_LABEL[ordenPor]}</span>
                          </>
                        ) : (
                          `${jugador.partidos} partidos`
                        )}
                      </span>
                    )}
                    <span className="jugador-list-chevron" aria-hidden>›</span>
                  </button>
                  {ordenPor === 'ranking' && (
                    <button
                      type="button"
                      className="jugador-list-header-elo-btn jugador-list-metric--elo"
                      onClick={() => toggleEloGrafico(jugador.id)}
                      aria-expanded={eloGraficoJugadorId === jugador.id}
                      aria-controls={`jugador-elo-chart-m-${jugador.id}`}
                    >
                      <span className="jugador-list-elo-num">{jugador.elo ?? 900}</span>
                      <span className="jugador-list-elo-lbl"> Elo</span>
                      <IconoEloGrafico />
                    </button>
                  )}
                </div>
                {eloGraficoJugadorId === jugador.id && (
                  <div
                    className="jugador-list-elo-chart-outer"
                    id={`jugador-elo-chart-m-${jugador.id}`}
                  >
                    <JugadorEloChart
                      values={serieEloParaGrafico(jugador, {
                        jugadorId: jugador.id,
                        partidosNormalized,
                      })}
                      jugadorId={jugador.id}
                      partidosNormalized={partidosNormalized}
                    />
                  </div>
                )}
                {expandidoId === jugador.id && (
                  <div className="jugador-list-item-detail">
                    {isAdmin && (
                      <div className="jugador-list-acciones-admin">
                        <button
                          type="button"
                          className="jugador-btn-editar-admin"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            abrirEditarJugadorAdmin(jugador)
                          }}
                          aria-label={TITLE_EDITAR_JUGADOR_ADMIN}
                          title={TITLE_EDITAR_JUGADOR_ADMIN}
                        >
                          <IconoLapizEditar />
                        </button>
                        <button
                          type="button"
                          className="jugador-btn-eliminar-admin"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            abrirEliminarJugadorAdmin(jugador)
                          }}
                          aria-label={TITLE_ELIMINAR_JUGADOR_ADMIN}
                          title={TITLE_ELIMINAR_JUGADOR_ADMIN}
                        >
                          <IconoBasuraEliminar />
                        </button>
                      </div>
                    )}
                    {jugador.apodo && <p className="jugador-list-nombre">{jugador.nombre}</p>}
                    <span className="jugador-posicion">{jugador.posicion}</span>
                    <div className="jugador-list-stats">
                      <p><strong>Partidos:</strong> {jugador.partidos}</p>
                      <p title="Victorias / Derrotas / Empates">
                        <strong>Vic/Der/Emp:</strong>{' '}
                        <span className="jugador-list-record-vde">{formatoRecordVDE(jugador)}</span>
                      </p>
                      <p><strong>Goles:</strong> {jugador.goles}</p>
                      <p className="jugador-list-stat-elo-wrap">
                        <button
                          type="button"
                          className="jugador-list-stat-elo-btn"
                          onClick={() => toggleEloGrafico(jugador.id)}
                          aria-expanded={eloGraficoJugadorId === jugador.id}
                          aria-controls={`jugador-elo-chart-m-${jugador.id}`}
                        >
                          <strong>Elo:</strong> {jugador.elo ?? 900}
                          <IconoEloGrafico />
                        </button>
                      </p>
                      <p><strong>MVP:</strong> {jugador.mvp ?? 0}</p>
                    </div>
                    <JugadorMedallas jugador={jugador} contexto={contextoMedallas} />
                    <BotonResumenAnual resumenes={resumenesAnuales.get(jugador.id)} onClick={() => setResumenJugador(jugador)} />
                    {(typeof jugador.años === 'number' && jugador.años > 0) || jugador.descripcion ? (
                      <div className="jugador-descripcion">
                        {typeof jugador.años === 'number' && jugador.años > 0 && (
                          <p className="jugador-edad">Edad: {jugador.años}</p>
                        )}
                        {jugador.descripcion && <p>{jugador.descripcion}</p>}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {resumenJugador && (
        <PlacaResumenAnualModal
          jugador={resumenJugador}
          resumenes={resumenesAnuales.get(resumenJugador.id)}
          org={currentOrg}
          onClose={() => setResumenJugador(null)}
        />
      )}

      {jugadores.length > 0 &&
        modoVista === 'listado' &&
        jugadoresFiltradosYOrdenados.length === 0 && (
        <p className="empty-state">
          {filtroPosicion && ordenPor === 'ninguno'
            ? 'Ningún jugador en esa posición.'
            : filtroPosicion
              ? 'Ningún jugador en esa posición con los filtros actuales.'
              : ORDENES_EXIGEN_MIN_PARTIDOS.has(ordenPor)
                ? `No hay jugadores con al menos ${MIN_PARTIDOS_ORDEN_EXIGENTE} partidos para este orden.`
                : ordenPor !== 'ninguno'
                ? 'No hay jugadores con al menos un partido para este orden.'
                : 'Ningún jugador coincide con los filtros.'}
        </p>
      )}
    </div>
  )
}

export default Jugadores
