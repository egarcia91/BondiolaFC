import { crearPlaca, trazarRectRedondeado, textoAjustado, FUENTE_TITULO, FUENTE_LISTA, COLOR_TEXTO } from './placaPartido'

const X = 132
const ANCHO = 862
const DORADO = '#D2A42B'
const DORADO_OSCURO = '#3d2c04'
const NOMBRE_GRUPO = { 2: 'Pareja', 3: 'Trío', 4: 'Cuarteto', 5: 'Quinteto', 6: 'Sexteto', 7: 'Septeto', 8: 'Octeto' }

/** Lista de nombres en castellano: «A, B y C». */
function enumerar(nombres) {
  if (nombres.length < 2) return nombres.join('')
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`
}

function formatoNumero(n) {
  return n.toLocaleString('es-AR', { maximumFractionDigits: 2 })
}

/** Renglones de «Los más ganadores»: uno por tamaño de grupo y, al final, el equipo completo. */
function armarRenglones({ ganadores, tamanoEquipo }, nombreDe) {
  if (ganadores.length === 0) return []
  const renglones = ganadores.map(({ tamano, victorias, partidos, grupos }) => ({
    titulo:
      (tamano === tamanoEquipo && tamano > 2 ? 'Equipo completo' : NOMBRE_GRUPO[tamano] ?? `Grupo de ${tamano}`) +
      (grupos.length > 1 ? ` (${grupos.length} empatados)` : ''),
    dato: victorias === partidos ? `${victorias} de ${partidos}, invictos` : `${victorias} victorias en ${partidos}`,
    texto: enumerar(grupos[0].map(nombreDe).sort((a, b) => a.localeCompare(b, 'es'))),
  }))
  if (tamanoEquipo > 2 && ganadores[ganadores.length - 1].tamano < tamanoEquipo) {
    renglones.push({ titulo: 'Equipo completo', dato: '', texto: `Nadie ganó dos veces con los mismos ${tamanoEquipo}` })
  }
  return renglones
}

/**
 * Placa con el resumen del año de la organización: partidos, goles, MVP del año y los grupos más ganadores.
 * @param {{
 *   organizacion: string,
 *   deporte: string,
 *   colorPrincipal: string,
 *   colorAcento: string,
 *   resumen: ReturnType<typeof import('./resumenOrganizacion').calcularResumenOrganizacion>,
 *   nombreDe: (id: string) => string,
 * }} datos
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function dibujarPlacaResumenOrganizacion({ organizacion, deporte, colorPrincipal, colorAcento, resumen, nombreDe }) {
  const { canvas, ctx } = await crearPlaca(colorPrincipal, colorAcento, deporte)
  const texto = (contenido, x, y, color, { alineado = 'left', fuente = FUENTE_TITULO, tamano, minimo = tamano, anchoMax = ANCHO }) => {
    ctx.textAlign = alineado
    ctx.fillStyle = color
    ctx.fillText(textoAjustado(ctx, contenido, { fuente, tamano, minimo, anchoMax }), x, y)
  }

  texto(`El año ${resumen.anio}`, X, 140, COLOR_TEXTO, { tamano: 54 })
  texto(organizacion, X, 245, colorPrincipal, { tamano: 96, minimo: 44 })

  const anchoRecuadro = (ANCHO - 32) / 2
  const totales = [
    [resumen.partidos, resumen.partidos === 1 ? 'Partido' : 'Partidos', colorPrincipal],
    [resumen.goles, resumen.goles === 1 ? 'Gol' : 'Goles', colorAcento],
  ]
  totales.forEach(([valor, etiqueta, color], i) => {
    const x = X + i * (anchoRecuadro + 32)
    trazarRectRedondeado(ctx, x, 290, anchoRecuadro, 230, 18)
    ctx.fillStyle = color
    ctx.fill()
    const centro = x + anchoRecuadro / 2
    texto(formatoNumero(valor), centro, 420, '#ffffff', { alineado: 'center', tamano: 120, minimo: 60, anchoMax: anchoRecuadro - 50 })
    texto(etiqueta, centro, 488, '#ffffff', { alineado: 'center', tamano: 42 })
  })

  trazarRectRedondeado(ctx, X, 552, ANCHO, 230, 18)
  ctx.fillStyle = DORADO
  ctx.fill()
  const centroMvp = X + ANCHO / 2
  const { mvp } = resumen
  texto('MVP del año', centroMvp, 612, DORADO_OSCURO, { alineado: 'center', tamano: 40 })
  texto(mvp ? enumerar(mvp.ids.map(nombreDe)) : 'A definir', centroMvp, 706, DORADO_OSCURO, {
    alineado: 'center',
    tamano: 96,
    minimo: 34,
    anchoMax: ANCHO - 60,
  })
  if (mvp) {
    const veces = `${formatoNumero(mvp.cantidad)} ${mvp.cantidad === 1 ? 'vez' : 'veces'} MVP`
    texto(mvp.ids.length > 1 ? `${formatoNumero(mvp.cantidad)} MVP cada uno` : veces, centroMvp, 758, DORADO_OSCURO, {
      alineado: 'center',
      fuente: FUENTE_LISTA,
      tamano: 40,
    })
  }

  texto('Los más ganadores', X, 860, COLOR_TEXTO, { tamano: 54 })
  const renglones = armarRenglones(resumen, nombreDe)
  if (renglones.length === 0) {
    texto('Todavía nadie ganó dos veces con los mismos', X, 940, COLOR_TEXTO, { fuente: FUENTE_LISTA, tamano: 44 })
    texto('compañeros de equipo.', X, 996, COLOR_TEXTO, { fuente: FUENTE_LISTA, tamano: 44 })
  }
  const alto = Math.min(148, 740 / Math.max(1, renglones.length))
  renglones.forEach(({ titulo, dato, texto: nombres }, i) => {
    const y = 890 + i * alto
    const color = i % 2 === 0 ? colorPrincipal : colorAcento
    ctx.fillStyle = color
    ctx.fillRect(X, y + alto * 0.14, 8, alto * 0.74)
    const tamanoTitulo = Math.round(alto * 0.26)
    texto(titulo, X + 30, y + alto * 0.4, color, { tamano: tamanoTitulo, minimo: 20, anchoMax: 500 })
    if (dato) {
      texto(dato, X + ANCHO, y + alto * 0.4, COLOR_TEXTO, { alineado: 'right', fuente: FUENTE_LISTA, tamano: tamanoTitulo, anchoMax: 320 })
    }
    texto(nombres, X + 30, y + alto * 0.8, COLOR_TEXTO, {
      fuente: FUENTE_LISTA,
      tamano: Math.round(alto * 0.34),
      minimo: 24,
      anchoMax: ANCHO - 30,
    })
  })
  return canvas
}
