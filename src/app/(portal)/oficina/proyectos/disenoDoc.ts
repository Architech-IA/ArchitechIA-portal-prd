import { api, put } from './api'
import { limpiarPaginacion } from '../../solutions/pilots/[id]/EditorRico'
import { aHtml } from './PanelRico'
import type { AdaptadorDoc, Doc, Ver } from './DocumentoEditor'

// El Diseño técnico se guarda como datos estructurados (el Motor, el verificador y el asistente lo leen así), pero se edita con
// el mismo editor de documentos de todo el proyecto. Este archivo convierte en los dos sentidos: datos → documento y documento → datos.

type Fila = Record<string, string>
type Tabla = 'entidades' | 'stack' | 'integraciones' | 'decisiones'
const TABLAS: Record<Tabla, { titulo: string; cols: [string, string][] }> = {
  entidades: { titulo: '2. Modelo de datos (entidades clave)', cols: [['nombre', 'Entidad'], ['atributos', 'Atributos principales'], ['relaciones', 'Relaciones']] },
  stack: { titulo: '3. Stack tecnológico', cols: [['capa', 'Capa'], ['tecnologia', 'Tecnología'], ['justificacion', 'Por qué']] },
  integraciones: { titulo: '4. Integraciones externas', cols: [['sistema', 'Sistema'], ['proposito', 'Propósito'], ['detalle', 'Cómo se conecta'], ['siFalla', 'Si falla']] },
  decisiones: { titulo: '5. Decisiones técnicas clave', cols: [['decision', 'Decisión'], ['alternativas', 'Alternativas consideradas'], ['justificacion', 'Justificación']] },
}

const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const idNuevo = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3)
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^[\s\d.)-]+/, '').trim()

function narrativa(v: unknown): string {
  const t = typeof v === 'string' ? v : ''
  if (!t.trim()) return '<p></p>'
  // Los textos antiguos traen etiquetas (<br>, <p>…) sueltas en medio del texto: se respetan como HTML.
  if (/<(br|p|div|ul|ol|li|strong|b|i|em|h[1-6]|table|span)\b/i.test(t)) return /^\s*<[a-z]/i.test(t) ? t : `<p>${t}</p>`
  return t.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
}

function tablaHtml(filas: Fila[] | undefined, cols: [string, string][]): string {
  const datos = filas && filas.length ? filas : [{} as Fila]
  const cab = `<thead><tr>${cols.map(c => `<th>${esc(c[1])}</th>`).join('')}</tr></thead>`
  const cuerpo = datos.map(f => `<tr>${cols.map(c => `<td>${esc(f[c[0]] ?? '').replace(/\n/g, '<br>')}</td>`).join('')}</tr>`).join('')
  return `<table>${cab}<tbody>${cuerpo}</tbody></table>`
}

/** Datos → documento (HTML que entiende el editor de documentos). */
export function disenoAHtml(nombre: string, d: Record<string, unknown>): string {
  const t = (k: Tabla) => d[k] as Fila[] | undefined
  return [
    `<h1>${esc(nombre)} — Diseño técnico</h1>`,
    '<h2>1. Arquitectura general</h2>', narrativa(d.arquitectura),
    ...(['entidades', 'stack', 'integraciones', 'decisiones'] as Tabla[]).flatMap(k => [`<h2>${esc(TABLAS[k].titulo)}</h2>`, tablaHtml(t(k), TABLAS[k].cols)]),
    '<h2>6. Consideraciones de seguridad</h2>', narrativa(d.seguridad),
    '<h2>7. Escalabilidad y rendimiento</h2>', narrativa(d.escalabilidad),
    typeof d.extra === 'string' ? d.extra : '',
  ].join('')
}

function clave(titulo: string): 'arquitectura' | Tabla | 'seguridad' | 'escalabilidad' | null {
  const n = norm(titulo)
  if (/arquitectura/.test(n)) return 'arquitectura'
  if (/modelo|entidad/.test(n)) return 'entidades'
  if (/stack|tecnolog/.test(n)) return 'stack'
  if (/integraci/.test(n)) return 'integraciones'
  if (/decision/.test(n)) return 'decisiones'
  if (/seguridad/.test(n)) return 'seguridad'
  if (/escalab|rendimiento/.test(n)) return 'escalabilidad'
  return null
}

function textoCelda(c: Element): string {
  const k = c.cloneNode(true) as Element
  k.querySelectorAll('br').forEach(b => b.replaceWith('\n'))
  return (k.textContent ?? '').replace(/\u00a0/g, ' ').trim()
}

