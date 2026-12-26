import { useCallback } from 'react'
import { dibujarPlacaPartido } from '../utils/placaPartido'
import { deporteEsFutbol } from '../utils/deporte'
import PlacaModal from './PlacaModal'

function formatFechaPlaca(fecha) {
  const [y, m, d] = String(fecha ?? '').split('-').map(Number)
  if (!y || !m || !d) return fecha || ''
  const texto = new Date(y, m - 1, d).toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/**
 * Vista previa de la placa del partido, con botones para descargarla o compartirla.
 * @param {{
 *   partido: Object,
 *   org: Object | null,
 *   jugadoresById: Map<string, Object>,
 *   onClose: () => void,
 * }} props
 */
function PlacaPartidoModal({ partido, org, jugadoresById, onClose }) {
  const generar = useCallback(() => {
    const mvpIds = new Set((partido.mvpResultado ?? []).map((r) => r.jugadorId))
    const armarEquipo = (equipoKey, color) => {
      const equipo = partido[equipoKey] ?? {}
      const anotadores = equipo.golesAnotadores ?? []
      return {
        nombre: color.nombreVisible,
        color: color.hex,
        goles: equipo.goles ?? 0,
        jugadores: (equipo.jugadores ?? []).map((entrada) => {
          const j = entrada?.id ? jugadoresById.get(entrada.id) : null
          const goles = entrada?.id
            ? anotadores.filter((id) => id === entrada.id).length
            : anotadores.filter((val) => val === `guest:${entrada?.nombre}`).length
          return {
            nombre: (j && (j.apodo || j.nombre)) || entrada?.nombre || 'Invitado',
            goles,
            mvp: Boolean(entrada?.id && mvpIds.has(entrada.id)),
          }
        }),
      }
    }
    const local = armarEquipo('equipoLocal', org?.equipoLocalColor ?? { nombreVisible: 'Rojo', hex: '#c62828' })
    const visitante = armarEquipo('equipoVisitante', org?.equipoVisitanteColor ?? { nombreVisible: 'Azul', hex: '#1565c0' })
    const ganador = local.goles > visitante.goles ? 'local' : visitante.goles > local.goles ? 'visitante' : 'empate'

    return dibujarPlacaPartido({
      fecha: formatFechaPlaca(partido.fecha),
      lugar: partido.lugar || '',
      deporte: deporteEsFutbol(org?.deporte) ? 'Fútbol' : org.deporte,
      ganador,
      local,
      visitante,
    })
  }, [partido, org, jugadoresById])

  return (
    <PlacaModal
      titulo="Placa del partido"
      alt="Placa con el resultado del partido"
      nombreArchivo={`placa-${partido.fecha || partido.id}.png`}
      generar={generar}
      onClose={onClose}
    />
  )
}

export default PlacaPartidoModal
