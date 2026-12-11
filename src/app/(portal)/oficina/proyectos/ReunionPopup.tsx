'use client'

import { useEffect, useState } from 'react'
import MeetingHub, { type HubMeeting } from '../../meetings/MeetingHub'

// Abre la ventana de una reunión sin salir del proyecto (la misma que usa Calendar, pero encima de la fase).
type Reu = HubMeeting & { status?: string }

export default function ReunionPopup({ id, onCerrar }: { id: string; onCerrar: () => void }) {
  const [m, setM] = useState<Reu | null>(null)
  const [users, setUsers] = useState<{ id: string; name: string; email: string; role: string }[]>([])
  const [clientes, setClientes] = useState<{ id: string; nombre: string; contacto: string; email: string }[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let vivo = true
    Promise.all([
      fetch('/api/meetings').then(r => r.json()),
      fetch('/api/users').then(r => r.json()),
      fetch('/api/clientes').then(r => r.json()),
    ]).then(([ms, u, c]) => {
      if (!vivo) return
      const hallada = (Array.isArray(ms) ? ms : []).find((x: Reu) => x.id === id)
      if (!hallada) { setError('No se encontró la reunión (puede haberse eliminado).'); return }
      setM(hallada); setUsers(Array.isArray(u) ? u : []); setClientes(Array.isArray(c) ? c : [])
    }).catch(() => { if (vivo) setError('No se pudo cargar la reunión.') })
    return () => { vivo = false }
  }, [id])

  if (error) return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.6)' }} onClick={onCerrar}>
      <div className="rounded-xl px-5 py-4 text-[12px] text-gray-200" style={{ background: '#0b0b1a', border: '1px solid rgba(255,255,255,0.1)' }} onClick={e => e.stopPropagation()}>
        {error} <button onClick={onCerrar} className="ml-2 underline text-indigo-300">Cerrar</button>
      </div>
    </div>)
  if (!m) return null

  return (
    <MeetingHub
      key={m.id}
      meeting={m}
      users={users}
      clientes={clientes}
      onClose={onCerrar}
      onToggleStatus={async () => {
        const nuevo = m.status === 'COMPLETED' ? 'SCHEDULED' : 'COMPLETED'
        const res = await fetch(`/api/meetings/${m.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: nuevo }) })
        if (res.ok) setM(await res.json())
      }}
      onHubSaved={(_id, hub) => setM(p => (p ? { ...p, hub } : p))}
      onActaChanged={u => setM(p => (p ? { ...p, actaFile: u.actaFile, actaFileName: u.actaFileName } : p))}
      onMeetingUpdated={u => setM(p => (p ? ({ ...p, ...u } as Reu) : p))}
    />
  )
}
