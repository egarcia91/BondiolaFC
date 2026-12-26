import { useState, useEffect } from 'react'
import { placaABlob } from '../utils/placaPartido'
import './PlacaModal.css'

/**
 * Vista previa de una placa, con botones para descargarla o compartirla.
 * @param {{
 *   titulo: string,
 *   alt: string,
 *   nombreArchivo: string,
 *   generar: () => Promise<HTMLCanvasElement>,
 *   onClose: () => void,
 *   children?: React.ReactNode,
 * }} props - `generar` tiene que ser estable (useCallback): cuando cambia, la placa se vuelve a dibujar.
 */
function PlacaModal({ titulo, alt, nombreArchivo, generar, onClose, children }) {
  const [blob, setBlob] = useState(null)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    let urlCreada = ''
    setBlob(null)
    setUrl('')
    setError('')
    generar()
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
  }, [generar])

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
          <h3 id="placa-modal-titulo">{titulo}</h3>
          <button type="button" className="placa-modal-cerrar" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>
        {children}
        <div className="placa-modal-preview">
          {url ? (
            <img src={url} alt={alt} />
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
          <a className="placa-modal-btn" href={url || undefined} download={nombreArchivo} aria-disabled={!url}>
            Descargar
          </a>
        </div>
      </div>
    </div>
  )
}

export default PlacaModal
