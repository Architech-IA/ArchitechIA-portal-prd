'use client'

import { useState } from 'react'
import { Loader2, Play } from 'lucide-react'
import { hace, type FaseVista, type SesionRes } from './api'

// Todas las sesiones de una fase en una lista: de actividad, de rol y libres. Los roles que aún no empiezan se pueden iniciar desde aquí.
type Filtro = 'todas' | 'activas' | 'cerradas'

export default function SesionesDeFase({ fase, sesiones, creandoRol, onIniciarRol, onAbrir }: {
  fase: FaseVista; sesiones: SesionRes[]; creandoRol: string | null
  onIniciarRol: (fase: string, rol: string) => void; onAbrir: (s: SesionRes) => void
}) {
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const propias = sesiones.filter(s => s.faseClave === fase.clave && s.tipo !== 'BITACORA' && s.estado !== 'ARCHIVADA')
    .sort((a, b) => (a.estado === 'ACTIVA' ? 0 : 1) - (b.estado === 'ACTIVA' ? 0 : 1) || b.updatedAt.localeCompare(a.updatedAt))
  const visibles = propias.filter(s => filtro === 'todas' || (filtro === 'activas' ? s.estado === 'ACTIVA' : s.estado !== 'ACTIVA'))
  const rolesSinEmpezar = filtro === 'todas' ? (fase.sesiones ?? []).filter(r => !propias.some(s => s.rol === r.clave)) : []
  const tipoDe = (s: SesionRes) => {
    if (s.actividadClave) return 'Actividad'
    return s.rol ? 'Rol' : 'Libre'
  }
  const chip = (t: string, bg: string, c: string) => <span className="text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0" style={{ background: bg, color: c }}>{t}</span>
  const filtros: { k: Filtro; t: string }[] = [{ k: 'todas', t: 'Todas' }, { k: 'activas', t: 'Activas' }, { k: 'cerradas', t: 'Cerradas' }]
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-1.5 pb-2">
        {filtros.map(f => (
          <button key={f.k} onClick={() => setFiltro(f.k)} aria-pressed={filtro === f.k} className="text-[11px] px-2.5 py-1 rounded-full transition-colors"
            style={filtro === f.k ? { background: 'rgba(99,102,241,0.25)', color: '#c7d2fe' } : { background: 'rgba(255,255,255,0.05)', color: '#9ca3af' }}>{f.t}</button>))}
      </div>
      <div>
        {visibles.map(s => (
          <div key={s.id} className="py-2.5 border-b border-white/5">
            <p className="text-[12px] text-gray-100 font-medium leading-snug">{s.titulo}</p>
            <p className="text-[11px] text-[#7f8a9c] mt-0.5">{tipoDe(s)} · {s.mensajes} mensajes · {hace(s.updatedAt)}</p>
            <div className="flex items-center gap-2 mt-1.5">
              {s.estado === 'ACTIVA' ? chip('activa', 'rgba(99,102,241,0.22)', '#c7d2fe') : chip('cerrada', 'rgba(16,185,129,0.16)', '#6ee7b7')}
              <span className="flex-1" />
              <button onClick={() => onAbrir(s)} className="text-[11px] px-2.5 py-1 rounded-lg text-gray-200 hover:bg-white/10 flex-shrink-0" style={{ border: '1px solid rgba(255,255,255,0.12)' }}>{s.estado === 'ACTIVA' ? 'Abrir' : 'Ver'}</button>
            </div>
          </div>))}
        {rolesSinEmpezar.map(r => (
          <div key={r.clave} className="py-2.5 border-b border-white/5">
            <p className="text-[12px] text-gray-100 font-medium leading-snug">{r.titulo}</p>
            <p className="text-[11px] text-[#7f8a9c] mt-0.5">Rol · sin empezar</p>
            <div className="flex items-center gap-2 mt-1.5">
            {chip('pendiente', 'rgba(255,255,255,0.07)', '#9ca3af')}
            <span className="flex-1" />
            <button disabled={creandoRol === r.clave} onClick={() => onIniciarRol(fase.clave, r.clave)} className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg text-white disabled:opacity-50 flex-shrink-0" style={{ background: 'rgba(99,102,241,0.75)' }}>
              {creandoRol === r.clave ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />} Iniciar</button>
            </div>
          </div>))}
        {visibles.length === 0 && rolesSinEmpezar.length === 0 && <p className="text-[12px] text-[#7f8a9c] py-8 text-center">No hay sesiones {filtro === 'activas' ? 'activas' : filtro === 'cerradas' ? 'cerradas' : ''} en esta fase.</p>}
      </div>
    </div>
  )
}
