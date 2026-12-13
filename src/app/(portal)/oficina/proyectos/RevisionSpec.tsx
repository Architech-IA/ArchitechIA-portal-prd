'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, ListChecks, ChevronDown, ChevronUp, Copy } from 'lucide-react'
import { api, post } from './api'

interface Pregunta { id: string; tipo: 'negocio' | 'decision'; pregunta: string; porque: string; sugerida: string; opciones: string[] }
interface Revision { estado: 'sin_revisar' | 'revisando' | 'preguntas' | 'completando' | 'lista' | 'error'; preguntas?: Pregunta[]; paraCliente?: string[]; error?: string }
type Resp = { accion: 'responder' | 'asumir' | 'cliente'; respuesta: string }

/** Revisión de la spec «como si hubiera que construirla»: huecos, respuestas todas juntas y spec completada como propuesta. */
export default function RevisionSpec({ base, editable, onPropuesta }: { base: string; editable: boolean; onPropuesta: () => void }) {
  const [rev, setRev] = useState<Revision | null>(null)
  const [abierta, setAbierta] = useState(true)
  const [resp, setResp] = useState<Record<string, Resp>>({})
  const [error, setError] = useState('')
  const url = `${base}/revision`
  const trabajando = rev?.estado === 'revisando' || rev?.estado === 'completando'

  const cargar = useCallback(async () => {
    try { setRev(await api<Revision>(url)) } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo consultar la revisión') }
  }, [url])
  useEffect(() => { void cargar() }, [cargar])
  useEffect(() => {
    if (!trabajando) return
    const t = setInterval(() => { void api<Revision>(url).then(r => { setRev(r); if (r.estado === 'lista') onPropuesta() }).catch(() => {}) }, 4000)
    return () => clearInterval(t)
  }, [trabajando, url, onPropuesta])

  async function lanzar() {
    setError(''); setResp({})
    try { setRev(await post<Revision>(url, {})); setAbierta(true) } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo lanzar') }
  }
  const de = (p: Pregunta): Resp => resp[p.id] ?? { accion: 'responder', respuesta: p.tipo === 'decision' ? p.sugerida : '' }
  const poner = (p: Pregunta, c: Partial<Resp>) => setResp(r => ({ ...r, [p.id]: { ...de(p), ...c } }))
  async function enviar() {
    setError('')
    try {
      const respuestas = (rev?.preguntas ?? []).map(p => ({ id: p.id, ...de(p) }))
      const r = await post<Revision>(`${url}/responder`, { respuestas })
      setRev({ ...r, preguntas: rev?.preguntas })
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo enviar') }
  }

  if (!rev) return null
  const preguntas = rev.preguntas ?? []
  const boton = 'text-[11px] px-2.5 py-1 rounded-lg text-gray-200 border border-white/15 bg-white/5 disabled:opacity-40'
  const conPreguntas = preguntas.length > 0 && (rev.estado === 'preguntas' || rev.estado === 'error')

  return (
    <div className="flex-shrink-0 px-5 py-2 border-b border-white/10" style={{ background: 'rgba(99,102,241,0.08)' }}>
      <div className="flex flex-wrap items-center gap-2">
        {trabajando ? <Loader2 size={13} className="animate-spin text-indigo-300" /> : <ListChecks size={13} className="text-indigo-300" />}
        <p className="text-[11px] text-indigo-100 flex-1">
          {rev.estado === 'sin_revisar' && '¿Alcanza esta spec para construir la demo sin inventar?'}
          {rev.estado === 'revisando' && 'Leyendo la spec como si hubiera que construirla… (1 a 3 minutos)'}
          {rev.estado === 'preguntas' && (preguntas.length ? `Faltan ${preguntas.length} datos para construirla sin inventar.` : 'No encontré huecos: se puede construir.')}
          {rev.estado === 'completando' && 'Completando la spec con tus respuestas… (2 a 4 minutos)'}
          {rev.estado === 'lista' && 'Spec completada y dejada como propuesta: revísala y acéptala.'}
          {rev.estado === 'error' && (rev.error || 'La revisión falló.')}
        </p>
        {editable && !trabajando && <button onClick={() => void lanzar()} className={boton}>{rev.estado === 'sin_revisar' ? 'Revisar' : 'Revisar de nuevo'}</button>}
        {conPreguntas && <button onClick={() => setAbierta(v => !v)} className={boton} aria-expanded={abierta}>{abierta ? <ChevronUp size={12} /> : <ChevronDown size={12} />}</button>}
      </div>
      {error && <p className="text-[11px] text-red-300 mt-1">{error}</p>}
      {rev.estado === 'lista' && !!rev.paraCliente?.length && (
        <div className="mt-2 text-[11px] text-amber-200">
          <div className="flex items-center gap-2">Para preguntarle al cliente:
            <button onClick={() => void navigator.clipboard.writeText(rev.paraCliente!.map(q => `- ${q}`).join('\n'))} className={`${boton} flex items-center gap-1`}><Copy size={11} /> Copiar</button></div>
          <ul className="list-disc pl-4 mt-1">{rev.paraCliente.map(q => <li key={q}>{q}</li>)}</ul>
        </div>)}
      {conPreguntas && abierta && editable && (
        <div className="mt-2 space-y-3 overflow-y-auto pr-1" style={{ maxHeight: '48vh' }}>
          {preguntas.map((p, i) => {
            const r = de(p)
            return (
              <div key={p.id} className="rounded-lg p-3" style={{ background: 'rgba(15,23,42,0.7)', border: '1px solid rgba(255,255,255,0.1)' }}>
                <p className="text-[12px] text-gray-100">{i + 1}. {p.pregunta}
                  <span className="ml-2 text-[9px] px-1.5 py-0.5 rounded-full" style={{ background: p.tipo === 'negocio' ? 'rgba(245,158,11,0.2)' : 'rgba(99,102,241,0.25)', color: p.tipo === 'negocio' ? '#fcd34d' : '#c7d2fe' }}>{p.tipo === 'negocio' ? 'Del negocio' : 'Decisión'}</span></p>
                {p.porque && <p className="text-[10px] text-[#7f8a9c] mt-0.5">{p.porque}</p>}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {([['responder', 'Respondo'], ['asumir', 'Asúmelo'], ['cliente', 'Preguntar al cliente']] as const).map(([a, t]) => (
                    <button key={a} onClick={() => poner(p, { accion: a })} aria-pressed={r.accion === a} className={boton} style={r.accion === a ? { background: 'rgba(99,102,241,0.35)', borderColor: '#818cf8' } : undefined}>{t}</button>))}
                </div>
                {r.accion === 'responder' ? (<>
                  <div className="flex flex-wrap gap-1 mt-2">{[...new Set([p.sugerida, ...p.opciones].filter(Boolean))].map(o => (
                    <button key={o} onClick={() => poner(p, { respuesta: o })} className="text-[11px] px-2 py-0.5 rounded-md text-gray-300 text-left" style={{ background: r.respuesta === o ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.05)' }}>{o}</button>))}</div>
                  <textarea value={r.respuesta} onChange={e => poner(p, { respuesta: e.target.value })} rows={2} aria-label={`Respuesta: ${p.pregunta}`} placeholder="Escribe tu respuesta" className="w-full mt-2 text-[12px] text-gray-100 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 outline-none" />
                </>) : p.sugerida && <p className="text-[11px] text-gray-400 mt-2">Se usará como {r.accion === 'cliente' ? 'supuesto provisional' : 'supuesto'}: {p.sugerida}</p>}
              </div>)
          })}
          <div className="flex items-center gap-3 pb-1">
            <button onClick={() => void enviar()} className="text-[12px] px-3 py-1.5 rounded-lg text-white font-semibold" style={{ background: 'rgba(249,115,22,0.85)' }}>Completar la spec</button>
            <span className="text-[10px] text-[#7f8a9c]">Lo que dejes vacío se asume y queda marcado como supuesto.</span>
          </div>
        </div>)}
    </div>
  )
}
