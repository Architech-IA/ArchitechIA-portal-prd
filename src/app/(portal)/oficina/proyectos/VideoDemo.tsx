'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Loader2, X } from 'lucide-react'
import { api, post } from './api'

// Video promocional de la demo: se pide con una instrucción y unas opciones, se ve aquí mismo y se le pueden cambiar los textos sin volver a grabar.

interface Escena { titulo: string; subtitulo: string }
interface Guion { marca: string; gancho: string[]; lema: string; escenas: Escena[]; cierre: string }
interface Parametros { instruccion: string; duracion: number; formato: string; tema: string; musica: string; acento: string | null; boton: string; firma: string; etiqueta: string }
interface Video { id: string; numero: number; estado: 'EN_COLA' | 'GENERANDO' | 'LISTO' | 'ERROR'; progreso: string | null; error: string | null; parametros: Parametros; guion: Guion | null; bytes: number | null; creadoPorNombre: string; createdAt: string }
interface Datos { demoLista: boolean; videos: Video[] }

const INICIAL: Parametros = { instruccion: '', duracion: 30, formato: 'horizontal', tema: 'oscuro', musica: 'energica', acento: null, boton: 'Solicita una demostración', firma: 'ArchiTechIA', etiqueta: 'Demostración' }
const OPCIONES: { k: 'duracion' | 'formato' | 'tema' | 'musica'; t: string; v: [string | number, string][] }[] = [
  { k: 'duracion', t: 'Duración', v: [[15, '15 s'], [30, '30 s'], [45, '45 s'], [60, '60 s']] },
  { k: 'formato', t: 'Formato', v: [['horizontal', 'Horizontal'], ['vertical', 'Vertical'], ['cuadrado', 'Cuadrado']] },
  { k: 'tema', t: 'Fondo', v: [['oscuro', 'Oscuro'], ['claro', 'Claro']] },
  { k: 'musica', t: 'Música', v: [['energica', 'Enérgica'], ['tranquila', 'Tranquila'], ['ninguna', 'Sin música']] },
]
const campo = 'w-full rounded-lg px-2.5 py-1.5 text-[12px] text-gray-100 bg-white/5 border border-white/10 outline-none focus:border-indigo-400/60 focus:bg-white/10 transition-colors'
const vidrio = { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)', boxShadow: '0 1px 0 rgba(255,255,255,0.06) inset' }
const marcado = { background: 'rgba(255,255,255,0.14)', color: '#fff', boxShadow: '0 1px 0 rgba(255,255,255,0.14) inset' }
const rotulo = 'block text-[11px] text-[#a5afc0] mb-1'
const boton = 'inline-flex items-center gap-1.5 text-[12px] font-medium px-3 py-2 rounded-lg border border-white/10 text-gray-200 hover:bg-white/10 hover:border-white/25 transition-all disabled:opacity-40'
const naranja = 'inline-flex items-center gap-1.5 text-[12px] font-semibold px-4 py-2 rounded-lg text-white hover:brightness-110 transition-all disabled:opacity-40'
const enMarcha = (v?: Video) => v?.estado === 'EN_COLA' || v?.estado === 'GENERANDO'

