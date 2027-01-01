import { partidoYaJugado } from '../constants/medallas'

/** Victorias juntos que necesita un grupo para figurar: ganar una sola vez no dice nada. */
const MIN_VICTORIAS_GRUPO = 2

/** Agrega a `grupos` un resultado para cada combinación de 2 a `maximo` jugadores del mismo equipo. */
function sumarCombinaciones(grupos, ids, maximo, gano, diferencia) {
  const recorrer = (desde, elegidos) => {
    if (elegidos.length >= 2) {
      const clave = elegidos.join('|')
      const g = grupos.get(clave) ?? { ids: elegidos, partidos: 0, victorias: 0, diferencia: 0 }
      g.partidos += 1
      g.diferencia += diferencia
      if (gano) g.victorias += 1
      grupos.set(clave, g)
    }
    if (elegidos.length === maximo) return
    for (let i = desde; i < ids.length; i++) recorrer(i + 1, [...elegidos, ids[i]])
  }
  recorrer(0, [])
}

/**
 * Grupos más ganadores por tamaño (pareja, trío, …): más victorias jugando juntos en el mismo
 * equipo; a igual cantidad, mejor porcentaje de victorias y después mejor diferencia de gol.
 * Los que siguen empatados comparten el puesto.
 * @returns {Array<{ tamano: number, victorias: number, partidos: number, diferencia: number, grupos: string[][] }>}
 */
function gruposMasGanadores(grupos) {
  const comparar = (a, b) => b.victorias - a.victorias || a.partidos - b.partidos || b.diferencia - a.diferencia
  const porTamano = new Map()
  for (const g of grupos.values()) {
    if (g.victorias < MIN_VICTORIAS_GRUPO) continue
    const tamano = g.ids.length
    const mejor = porTamano.get(tamano)
    const orden = mejor ? comparar(g, mejor) : -1
    if (orden < 0) {
      porTamano.set(tamano, { tamano, victorias: g.victorias, partidos: g.partidos, diferencia: g.diferencia, grupos: [g.ids] })
    } else if (orden === 0) mejor.grupos.push(g.ids)
  }
  return [...porTamano.values()].sort((a, b) => a.tamano - b.tamano)
}

/** Cantidad de jugadores más habitual por equipo, contando invitados. */
function tamanoHabitual(partidos) {
  const veces = new Map()
  for (const p of partidos) {
    for (const equipo of [p.equipoLocal, p.equipoVisitante]) {
      const n = equipo?.jugadores?.length ?? 0
      if (n > 0) veces.set(n, (veces.get(n) ?? 0) + 1)
    }
  }
  return [...veces].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0
}

/** Años con partidos jugados, del más reciente al más viejo. */
export function aniosConPartidos(partidos, ahora = new Date()) {
  const anios = (partidos ?? []).filter((p) => partidoYaJugado(p, ahora)).map((p) => Number(String(p.fecha ?? '').slice(0, 4)))
  return [...new Set(anios.filter(Boolean))].sort((a, b) => b - a)
}

/**
 * Resumen del año de toda la organización, calculado a partir de los partidos (no se guarda en Firestore).
 * @param {Array} partidos - Partidos normalizados (con `{ id }` en las listas de jugadores).
 * @param {number} anio
 * @returns {{
 *   anio: number, partidos: number, goles: number, tamanoEquipo: number,
 *   mvp: { cantidad: number, ids: string[] } | null,
 *   ganadores: Array<{ tamano: number, victorias: number, partidos: number, diferencia: number, grupos: string[][] }>,
 * }}
 */
export function calcularResumenOrganizacion(partidos, anio, ahora = new Date()) {
  const grupos = new Map()
  const mvps = new Map()
  const delAnio = (partidos ?? []).filter(
    (p) => Number(String(p?.fecha ?? '').slice(0, 4)) === anio && partidoYaJugado(p, ahora)
  )
  const tamanoEquipo = tamanoHabitual(delAnio)
  let goles = 0
  for (const p of delAnio) {
    const golesLocal = Number(p.equipoLocal?.goles) || 0
    const golesVisitante = Number(p.equipoVisitante?.goles) || 0
    goles += golesLocal + golesVisitante
    for (const { jugadorId, mvpSumado } of p.mvpResultado ?? []) {
      if (jugadorId) mvps.set(jugadorId, (mvps.get(jugadorId) ?? 0) + (Number(mvpSumado) || 0))
    }
    const equipos = [
      [p.equipoLocal, p.equipoLocal?.nombre || 'Rojo', golesLocal - golesVisitante],
      [p.equipoVisitante, p.equipoVisitante?.nombre || 'Azul', golesVisitante - golesLocal],
    ]
    for (const [equipo, nombre, diferencia] of equipos) {
      const ids = [...new Set((equipo?.jugadores ?? []).map((e) => e?.id).filter(Boolean))].sort()
      sumarCombinaciones(grupos, ids, tamanoEquipo, p.ganador === nombre, diferencia)
    }
  }
  const maximoMvp = Math.max(0, ...mvps.values())
  return {
    anio,
    partidos: delAnio.length,
    goles,
    tamanoEquipo,
    mvp: maximoMvp > 0
      ? { cantidad: maximoMvp, ids: [...mvps].filter(([, n]) => Math.abs(n - maximoMvp) < 1e-6).map(([id]) => id) }
      : null,
    ganadores: gruposMasGanadores(grupos),
  }
}
