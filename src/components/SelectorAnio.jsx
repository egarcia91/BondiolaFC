/**
 * Selector de año de las placas; no aparece si hay un solo año.
 * @param {{ anios: number[], anio: number, onChange: (anio: number) => void }} props
 */
function SelectorAnio({ anios, anio, onChange }) {
  if (anios.length < 2) return null
  return (
    <label className="placa-modal-anio">
      Año
      <select value={anio} onChange={(e) => onChange(Number(e.target.value))}>
        {anios.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
    </label>
  )
}

export default SelectorAnio
