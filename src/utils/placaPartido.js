/**
 * Placa para compartir el resultado de un partido (1080×1920, formato historia).
 * Se dibuja en un canvas siguiendo la plantilla: marco con los colores de los equipos,
 * fecha y lugar, tarjeta de cada equipo (la del ganador resaltada) y la lista de jugadores
 * con sus goles. El MVP lleva una pelota al lado del nombre.
 */

export const PLACA_ANCHO = 1080
export const PLACA_ALTO = 1920

export const FUENTE_TITULO = '"Archivo Black", "Arial Black", sans-serif'
export const FUENTE_LISTA = '"Roboto Condensed", "Arial Narrow", sans-serif'

const PANEL = { x: 96, y: 34, ancho: 938, alto: 1816 }
const TARJETA = { y: 564, ancho: 403, alto: 564, radio: 18 }
const TARJETA_X = [132, 589]
const LISTA_TEXTO_X = [220, 678]
export const COLOR_TEXTO = '#263238'
const COLOR_GRIS = '#e4e4e4'

/** Carga las fuentes de la plantilla; si fallan (sin conexión) se usan las de respaldo. */
async function cargarFuentes() {
  if (!document.fonts?.load) return
  try {
    await Promise.all([
      document.fonts.load(`80px ${FUENTE_TITULO}`, 'ÁÉÍÓÚáéíóúÑñ0123456789'),
      document.fonts.load(`48px ${FUENTE_LISTA}`, 'ÁÉÍÓÚáéíóúÑñ0123456789'),
    ])
  } catch {
    // fuentes de respaldo
  }
}

export function trazarRectRedondeado(ctx, x, y, ancho, alto, radio) {
  ctx.beginPath()
  ctx.moveTo(x + radio, y)
  ctx.arcTo(x + ancho, y, x + ancho, y + alto, radio)
  ctx.arcTo(x + ancho, y + alto, x, y + alto, radio)
  ctx.arcTo(x, y + alto, x, y, radio)
  ctx.arcTo(x, y, x + ancho, y, radio)
  ctx.closePath()
}

function poligono(ctx, puntos, color) {
  ctx.beginPath()
  puntos.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

/** Achica la fuente hasta que el texto entre en `anchoMax` (o llegue al mínimo y lo corta con «…»). */
export function textoAjustado(ctx, texto, { fuente, tamano, minimo, anchoMax }) {
  let t = tamano
  ctx.font = `${t}px ${fuente}`
  while (t > minimo && ctx.measureText(texto).width > anchoMax) {
    t -= 2
    ctx.font = `${t}px ${fuente}`
  }
  if (ctx.measureText(texto).width <= anchoMax) return texto
  let corto = texto
  while (corto.length > 1 && ctx.measureText(`${corto}…`).width > anchoMax) corto = corto.slice(0, -1)
  return `${corto.trimEnd()}…`
}

/** Parte el texto en hasta dos renglones que entren en `anchoMax`, achicando la fuente si hace falta. */
function renglonesAjustados(ctx, texto, { fuente, tamano, minimo, anchoMax }) {
  const palabras = String(texto).split(/\s+/).filter(Boolean)
  for (let t = tamano; t >= minimo; t -= 2) {
    ctx.font = `${t}px ${fuente}`
    const renglones = []
    let actual = ''
    for (const p of palabras) {
      const prueba = actual ? `${actual} ${p}` : p
      if (!actual || ctx.measureText(prueba).width <= anchoMax) actual = prueba
      else {
        renglones.push(actual)
        actual = p
      }
    }
    if (actual) renglones.push(actual)
    if (renglones.length <= 2 && renglones.every((r) => ctx.measureText(r).width <= anchoMax)) {
      return { renglones, tamano: t }
    }
  }
  ctx.font = `${minimo}px ${fuente}`
  return { renglones: [textoAjustado(ctx, texto, { fuente, tamano: minimo, minimo, anchoMax })], tamano: minimo }
}

function dibujarMarco(ctx, colorPrincipal, colorAcento, textoDeporte) {
  ctx.fillStyle = colorPrincipal
  ctx.fillRect(0, 0, PLACA_ANCHO, PLACA_ALTO)
  poligono(ctx, [[0, 0], [290, 0], [0, 290]], colorAcento)
  poligono(ctx, [[1034, 1030], [1080, 970], [1080, 1920], [130, 1920], [200, 1850]], colorAcento)

  ctx.fillStyle = '#f4f4f4'
  ctx.fillRect(PANEL.x, PANEL.y, PANEL.ancho, PANEL.alto)

  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
  ctx.shadowBlur = 24
  ctx.shadowOffsetX = -6
  ctx.shadowOffsetY = -6
  poligono(ctx, [[1080, 1584], [816, 1920], [1080, 1920]], colorPrincipal)
  ctx.restore()

  // Banda vertical con el deporte repetido, leyéndose de abajo hacia arriba.
  ctx.save()
  ctx.translate(70, PLACA_ALTO + 40)
  ctx.rotate(-Math.PI / 2)
  ctx.font = `52px ${FUENTE_TITULO}`
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'alphabetic'
  const tramo = `${textoDeporte} - `
  const anchoTramo = ctx.measureText(tramo).width
  for (let x = 0; x < PLACA_ALTO + 80; x += anchoTramo) ctx.fillText(tramo, x, 0)
  ctx.restore()
}

/** Canvas nuevo con las fuentes cargadas y el marco común a todas las placas ya dibujado. */
export async function crearPlaca(colorPrincipal, colorAcento, deporte) {
  await cargarFuentes()
  const canvas = document.createElement('canvas')
  canvas.width = PLACA_ANCHO
  canvas.height = PLACA_ALTO
  const ctx = canvas.getContext('2d')
  dibujarMarco(ctx, colorPrincipal, colorAcento, deporte.toUpperCase())
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  return { canvas, ctx }
}

function dibujarTarjeta(ctx, x, { goles, nombre, color, destacada }) {
  const { y, ancho, alto, radio } = TARJETA
  ctx.save()
  if (destacada) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 10
  }
  trazarRectRedondeado(ctx, x, y, ancho, alto, radio)
  ctx.fillStyle = color ?? COLOR_GRIS
  ctx.fill()
  ctx.restore()
  if (destacada) {
    trazarRectRedondeado(ctx, x, y, ancho, alto, radio)
    ctx.lineWidth = 4
    ctx.strokeStyle = '#111111'
    ctx.stroke()
  }

  const centro = x + ancho / 2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = color ? '#e8e8e8' : '#4a4a4a'
  ctx.font = `${String(goles).length > 2 ? 140 : 180}px ${FUENTE_TITULO}`
  ctx.fillText(String(goles), centro, y + 236)

  ctx.fillStyle = color ? '#ffffff' : '#555555'
  const { renglones, tamano } = renglonesAjustados(ctx, nombre, {
    fuente: FUENTE_TITULO,
    tamano: 62,
    minimo: 34,
    anchoMax: ancho - 50,
  })
  const altoRenglon = tamano * 1.25
  const yInicio = y + 400 - ((renglones.length - 1) * altoRenglon) / 2
  renglones.forEach((r, i) => ctx.fillText(r, centro, yInicio + i * altoRenglon))
}

