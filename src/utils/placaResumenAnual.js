import { crearPlaca, trazarRectRedondeado, textoAjustado, FUENTE_TITULO, FUENTE_LISTA, COLOR_TEXTO } from './placaPartido'

const RECUADRO = { ancho: 410, alto: 440, radio: 18 }
const RECUADRO_POSICIONES = [
  [132, 580],
  [584, 580],
  [132, 1062],
  [584, 1062],
]

function plural(n, singular, pluralTexto) {
  return n === 1 ? singular : pluralTexto
}

/**
 * Placa con el resumen del año de un jugador: partidos, victorias, goles y MVP.
 * Si no tuvo MVP, el cuarto recuadro muestra los empates.
 * @param {{
 *   nombre: string,
 *   organizacion: string,
 *   deporte: string,
 *   colorPrincipal: string,
 *   colorAcento: string,
 *   resumen: { anio: number, partidos: number, victorias: number, empates: number, goles: number, mvp: number },
 * }} datos
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function dibujarPlacaResumenAnual({ nombre, organizacion, deporte, colorPrincipal, colorAcento, resumen }) {
  const { canvas, ctx } = await crearPlaca(colorPrincipal, colorAcento, deporte)
  const { anio, partidos, victorias, empates, goles, mvp } = resumen

  const renglon = (texto, y, color, opciones) => {
    ctx.fillStyle = color
    ctx.fillText(textoAjustado(ctx, texto, { fuente: FUENTE_TITULO, anchoMax: 860, ...opciones }), 134, y)
  }
  renglon(`Mi año ${anio}`, 250, COLOR_TEXTO, { tamano: 58, minimo: 58 })
  renglon(nombre, 400, colorPrincipal, { tamano: 150, minimo: 70 })
  renglon(organizacion, 480, COLOR_TEXTO, { tamano: 46, minimo: 34 })

  const cuarto = mvp > 0 ? [mvp, 'MVP'] : [empates, plural(empates, 'Empate', 'Empates')]
  const recuadros = [
    [partidos, plural(partidos, 'Partido', 'Partidos')],
    [victorias, plural(victorias, 'Victoria', 'Victorias')],
    [goles, plural(goles, 'Gol', 'Goles')],
    cuarto,
  ]
  recuadros.forEach(([valor, etiqueta], i) => {
    const [x, y] = RECUADRO_POSICIONES[i]
    const { ancho, alto, radio } = RECUADRO
    trazarRectRedondeado(ctx, x, y, ancho, alto, radio)
    ctx.fillStyle = i === 0 || i === 3 ? colorPrincipal : colorAcento
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    const texto = valor.toLocaleString('es-AR', { maximumFractionDigits: 2 })
    ctx.fillText(textoAjustado(ctx, texto, { fuente: FUENTE_TITULO, tamano: 180, minimo: 80, anchoMax: ancho - 60 }), x + ancho / 2, y + 250)
    ctx.font = `50px ${FUENTE_TITULO}`
    ctx.fillText(etiqueta, x + ancho / 2, y + 360)
  })

  if (victorias > 0) {
    ctx.textAlign = 'left'
    renglon(`Gané el ${Math.round((victorias / partidos) * 100)}% de mis partidos`, 1620, COLOR_TEXTO, {
      fuente: FUENTE_LISTA,
      tamano: 54,
      minimo: 54,
    })
  }
  return canvas
}
