'use client'

import { useCallback, useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, ListChecks, Copy, X, MessageCircle, Send } from 'lucide-react'
import { api, post } from './api'

interface Pregunta { id: string; tipo: 'negocio' | 'decision'; pregunta: string; porque: string; sugerida: string; opciones: string[] }
interface Revision { estado: 'sin_revisar' | 'revisando' | 'preguntas' | 'completando' | 'lista' | 'error'; preguntas?: Pregunta[]; paraCliente?: string[]; error?: string }
interface Turno { role: 'user' | 'assistant'; content: string; propuesta?: string }
type Resp = { accion: 'responder' | 'asumir' | 'cliente'; respuesta: string }

/** Revisión de la spec «como si hubiera que construirla»: huecos, respuestas todas juntas y spec completada como propuesta. */
export default function RevisionSpec({ base, editable, onPropuesta }: { base: string; editable: boolean; onPropuesta: () => void }) {
  const [rev, setRev] = useState<Revision | null>(null)
  const [abierta, setAbierta] = useState(false)
  const [paso, setPaso] = useState(0)
  const [charlas, setCharlas] = useState<Record<string, Turno[]>>({})
  const [conversando, setConversando] = useState<Record<string, boolean>>({})
  const [mensaje, setMensaje] = useState('')
  const [pensando, setPensando] = useState('')
  const [resp, setResp] = useState<Record<string, Resp>>({})
  const [error, setError] = useState('')
  const url = `${base}/revision`
  const trabajando = rev?.estado === 'revisando' || rev?.estado === 'completando'

  // Las respuestas a medias se conservan aunque se cierre el documento.
  useEffect(() => { try { const g = localStorage.getItem(url); if (g) setResp(JSON.parse(g)) } catch { /* sin almacenamiento */ } }, [url])
  useEffect(() => { try { if (Object.keys(resp).length) localStorage.setItem(url, JSON.stringify(resp)) } catch { /* sin almacenamiento */ } }, [url, resp])
  useEffect(() => {
    const t = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierta(false) }
    window.addEventListener('keydown', t); return () => window.removeEventListener('keydown', t)
  }, [])

  useEffect(() => { try { const g = localStorage.getItem(`${url}:charlas`); if (g) setCharlas(JSON.parse(g)) } catch { /* sin almacenamiento */ } }, [url])
  useEffect(() => { try { if (Object.keys(charlas).length) localStorage.setItem(`${url}:charlas`, JSON.stringify(charlas)) } catch { /* sin almacenamiento */ } }, [url, charlas])

  const listaRef = useRef<HTMLDivElement>(null)
  // La respuesta de la IA se muestra desde su primera línea; lo que escribe la persona, al final.
  useEffect(() => {
    const c = listaRef.current
    const ultimo = c?.lastElementChild as HTMLElement | null
    if (c && ultimo) c.scrollTop = ultimo.querySelector('.justify-end') || ultimo.classList.contains('justify-end') || pensando ? c.scrollHeight : ultimo.offsetTop
  }, [charlas, pensando, paso, conversando, abierta])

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
    setError(''); setResp({}); setPaso(0); setCharlas({}); setConversando({})
    try { localStorage.removeItem(url); localStorage.removeItem(`${url}:charlas`) } catch { /* sin almacenamiento */ }
    try { setRev(await post<Revision>(url, {})) } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo lanzar') }
  }
  const de = (p: Pregunta): Resp => resp[p.id] ?? { accion: 'responder', respuesta: '' }
  const poner = (p: Pregunta, c: Partial<Resp>) => setResp(r => ({ ...r, [p.id]: { ...de(p), ...c } }))
  async function conversar(q: Pregunta) {
    const texto = mensaje.trim()
    if (!texto || pensando) return
    const antes = charlas[q.id] ?? []
    const historial: Turno[] = [...antes, { role: 'user', content: texto }]
    setCharlas(c => ({ ...c, [q.id]: historial })); setMensaje(''); setError(''); setPensando(q.id)
    try {
      const r = await post<{ mensaje: string; propuesta: string }>(`${url}/conversar`, { preguntaId: q.id, historial: historial.map(t => ({ role: t.role, content: t.propuesta ? `${t.content}\nPropuesta: ${t.propuesta}` : t.content })) })
      setCharlas(c => ({ ...c, [q.id]: [...historial, { role: 'assistant', content: r.mensaje, propuesta: r.propuesta || undefined }] }))
    } catch (e) {
      // El mensaje vuelve a la caja para reintentar.
      setCharlas(c => ({ ...c, [q.id]: antes })); setMensaje(texto); setError(e instanceof Error ? e.message : 'La IA no respondió')
    } finally { setPensando('') }
  }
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
  const boton = 'text-[12px] px-3 py-1.5 rounded-lg text-gray-200 border border-white/15 bg-white/5 transition hover:bg-white/15 hover:border-white/30 disabled:opacity-40 disabled:pointer-events-none'
  const naranja = 'text-[12px] px-3.5 py-1.5 rounded-lg text-white font-semibold transition hover:brightness-110 hover:shadow-lg disabled:opacity-50'
  const conPreguntas = preguntas.length > 0 && (rev.estado === 'preguntas' || rev.estado === 'error')
  const pastilla = rev.estado === 'sin_revisar' ? 'Revisar si se puede construir'
    : rev.estado === 'revisando' ? 'Revisando la spec… (1 a 3 min)'
      : rev.estado === 'completando' ? 'Completando la spec… (2 a 4 min)'
        : rev.estado === 'lista' ? 'Spec completada: revisa la propuesta'
          : conPreguntas ? `Faltan ${preguntas.length} datos · Responder`
            : rev.estado === 'error' ? 'La revisión falló' : 'Sin huecos: se puede construir'
  if (!editable && rev.estado === 'sin_revisar') return null
  const total = preguntas.length
  const p = conPreguntas ? preguntas[paso] : undefined
  const r = p ? de(p) : null
  const dadas = preguntas.filter(q => { const x = resp[q.id]; return x && (x.accion !== 'responder' || x.respuesta.trim()) }).length
  const avanzar = (q: Pregunta, c: Partial<Resp>) => { poner(q, c); setPaso(n => n + 1) }

  const chat = !!(p && r && conversando[p.id])

  return createPortal(<>
    <div className="fixed z-[55] left-1/2 -translate-x-1/2 bottom-6">
      <button onClick={() => { if (rev.estado === 'sin_revisar') void lanzar(); else setAbierta(true) }} disabled={trabajando}
        className="flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold text-white px-4 py-2.5 rounded-full shadow-2xl transition duration-200 hover:-translate-y-0.5 hover:scale-[1.03] hover:brightness-110 disabled:pointer-events-none motion-reduce:transform-none" style={{ background: trabajando ? '#334155' : '#ea6a1f' }}>
        {trabajando ? <Loader2 size={15} className="animate-spin" /> : <ListChecks size={15} />}{pastilla}</button>
      {error && !abierta && <p className="text-[11px] text-red-300 text-center mt-1">{error}</p>}
    </div>
    {abierta && !trabajando && (
      <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }} onClick={e => { if (e.target === e.currentTarget) setAbierta(false) }}>
        <div role="dialog" aria-label="Datos que faltan en la spec" className={`w-full flex flex-col md:flex-row overflow-hidden ${chat ? 'max-w-5xl h-[86vh]' : 'max-w-2xl max-h-[92vh]'}`} style={{ background: 'rgba(15,23,42,0.55)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 24, backdropFilter: 'blur(40px) saturate(180%)', WebkitBackdropFilter: 'blur(40px) saturate(180%)', boxShadow: '0 8px 64px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08)' }}>
          <div className={`min-h-0 overflow-y-auto p-5 ${chat ? 'hidden md:block md:w-[46%] flex-shrink-0' : 'w-full'}`}>
          <div className="flex items-center gap-2">
            <p className="text-[11px] text-[#94a3b8] flex-1">{p ? `Pregunta ${paso + 1} de ${total} · ${p.tipo === 'negocio' ? 'Del negocio' : 'Decisión'}` : 'Revisión de la spec'}</p>
            <button onClick={() => setAbierta(false)} aria-label="Cerrar" className="text-[#94a3b8] p-1 rounded-lg transition hover:bg-white/10 hover:text-gray-100"><X size={16} /></button>
          </div>
          {conPreguntas && <div className="h-1.5 rounded-full bg-white/10 mt-1 mb-4"><div className="h-full rounded-full" style={{ width: `${Math.min(paso + 1, total) / total * 100}%`, background: '#f97316' }} /></div>}
          {(error || rev.estado === 'error') && <p className="text-[12px] text-red-300 mb-2">{error || rev.error}</p>}
          {p && r && (<>
            <p className="text-[15px] text-gray-100 leading-snug">{p.pregunta}</p>
            {p.porque && <p className="text-[11px] text-[#7f8a9c] mt-1.5">{p.porque}</p>}
            <div className="space-y-1.5 mt-3">{[...new Set([p.sugerida, ...p.opciones].filter(Boolean))].map(o => (
              <button key={o} onClick={() => avanzar(p, { accion: 'responder', respuesta: o })} className="w-full text-left text-[12px] text-gray-200 px-3 py-2 rounded-xl transition hover:brightness-150 hover:translate-x-0.5" style={{ background: r.accion === 'responder' && r.respuesta === o ? 'rgba(16,185,129,0.22)' : 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
                {o}{p.sugerida === o && <span className="text-[10px] text-[#7f8a9c]"> · sugerida</span>}</button>))}</div>
            <textarea key={p.id} value={r.accion === 'responder' ? r.respuesta : ''} onChange={e => poner(p, { accion: 'responder', respuesta: e.target.value })} rows={3} aria-label={`Respuesta: ${p.pregunta}`} placeholder="O escribe otra respuesta" className="w-full mt-2 text-[12px] text-gray-100 px-3 py-2 rounded-lg bg-white/5 border border-white/10 outline-none" />
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <button onClick={() => { setConversando(c => ({ ...c, [p.id]: !c[p.id] })); setMensaje('') }} aria-expanded={!!conversando[p.id]} className={`${boton} flex items-center gap-1.5`} style={conversando[p.id] ? { borderColor: '#818cf8' } : undefined}><MessageCircle size={13} /> Conversar con la IA</button>
              <button onClick={() => avanzar(p, { accion: 'asumir' })} className={boton} style={r.accion === 'asumir' ? { borderColor: '#818cf8' } : undefined}>Asúmelo</button>
              <button onClick={() => avanzar(p, { accion: 'cliente' })} className={boton} style={r.accion === 'cliente' ? { borderColor: '#818cf8' } : undefined}>Preguntar al cliente</button>
              <span className="flex-1" />
              <button onClick={() => setPaso(n => n - 1)} disabled={paso === 0} className={boton}>Atrás</button>
              <button onClick={() => setPaso(n => n + 1)} className={naranja} style={{ background: '#ea6a1f' }}>Siguiente</button>
            </div>
          </>)}
          {conPreguntas && !p && (<>
            <p className="text-[15px] text-gray-100">Contestaste {dadas} de {total}.</p>
            <p className="text-[12px] text-[#94a3b8] mt-1">Lo que dejaste sin contestar se asume y queda marcado como supuesto. El resultado es una propuesta que tú aceptas.</p>
            <div className="flex gap-2 mt-4"><button onClick={() => setPaso(total - 1)} className={boton}>Atrás</button><span className="flex-1" />
              <button onClick={() => { setAbierta(false); void enviar() }} className={naranja} style={{ background: '#ea6a1f' }}>Completar la spec</button></div>
          </>)}
          {!conPreguntas && <p className="text-[14px] text-gray-100">{rev.estado === 'lista' ? 'La spec quedó completada como propuesta: léela y acéptala en el documento.' : pastilla}</p>}
          {rev.estado === 'lista' && !!rev.paraCliente?.length && (
            <div className="mt-3 text-[12px] text-amber-200">
              <div className="flex items-center gap-2">Para preguntarle al cliente:
                <button onClick={() => void navigator.clipboard.writeText(rev.paraCliente!.map(q => `- ${q}`).join('\n'))} className={`${boton} flex items-center gap-1`}><Copy size={11} /> Copiar</button></div>
              <ul className="list-disc pl-4 mt-1">{rev.paraCliente.map(q => <li key={q}>{q}</li>)}</ul>
            </div>)}
          {editable && <button onClick={() => { setAbierta(false); void lanzar() }} className="mt-4 text-[11px] text-indigo-300 underline transition hover:text-indigo-100">Revisar la spec de nuevo</button>}
          </div>
          {chat && p && r && (
            <div className="flex-1 min-h-0 flex flex-col p-4 border-t md:border-t-0 md:border-l border-white/10" style={{ background: 'rgba(99,102,241,0.08)' }}>
              <div className="flex items-center gap-2 mb-2">
                <MessageCircle size={14} className="text-indigo-300" />
                <p className="flex-1 text-[12px] font-semibold text-gray-100">Conversación sobre esta pregunta</p>
                <button onClick={() => setConversando(c => ({ ...c, [p.id]: false }))} className={boton}>Cerrar chat</button>
              </div>
              <div ref={listaRef} className="relative flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                {!(charlas[p.id]?.length) && <p className="text-[11px] text-[#94a3b8]">Pregunta lo que no esté claro, pide opciones o cuenta tu idea. La IA ya conoce la spec y esta pregunta.</p>}
                {(charlas[p.id] ?? []).map((t, i) => (
                  <div key={i} className={`flex ${t.role === 'user' ? 'justify-end' : ''}`}>
                    <div className="max-w-[92%] rounded-xl px-3 py-2 text-[12px] leading-relaxed text-gray-100 whitespace-pre-wrap break-words" style={{ background: t.role === 'user' ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.7)' }}>
                      {t.content}
                      {t.propuesta && (
                        <div className="mt-2 rounded-lg p-2" style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)' }}>
                          <p className="text-[10px] uppercase tracking-wide text-emerald-300 mb-0.5">Propuesta</p>
                          <p className="text-[12px] text-emerald-100">{t.propuesta}</p>
                          <button onClick={() => poner(p, { accion: 'responder', respuesta: t.propuesta! })} className={`${boton} mt-2`}>{r.accion === 'responder' && r.respuesta === t.propuesta ? 'Usada como respuesta ✓' : 'Usar como respuesta'}</button>
                        </div>)}
                    </div>
                  </div>))}
                {pensando === p.id && <p className="flex items-center gap-2 text-[11px] text-indigo-300"><Loader2 size={12} className="animate-spin" /> Pensando…</p>}
              </div>
              {error && <p role="alert" className="text-[11px] text-red-300 mt-1">{error}</p>}
              <div className="flex items-end gap-2 mt-2">
                <textarea autoFocus value={mensaje} onChange={e => setMensaje(e.target.value)} rows={2} aria-label="Mensaje para la IA" placeholder="Escribe aquí (Enter envía)"
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void conversar(p) } }} className="flex-1 text-[12px] text-gray-100 px-3 py-2 rounded-lg bg-white/5 border border-white/10 outline-none" />
                <button onClick={() => void conversar(p)} disabled={!mensaje.trim() || !!pensando} aria-label="Enviar" className={naranja} style={{ background: '#6366f1' }}><Send size={14} /></button>
              </div>
            </div>)}
        </div>
      </div>)}
  </>, document.body)
}