function dibujarLista(ctx, xTexto, jugadores, { tamano, altoRenglon, yInicio }) {
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#111111'
  jugadores.forEach(({ nombre, goles, mvp }, i) => {
    const y = yInicio + i * altoRenglon
    ctx.beginPath()
    ctx.arc(xTexto - 32, y - tamano * 0.32, tamano * 0.13, 0, Math.PI * 2)
    ctx.fill()
    const sufijo = ` | ${goles}`
    const anchoMax = 360 - (mvp ? tamano * 1.1 : 0)
    ctx.font = `${tamano}px ${FUENTE_LISTA}`
    const nombreCorto = textoAjustado(ctx, nombre, {
      fuente: FUENTE_LISTA,
      tamano,
      minimo: tamano,
      anchoMax: anchoMax - ctx.measureText(sufijo).width,
    })
    const linea = `${nombreCorto}${sufijo}`
    ctx.fillText(linea, xTexto, y)
    if (mvp) {
      const xPelota = xTexto + ctx.measureText(linea).width + 14
      ctx.font = `${Math.round(tamano * 0.8)}px sans-serif`
      ctx.fillText('⚽', xPelota, y - 2)
    }
  })
}

/**
 * @param {{
 *   fecha: string,
 *   lugar: string,
 *   deporte: string,
 *   ganador: 'local' | 'visitante' | 'empate',
 *   local: { nombre: string, color: string, goles: number, jugadores: Array<{ nombre: string, goles: number, mvp: boolean }> },
 *   visitante: { nombre: string, color: string, goles: number, jugadores: Array<{ nombre: string, goles: number, mvp: boolean }> },
 * }} datos
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function dibujarPlacaPartido(datos) {
  const { canvas, ctx } = await crearPlaca(datos.visitante.color, datos.local.color, datos.deporte)

  ctx.fillStyle = COLOR_TEXTO
  const opcionesTitulo = { fuente: FUENTE_TITULO, tamano: 58, minimo: 34, anchoMax: 860 }
  ctx.fillText(textoAjustado(ctx, datos.fecha, opcionesTitulo), 134, 348)
  if (datos.lugar) ctx.fillText(textoAjustado(ctx, datos.lugar, opcionesTitulo), 134, 450)

  const equipos = [datos.local, datos.visitante]
  equipos.forEach((equipo, i) => {
    const lado = i === 0 ? 'local' : 'visitante'
    const destacada = datos.ganador === lado
    dibujarTarjeta(ctx, TARJETA_X[i], {
      goles: equipo.goles,
      nombre: equipo.nombre,
      color: destacada || datos.ganador === 'empate' ? equipo.color : null,
      destacada,
    })
  })

  const maxJugadores = Math.max(1, ...equipos.map((e) => e.jugadores.length))
  const espacioLista = 1800 - 1230
  const altoRenglon = Math.min(61, espacioLista / maxJugadores)
  const tamano = Math.min(48, Math.round(altoRenglon * 0.8))
  equipos.forEach((equipo, i) => {
    dibujarLista(ctx, LISTA_TEXTO_X[i], equipo.jugadores, { tamano, altoRenglon, yInicio: 1230 })
  })

  return canvas
}

/** @param {HTMLCanvasElement} canvas */
export function placaABlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo generar la imagen'))), 'image/png')
  })
}
