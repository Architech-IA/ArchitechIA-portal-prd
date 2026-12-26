// Importar un archivo al editor de documentos. Todo ocurre en el navegador: nada se guarda hasta que la persona pulsa Guardar.
// Word conserva títulos, listas y tablas; PDF y PowerPoint traen el texto ordenado (el diseño y las imágenes no).

export const FORMATOS_IMPORTAR = '.docx,.pdf,.pptx,.md,.txt,.html,.htm'
const MAX_ARCHIVO = 15 * 1024 * 1024
const MAX_TEXTO = 200_000 // el mismo tope del documento en el servidor

export interface Importado { html: string; avisos: string[] }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const VINETA = /^\s*[•◦▪▫●○■□‣⁃∙·➢➤►✓✔✗✘–—*-]\s+/
const SOLO_VINETA = /^\s*[•◦▪▫●○■□‣⁃∙·➢➤►✓✔✗✘]\s*$/
// «✓» y «—» no son adorno: en un cuadro de planes dicen qué está incluido y qué no. La viñeta se quita; esas marcas se dejan.
const sinVineta = (t: string) => t.replace(/^\s*[•◦▪▫●○■□‣⁃∙·➢➤►*-]\s+/, '').trim()
const TIENE_TEXTO = /[\p{L}\p{N}]/u
const INDICE = /\.{5,}\s*\d+\s*$/ // línea de una tabla de contenido

// ── PDF ──────────────────────────────────────────────────────────────────────────────────────
export interface Trozo { x: number; y: number; w: number; tam: number; t: string }
interface Celda { x: number; fin: number; t: string }
interface Linea { pag: number; y: number; tam: number; x: number; fin: number; celdas: Celda[]; t: string }

function lineasDePagina(trozos: Trozo[], pag: number): Linea[] {
  const utiles = trozos.filter(k => k.t.trim() && k.tam > 0).sort((a, b) => b.y - a.y || a.x - b.x)
  const grupos: Trozo[][] = []
  for (const k of utiles) {
    const g = grupos[grupos.length - 1]
    if (g && Math.abs(g[0].y - k.y) <= Math.max(g[0].tam, k.tam) * 0.4) g.push(k); else grupos.push([k])
  }
  return grupos.map(g => {
    g.sort((a, b) => a.x - b.x)
    // El tamaño de la línea es el de la mayoría de sus letras (una viñeta grande no la vuelve título)
    const pesos = new Map<number, number>()
    for (const k of g) pesos.set(k.tam, (pesos.get(k.tam) ?? 0) + k.t.trim().length)
    const tam = [...pesos].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]
    const celdas: Celda[] = []
    for (const k of g) {
      const c = celdas[celdas.length - 1]
      const hueco = c ? k.x - c.fin : 0
      if (!c || (hueco > tam * 1.5 && !SOLO_VINETA.test(c.t))) celdas.push({ x: k.x, fin: k.x + k.w, t: k.t })
      else { c.t += (hueco > tam * 0.15 && !/\s$/.test(c.t) && !/^\s/.test(k.t) ? ' ' : '') + k.t; c.fin = Math.max(c.fin, k.x + k.w) }
    }
    for (const c of celdas) c.t = c.t.replace(/\s+/g, ' ').trim()
    return { pag, y: g[0].y, tam, x: celdas[0].x, fin: celdas[celdas.length - 1].fin, celdas, t: celdas.map(c => c.t).join(' ') }
  })
}

/** Encabezados y pies: la misma línea (sin contar los números) a la misma altura en la mayoría de las páginas. */
function sinRepetidas(paginas: Linea[][]): Linea[] {
  if (paginas.length < 3) return paginas.flat()
  const clave = (l: Linea) => `${Math.round(l.y / 4)}|${l.t.replace(/\d+/g, '#')}`
  const veces = new Map<string, number>()
  for (const p of paginas) for (const k of new Set(p.map(clave))) veces.set(k, (veces.get(k) ?? 0) + 1)
  return paginas.flat().filter(l => (veces.get(clave(l)) ?? 0) < Math.max(3, paginas.length * 0.5))
}

