import { useState, useCallback, useMemo } from 'react'
import { dibujarPlacaResumenOrganizacion } from '../utils/placaResumenOrganizacion'
import { calcularResumenOrganizacion } from '../utils/resumenOrganizacion'
import { deporteEsFutbol } from '../utils/deporte'
import PlacaModal from './PlacaModal'
import SelectorAnio from './SelectorAnio'

/**
 * Placa con el resumen del año de toda la organización.
 * @param {{
 *   org: Object | null,
 *   partidos: Array,
 *   jugadores: Array,
 *   anios: number[],
 *   onClose: () => void,
 * }} props - `partidos` normalizados; `anios` del más reciente al más viejo (ver `aniosConPartidos`).
 */
function PlacaResumenOrganizacionModal({ org, partidos, jugadores, anios, onClose }) {
  const [anio, setAnio] = useState(anios[0])
  const resumen = useMemo(() => calcularResumenOrganizacion(partidos, anio), [partidos, anio])

  const generar = useCallback(() => {
    const jugadoresById = new Map(jugadores.map((j) => [j.id, j]))
    const nombreDe = (id) => {
      const j = jugadoresById.get(id)
      return j?.apodo || j?.nombre || 'Ex jugador'
    }
    return dibujarPlacaResumenOrganizacion({
      organizacion: org?.nombre || '',
      deporte: deporteEsFutbol(org?.deporte) ? 'Fútbol' : org.deporte,
      colorPrincipal: org?.equipoVisitanteColor?.hex ?? '#1565c0',
      colorAcento: org?.equipoLocalColor?.hex ?? '#c62828',
      resumen,
      nombreDe,
    })
  }, [org, jugadores, resumen])

  const nombreOrg = (org?.nombre || 'organizacion').trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/-$/, '')

  return (
    <PlacaModal
      titulo={`El año ${anio}`}
      alt={`Resumen ${anio} de ${org?.nombre || 'la organización'}`}
      nombreArchivo={`resumen-${anio}-${nombreOrg}.png`}
      generar={generar}
      onClose={onClose}
    >
      <SelectorAnio anios={anios} anio={anio} onChange={setAnio} />
    </PlacaModal>
  )
}

export default PlacaResumenOrganizacionModal