export default function VideoDemo({ proyectoId, editable, onCerrar }: { proyectoId: string; editable: boolean; onCerrar: () => void }) {
  const url = `/api/proyectos/${proyectoId}/videos`
  const [d, setD] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [elegido, setElegido] = useState<string | null>(null)
  // null: se ve el video · nuevo: se pide otro · textos: se cambian los del elegido
  const [modo, setModo] = useState<null | 'nuevo' | 'textos'>(null)
  const [p, setP] = useState<Parametros>(INICIAL)
  const [g, setG] = useState<Guion | null>(null)

  const cargar = useCallback(async () => {
    try { setD(await api<Datos>(url)); setError('') } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar') }
  }, [url])
  useEffect(() => { void cargar() }, [cargar])
  const videos = d?.videos ?? []
  const marcha = enMarcha(videos[0])
  useEffect(() => {
    if (!marcha) return
    const t = setInterval(() => void cargar(), 5000)
    return () => clearInterval(t)
  }, [marcha, cargar])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onCerrar])

  const v = videos.find(x => x.id === elegido) ?? videos[0]
  const formulario = editable && !!d && !marcha && (modo !== null || !videos.length)
  const poner = <K extends keyof Parametros>(k: K, x: Parametros[K]) => setP(q => ({ ...q, [k]: x }))

  async function enviar() {
    setOcupado(true); setError('')
    try {
      setD(await post<Datos>(url, modo === 'textos' && v ? { ...p, desde: v.id, textos: g } : p))
      setModo(null); setElegido(null)
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear el video') } finally { setOcupado(false) }
  }

  return createPortal(
    <div className="fixed inset-0 flex items-center justify-center p-4" style={{ zIndex: 90, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(20px) saturate(160%)', WebkitBackdropFilter: 'blur(20px) saturate(160%)' }} onClick={modo ? undefined : onCerrar}>
      <div role="dialog" aria-modal="true" aria-label="Video de la demo" onClick={e => e.stopPropagation()} className="relative w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden"
        style={{ background: 'linear-gradient(145deg, rgba(30,27,60,0.62), rgba(14,10,28,0.55))', backdropFilter: 'blur(48px) saturate(200%)', WebkitBackdropFilter: 'blur(48px) saturate(200%)', border: '1px solid rgba(255,255,255,0.12)', boxShadow: '0 0 0 1px rgba(255,255,255,0.06) inset, 0 40px 80px rgba(0,0,0,0.65), 0 0 60px rgba(99,102,241,0.12)', animation: 'liquidModalIn 0.25s cubic-bezier(0.34,1.56,0.64,1) both' }}>
        <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2) 50%, transparent)' }} />
        <div className="flex items-center gap-2 px-5 py-4 flex-shrink-0" style={{ background: 'linear-gradient(135deg,rgba(249,115,22,0.12),rgba(234,88,12,0.06),rgba(255,255,255,0.03))', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <h2 className="flex-1 text-[15px] font-semibold text-white">{modo === 'textos' ? `Cambiar los textos de la versión ${v?.numero}` : 'Video de la demo'}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1 rounded-lg text-[#9ca3af] hover:text-gray-100 hover:bg-white/10 transition-colors"><X size={16} /></button>
        </div>
        <div className="overflow-y-auto p-5 pr-4 mt-1 mb-2 mr-1">
        {error && <p role="alert" className="text-[12px] text-red-300 mb-3">{error}</p>}
        {!d && !error && <Loader2 size={18} className="animate-spin text-gray-400" />}

        {v && !formulario && (
          <>
            {enMarcha(v) && <p className="flex items-center gap-2 text-[13px] text-indigo-300 mb-1"><Loader2 size={14} className="animate-spin" /> {v.progreso ?? 'Empezando…'}</p>}
            {enMarcha(v) && <p className="text-[12px] text-[#a5afc0] mb-3">Puedes cerrar esta ventana: el video se sigue creando.</p>}
            {v.estado === 'ERROR' && <p className="text-[12px] text-red-300 mb-3">{v.error ?? 'La creación del video se interrumpió. Vuelve a intentarlo.'}</p>}
            {v.estado === 'LISTO' && (
              <>
                <video key={v.id} controls playsInline preload="metadata" poster={`${url}/${v.id}/portada`} src={`${url}/${v.id}/video`} className="w-full rounded-xl bg-black" style={{ maxHeight: '56vh', border: '1px solid rgba(255,255,255,0.10)' }} />
                <p className="text-[12px] text-[#a5afc0] mt-2">Versión {v.numero} · {v.parametros.duracion} s · {((v.bytes ?? 0) / 1048576).toFixed(1)} MB · {v.creadoPorNombre}. Míralo completo antes de enviarlo al cliente.</p>
              </>)}
            {v.parametros.instruccion && <p className="text-[12px] text-gray-300 mt-2 whitespace-pre-wrap break-words">Instrucción: {v.parametros.instruccion}</p>}
          </>)}

        {formulario && (
          <div className="space-y-3">
            {modo !== 'textos' && (
              <>
                {!d.demoLista && <p className="text-[12px] text-amber-200">La demo todavía no está publicada. Publícala para poder grabarla.</p>}
                <label className="block"><span className={rotulo}>Qué quieres que cuente el video</span>
                  <textarea value={p.instruccion} onChange={e => poner('instruccion', e.target.value)} rows={4} maxLength={2000} autoFocus className={campo}
                    placeholder="Por ejemplo: es para el gerente de la aseguradora. Muestra cómo se arma una cotización y el seguimiento a las renovaciones. Tono cercano." /></label>
              </>)}
            {modo === 'textos' && g && (
              <>
                <div className="grid sm:grid-cols-2 gap-2 rounded-xl p-3" style={vidrio}>
                  {[0, 1].map(i => <label key={i}><span className={rotulo}>{i ? 'Inicio, segunda línea' : 'Inicio, primera línea'}</span><input value={g.gancho[i] ?? ''} maxLength={60} onChange={e => { const x = [g.gancho[0] ?? '', g.gancho[1] ?? '']; x[i] = e.target.value; setG({ ...g, gancho: x }) }} className={campo} /></label>)}
                  <label><span className={rotulo}>Nombre del producto</span><input value={g.marca} maxLength={40} onChange={e => setG({ ...g, marca: e.target.value })} className={campo} /></label>
                  <label><span className={rotulo}>Qué es, en una frase</span><input value={g.lema} maxLength={90} onChange={e => setG({ ...g, lema: e.target.value })} className={campo} /></label>
                </div>
                {g.escenas.map((x, i) => {
                  const cambia = (k: keyof Escena, t: string) => setG({ ...g, escenas: g.escenas.map((y, j) => j === i ? { ...y, [k]: t } : y) })
                  return (
                    <fieldset key={i} className="grid sm:grid-cols-2 gap-2 rounded-xl p-3" style={vidrio}>
                      <label><span className={rotulo}>Escena {i + 1}, título</span><input value={x.titulo} maxLength={70} onChange={e => cambia('titulo', e.target.value)} className={campo} /></label>
                      <label><span className={rotulo}>Escena {i + 1}, detalle</span><input value={x.subtitulo} maxLength={100} onChange={e => cambia('subtitulo', e.target.value)} className={campo} /></label>
                    </fieldset>)
                })}
                <label className="block"><span className={rotulo}>Frase final</span><input value={g.cierre} maxLength={70} onChange={e => setG({ ...g, cierre: e.target.value })} className={campo} /></label>
              </>)}
            <div className="grid sm:grid-cols-2 gap-3 rounded-xl p-4" style={vidrio}>
              {OPCIONES.map(o => (
                <div key={o.k} role="radiogroup" aria-label={o.t}><span className={rotulo}>{o.t}</span>
                  <div className="flex p-0.5 rounded-lg" style={vidrio}>
                    {o.v.map(([x, t]) => <button key={x} type="button" role="radio" aria-checked={p[o.k] === x} onClick={() => poner(o.k, x as never)} className="flex-1 text-[11px] px-1.5 py-1.5 rounded-md text-[#a5afc0] hover:text-white transition-colors" style={p[o.k] === x ? marcado : undefined}>{t}</button>)}
                  </div>
                </div>))}
            </div>
            <div className="grid sm:grid-cols-2 gap-3 rounded-xl p-4" style={vidrio}>
              <div><span className={rotulo}>Color principal</span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[12px] text-gray-200"><input type="checkbox" checked={!p.acento} onChange={e => poner('acento', e.target.checked ? null : '#4f7cff')} /> El de la demo</label>
                  {p.acento && <input type="color" aria-label="Color principal" value={p.acento} onChange={e => poner('acento', e.target.value)} className="w-9 h-7 rounded bg-transparent border border-white/10" />}
                </div></div>
              <label><span className={rotulo}>Botón del final</span><input value={p.boton} maxLength={40} onChange={e => poner('boton', e.target.value)} className={campo} /></label>
              <label><span className={rotulo}>Firma</span><input value={p.firma} maxLength={40} onChange={e => poner('firma', e.target.value)} className={campo} /></label>
              <label><span className={rotulo}>Etiqueta en la esquina</span><input value={p.etiqueta} maxLength={30} onChange={e => poner('etiqueta', e.target.value)} className={campo} /></label>
            </div>
            <p className="text-[12px] text-[#a5afc0]">{modo === 'textos' ? 'Se crea una versión nueva con las mismas tomas. La anterior se conserva.' : 'La IA recorre la demo con el usuario de prueba, graba las pantallas y arma el video. Al terminar, la demo vuelve a su estado inicial.'}</p>
          </div>)}

        {editable && d && !marcha && (
          <div className="flex flex-wrap items-center gap-2 mt-4">
            {formulario ? (
              <>
                {videos.length > 0 && <button onClick={() => setModo(null)} className={boton}>Cancelar</button>}
                <div className="flex-1" />
                <button onClick={() => void enviar()} disabled={ocupado || (modo !== 'textos' && !d.demoLista)} className={naranja} style={{ background: '#f26b1d' }}>{ocupado && <Loader2 size={13} className="animate-spin" />}{modo === 'textos' ? 'Crear con estos textos' : 'Crear video'}</button>
              </>
            ) : v && (
              <>
                <button onClick={() => { setP({ ...INICIAL, ...v.parametros }); setModo('nuevo') }} className={boton}>Crear otro</button>
                {v.guion && <button onClick={() => { setP({ ...INICIAL, ...v.parametros }); setG(v.guion); setModo('textos') }} className={boton}>Cambiar textos</button>}
                <div className="flex-1" />
              </>)}
            {!formulario && v?.estado === 'LISTO' && <a href={`${url}/${v.id}/video?descargar=1`} className={naranja} style={{ background: '#f26b1d' }}><Download size={13} /> Descargar</a>}
          </div>)}

        {!formulario && videos.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-4 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <span className="text-[11px] text-[#a5afc0]">Versiones:</span>
            {videos.map(x => <button key={x.id} onClick={() => setElegido(x.id)} aria-pressed={x.id === v?.id} className="text-[11px] px-2 py-1 rounded-md text-[#a5afc0] hover:text-white transition-colors" style={x.id === v?.id ? marcado : undefined}>{x.numero}{x.estado === 'ERROR' ? ' (falló)' : ''}</button>)}
          </div>)}
        </div>
      </div>
    </div>, document.body)
}
