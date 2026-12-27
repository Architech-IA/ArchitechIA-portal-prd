'use client'

import { useRef, useState } from 'react'
import { Loader2, Trash2, Upload } from 'lucide-react'
import { api } from './api'
import { FUENTES_GOOGLE, type Archivo, type Fuentes } from './estilo'

// Tipografía a medida de la demo: una familia para títulos, otra para textos y otra para cifras, de Google o importadas.
const ROLES: [keyof Fuentes, string][] = [['titulo', 'Títulos'], ['cuerpo', 'Textos'], ['cifras', 'Cifras y tablas']]
const PESOS: [string, string][] = [['100', 'Muy fina'], ['200', 'Extrafina'], ['300', 'Fina'], ['400', 'Normal'], ['500', 'Media'], ['600', 'Seminegrita'], ['700', 'Negrita'], ['800', 'Extranegrita'], ['900', 'Muy negra'], ['100 900', 'Variable']]
const campo = 'w-full text-[12px] text-gray-100 rounded-lg px-2 py-1.5 border border-white/10 outline-none focus:border-indigo-400/60'
const oscuro = { background: '#111827', colorScheme: 'dark' as const }
interface Pendiente { file: File; familia: string; peso: string; cursiva: boolean }

/** Familia, grosor e inclinación según el nombre del archivo; la persona lo corrige antes de subir. */
export function adivinar(nombre: string): Omit<Pendiente, 'file'> {
  const n = nombre.replace(/\.[a-z0-9]+$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const reglas: [RegExp, string][] = [[/variable|\bwght\b|\bvf\b/i, '100 900'], [/hairline|thin/i, '100'], [/(extra|ultra) ?light/i, '200'], [/(semi|demi) ?bold/i, '600'], [/(extra|ultra) ?bold/i, '800'], [/black|heavy/i, '900'], [/light/i, '300'], [/medium/i, '500'], [/bold/i, '700']]
  const peso = reglas.find(([r]) => r.test(n))?.[1] ?? /\b([1-9]00)\b/.exec(n)?.[1] ?? '400'
  const familia = n.replace(/\b(variable( font)?|wght|opsz|vf|hairline|thin|(extra|ultra) ?light|light|regular|normal|book|medium|(semi|demi) ?bold|(extra|ultra) ?bold|bold|black|heavy|italic|oblique|[1-9]00)\b/gi, ' ').replace(/\s+/g, ' ').trim()
  return { familia: (familia || n || 'Tipografía').slice(0, 60), peso, cursiva: /italic|oblique/i.test(n) }
}

export default function FuentesDemo({ proyectoId, fuentes, archivos, onFuentes, onArchivos }: {
  proyectoId: string; fuentes: Fuentes; archivos: Archivo[]; onFuentes: (f: Fuentes) => void; onArchivos: (a: Archivo[]) => void
}) {
  const url = `/api/proyectos/${proyectoId}/tipografias`
  const [cola, setCola] = useState<Pendiente[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const familias = [...new Set(archivos.map(a => a.familia))]
  const cambiar = (i: number, x: Partial<Pendiente>) => setCola(c => c.map((p, j) => (j === i ? { ...p, ...x } : p)))

  async function subir() {
    setOcupado(true); setError('')
    let resto = cola
    try {
      for (const p of cola) {
        const fd = new FormData(); fd.append('familia', p.familia); fd.append('peso', p.peso); fd.append('cursiva', p.cursiva ? '1' : '0'); fd.append('file', p.file)
        onArchivos(await api<Archivo[]>(url, { method: 'POST', body: fd })); resto = resto.filter(x => x !== p); setCola(resto)
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo subir') } finally { setOcupado(false) }
  }
  async function quitar(a: Archivo) {
    if (archivos.filter(x => x.familia === a.familia).length === 1 && Object.values(fuentes).includes(a.familia)) { setError(`«${a.familia}» está elegida arriba: elige otra antes de quitarla.`); return }
    setError('')
    try { onArchivos(await api<Archivo[]>(`${url}/${a.id}`, { method: 'DELETE' })) } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo quitar') }
  }

  return (
    <div className="mt-2 space-y-2 rounded-lg p-3" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)' }}>
      {ROLES.map(([k, t]) => (
        <label key={k} className="flex items-center gap-2 text-[12px] text-gray-300"><span className="w-28 flex-shrink-0">{t}</span>
          <select value={fuentes[k]} onChange={e => onFuentes({ ...fuentes, [k]: e.target.value })} className={campo} style={{ ...oscuro, fontFamily: `'${fuentes[k]}'` }}>
            {familias.length > 0 && <optgroup label="Importadas">{familias.map(f => <option key={f}>{f}</option>)}</optgroup>}
            <optgroup label="Google Fonts">{FUENTES_GOOGLE.filter(f => !familias.includes(f)).map(f => <option key={f}>{f}</option>)}</optgroup>
            {!familias.includes(fuentes[k]) && !FUENTES_GOOGLE.includes(fuentes[k]) && <option>{fuentes[k]}</option>}
          </select></label>))}
      <button onClick={() => ref.current?.click()} disabled={ocupado} className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-lg text-gray-200 border border-white/15 hover:bg-white/10 disabled:opacity-40"><Upload size={13} /> Importar tipografía</button>
      <input ref={ref} type="file" multiple accept=".ttf,.otf,.woff,.woff2" aria-label="Archivos de tipografía" className="hidden" onChange={e => { const l = [...(e.target.files ?? [])].map(file => ({ file, ...adivinar(file.name) })); e.target.value = ''; setError(''); setCola(c => [...c, ...l]) }} />
      {cola.length > 0 && (
        <div className="space-y-2 pt-1">
          {cola.map((p, i) => (
            <div key={i} className="space-y-1">
              <p className="text-[11px] text-[#94a3b8] truncate">{p.file.name}</p>
              <div className="flex items-center gap-1.5">
                <input aria-label="Nombre de la tipografía" value={p.familia} maxLength={60} onChange={e => cambiar(i, { familia: e.target.value })} className={campo} style={oscuro} />
                <select aria-label="Grosor" value={p.peso} onChange={e => cambiar(i, { peso: e.target.value })} className="text-[12px] text-gray-100 rounded-lg px-1.5 py-1.5 border border-white/10" style={oscuro}>{PESOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                <button onClick={() => setCola(c => c.filter((_, j) => j !== i))} aria-label={`No subir ${p.file.name}`} className="p-1.5 text-[#7f8a9c] hover:text-red-300"><Trash2 size={13} /></button>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-gray-300"><input type="checkbox" checked={p.cursiva} onChange={e => cambiar(i, { cursiva: e.target.checked })} /> Cursiva</label>
            </div>))}
          <p className="text-[11px] text-[#94a3b8]">Sube solo tipografías cuya licencia permita usarlas en la web: el archivo queda en una dirección pública para que la demo lo cargue.</p>
          <button onClick={() => void subir()} disabled={ocupado || cola.some(p => !p.familia.trim())} className="flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-lg text-white disabled:opacity-40" style={{ background: 'rgba(249,115,22,0.85)' }}>{ocupado && <Loader2 size={13} className="animate-spin" />} Subir {cola.length === 1 ? 'el archivo' : `${cola.length} archivos`}</button>
        </div>)}
      {error && <p role="alert" className="text-[11px] text-red-300">{error}</p>}
      {archivos.map(a => (
        <div key={a.id} className="flex items-center gap-2 text-[12px] text-gray-300">
          <span className="flex-1 truncate" style={{ fontFamily: `'${a.familia}'`, fontWeight: a.peso.includes(' ') ? 400 : Number(a.peso), fontStyle: a.cursiva ? 'italic' : 'normal' }} title={a.archivo}>{a.familia}</span>
          <span className="text-[11px] text-[#94a3b8]">{PESOS.find(x => x[0] === a.peso)?.[1] ?? a.peso}{a.cursiva ? ', cursiva' : ''}</span>
          <button onClick={() => void quitar(a)} aria-label={`Quitar ${a.archivo}`} title="Quitar" className="p-1 text-[#7f8a9c] hover:text-red-300"><Trash2 size={12} /></button>
        </div>))}
    </div>
  )
}
