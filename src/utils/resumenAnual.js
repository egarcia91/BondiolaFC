import { partidoYaJugado } from '../constants/medallas'

/**
 * Resumen por año de cada jugador, calculado a partir de los partidos (no se guarda en Firestore).
 * Los MVP pueden ser fraccionarios (los empates en la votación reparten el MVP).
 * @param {Array} partidos - Partidos normalizados (con `{ id }` en las listas de jugadores).
 * @returns {Map<string, Array<{ anio: number, partidos: number, victorias: number, empates: number, goles: number, mvp: number }>>}
 *   Por id de jugador, sus años con partidos, del más reciente al más viejo.
 */
export function calcularResumenesAnuales(partidos, ahora = new Date()) {
  const porJugador = new Map()
  for (const p of partidos ?? []) {
    const anio = Number(String(p?.fecha ?? '').slice(0, 4))
    if (!anio || !partidoYaJugado(p, ahora)) continue
    const equipos = [
      { equipo: p.equipoLocal, nombre: p.equipoLocal?.nombre || 'Rojo' },
      { equipo: p.equipoVisitante, nombre: p.equipoVisitante?.nombre || 'Azul' },
    ]
    for (const { equipo, nombre } of equipos) {
      const ids = new Set((equipo?.jugadores ?? []).map((e) => e?.id).filter(Boolean))
      for (const id of ids) {
        if (!porJugador.has(id)) porJugador.set(id, new Map())
        const anios = porJugador.get(id)
        if (!anios.has(anio)) anios.set(anio, { anio, partidos: 0, victorias: 0, empates: 0, goles: 0, mvp: 0 })
        const r = anios.get(anio)
        r.partidos += 1
        if (p.ganador === 'Empate') r.empates += 1
        else if (p.ganador === nombre) r.victorias += 1
        r.goles += (equipo.golesAnotadores ?? []).filter((g) => g === id).length
        r.mvp += (p.mvpResultado ?? [])
          .filter((m) => m.jugadorId === id)
          .reduce((acc, m) => acc + (Number(m.mvpSumado) || 0), 0)
      }
    }
  }
  return new Map([...porJugador].map(([id, anios]) => [id, [...anios.values()].sort((a, b) => b.anio - a.anio)]))
}

/**
 * Jugadores con partidos, victorias, empates, derrotas y goles calculados desde los partidos.
 * Reemplaza a los contadores guardados en Firestore, que se desajustan si se editan los equipos
 * de un partido ya concluido. Solo para mostrar: no guardar estos valores en el jugador.
 * @param {Array} jugadores
 * @param {Array} partidos - Partidos normalizados.
 */
export function conEstadisticasDePartidos(jugadores, partidos) {
  const resumenes = calcularResumenesAnuales(partidos)
  return (jugadores ?? []).map((j) => {
    const total = { partidos: 0, victorias: 0, partidosEmpatados: 0, partidosPerdidos: 0, goles: 0 }
    for (const r of resumenes.get(j.id) ?? []) {
      total.partidos += r.partidos
      total.victorias += r.victorias
      total.partidosEmpatados += r.empates
      total.partidosPerdidos += r.partidos - r.victorias - r.empates
      total.goles += r.goles
    }
    return { ...j, ...total }
  })
}

/** Cantidad de jugadores que jugaron al menos un partido. */
export function contarJugadoresActivos(jugadores, partidos) {
  const resumenes = calcularResumenesAnuales(partidos)
  return (jugadores ?? []).filter((j) => resumenes.has(j.id)).length
}
