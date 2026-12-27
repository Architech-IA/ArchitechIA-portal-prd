'use client'

import { useEffect, useState } from 'react'
import { Sparkles, Play, MessageSquare, Check, Loader2, Undo2, CalendarDays, CheckCircle2, FileText, MoreVertical, CircleDashed, Lock, Trash2 } from 'lucide-react'
import AsignarReunion from './AsignarReunion'
import ReunionPopup from './ReunionPopup'
import EntregablesDeFase from './EntregablesDeFase'
import ActividadPopup from './ActividadPopup'
import ProbadorVisual from './ProbadorVisual'
import VideoDemo from './VideoDemo'
import { post, type FaseVista, type FaseActividadVista, type SesionRes } from './api'

// Las actividades de la fase: el trabajo que se hace como tareas del Backlog. Van bajo los entregables.
// Cada una puede producir un entregable: se cierra aquí (con la evidencia) o al cerrar la sesión de IA que la trabajó.

// Dónde deja su resultado la actividad: un documento o un artefacto
const NOMBRE_DESTINO: Record<string, string> = { ficha: 'la ficha del cliente', prd: 'el PRD', documento: 'el documento del entregable', disenoTecnico: 'el diseño técnico', planEjecucion: 'el plan de ejecución' }
export const destinoTexto = (d?: string | null) => (d ? NOMBRE_DESTINO[d] ?? `el artefacto «${d}»` : null)

const ESTADO_TAREA: Record<string, string> = { BACKLOG: 'En cola', IN_PROGRESS: 'En curso', DONE: 'Hecha', FAILED: 'Fallida', BLOCKED: 'Bloqueada', CANCELLED: 'Cancelada' }

