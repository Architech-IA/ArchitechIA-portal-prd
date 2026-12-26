'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Check, ChevronDown, ChevronRight, History, Loader2, Sparkles } from 'lucide-react'
import { api, post, hace, fechaHora } from './api'
import { TAB_DE_CLAVE, type TabKey } from '../../solutions/pilots/[id]/espacio'

interface Pendiente {
  id: string; tipo: 'ARTEFACTO' | 'TAREA' | 'PRUEBA' | 'CODIGO'; ref: string; titulo: string; fase: string | null; motivo: string; createdAt: string
  fuente: string | null; columna: string | null; entregable: string | null; editadoDespues: boolean
}
interface Cambio {
  id: string; nombre: string; versionAntes: number; versionDespues: number; porNombre: string | null; createdAt: string
  impacto: { requisitos?: { id: string; texto: string; motivo: string }[] }
  revisiones: { titulo: string; estado: string; por: string | null; en: string | null; nota: string | null }[]
}
const TIPO: Record<Pendiente['tipo'], string> = { ARTEFACTO: 'Documento', TAREA: 'Tarea', PRUEBA: 'Prueba', CODIGO: 'Código' }

/** Lo que quedó por revisar porque cambió algo de lo que dependía, y el registro de esos cambios. No se muestra si no hay nada. */
export default function PorRevisar({ proyectoId, onAbrirArtefacto }: { proyectoId: string; onAbrirArtefacto?: (t: TabKey) => void }) {
  const [datos, setDatos] = useState<{ pendientes: Pendiente[]; historial: Cambio[] } | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [verHistorial, setVerHistorial] = useState(false)
  const [cerrando, setCerrando] = useState<string | null>(null)
  const [nota, setNota] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)

  const cargar = useCallback(async () => {
    try { setDatos(await api(`/api/proyectos/${proyectoId}/impactos`)) } catch { /* sin este aviso la fase se sigue pudiendo usar */ }
  }, [proyectoId])
  useEffect(() => { void cargar() }, [cargar])

  if (!datos || (!datos.pendientes.length && !datos.historial.length)) return null
  const n = datos.pendientes.length

  const abrir = (p: Pendiente) => {
    if (p.fuente === 'documento_fase' && p.fase && p.entregable) window.dispatchEvent(new CustomEvent('abrir-documento', { detail: { proyectoId, fase: p.fase, clave: p.entregable, titulo: p.titulo } }))
    else if (p.columna && TAB_DE_CLAVE[p.columna]) onAbrirArtefacto?.(TAB_DE_CLAVE[p.columna])
  }
  const seAbre = (p: Pendiente) => (p.fuente === 'documento_fase' && !!p.entregable && !!p.fase) || (!!p.columna && !!TAB_DE_CLAVE[p.columna] && !!onAbrirArtefacto)

  async function ajustar(p: Pendiente) {
    setOcupado(p.id); setMsg(null)
    try { await post(`/api/soluciones/${proyectoId}/catalogo-artefactos/${p.ref}/regenerar`); setMsg({ ok: true, t: `La IA dejó una propuesta de ajuste en «${p.titulo}». Ábrelo, revísala y acéptala; el texto actual no se tocó.` }) }
    catch (e) { setMsg({ ok: false, t: e instanceof Error ? e.message : 'No se pudo preparar el ajuste' }) } finally { setOcupado(null) }
  }
  async function cerrar(p: Pendiente) {
    setOcupado(p.id); setMsg(null)
    try { await post(`/api/revisiones-cambio/${p.id}/cerrar`, { nota: nota.trim() || undefined }); setCerrando(null); setNota(''); await cargar() }
    catch (e) { setMsg({ ok: false, t: e instanceof Error ? e.message : 'No se pudo cerrar' }) } finally { setOcupado(null) }
  }
  const boton = 'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-gray-200 border border-white/10 hover:bg-white/10 disabled:opacity-40'

  return (
    <section aria-label="Por revisar" className="rounded-xl" style={n ? { background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.3)' } : { background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}>
      <button onClick={() => setAbierto(v => !v)} aria-expanded={abierto} className="w-full flex items-center gap-2 px-4 py-2.5 text-left">
        {n ? <AlertTriangle size={13} className="text-amber-300 flex-shrink-0" /> : <History size={13} className="text-[#7f8a9c] flex-shrink-0" />}
        <span className={`flex-1 text-[12px] ${n ? 'text-amber-100' : 'text-[#9ca3af]'}`}>{n ? `${n} ${n === 1 ? 'cosa' : 'cosas'} por revisar: cambió algo de lo que ${n === 1 ? 'depende' : 'dependen'}` : 'Registro de cambios del proyecto'}</span>
        {abierto ? <ChevronDown size={13} className="text-[#7f8a9c]" /> : <ChevronRight size={13} className="text-[#7f8a9c]" />}
      </button>
      {abierto && (
        <div className="px-4 pb-3 space-y-2 max-h-[360px] overflow-y-auto">
          {msg && <p role="status" className={`text-[11px] ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.t}</p>}
          <ul className="space-y-1.5">
            {datos.pendientes.map(p => (
              <li key={p.id} className="rounded-lg px-3 py-2" style={{ background: 'rgba(0,0,0,0.2)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[220px]">
                    <p className="text-[12px] text-gray-100"><span className="text-[#7f8a9c]">{TIPO[p.tipo]} · </span>{p.titulo}</p>
                    <p className="text-[11px] text-[#9ca3af]">{p.motivo} {hace(p.createdAt)}{p.editadoDespues && <span className="text-emerald-300"> · Ya se editó después: confirma si quedó al día.</span>}</p>
                  </div>
                  {seAbre(p) && <button onClick={() => abrir(p)} className={boton}>Abrir</button>}
                  {p.fuente === 'documento_fase' && <button onClick={() => void ajustar(p)} disabled={ocupado !== null} title="La IA prepara una versión ajustada y la deja como propuesta" className={boton}>{ocupado === p.id && cerrando !== p.id ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}Preparar ajuste</button>}
                  {cerrando !== p.id && <button onClick={() => { setCerrando(p.id); setNota('') }} disabled={ocupado !== null} className={boton}><Check size={11} />Ya lo revisé</button>}
                </div>
                {cerrando === p.id && (
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <input autoFocus value={nota} onChange={e => setNota(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void cerrar(p); if (e.key === 'Escape') setCerrando(null) }} maxLength={500} aria-label="Nota de la revisión" placeholder="Qué revisaste (opcional): queda en el registro" className="flex-1 min-w-[200px] rounded-md px-2 py-1.5 text-[12px] text-gray-200 bg-black/30 border border-white/10 outline-none focus:border-white/30" />
                    <button onClick={() => void cerrar(p)} disabled={ocupado !== null} className={boton}>{ocupado === p.id ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}Dar por revisado</button>
                    <button onClick={() => setCerrando(null)} className="text-[11px] text-[#9ca3af] hover:text-gray-200">Cancelar</button>
                  </div>)}
              </li>))}
          </ul>
          {datos.historial.length > 0 && n > 0 && <button onClick={() => setVerHistorial(v => !v)} aria-expanded={verHistorial} className="flex items-center gap-1 text-[11px] text-[#9ca3af] hover:text-gray-200"><History size={11} />{verHistorial ? 'Ocultar el registro' : 'Ver el registro de cambios'}</button>}
          {(verHistorial || !n) && (
            <ul className="space-y-1.5">
              {datos.historial.map(c => (
                <li key={c.id} className="text-[11px] text-[#9ca3af] border-l border-white/10 pl-3">
                  <p className="text-gray-300">{c.nombre} · cambio {c.versionAntes} → {c.versionDespues}{c.porNombre ? ` · ${c.porNombre}` : ''} · {fechaHora(c.createdAt)}</p>
                  {(c.impacto.requisitos ?? []).length > 0 && <p>Requisitos: {c.impacto.requisitos!.map(r => `${r.motivo.toLowerCase()} «${r.texto}»`).join('; ')}</p>}
                  {c.revisiones.map((r, i) => <p key={i}>{r.titulo}: {r.estado === 'REVISADO' ? `revisado por ${r.por ?? '—'}${r.en ? `, ${fechaHora(r.en)}` : ''}${r.nota ? ` («${r.nota}»)` : ''}` : 'por revisar'}</p>)}
                </li>))}
            </ul>)}
        </div>)}
    </section>
  )
}