function tablaDesde(ls: Linea[], i: number): { html: string; hasta: number } | null {
  const cab = ls[i]
  if (cab.celdas.length < 2) return null
  const cols = cab.celdas.map(c => c.x)
  const col = (c: Celda) => { let k = 0; for (let n = 0; n < cols.length; n++) if (c.x >= cols[n] - 6) k = n; return k }
  const filas: string[][] = []
  let j = i, varias = 0
  while (j < ls.length) {
    const l = ls[j], previa = ls[j - 1]
    const salto = j > i && l.pag === previa.pag ? previa.y - l.y : 0
    if (j > i && (l.pag !== previa.pag || salto > l.tam * 3.2 || l.x < cols[0] - 8 || l.celdas.length > cols.length || l.tam > cab.tam * 1.25)) break
    const partes = cols.map(() => '')
    for (const c of l.celdas) { const k = col(c); partes[k] = `${partes[k]} ${c.t}`.trim() }
    if (l.celdas.length === 1 && partes[0] && l.fin > (cols[1] ?? Infinity) + 6) break // ya es un párrafo de ancho completo
    if (l.celdas.length > 1) varias++
    const ult = filas[filas.length - 1]
    // Una línea pegada a la anterior sin todas sus columnas es la continuación de esa fila
    if (ult && salto <= l.tam * 1.55 && partes.some(p => !p)) partes.forEach((p, k) => { if (p) ult[k] = `${ult[k]} ${p}`.trim() })
    else filas.push(partes)
    j++
  }
  if (varias < 2 || filas.length < 2) return null
  const [h, ...r] = filas
  return { hasta: j, html: `<table><thead><tr>${h.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.map(f => `<tr>${f.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` }
}

export function htmlDePaginas(paginas: Trozo[][]): string {
  const ls = sinRepetidas(paginas.map((p, n) => lineasDePagina(p, n))).filter(l => !INDICE.test(l.t))
  if (!ls.length) return ''
  const peso = new Map<number, number>()
  for (const l of ls) { const k = Math.round(l.tam * 2) / 2; peso.set(k, (peso.get(k) ?? 0) + l.t.length) }
  const base = [...peso].sort((a, b) => b[1] - a[1])[0][0]
  const tams = [...peso.keys()].filter(k => k >= base * 1.12).sort((a, b) => b - a)
  const nivel = (l: Linea) => { const k = Math.round(l.tam * 2) / 2; if (k < base * 1.12 || l.t.length > 160) return 0; return Math.min(3, tams.indexOf(k) + 1) }
  const margen = Math.max(...ls.map(l => l.fin))
  const out: string[] = []
  let i = 0
  while (i < ls.length) {
    const l = ls[i], n = nivel(l)
    const sigue = (a: Linea, b: Linea | undefined) => !!b && b.pag === a.pag && a.y - b.y <= Math.max(a.tam, b.tam) * 1.9 && a.y > b.y
    if (n && l.celdas.length === 1) {
      let t = l.t; i++
      while (sigue(ls[i - 1], ls[i]) && nivel(ls[i]) === n && Math.abs(ls[i].tam - l.tam) < 0.6) t += ` ${ls[i++].t}`
      out.push(`<h${n}>${esc(t)}</h${n}>`); continue
    }
    const tb = tablaDesde(ls, i)
    if (tb) { out.push(tb.html); i = tb.hasta; continue }
    const num = /^\s*(\d{1,2})[.)]\s+(?=\S)/
    const tipo = VINETA.test(l.t) ? 'ul' : num.test(l.t) ? 'ol' : ''
    if (tipo) {
      const re = tipo === 'ul' ? VINETA : num
      const inicio = tipo === 'ol' ? Number(num.exec(l.t)?.[1] ?? 1) : 1
      const items: string[] = []
      while (i < ls.length && !nivel(ls[i])) {
        if (re.test(ls[i].t)) { items.push(tipo === 'ul' ? sinVineta(ls[i].t) : ls[i].t.replace(re, '')); i++; continue }
        if (items.length && sigue(ls[i - 1], ls[i]) && ls[i].x > l.x + 3 && !VINETA.test(ls[i].t) && !num.test(ls[i].t)) { items[items.length - 1] += ` ${ls[i].t}`; i++; continue }
        break
      }
      out.push(`<${tipo}${tipo === 'ol' && inicio > 1 ? ` start="${inicio}"` : ''}>${items.map(x => `<li>${esc(x)}</li>`).join('')}</${tipo}>`); continue
    }
    let t = l.t; i++
    while (ls[i] && !nivel(ls[i]) && !VINETA.test(ls[i].t) && !num.test(ls[i].t) && ls[i].celdas.length === 1) {
      const a = ls[i - 1], b = ls[i]
      const llena = a.fin > margen * 0.82
      const cruza = b.pag === a.pag + 1 && llena && !/[.:;!?]$/.test(a.t) && /^[a-záéíóúñ(]/.test(b.t)
      if (!cruza && !(sigue(a, b) && llena)) break
      t = /[a-záéíóúñ]-$/.test(t) && /^[a-záéíóúñ]/.test(b.t) ? t.slice(0, -1) + b.t : `${t} ${b.t}`
      i++
    }
    out.push(`<p>${esc(t)}</p>`)
  }
  return out.join('')
}

// Word, Google Docs y LibreOffice dejan dentro del PDF qué es título, lista o tabla. Con esas marcas se reconstruye mucho mejor que por posición.
export interface Nodo { role?: string; type?: string; id?: string; children?: Nodo[] }

export function htmlDeEstructura(raices: (Nodo | null)[], textos: Map<string, string>): string {
  const plano = (n: Nodo): string => (n.type === 'content' ? textos.get(n.id ?? '') ?? '' : (n.children ?? []).map(plano).join(' '))
  const txt = (n: Nodo) => plano(n).replace(/\s+/g, ' ').replace(/\s+([,.;:)])/g, '$1').replace(/([a-záéíóúñ])- (?=[a-záéíóúñ])/g, '$1-').trim()
  const hijos = (n: Nodo, rol: RegExp): Nodo[] => (n.children ?? []).flatMap(c => (rol.test(c.role ?? '') ? [c] : /^(THead|TBody|TFoot|NonStruct|Span|Div)$/.test(c.role ?? '') ? hijos(c, rol) : []))
  const out: { tipo: string; html: string; t: string; filas?: string[][] }[] = []
  const lista = (n: Nodo): string => {
    const lis = hijos(n, /^LI$/).map(li => {
      const cuerpo = (li.children ?? []).filter(c => c.role !== 'Lbl')
      const subs = cuerpo.flatMap(function bus(c): Nodo[] { return c.role === 'L' ? [c] : (c.children ?? []).flatMap(bus) })
      const sinSubs = (c: Nodo): Nodo => ({ ...c, children: c.children?.filter(x => x.role !== 'L').map(sinSubs) })
      const t = sinVineta(cuerpo.filter(c => c.role !== 'L').map(c => txt(sinSubs(c))).join(' '))
      return t || subs.length ? `<li>${esc(t)}${subs.map(lista).join('')}</li>` : ''
    }).join('')
    const rotulo = txt(hijos(n, /^LI$/)[0]?.children?.find(c => c.role === 'Lbl') ?? {})
    const k = /^\d+[.)]?$/.test(rotulo) ? 'ol' : 'ul'
    const ini = k === 'ol' ? parseInt(rotulo, 10) : 1
    return lis ? `<${k}${ini > 1 ? ` start="${ini}"` : ''}>${lis}</${k}>` : ''
  }
  const ver = (n: Nodo, primera: { v: boolean }) => {
    const rol = n.role ?? ''
    if (/^(TOC|TOCI|Artifact|Figure)$/.test(rol)) return
    const h = /^H([1-6])$/.exec(rol)
    const largo = (h || rol === 'H') && ((t => t.length > 160 || /[^.]\.$/.test(t) || /^[a-záéíóúñ]/.test(t))(txt(n))) // un párrafo al que le pusieron estilo de título
    if (!largo && (h || rol === 'H' || rol === 'Title')) { const t = txt(n), k = h ? Math.min(4, Number(h[1])) : 1; if (t) { out.push({ tipo: 'h', t, html: `<h${k}>${esc(t)}</h${k}>` }); primera.v = false } return }
    if (rol === 'L') {
      const ant = out[out.length - 1], li = hijos(n, /^LI$/)[0]
      // El final de una viñeta que pasó a la página siguiente vuelve a su viñeta
      if (primera.v && ant?.tipo === 'l' && li && !li.children?.some(c => c.role === 'Lbl') && /^[a-záéíóúñ(]/.test(txt(li)) && /<\/li><\/[uo]l>$/.test(ant.html)) {
        const fin = ant.html.slice(-10)
        ant.html = `${ant.html.slice(0, -10)} ${esc(txt(li))}${fin}`; primera.v = false
        n = { ...n, children: n.children?.filter(c => c !== li) }
      }
      const html = lista(n); if (html) { out.push({ tipo: 'l', t: '', html }); primera.v = false } return }
    if (rol === 'Table') {
      const filas = hijos(n, /^TR$/).map(r => hijos(r, /^T[HD]$/).map(txt)).filter(f => f.some(Boolean))
      if (!filas.length) return
      const ant = out[out.length - 1]
      // La misma tabla que sigue en la página siguiente se une a la anterior (sin repetir su encabezado)
      const cols = ant?.filas?.[0].length ?? 0
      // Una fila cortada por el cambio de página llega con menos celdas: su texto es el final de la última celda
      if (primera.v && ant?.filas && filas[0].length < cols && (filas.length === 1 || filas[1].length === cols)) {
        const ult = ant.filas[ant.filas.length - 1]
        ult[ult.length - 1] = `${ult[ult.length - 1]} ${filas.shift()!.join(' ')}`.trim()
        if (!filas.length) { primera.v = false; return }
      }
      if (primera.v && ant?.filas && cols === filas[0].length) ant.filas.push(...(filas[0].join('|') === ant.filas[0].join('|') ? filas.slice(1) : filas))
      else out.push({ tipo: 't', t: '', html: '', filas })
      primera.v = false; return
    }
    if (largo || rol === 'P' || rol === 'Caption' || rol === 'BlockQuote' || rol === 'Note') {
      const t = txt(n)
      if (!TIENE_TEXTO.test(t) || INDICE.test(t)) return
      const ant = out[out.length - 1]
      if (primera.v && ant?.tipo === 'p' && !/[.:;!?»)]$/.test(ant.t) && /^[a-záéíóúñ(]/.test(t)) ant.t += ` ${t}`
      else if (VINETA.test(t)) out.push({ tipo: 'l', t: '', html: `<ul><li>${esc(sinVineta(t))}</li></ul>` })
      else out.push({ tipo: 'p', t, html: '' })
      primera.v = false; return
    }
    for (const c of n.children ?? []) if (c.type !== 'content') ver(c, primera)
  }
  for (const r of raices) if (r) ver(r, { v: true })
  return out.map(b => (b.filas ? tablaHtml(b.filas) : b.tipo === 'p' ? `<p>${esc(b.t)}</p>` : b.html)).join('').replace(/<\/ul><ul>/g, '')
}

const tablaHtml = ([h, ...r]: string[][]) => `<table><thead><tr>${h.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.map(f => `<tr>${f.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`

async function dePdf(datos: ArrayBuffer): Promise<Importado> {
  const pdfjs = await import('pdfjs-dist')
  if (typeof window !== 'undefined') pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const tarea = pdfjs.getDocument({ data: new Uint8Array(datos) })
  let pdf
  try { pdf = await tarea.promise } catch (e) {
    throw new Error((e as { name?: string })?.name === 'PasswordException' ? 'El PDF tiene contraseña. Quítasela y vuelve a importarlo.' : 'No se pudo abrir el PDF: parece dañado.')
  }
  try {
    const paginas: Trozo[][] = []
    const raices: (Nodo | null)[] = []
    const textos = new Map<string, string>()
    for (let n = 1; n <= pdf.numPages; n++) {
      const pagina = await pdf.getPage(n)
      const c = await pagina.getTextContent({ includeMarkedContent: true })
      raices.push((await pagina.getStructTree().catch(() => null)) as Nodo | null)
      const pila: string[] = []
      for (const k of c.items) {
        if ('str' in k) { const id = [...pila].reverse().find(Boolean); if (id) textos.set(id, (textos.get(id) ?? '') + k.str + (k.hasEOL ? ' ' : '')) }
        else if (k.type === 'endMarkedContent') pila.pop()
        else pila.push((k as { id?: string }).id ?? '')
      }
      paginas.push(c.items.flatMap(k => ('str' in k ? [{ x: k.transform[4], y: k.transform[5], w: k.width, tam: Math.hypot(k.transform[2], k.transform[3]), t: k.str }] : [])))
    }
    const vacias = paginas.filter(p => !p.some(k => k.t.trim())).length
    if (vacias === paginas.length) throw new Error('Este PDF es una imagen escaneada: no tiene texto que se pueda editar. Importa el Word original si lo tienes.')
    const avisos = ['Del PDF llega el texto; las imágenes y el diseño no. Revisa sobre todo las tablas.']
    if (vacias) avisos.push(`${vacias} página(s) no tienen texto (son imágenes) y no se importaron.`)
    // Las marcas solo se usan si de verdad cubren el documento; si no, se arma por posición
    const letras = (s: string) => s.replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}]/gu, '').length
    const porPosicion = htmlDePaginas(paginas)
    const porMarcas = textos.size ? htmlDeEstructura(raices, textos) : ''
    return { html: letras(porMarcas) >= letras(porPosicion) * 0.85 ? porMarcas : porPosicion, avisos }
  } finally { void tarea.destroy() }
}

// ── PowerPoint ───────────────────────────────────────────────────────────────────────────────
const decod = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const textoXml = (x: string) => decod([...x.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>|<a:br\b[^>]*>/g)].map(m => m[1] ?? ' ').join('')).replace(/\s+/g, ' ').trim()

export function htmlDeLamina(xml: string, n: number): string {
  const bloques = [...xml.matchAll(/<a:tbl>[\s\S]*?<\/a:tbl>|<p:sp>[\s\S]*?<\/p:sp>|<p:sp\s[\s\S]*?<\/p:sp>/g)].map(m => m[0])
  let titulo = '', mayor = 0
  const partes: { html: string; t: string }[] = []
  for (const b of bloques) {
    if (b.startsWith('<a:tbl>')) {
      const filas = [...b.matchAll(/<a:tr\b[\s\S]*?<\/a:tr>/g)].map(f => [...f[0].matchAll(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>/g)].map(c => textoXml(c[0])))
      if (filas.length) partes.push({ t: '', html: `<table><thead><tr>${filas[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${filas.slice(1).map(f => `<tr>${f.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` })
      continue
    }
    if (/<p:ph\b[^>]*type="(sldNum|ftr|dt)"/.test(b)) continue
    const esTitulo = /<p:ph\b[^>]*type="(title|ctrTitle)"/.test(b)
    for (const p of b.matchAll(/<a:p>[\s\S]*?<\/a:p>|<a:p\s[\s\S]*?<\/a:p>/g)) {
      const t = textoXml(p[0])
      if (!TIENE_TEXTO.test(t) || /^\d+\s*(\/\s*\d+)?$/.test(t)) continue // iconos y números de lámina sueltos
      const tam = esTitulo ? 1e6 : Math.max(0, ...[...p[0].matchAll(/\bsz="(\d+)"/g)].map(m => Number(m[1])))
      if (tam > mayor && t.length > 3 && t.length < 160) { mayor = tam; titulo = t }
      partes.push({ t, html: VINETA.test(t) || /<a:bu(Char|AutoNum)\b/.test(p[0]) ? `<li>${esc(sinVineta(t))}</li>` : `<p>${esc(t)}</p>` })
    }
  }
  if (!partes.length) return ''
  const k = partes.findIndex(p => p.t === titulo && !!titulo)
  if (k >= 0) partes.splice(k, 1)
  const cuerpo = partes.map(p => p.html).join('').replace(/(?:<li>[\s\S]*?<\/li>)+/g, m => `<ul>${m}</ul>`)
  return `<h2>${esc(titulo || `Lámina ${n}`)}</h2>${cuerpo}`
}

async function dePptx(datos: ArrayBuffer): Promise<Importado> {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(datos)
  const nombres = Object.keys(zip.files).filter(x => /^ppt\/slides\/slide\d+\.xml$/.test(x)).sort((a, b) => Number(a.match(/(\d+)\.xml/)?.[1]) - Number(b.match(/(\d+)\.xml/)?.[1]))
  const html: string[] = []
  for (let i = 0; i < nombres.length; i++) html.push(htmlDeLamina(await zip.files[nombres[i]].async('string'), i + 1))
  return { html: html.join(''), avisos: ['Del PowerPoint llega el texto de cada lámina; el diseño y las imágenes no. Revisa el orden.'] }
}

// ── Word ─────────────────────────────────────────────────────────────────────────────────────
async function deDocx(datos: ArrayBuffer): Promise<Importado> {
  const mammoth = (await import('mammoth')).default
  let imagenes = 0
  const entrada = typeof window === 'undefined' ? { buffer: Buffer.from(datos) } : { arrayBuffer: datos }
  const r = await mammoth.convertToHtml(entrada as { arrayBuffer: ArrayBuffer }, {
    styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Título'] => h1:fresh", "p[style-name='Subtitle'] => p:fresh", 'u => u'],
    convertImage: mammoth.images.imgElement(async () => { imagenes++; return { src: '' } }),
  })
  return { html: r.value.replace(/<img\b[^>]*>/g, ''), avisos: imagenes ? [`El archivo tenía ${imagenes} imagen(es) que no se importan.`] : [] }
}

/** Convierte el archivo en HTML para el editor. `limpiar` quita scripts y todo lo que el editor no admite. */
export async function importarArchivo(f: File, limpiar: (html: string) => string, deMarkdown: (md: string) => string): Promise<Importado> {
  if (f.size > MAX_ARCHIVO) throw new Error('El archivo supera los 15 MB.')
  const ext = /\.[^.]+$/.exec(f.name.toLowerCase())?.[0] ?? ''
  let r: Importado
  if (ext === '.pdf') r = await dePdf(await f.arrayBuffer())
  else if (ext === '.docx' || ext === '.pptx') {
    try { r = ext === '.docx' ? await deDocx(await f.arrayBuffer()) : await dePptx(await f.arrayBuffer()) } catch { throw new Error('No se pudo abrir el archivo: parece dañado o protegido con contraseña.') }
  } else if (ext === '.html' || ext === '.htm') r = { html: await f.text(), avisos: [] }
  else if (ext === '.md' || ext === '.txt') r = { html: deMarkdown(await f.text()), avisos: [] }
  else throw new Error(ext === '.doc' || ext === '.ppt' ? 'Ese formato es antiguo. Ábrelo y guárdalo como .docx, .pptx o PDF.' : 'Formato no admitido. Usa Word, PDF, PowerPoint, Markdown, texto o HTML.')
  const html = limpiar(r.html)
  if (!html.replace(/<[^>]+>/g, '').trim()) throw new Error('El archivo no tiene texto que se pueda importar.')
  if (new TextEncoder().encode(html).length > MAX_TEXTO) throw new Error('El texto del archivo es demasiado largo para un solo documento (máximo 200.000 caracteres con formato).')
  return { html, avisos: r.avisos }
}