export default function ActividadesDeFase({ fase, proyectoId, sesiones, onInvestigar, onIniciar, onAbrirSesion, onCambio, editable = false, onAbrirArtefacto, onAbrirFicha, onAbrirLead }: {
  fase: FaseVista; proyectoId: string; sesiones: SesionRes[]
  editable?: boolean; onAbrirFicha?: () => void; onAbrirLead?: () => void; onAbrirArtefacto?: React.ComponentProps<typeof EntregablesDeFase>['onAbrirArtefacto']
  onInvestigar?: () => void
  onIniciar?: (a: FaseActividadVista) => Promise<void> | void
  onAbrirSesion?: (id: string) => void
  onCambio?: () => void
}) {
  // Por defecto cada actividad muestra solo su título, quién la hace y su estado; al pulsarla se despliega el detalle del entregable y las acciones
  const [expandida, setExpandida] = useState<string | null>(null)
  const [cerrando, setCerrando] = useState<string | null>(null)
  const [evidencia, setEvidencia] = useState('')
  const [ocupada, setOcupada] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reunionAbierta, setReunionAbierta] = useState<string | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const [elegirBorrar, setElegirBorrar] = useState(false)
  const [reunionDe, setReunionDe] = useState<FaseActividadVista | null>(null)
  const [popup, setPopup] = useState<string | null>(null)
  const [video, setVideo] = useState(false)
  useEffect(() => {
    const abrir = () => { setPopup(null); setVideo(true) }
    window.addEventListener('abrir-video-demo', abrir)
    return () => window.removeEventListener('abrir-video-demo', abrir)
  }, [])
  const [probador, setProbador] = useState(false)
  // Pulsar la tarjeta (no sus botones ni su menú) abre el popup de la actividad
  const abrirDesdeCard = (k: string) => (e: React.MouseEvent) => { if ((e.target as HTMLElement).closest('button, a')) return; setPopup(k) }

  const items = fase.actividades.items
  if (!items.length) return <p className="text-[11px] text-[#7f8a9c]">Esta fase no define actividades.</p>

  // La primera sin terminar es la que sigue: se resalta y arranca abierta; las demás pendientes quedan «Después» (es una guía, no un bloqueo)
  const enCurso = fase.estado !== 'HECHA' && fase.estado !== 'CERRADA'
  const siguiente = enCurso ? items.find(a => a.status !== 'DONE' && a.status !== 'CANCELLED')?.clave : undefined
  const marco = (k: string) => `bg-white/[0.04] hover:bg-white/[0.07]${k === siguiente ? ' ring-1 ring-indigo-400/60' : ''}`
  const chip = (texto: string, tono: 'listo' | 'sigue' | 'mal' | 'gris') => (
    <span className="text-[10px] px-1.5 py-0.5 rounded-md flex-shrink-0 whitespace-nowrap" style={tono === 'listo' ? { color: '#6ee7b7' } : tono === 'sigue' ? { background: 'rgba(99,102,241,0.3)', color: '#c7d2fe', fontWeight: 600 } : tono === 'mal' ? { background: 'rgba(239,68,68,0.15)', color: '#fca5a5' } : { color: '#7f8a9c' }}>{texto}</span>)

  const enviar = async (a: FaseActividadVista, accion: 'completar' | 'reabrir', ev?: string) => {
    setOcupada(a.clave); setError(null)
    try {
      await post(`/api/proyectos/${proyectoId}/fases/actividad`, { fase: fase.clave, clave: a.clave, accion, evidencia: ev?.trim() || undefined })
      setCerrando(null); setEvidencia(''); onCambio?.()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar la actividad') } finally { setOcupada(null) }
  }
  const iniciar = async (a: FaseActividadVista) => {
    setOcupada(a.clave); setError(null)
    try { await onIniciar?.(a) } finally { setOcupada(null) }
  }

  // Borra el diagrama o el modelo sin rehacerlo (queda copia en las versiones)
  const eliminarParte = async (a: FaseActividadVista, parte: 'diagrama' | 'modelo') => {
    const que = parte === 'diagrama' ? 'el diagrama de arquitectura' : 'el modelo de datos'
    if (!window.confirm(`Se eliminará ${que}. Queda una copia en sus versiones. ¿Continuar?`)) return
    setOcupada(a.clave); setError(null)
    try {
      await post(`/api/soluciones/${proyectoId}/artefactos/${parte === 'diagrama' ? 'arquitectura' : 'disenoTecnico'}/reiniciar`, {})
      onCambio?.()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo eliminar') } finally { setOcupada(null) }
  }

  const formCerrar = (a: FaseActividadVista) => {
    const ocup = ocupada === a.clave
    return (
      <div className="mt-2 pl-[22px] space-y-1.5">
        <input value={evidencia} onChange={e => setEvidencia(e.target.value)} placeholder={a.entregable?.manual ? 'Enlace (https://…) al entregable: obligatorio para darlo por cumplido' : a.entregable ? 'Enlace a la evidencia o al entregable (opcional)' : 'Enlace a la evidencia (opcional)'}
          className="w-full rounded-lg px-2.5 py-1.5 text-[11px] text-gray-200 bg-black/30 border border-white/10 outline-none focus:border-indigo-400/50" />
        <div className="flex items-center gap-1.5">
          <button disabled={ocup || (!!a.entregable?.manual && !a.entregable.ok && !/^https?:\/\//.test(evidencia.trim()))} onClick={() => void enviar(a, 'completar', evidencia)} className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg text-white disabled:opacity-50" style={{ background: 'rgba(16,185,129,0.8)' }}>
            {ocup ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} Confirmar</button>
          <button disabled={ocup} onClick={() => setCerrando(null)} className="text-[11px] px-2 py-1 text-[#9ca3af] hover:text-gray-200">Cancelar</button>
        </div>
      </div>)
  }

  return (
    <div className="space-y-1.5">
      {items.map(a => {
        // «Investigar la empresa» es la consulta de la IA que completa la ficha del cliente
        const investigar = a.clave === 'ficha_cliente' && a.tipo === 'AGENTE' && !!onInvestigar && a.status !== 'DONE'
        const hecha = a.status === 'DONE'
        // «Hecha» sin que conste ninguna reunión: se puede elegir una (la actividad no se vuelve a cerrar)
        const reunionSinRegistrar = hecha && !!a.entregable && !a.entregable.ok && /reunion/i.test(a.entregable.clave ?? '')
        const abierta = a.creada && !hecha && a.status !== 'CANCELLED'
        const sesion = sesiones.find(s => s.faseClave === fase.clave && s.actividadClave === a.clave && s.estado === 'ACTIVA')
        const ocup = ocupada === a.clave
        const porAceptar = a.status === 'IN_PROGRESS' && !!a.destino && sesiones.some(s => s.faseClave === fase.clave && s.actividadClave === a.clave && s.estado === 'CERRADA') && !sesion
        // Pendiente con documento o reunión: una línea con la acción principal; el resto va en el menú
        const docPend = abierta && a.entregable ? fase.requeridos?.find(r => r.clave === a.entregable?.clave && r.tipo === 'documento_fase') : undefined
        const reuPend = abierta && /reunion/i.test(a.entregable?.clave ?? '')
        if (docPend || reuPend) {
          const soloVer = !editable || fase.estado === 'CERRADA' || fase.estado === 'HECHA'
          const conSesion = !!onIniciar
          const aviso = porAceptar ? 'Por aceptar' : ['IN_PROGRESS', 'FAILED', 'BLOCKED'].includes(a.status ?? '') ? ESTADO_TAREA[a.status ?? ''] : null
          const principal = docPend ? (soloVer ? 'Ver' : docPend.ok || docPend.escrito ? 'Abrir' : 'Escribir') : editable ? 'Asignar' : null
          const opcion = 'flex items-center gap-1.5 text-[11px] px-3 py-1.5 w-full text-gray-200 hover:bg-white/10 disabled:opacity-50'
          return (
            <div key={a.clave} title={`${a.tipo === 'AGENTE' ? 'Agente' : 'Persona'} · ${a.area}${a.taskCode ? ' · ' + a.taskCode : ''}`} className={`rounded-lg px-3 transition-colors ${marco(a.clave)}`}>
              <div className="flex items-center gap-3 h-[70px] cursor-pointer" onClick={abrirDesdeCard(a.clave)}>
                {a.clave === siguiente ? <CircleDashed size={15} aria-label="Sigue esta" className="text-indigo-300 flex-shrink-0" /> : enCurso ? <Lock size={14} aria-label="Después" className="text-[#5b6475] flex-shrink-0" /> : <CircleDashed size={15} aria-label="Pendiente" className="text-[#7f8a9c] flex-shrink-0" />}
                <p title={a.titulo} className="flex-1 min-w-0 ml-[3px] text-[11px] text-gray-200 leading-snug line-clamp-3">{a.titulo}</p>
                {aviso && chip(aviso, a.status === 'FAILED' ? 'mal' : 'gris')}
                {principal && (
                  <button disabled={ocup} onClick={() => { if (docPend) window.dispatchEvent(new CustomEvent('abrir-documento', { detail: { proyectoId, fase: fase.clave, clave: docPend.clave, titulo: docPend.titulo } })); else setReunionDe(a) }}
                    title={docPend ? `${principal} el documento` : 'Asignar o crear la reunión'} className="text-[10px] leading-4 px-2 py-0.5 rounded-md flex-shrink-0 disabled:opacity-50" style={{ background: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.4)', color: '#fed7aa', fontWeight: 500 }}>{principal}</button>)}
                {(conSesion || editable) && (
                  <div className="relative flex-shrink-0" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMenu(null) }} onKeyDown={e => { if (e.key === 'Escape') setMenu(null) }}>
                    <button onClick={e => { e.currentTarget.focus(); setMenu(x => (x === a.clave ? null : a.clave)) }} title={sesion ? 'Más opciones (hay una sesión abierta)' : 'Más opciones'} aria-label="Más opciones" aria-expanded={menu === a.clave}
                      className="relative flex items-center justify-center w-6 h-7 rounded-lg text-[#7f8a9c] hover:text-gray-200 hover:bg-white/10">
                      {ocup ? <Loader2 size={14} className="animate-spin" /> : <MoreVertical size={14} />}
                      {sesion && <span className="absolute top-1 right-0 w-1.5 h-1.5 rounded-full bg-emerald-400" />}</button>
                    {menu === a.clave && (
                      <div className="absolute right-0 top-full mt-1 z-20 rounded-lg py-1 whitespace-nowrap" style={{ background: '#1b2130', border: '1px solid rgba(255,255,255,0.12)' }}>
                        {conSesion && (sesion
                          ? <button onClick={() => { setMenu(null); onAbrirSesion?.(sesion.id) }} className={opcion}><MessageSquare size={11} /> Abrir la sesión</button>
                          : <button disabled={ocup} onClick={() => { setMenu(null); void iniciar(a) }} title="Abre una sesión de IA que trabaja esta actividad" className={opcion}><Play size={11} /> Iniciar con IA</button>)}
                        {editable && <button disabled={ocup} onClick={() => { setMenu(null); setCerrando(a.clave); setEvidencia(''); setError(null) }} className={opcion}><Check size={11} /> Marcar hecha</button>}
                      </div>)}
                  </div>)}
              </div>
              {cerrando === a.clave && formCerrar(a)}
            </div>)
        }
        // Una actividad hecha con documento o reunión cabe en una línea: abrirlos y, en el menú, reabrirla
        const doc = hecha && a.entregable ? fase.requeridos?.find(r => r.clave === a.entregable?.clave && r.tipo === 'documento_fase') : undefined
        const reunion = hecha && /reunion/i.test(a.entregable?.clave ?? '')
        if (doc || reunion) {
          const enlace = fase.requeridos?.find(r => r.clave === a.entregable?.clave)?.evidencia ?? ''
          const idReu = enlace.match(/[?&]m=([^&]+)/)?.[1]
          const sinReunion = reunion && !enlace
          const puedeCambiar = reunion && editable && fase.estado !== 'CERRADA' && fase.estado !== 'HECHA'
          const accionReu = !sinReunion ? 'Abrir la reunión asignada' : puedeCambiar ? 'Falta la reunión: asignar o crear una' : 'No hay reunión registrada'
          const abrirReu = () => {
            if (idReu) setReunionAbierta(decodeURIComponent(idReu))
            else if (/^(https?:\/\/|\/api\/)/.test(enlace)) window.open(enlace, '_blank', 'noopener')
            else if (puedeCambiar) setReunionDe(a)
          }
          const accionDoc = editable && fase.estado !== 'CERRADA' && fase.estado !== 'HECHA' ? 'Abrir y editar el documento' : 'Ver el documento'
          return (
            <div key={a.clave} title={`${a.tipo === 'AGENTE' ? 'Agente' : 'Persona'} · ${a.area}${a.taskCode ? ' · ' + a.taskCode : ''}`} className="flex items-center gap-3 h-[70px] rounded-lg px-3 bg-white/[0.04] hover:bg-white/[0.07] transition-colors cursor-pointer" onClick={abrirDesdeCard(a.clave)}>
              <CheckCircle2 size={15} aria-label="Hecha" className="text-emerald-400 flex-shrink-0" />
              <p title={a.titulo} className="flex-1 min-w-0 ml-[3px] text-[11px] text-gray-200 leading-snug line-clamp-3">{a.titulo}</p>
              {doc ? (
                <button onClick={() => window.dispatchEvent(new CustomEvent('abrir-documento', { detail: { proyectoId, fase: fase.clave, clave: doc.clave, titulo: doc.titulo } }))} title={accionDoc} aria-label={accionDoc}
                  className="flex items-center justify-center w-7 h-7 rounded-lg flex-shrink-0 hover:bg-orange-500/15" style={{ color: '#FF7A2F' }}><FileText size={15} /></button>
              ) : (
                <button onClick={abrirReu} title={accionReu} aria-label={accionReu}
                  className="relative flex items-center justify-center w-7 h-7 rounded-lg flex-shrink-0 hover:bg-orange-500/15" style={{ color: sinReunion ? '#7f8a9c' : '#FF7A2F' }}>
                  <CalendarDays size={15} />
                  {sinReunion && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400" />}
                </button>)}
              {a.creada && (
                <div className="relative flex-shrink-0" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMenu(null) }} onKeyDown={e => { if (e.key === 'Escape') setMenu(null) }}>
                  <button onClick={e => { e.currentTarget.focus(); setMenu(x => (x === a.clave ? null : a.clave)) }} title="Más opciones" aria-label="Más opciones" aria-expanded={menu === a.clave}
                    className="flex items-center justify-center w-6 h-7 rounded-lg text-[#7f8a9c] hover:text-gray-200 hover:bg-white/10"><MoreVertical size={14} /></button>
                  {menu === a.clave && (
                    <div className="absolute right-0 top-full mt-1 z-20 rounded-lg py-1 whitespace-nowrap" style={{ background: '#1b2130', border: '1px solid rgba(255,255,255,0.12)' }}>
                      {puedeCambiar && <button onClick={() => { setMenu(null); setReunionDe(a) }} className="flex items-center gap-1.5 text-[11px] px-3 py-1.5 w-full text-gray-200 hover:bg-white/10"><CalendarDays size={11} /> {sinReunion ? 'Asignar reunión' : 'Cambiar reunión'}</button>}
                      <button disabled={ocup} onClick={() => { setMenu(null); void enviar(a, 'reabrir') }} className="flex items-center gap-1.5 text-[11px] px-3 py-1.5 w-full text-gray-200 hover:bg-white/10 disabled:opacity-50"><Undo2 size={11} /> Reabrir</button>
                    </div>)}
                </div>)}
            </div>)
        }
        const esSiguiente = a.clave === siguiente
        const esVideo = fase.requeridos?.some(q => q.clave === a.entregable?.clave && q.tipo === 'video_demo')
        const conIA = abierta && !investigar && !!onIniciar && !esVideo
        const conReunion = (abierta || reunionSinRegistrar) && editable && /reunion/i.test(a.entregable?.clave ?? '')
        const aviso = porAceptar ? 'Por aceptar' : ['IN_PROGRESS', 'FAILED', 'BLOCKED', 'CANCELLED'].includes(a.status ?? '') ? ESTADO_TAREA[a.status ?? ''] : !a.creada ? 'Aún no creada' : null
        const opcion = 'flex items-center gap-1.5 text-[11px] px-3 py-1.5 w-full text-gray-200 hover:bg-white/10 disabled:opacity-50'
        const trabajar = () => { if (sesion) onAbrirSesion?.(sesion.id); else void iniciar(a) }
        const conEliminar = editable && a.clave === 'esbozo_arquitectura'
        const hayMenu = conEliminar || conIA || !!investigar || conReunion || (abierta && editable) || (hecha && a.creada)
        return (
          <div key={a.clave} title={`${a.tipo === 'AGENTE' ? 'Agente' : 'Persona'} · ${a.area}${a.taskCode ? ' · ' + a.taskCode : ''}`} className={`rounded-lg px-3 transition-colors ${marco(a.clave)}`}>
            <div className="flex items-center gap-3 h-[70px] cursor-pointer" tabIndex={0} aria-haspopup="dialog"
              onClick={abrirDesdeCard(a.clave)} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setPopup(a.clave) } }}>
              {hecha ? <CheckCircle2 size={15} aria-label="Hecha" className="text-emerald-400 flex-shrink-0" /> : enCurso && !esSiguiente ? <Lock size={14} aria-label="Después" className="text-[#5b6475] flex-shrink-0" /> : <CircleDashed size={15} aria-label={esSiguiente ? 'Sigue esta' : 'Pendiente'} className={`${esSiguiente ? 'text-indigo-300' : 'text-[#7f8a9c]'} flex-shrink-0`} />}
              <p title={a.titulo} className="flex-1 min-w-0 ml-[3px] text-[11px] text-gray-200 leading-snug line-clamp-3">{a.titulo}</p>
              {aviso && chip(aviso, porAceptar ? 'sigue' : a.status === 'FAILED' ? 'mal' : 'gris')}
              {(fase.requeridos?.some(q => q.clave === a.entregable?.clave && q.tipo === 'probador') || /probador visual/i.test(a.titulo)) && (
                <button onClick={e => { e.stopPropagation(); setProbador(true) }} title="Abrir el probador visual de la demo" className="text-[10px] leading-4 px-2 py-0.5 rounded-md flex-shrink-0" style={{ background: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.4)', color: '#fed7aa', fontWeight: 500 }}>Probar</button>
              )}
              {esVideo && a.creada && (
                <button onClick={e => { e.stopPropagation(); setVideo(true) }} title="Crear, ver y descargar el video de la demo" className="text-[10px] leading-4 px-2 py-0.5 rounded-md flex-shrink-0" style={{ background: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.4)', color: '#fed7aa', fontWeight: 500 }}>Video</button>
              )}
              {esSiguiente && conIA && (
                <button disabled={ocup} onClick={e => { e.stopPropagation(); trabajar() }} title={sesion ? 'Abrir la sesión de IA' : 'Iniciar con IA'} className="text-[10px] leading-4 px-2 py-0.5 rounded-md flex-shrink-0 disabled:opacity-50" style={{ background: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.4)', color: '#fed7aa', fontWeight: 500 }}>{sesion ? 'Abrir' : 'Iniciar'}</button>)}
              {hayMenu && (
                <div className="relative flex-shrink-0" onClick={e => e.stopPropagation()} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMenu(null) }} onKeyDown={e => { if (e.key === 'Escape') setMenu(null) }}>
                  <button onClick={e => { e.currentTarget.focus(); setMenu(x => (x === a.clave ? null : a.clave)) }} title="Más opciones" aria-label="Más opciones" aria-expanded={menu === a.clave}
                    className="flex items-center justify-center w-6 h-7 rounded-lg text-[#7f8a9c] hover:text-gray-200 hover:bg-white/10">{ocup ? <Loader2 size={14} className="animate-spin" /> : <MoreVertical size={14} />}</button>
                  {menu === a.clave && (
                    <div className="absolute right-0 top-full mt-1 z-20 rounded-lg py-1 whitespace-nowrap" style={{ background: '#1b2130', border: '1px solid rgba(255,255,255,0.12)' }}>
                      {conIA && <button disabled={ocup} onClick={() => { setMenu(null); trabajar() }} className={opcion}>{sesion ? <><MessageSquare size={11} /> Abrir la sesión</> : <><Play size={11} /> Iniciar con IA</>}</button>}
                      {conEliminar && <>
                        <button onClick={() => setElegirBorrar(v => !v)} aria-expanded={elegirBorrar} className={opcion}><Trash2 size={11} /> Eliminar…</button>
                        {elegirBorrar && (['diagrama', 'modelo'] as const).map(p => <button key={p} disabled={ocup} onClick={() => { setMenu(null); setElegirBorrar(false); void eliminarParte(a, p) }} className={`${opcion} pl-7`}>{p === 'diagrama' ? 'Diagrama' : 'Modelo de datos'}</button>)}
                      </>}
                      {investigar && <button onClick={() => { setMenu(null); onInvestigar?.() }} className={opcion}><Sparkles size={11} /> Investigar la empresa</button>}
                      {conReunion && <button disabled={ocup} onClick={() => { setMenu(null); setReunionDe(a) }} className={opcion}><CalendarDays size={11} /> Asignar reunión</button>}
                      {abierta && editable && <button disabled={ocup} onClick={() => { setMenu(null); setExpandida(a.clave); setCerrando(a.clave); setEvidencia(''); setError(null) }} className={opcion}><Check size={11} /> Marcar hecha</button>}
                      {hecha && a.creada && <button disabled={ocup} onClick={() => { setMenu(null); void enviar(a, 'reabrir') }} className={opcion}><Undo2 size={11} /> Reabrir</button>}
                    </div>)}
                </div>)}
            </div>

            {cerrando === a.clave && <div className="pb-2.5">{formCerrar(a)}</div>}
          </div>)
      })}
      {popup && (() => {
        const a = items.find(x => x.clave === popup)
        if (!a) return null
        const hecha = a.status === 'DONE'
        const abierta = a.creada && !hecha && a.status !== 'CANCELLED'
        const investigar = a.clave === 'ficha_cliente' && a.tipo === 'AGENTE' && !!onInvestigar && !hecha
        const reunionSinRegistrar = hecha && !!a.entregable && !a.entregable.ok && /reunion/i.test(a.entregable.clave ?? '')
        return (
          <ActividadPopup a={a} fase={fase} proyectoId={proyectoId} sesiones={sesiones} editable={editable} ocupada={ocupada === a.clave}
            conSesionIA={!investigar && !!onIniciar && !fase.requeridos?.some(q => q.clave === a.entregable?.clave && q.tipo === 'video_demo')} conInvestigar={investigar}
            conReunion={(abierta || reunionSinRegistrar) && editable && /reunion/i.test(a.entregable?.clave ?? '')}
            onCerrar={() => setPopup(null)} onAbrirSesion={id => { setPopup(null); onAbrirSesion?.(id) }}
            onIniciar={() => { setPopup(null); void iniciar(a) }}
            onMarcarHecha={() => { setPopup(null); setCerrando(a.clave); setEvidencia(''); setError(null) }}
            onReabrir={() => { setPopup(null); void enviar(a, 'reabrir') }}
            onAsignarReunion={() => { setPopup(null); setReunionDe(a) }}
            onInvestigar={() => { setPopup(null); onInvestigar?.() }}
            onCambio={() => onCambio?.()} onAbrirArtefacto={onAbrirArtefacto} onAbrirFicha={onAbrirFicha} onAbrirLead={onAbrirLead} />)
      })()}
      {error && <p className="text-[11px] text-red-300">{error}</p>}
      {video && <VideoDemo proyectoId={proyectoId} editable={editable} onCerrar={() => { setVideo(false); onCambio?.() }} />}
      {probador && <ProbadorVisual proyectoId={proyectoId} onCerrar={() => { setProbador(false); onCambio?.() }} />}
      {reunionAbierta && <ReunionPopup id={reunionAbierta} onCerrar={() => setReunionAbierta(null)} />}
      {reunionDe && <AsignarReunion proyectoId={proyectoId} faseClave={fase.clave} tituloSugerido={`${(reunionDe.entregable?.titulo ?? 'Reunión').replace(/ agendada$/i, '')} · ${fase.nombre}`.slice(0, 120)} onCerrar={() => setReunionDe(null)} onListo={async (_t, rid) => {
        const enlace = `${window.location.origin}/meetings?m=${encodeURIComponent(rid)}`
        if (reunionDe.status === 'DONE' && reunionDe.entregable) { await post(`/api/proyectos/${proyectoId}/fases/entregable`, { fase: fase.clave, clave: reunionDe.entregable.clave, ok: true, evidencia: enlace }); setReunionDe(null); onCambio?.() }
        else await enviar(reunionDe, 'completar', enlace)
      }} />}
    </div>
  )
}
