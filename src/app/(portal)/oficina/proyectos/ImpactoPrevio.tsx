'use client'

import { useEffect, useState } from 'react'
import { api } from './api'

interface Previo { aprobado: boolean; afectados: { tipo: string; ref: string; titulo: string }[]; requisitos: { id: string; texto: string; motivo: string }[] }

/** A qué afecta aceptar un cambio, para verlo antes de decidir. `consulta`: `propuesta=<id>` o `entregable=<clave>&fase=<clave>`. */
export default function ImpactoPrevio({ proyectoId, consulta }: { proyectoId: string; consulta: string }) {
  const [d, setD] = useState<Previo | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let vivo = true
    setD(null); setError(false)
    api<Previo>(`/api/proyectos/${proyectoId}/impactos/previo?${consulta}`).then(r => { if (vivo) setD(r) }).catch(() => { if (vivo) setError(true) })
    return () => { vivo = false }
  }, [proyectoId, consulta])
  if (error) return <p className="text-[11px] text-[#9ca3af]">No se pudo calcular a qué afecta este cambio.</p>
  if (!d) return <p className="text-[11px] text-[#9ca3af]">Calculando a qué afecta…</p>
  return (
    <div className="text-[11px] text-[#9ca3af] space-y-0.5">
      {d.aprobado && <p className="text-amber-200">Esto ya estaba aprobado: solo un administrador puede aceptar el cambio.</p>}
      {d.requisitos.length > 0 && <p>Requisitos que cambian: {d.requisitos.map(r => `${r.motivo.toLowerCase()} «${r.texto}»`).join('; ')}</p>}
      <p>{d.afectados.length ? <>Si lo aceptas, quedará por revisar: <span className="text-gray-200">{d.afectados.map(a => a.titulo).join(', ')}</span></> : 'No hay nada hecho que dependa de esto.'}</p>
    </div>
  )
}
