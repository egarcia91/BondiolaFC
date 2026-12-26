import { useState, useEffect } from 'react'
import { dibujarPlacaPartido, placaABlob } from '../utils/placaPartido'
import { deporteEsFutbol } from '../utils/deporte'
import './PlacaPartidoModal.css'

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
  const [blob, setBlob] = useState(null)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')

  const nombreArchivo = `placa-${partido.fecha || partido.id}.png`

  useEffect(() => {
    let cancelado = false
    let urlCreada = ''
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

    dibujarPlacaPartido({
      fecha: formatFechaPlaca(partido.fecha),
      lugar: partido.lugar || '',
      deporte: deporteEsFutbol(org?.deporte) ? 'Fútbol' : org.deporte,
      ganador,
      local,
      visitante,
    })
      .then(placaABlob)
      .then((b) => {
        if (cancelado) return
        urlCreada = URL.createObjectURL(b)
        setBlob(b)
        setUrl(urlCreada)
      })
      .catch((err) => {
        if (!cancelado) setError(err.message || 'No se pudo generar la placa')
      })
    return () => {
      cancelado = true
      if (urlCreada) URL.revokeObjectURL(urlCreada)
    }
  }, [partido, org, jugadoresById])

  const archivo = blob ? new File([blob], nombreArchivo, { type: 'image/png' }) : null
  const puedeCompartir = Boolean(archivo && navigator.canShare?.({ files: [archivo] }))

  const handleCompartir = async () => {
    try {
      await navigator.share({ files: [archivo] })
    } catch (err) {
      if (err?.name !== 'AbortError') setError('No se pudo compartir. Probá descargarla.')
    }
  }

  return (
    <div className="placa-modal-overlay" onClick={onClose}>
      <div
        className="placa-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="placa-modal-titulo"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="placa-modal-header">
          <h3 id="placa-modal-titulo">Placa del partido</h3>
          <button type="button" className="placa-modal-cerrar" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>
        <div className="placa-modal-preview">
          {url ? (
            <img src={url} alt="Placa con el resultado del partido" />
          ) : (
            <p className="placa-modal-cargando">{error || 'Generando placa…'}</p>
          )}
        </div>
        {url && error && <p className="placa-modal-error" role="alert">{error}</p>}
        <div className="placa-modal-acciones">
          {puedeCompartir && (
            <button type="button" className="placa-modal-btn" onClick={handleCompartir}>
              Compartir
            </button>
          )}
          <a
            className={`placa-modal-btn ${puedeCompartir ? '' : 'placa-modal-btn--principal'}`}
            href={url || undefined}
            download={nombreArchivo}
            aria-disabled={!url}
          >
            Descargar
          </a>
        </div>
      </div>
    </div>
  )
}

export default PlacaPartidoModal
