import { useState, useCallback } from 'react'
import { dibujarPlacaResumenAnual } from '../utils/placaResumenAnual'
import { deporteEsFutbol } from '../utils/deporte'
import PlacaModal from './PlacaModal'

/**
 * Placa con el resumen del año de un jugador en la organización.
 * @param {{
 *   jugador: Object,
 *   resumenes: Array<{ anio: number }>,
 *   org: Object | null,
 *   onClose: () => void,
 * }} props - `resumenes`: años del jugador, del más reciente al más viejo (ver `calcularResumenesAnuales`).
 */
function PlacaResumenAnualModal({ jugador, resumenes, org, onClose }) {
  const [anio, setAnio] = useState(resumenes[0].anio)
  const resumen = resumenes.find((r) => r.anio === anio) ?? resumenes[0]
  const nombre = jugador.apodo || jugador.nombre

  const generar = useCallback(() => {
    const rojo = org?.equipoLocalColor?.hex ?? '#c62828'
    const azul = org?.equipoVisitanteColor?.hex ?? '#1565c0'
    const favoritoRojo = jugador.equipoFavorito === 'rojo'
    return dibujarPlacaResumenAnual({
      nombre,
      organizacion: org?.nombre || '',
      deporte: deporteEsFutbol(org?.deporte) ? 'Fútbol' : org.deporte,
      colorPrincipal: favoritoRojo ? rojo : azul,
      colorAcento: favoritoRojo ? azul : rojo,
      resumen,
    })
  }, [nombre, jugador.equipoFavorito, org, resumen])

  const nombreArchivo = `resumen-${resumen.anio}-${nombre.trim().replace(/[^\p{L}\p{N}]+/gu, '-')}.png`

  return (
    <PlacaModal
      titulo={`Resumen ${resumen.anio}`}
      alt={`Resumen ${resumen.anio} de ${nombre}`}
      nombreArchivo={nombreArchivo}
      generar={generar}
      onClose={onClose}
    >
      {resumenes.length > 1 && (
        <label className="placa-modal-anio">
          Año
          <select value={resumen.anio} onChange={(e) => setAnio(Number(e.target.value))}>
            {resumenes.map((r) => (
              <option key={r.anio} value={r.anio}>
                {r.anio}
              </option>
            ))}
          </select>
        </label>
      )}
    </PlacaModal>
  )
}

export default PlacaResumenAnualModal