/** Documento → datos. Conserva los ids de las filas que ya existían (las propuestas del asistente y el Motor las usan) y no pierde secciones que la persona agregó. */
export function htmlADiseno(contenido: string, previo: Record<string, unknown>): Record<string, unknown> {
  const html = limpiarPaginacion(aHtml(contenido))
  const doc = new DOMParser().parseFromString(`<div id="r">${html}</div>`, 'text/html')
  const grupos: { titulo: string; el: Element; nodos: Element[] }[] = []
  for (const el of Array.from(doc.getElementById('r')?.children ?? [])) {
    if (el.tagName === 'H1') continue
    if (el.tagName === 'H2') { grupos.push({ titulo: el.textContent ?? '', el, nodos: [] }); continue }
    grupos.at(-1)?.nodos.push(el)
  }
  const out: Record<string, unknown> = { ...previo, arquitectura: '', seguridad: '', escalabilidad: '', entidades: [], stack: [], integraciones: [], decisiones: [] }
  let extra = ''
  const tieneTexto = (nodos: Element[]) => nodos.some(n => (n.textContent ?? '').trim() || n.querySelector('img,table'))
  for (const g of grupos) {
    const k = clave(g.titulo)
    if (!k) { extra += g.el.outerHTML + g.nodos.map(n => n.outerHTML).join(''); continue }
    if (k === 'arquitectura' || k === 'seguridad' || k === 'escalabilidad') {
      out[k] = tieneTexto(g.nodos) ? g.nodos.map(n => n.outerHTML).join('') : ''
      continue
    }
    const { cols } = TABLAS[k]
    const tabla = g.nodos.flatMap(n => (n.tagName === 'TABLE' ? [n] : Array.from(n.querySelectorAll('table'))))[0]
    const previos = (previo[k] as Fila[] | undefined) ?? []
    const filas: Fila[] = []
    for (const tr of Array.from(tabla?.querySelectorAll('tr') ?? [])) {
      const celdas = Array.from(tr.children)
      if (!celdas.length || celdas[0].tagName === 'TH') continue
      const valores = cols.map((_, i) => (celdas[i] ? textoCelda(celdas[i]) : ''))
      if (valores.every(v => !v)) continue
      if (valores.every((v, i) => norm(v) === norm(cols[i][1]))) continue
      const f: Fila = { id: '' }
      cols.forEach((c, i) => { f[c[0]] = valores[i] })
      const prev = previos.find(p => norm(p[cols[0][0]] ?? '') === norm(valores[0]) && !filas.some(x => x.id === p.id))
      f.id = prev?.id || idNuevo()
      filas.push(f)
    }
    out[k] = filas
    // Lo escrito en la sección fuera de la tabla no se pierde: pasa a las secciones extra.
    const suelto = g.nodos.filter(n => n !== tabla && !n.querySelector('table') && (n.textContent ?? '').trim())
    if (suelto.length) extra += `<h2>${esc(g.titulo)} (notas)</h2>` + suelto.map(n => n.outerHTML).join('')
  }
  out.extra = extra
  return out
}

function leer(raw: string | null): Record<string, unknown> {
  try { const v = raw ? JSON.parse(raw) : null; return v && typeof v === 'object' ? v : {} } catch { return {} }
}

/** El Diseño técnico visto por el editor de documentos: lee y guarda la Solución (con su control de cambios simultáneos y su historial). */
export function adaptadorDiseno(solId: string, alGuardar?: (sol: Record<string, unknown>) => void): AdaptadorDoc {
  const base = `/api/soluciones/${solId}`
  let raw: string | null = null
  let nombre = ''
  const ultima = async () => {
    try { return (await api<{ version: number }[]>(`${base}/artefactos/disenoTecnico/versiones`)).reduce((m, x) => Math.max(m, x.version), 0) } catch { return 0 }
  }
  const comoDoc = async (sol: Record<string, unknown>): Promise<Doc> => {
    raw = typeof sol.disenoTecnico === 'string' ? sol.disenoTecnico : null
    nombre = typeof sol.nombre === 'string' ? sol.nombre : nombre
    return {
      existe: true, titulo: `${nombre} — Diseño técnico`, contenido: disenoAHtml(nombre, leer(raw)), version: await ultima(),
      propuesta: null, propuestaPor: null, propuestaEn: null, actualizadoPor: null, updatedAt: typeof sol.updatedAt === 'string' ? sol.updatedAt : null,
      plantilla: true, tipoPlantilla: 'documento', estructura: null,
    }
  }
  const guardarDatos = async (datos: Record<string, unknown>): Promise<Doc> => {
    try {
      const sol = await put<Record<string, unknown>>(base, { disenoTecnico: JSON.stringify(datos), base: { disenoTecnico: raw } })
      alGuardar?.(sol)
      return await comoDoc(sol)
    } catch (e) {
      const m = e instanceof Error ? e.message : ''
      throw new Error(/409|conflict|cambi/i.test(m) ? 'Otra persona o un proceso modificó el Diseño técnico mientras lo editabas. Recarga el documento (flechas circulares) y vuelve a aplicar tu cambio.' : (m || 'No se pudo guardar'))
    }
  }
  const deVersion = async (n: number) => {
    const v = await api<{ contenido: string }>(`${base}/artefactos/disenoTecnico/versiones/${n}`)
    return leer(v.contenido)
  }
  return {
    cargar: async () => comoDoc(await api<Record<string, unknown>>(base)),
    guardar: async contenido => guardarDatos(htmlADiseno(contenido, leer(raw))),
    versiones: async () => (await api<{ version: number; motivo: string | null; usuarioNombre: string | null; chars: number; createdAt: string }[]>(`${base}/artefactos/disenoTecnico/versiones`))
      .map((v): Ver => ({ version: v.version, porNombre: v.usuarioNombre, nota: v.motivo, chars: v.chars, createdAt: v.createdAt })),
    version: async n => disenoAHtml(nombre, await deVersion(n)),
    restaurar: async n => guardarDatos(await deVersion(n)),
    exportar: f => `/api/proyectos/${solId}/diseno-tecnico/exportar?formato=${f}`,
  }
}
