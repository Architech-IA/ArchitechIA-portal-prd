'use client'

import { useMemo, useState } from 'react'
import { Lock, Plus, Search } from 'lucide-react'
import { ETIQUETA_TIPO, type TipoSesion } from '@/lib/proyectos/tipos'
import { hace, type FaseVista, type SesionRes } from './api'

// Todas las sesiones del proyecto, agrupadas por fase (la más avanzada primero), con buscador y filtros.
const ESTADOS = [['todas', 'Todas'], ['activas', 'Activas'], ['cerradas', 'Cerradas']] as const
const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function ListaSesiones({ sesiones, fases, faseActual, onAbrir, onNueva }: {
  sesiones: SesionRes[]; fases: FaseVista[]; faseActual?: string | null; onAbrir: (s: SesionRes) => void; onNueva: () => void
}) {
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'todas' | 'activas' | 'cerradas'>('todas')
  const [fase, setFase] = useState('')
  const faseDe = (s: SesionRes) => fases.find(f => f.clave === s.faseClave)
  const origen = (s: SesionRes) => {
    const f = faseDe(s)
    if (s.actividadClave) return f?.actividades.items.find(a => a.clave === s.actividadClave)?.titulo ?? 'Actividad'
    return (s.rol && f?.sesiones?.find(r => r.clave === s.rol)?.titulo) || (ETIQUETA_TIPO[s.tipo as TipoSesion] ?? s.tipo)
  }
  const grupos = useMemo(() => {
    const q = plano(texto.trim())
    const v = sesiones.filter(s => (estado === 'todas' || (s.estado === 'ACTIVA') === (estado === 'activas')) && (!fase || (faseDe(s)?.clave ?? '-') === fase) && (!q || plano(`${s.titulo} ${origen(s)} ${s.creadaPorNombre}`).includes(q)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    return [...[...fases].reverse().map(f => ({ k: f.clave, t: `${f.numero}. ${f.nombre}`, l: v.filter(s => s.faseClave === f.clave) })), { k: '-', t: 'Sin fase', l: v.filter(s => !faseDe(s)) }].filter(g => g.l.length)
  }, [sesiones, fases, texto, estado, fase]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <h2 className="text-[15px] font-semibold text-gray-100 mr-2">Sesiones del proyecto</h2>
          <label className="flex items-center gap-2 flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-black/30 border border-white/10 focus-within:border-indigo-400/60">
            <Search size={13} className="text-[#7f8a9c] flex-shrink-0" />
            <input value={texto} onChange={e => setTexto(e.target.value)} aria-label="Buscar sesión" placeholder="Buscar por nombre, actividad o persona" className="w-full bg-transparent text-[12px] text-gray-100 outline-none" />
          </label>
          <select aria-label="Fase" value={fase} onChange={e => setFase(e.target.value)} className="text-[12px] text-gray-200 px-2 py-1.5 rounded-lg border border-white/10 outline-none" style={{ background: '#111827', colorScheme: 'dark' }}>
            <option value="">Todas las fases</option>
            {fases.filter(f => sesiones.some(s => s.faseClave === f.clave)).map(f => <option key={f.clave} value={f.clave}>{f.numero}. {f.nombre}</option>)}
            {sesiones.some(s => !faseDe(s)) && <option value="-">Sin fase</option>}
          </select>
          {ESTADOS.map(([k, t]) => (
            <button key={k} onClick={() => setEstado(k)} aria-pressed={estado === k} className="text-[11px] px-2.5 py-1 rounded-full transition-colors"
              style={estado === k ? { background: 'rgba(99,102,241,0.25)', color: '#c7d2fe' } : { background: 'rgba(255,255,255,0.05)', color: '#9ca3af' }}>{t}</button>))}
          <button onClick={onNueva} className="flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-lg text-white hover:brightness-110" style={{ background: 'rgba(99,102,241,0.85)' }}><Plus size={13} /> Nueva sesión</button>
        </div>
        {grupos.map(g => (
          <section key={g.k} className="mb-5">
            <h3 className="text-[12px] font-semibold text-gray-300 mb-1">{g.t}{g.k === faseActual ? ' · fase actual' : ''} <span className="font-normal text-[#7f8a9c]">({g.l.length})</span></h3>
            {g.l.map(s => {
              const o = origen(s), activa = s.estado === 'ACTIVA'
              return (
                <button key={s.id} onClick={() => onAbrir(s)} className="w-full flex items-center gap-3 px-2 py-2.5 text-left border-b border-white/5 rounded-md hover:bg-white/5">
                  <span aria-hidden className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: activa ? '#818cf8' : '#34d399' }} />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5 text-[13px] text-gray-100"><span className="truncate">{s.titulo}</span>{s.privada && <Lock size={11} aria-label="Privada" className="text-amber-400 flex-shrink-0" />}</span>
                    <span className="block text-[11px] text-[#94a3b8] truncate">{o !== s.titulo ? `${o} · ` : ''}{s.creadaPorNombre} · {s.mensajes} mensaje{s.mensajes === 1 ? '' : 's'}</span>
                  </span>
                  <span className="text-[11px] text-[#94a3b8] flex-shrink-0" title={new Date(s.updatedAt).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}>{hace(s.updatedAt)}</span>
                  <span className="text-[11px] w-14 text-right flex-shrink-0" style={{ color: activa ? '#a5b4fc' : '#6ee7b7' }}>{activa ? 'Activa' : 'Cerrada'}</span>
                </button>)
            })}
          </section>))}
        {!grupos.length && <p className="text-[12px] text-[#7f8a9c] py-10 text-center">{sesiones.length ? 'Ninguna sesión coincide con la búsqueda.' : 'Este proyecto todavía no tiene sesiones.'}</p>}
      </div>
    </div>
  )
}
