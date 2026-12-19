'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, MessageSquare, Play, Check, Undo2, CalendarDays, Sparkles, Loader2, CircleDashed, CheckCircle2, ArrowRight } from 'lucide-react'
import EntregablesDeFase from './EntregablesDeFase'
import type { FaseActividadVista, FaseVista, SesionRes } from './api'

// Popup de una actividad de la fase: su estado, su sesión con la IA (iniciar o gestionar la que ya existe), su entregable y sus acciones.

const hace = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (m < 60) return `hace ${m} min`
  const h = Math.round(m / 60)
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`
}

const ESTADO: Record<string, string> = { BACKLOG: 'En cola', IN_PROGRESS: 'En curso', DONE: 'Hecha', FAILED: 'Fallida', BLOCKED: 'Bloqueada', CANCELLED: 'Cancelada' }

export default function ActividadPopup({ a, fase, proyectoId, sesiones, editable, ocupada, conSesionIA, conReunion, conInvestigar, onCerrar, onAbrirSesion, onIniciar, onMarcarHecha, onReabrir, onAsignarReunion, onInvestigar, onCambio, onAbrirArtefacto, onAbrirFicha, onAbrirLead }: {
  a: FaseActividadVista; fase: FaseVista; proyectoId: string; sesiones: SesionRes[]
  editable: boolean; ocupada: boolean; conSesionIA: boolean; conReunion: boolean; conInvestigar: boolean
  onCerrar: () => void; onAbrirSesion: (id: string) => void; onIniciar: () => void
  onMarcarHecha: () => void; onReabrir: () => void; onAsignarReunion: () => void; onInvestigar: () => void
  onCambio: () => void
  onAbrirArtefacto?: React.ComponentProps<typeof EntregablesDeFase>['onAbrirArtefacto']
  onAbrirFicha?: () => void; onAbrirLead?: () => void
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onCerrar])

  const hecha = a.status === 'DONE'
  const abierta = a.creada && !hecha && a.status !== 'CANCELLED'
  const propias = sesiones.filter(s => s.faseClave === fase.clave && s.actividadClave === a.clave && s.estado !== 'ARCHIVADA')
  const activa = propias.find(s => s.estado === 'ACTIVA')
  const previas = propias.filter(s => s.estado !== 'ACTIVA').sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))
  const estado = hecha ? 'Hecha' : ESTADO[a.status ?? ''] ?? (a.creada ? 'Pendiente' : 'Aún no creada')
  const chip = 'text-[11px] px-2 py-0.5 rounded-full'
  const btn = 'flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-lg text-gray-100 hover:bg-white/10 disabled:opacity-50'
  const borde = { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.16)' }
  const titulo = 'text-[10px] font-semibold uppercase tracking-[0.14em] text-indigo-200/60 mt-5 mb-2'
  const vidrio = { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)', boxShadow: '0 1px 0 rgba(255,255,255,0.06) inset' }

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(20px) saturate(160%)', WebkitBackdropFilter: 'blur(20px) saturate(160%)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 80, padding: 16 }} onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label={a.titulo} onClick={e => e.stopPropagation()} className="w-full rounded-2xl p-5" style={{ maxWidth: 560, maxHeight: '88vh', overflowY: 'auto', position: 'relative', background: 'linear-gradient(145deg, rgba(30,27,60,0.62), rgba(14,10,28,0.55))', backdropFilter: 'blur(48px) saturate(200%)', WebkitBackdropFilter: 'blur(48px) saturate(200%)', border: '1px solid rgba(255,255,255,0.12)', boxShadow: '0 0 0 0 1px rgba(255,255,255,0.06) inset, 0 40px 80px rgba(0,0,0,0.65), 0 0 60px rgba(99,102,241,0.12)', animation: 'liquidModalIn 0.25s cubic-bezier(0.34,1.56,0.64,1) both' }}>
        <div className="flex items-start gap-3 pb-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={hecha ? { background: 'rgba(16,185,129,0.16)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.3)' } : { background: 'rgba(99,102,241,0.18)', color: '#c7d2fe', border: '1px solid rgba(99,102,241,0.35)' }}>{hecha ? <CheckCircle2 size={19} /> : a.tipo === 'AGENTE' ? <Sparkles size={19} /> : <CircleDashed size={19} />}</span>
          <div className="flex-1 min-w-0">
            <p className="text-[16px] font-medium text-gray-100 leading-snug">{a.titulo}</p>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className={chip} style={hecha ? { background: 'rgba(16,185,129,0.16)', color: '#6ee7b7' } : a.status === 'IN_PROGRESS' ? { background: 'rgba(99,102,241,0.25)', color: '#c7d2fe' } : { background: 'rgba(255,255,255,0.07)', color: '#9ca3af' }}>{estado}</span>
              <span className={chip} style={{ background: 'rgba(255,255,255,0.07)', color: '#9ca3af' }}>{a.tipo === 'AGENTE' ? 'Agente' : 'Persona'}</span>
              <span className={chip} style={{ background: 'rgba(255,255,255,0.07)', color: '#9ca3af' }}>Fase {fase.numero} · {fase.nombre}</span>
            </div>
          </div>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1 rounded-lg text-[#9ca3af] hover:text-gray-100 hover:bg-white/10"><X size={16} /></button>
        </div>

        {conSesionIA && (
          <>
            <p className={titulo}>Sesión de esta actividad</p>
            {activa ? (
              <div className="rounded-xl p-3" style={vidrio}>
                <div className="flex items-center gap-2.5">
                  <MessageSquare size={16} className="text-indigo-300 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-gray-100 truncate">{activa.titulo}</p>
                    <p className="text-[11px] text-[#9ca3af]">{activa.mensajes} mensajes · {hace(activa.updatedAt)} · {activa.creadaPorNombre}</p>
                  </div>
                  <span className={chip} style={{ background: 'rgba(99,102,241,0.25)', color: '#c7d2fe' }}>en curso</span>
                </div>
                <button onClick={() => onAbrirSesion(activa.id)} className="mt-2.5 flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-lg text-white" style={{ background: 'rgba(99,102,241,0.8)' }}><ArrowRight size={13} /> Abrir sesión</button>
                <p className="text-[11px] text-[#7f8a9c] mt-2">Solo puede haber una sesión activa por actividad. La sesión se cierra desde su chat.</p>
              </div>
            ) : abierta ? (
              <div className="rounded-xl p-4 text-center" style={vidrio}>
                <Sparkles size={20} className="mx-auto text-[#7f8a9c]" />
                <p className="text-[13px] font-medium text-gray-100 mt-1.5">Sin sesión todavía</p>
                <p className="text-[11px] text-[#9ca3af] mt-0.5 mb-3">Se crea una sesión propia con su rol, su lista de cierre y sus permisos.</p>
                <button disabled={ocupada} onClick={onIniciar} className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-lg text-white disabled:opacity-50" style={{ background: 'rgba(99,102,241,0.8)' }}>
                  {ocupada ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Iniciar con IA</button>
              </div>
            ) : <p className="text-[12px] text-[#9ca3af]">{hecha ? 'La actividad está hecha. Reábrela para iniciar una sesión nueva.' : 'La actividad todavía no está disponible.'}</p>}

            <p className={titulo}>Sesiones anteriores</p>
            {previas.length ? previas.map(s => (
              <button key={s.id} onClick={() => onAbrirSesion(s.id)} className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 mb-1 text-left hover:bg-white/10" style={{ background: 'rgba(255,255,255,0.03)' }}>
                <CheckCircle2 size={13} className="text-emerald-400 flex-shrink-0" />
                <span className="flex-1 min-w-0 text-[12px] text-gray-200 truncate">{s.titulo}</span>
                <span className="text-[11px] text-[#7f8a9c]">{s.mensajes} mensajes · {hace(s.updatedAt)}</span>
              </button>
            )) : <p className="text-[12px] text-[#9ca3af]">Ninguna todavía. Las sesiones cerradas aparecen aquí y se pueden consultar.</p>}
          </>
        )}

        {a.entregable && (
          <>
            <p className={titulo}>Entregable</p>
            <div className="rounded-xl p-3" style={vidrio}><EntregablesDeFase key={a.entregable.clave} proyectoId={proyectoId} fase={fase} editable={editable} solo={a.entregable.clave} embebido onCambio={onCambio} onAbrirArtefacto={onAbrirArtefacto} onAbrirFicha={onAbrirFicha} onAbrirLead={onAbrirLead} sesiones={sesiones} /></div>
          </>
        )}

        {(conInvestigar || conReunion || (abierta && editable) || (hecha && a.creada)) && (
          <div className="flex flex-wrap items-center gap-2 mt-6 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            {abierta && editable && <button disabled={ocupada} onClick={onMarcarHecha} className={btn} style={{ background: 'rgba(16,185,129,0.22)', border: '1px solid rgba(16,185,129,0.45)', color: '#a7f3d0' }}><Check size={13} /> Marcar hecha</button>}
            {hecha && a.creada && <button disabled={ocupada} onClick={onReabrir} className={btn} style={borde}><Undo2 size={13} /> Reabrir</button>}
            {conReunion && <button disabled={ocupada} onClick={onAsignarReunion} className={btn} style={borde}><CalendarDays size={13} /> Asignar reunión</button>}
            {conInvestigar && <button onClick={onInvestigar} className={btn} style={borde}><Sparkles size={13} /> Investigar la empresa</button>}
            {!hecha && !abierta && <CircleDashed size={13} className="text-[#7f8a9c]" />}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
