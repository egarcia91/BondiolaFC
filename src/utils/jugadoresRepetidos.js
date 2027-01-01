/**
 * Mensaje de error si algún jugador registrado está más de una vez en el partido
 * (en los dos equipos o repetido en el mismo). Los invitados no se controlan.
 * @param {Array<{ id?: string }>} rojo
 * @param {Array<{ id?: string }>} azul
 * @param {Array} jugadores
 * @returns {string} Vacío si no hay repetidos.
 */
export function errorJugadoresRepetidos(rojo, azul, jugadores) {
  const ids = [...rojo, ...azul].map((e) => e?.id).filter(Boolean)
  const repetidos = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]
  if (repetidos.length === 0) return ''
  const nombres = repetidos.map((id) => {
    const j = (jugadores ?? []).find((x) => x.id === id)
    return j?.apodo || j?.nombre || 'Un jugador'
  })
  return `${nombres.join(', ')} ${nombres.length > 1 ? 'están repetidos' : 'está repetido'} en el partido. Dejá a cada jugador una sola vez.`
}
