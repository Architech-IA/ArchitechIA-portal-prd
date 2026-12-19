'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, X } from 'lucide-react'
import { api, post, put } from './api'

interface Hallazgo { gravedad?: string; pantalla?: string; problema?: string; esperado?: string; foto?: string }
interface Informe {
  estado: 'sin_probar' | 'probando' | 'con_fallos' | 'aprobada' | 'error'
  vuelta?: number
  informe?: { progreso?: string; error?: string; resumen?: string; hallazgos?: Hallazgo[] }
  tareaId?: string | null
  tarea?: string | null
  tareaEstado?: string | null
  esDemo?: boolean
}

const COLOR: Record<string, string> = { alta: '#f87171', media: '#fbbf24', baja: '#94a3b8' }

export default function ProbadorVisual({ proyectoId, onCerrar }: { proyectoId: string; onCerrar: () => void }) {
  const url = `/api/proyectos/${proyectoId}/probador`
  const [d, setD] = useState<Informe | null>(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [foto, setFoto] = useState('')
  // null = no es administrador: no ve ni configura el usuario de prueba.
  const [vars, setVars] = useState<string[] | null>(null)
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [cambiar, setCambiar] = useState(false)
  useEffect(() => { api<{ nombres: string[] }>(`/api/proyectos/${proyectoId}/variables-prueba`).then(r => setVars(r.nombres)).catch(() => setVars(null)) }, [proyectoId])
  const conAcceso = !!vars?.includes('PROBADOR_USUARIO') && vars.includes('PROBADOR_CLAVE')

  async function guardarAcceso() {
    setOcupado(true); setError('')
    const v = `/api/proyectos/${proyectoId}/variables-prueba`
    try {
      await put(v, { nombre: 'PROBADOR_USUARIO', valor: usuario.trim() })
      const r = await put<{ nombres: string[] }>(v, { nombre: 'PROBADOR_CLAVE', valor: clave })
      setVars(r.nombres); setUsuario(''); setClave(''); setCambiar(false)
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar') } finally { setOcupado(false) }
  }

  const cargar = useCallback(async () => {
    try { setD(await api<Informe>(url)) } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar') }
  }, [url])
  useEffect(() => { void cargar() }, [cargar])
  useEffect(() => {
    if (d?.estado !== 'probando') return
    const t = setInterval(() => void cargar(), 5000)
    return () => clearInterval(t)
  }, [d?.estado, cargar])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (foto) setFoto(''); else onCerrar() } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [foto, onCerrar])

  async function accion(ruta: string) {
    setOcupado(true); setError('')
    try { setD(await post<Informe>(ruta, {})) } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar') } finally { setOcupado(false) }
  }

  const hallazgos = d?.informe?.hallazgos ?? []
  const vuelta = d?.vuelta ?? 1
  const boton = 'text-[12px] font-medium px-3 py-2 rounded-lg border border-white/10 text-gray-200 hover:bg-white/10 hover:border-white/25 transition-all disabled:opacity-40'
  const naranja = 'text-[12px] font-semibold px-4 py-2 rounded-lg text-white hover:brightness-110 hover:-translate-y-px transition-all disabled:opacity-40'

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(20px)' }} onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label="Probador visual de la demo" onClick={e => e.stopPropagation()} className="w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5"
        style={{ background: 'rgba(15,23,42,0.55)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 24, backdropFilter: 'blur(40px) saturate(180%)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
        <div className="flex items-center gap-2 mb-3">
          <h2 className="flex-1 text-[15px] font-semibold text-white">Probar la demo</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors"><X size={16} /></button>
        </div>
        {error && <p role="alert" className="text-[12px] text-red-300 mb-3">{error}</p>}
        {!d && !error && <Loader2 size={18} className="animate-spin text-gray-400" />}

        {d?.estado === 'sin_probar' && <p className="text-[12px] text-[#94a3b8] mb-3">El probador abre la demo desplegada, la usa como una persona, mira las pantallas y anota lo que no cumple la spec o el Estilo visual. También se ejecuta solo después de cada despliegue.</p>}
        {d?.estado === 'probando' && <p className="flex items-center gap-2 text-[13px] text-indigo-300 mb-3"><Loader2 size={14} className="animate-spin" /> {d.informe?.progreso ?? 'Probando…'}</p>}
        {d?.estado === 'error' && <p className="text-[12px] text-red-300 mb-3">{d.informe?.error ?? 'La prueba se interrumpió. Vuelve a probar.'}</p>}
        {d?.estado === 'aprobada' && <p className="text-[13px] text-emerald-300 mb-2">No encontró fallos.</p>}
        {d?.informe?.resumen && <p className="text-[12px] text-gray-300 mb-3">{d.informe.resumen}</p>}

        {d?.estado === 'con_fallos' && (
          <ul className="space-y-2 mb-3">
            {hallazgos.map((h, i) => (
              <li key={i} className="flex gap-3 rounded-xl p-3" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)' }}>
                {h.foto && (
                  <button onClick={() => setFoto(h.foto!)} aria-label={`Ver captura del fallo ${i + 1}`} className="flex-shrink-0 rounded-lg overflow-hidden border border-white/10 hover:border-white/40 transition-colors">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`data:image/jpeg;base64,${h.foto}`} alt="" className="w-28 h-20 object-cover object-top" />
                  </button>)}
                <div className="min-w-0 text-[12px]">
                  <p className="font-semibold" style={{ color: COLOR[h.gravedad ?? 'media'] ?? COLOR.media }}>{(h.gravedad ?? 'media').toUpperCase()} · {h.pantalla}</p>
                  <p className="text-gray-100">{h.problema}</p>
                  {h.esperado && <p className="text-[#94a3b8]">Debe: {h.esperado}</p>}
                </div>
              </li>))}
          </ul>)}

        {d?.estado === 'con_fallos' && d.esDemo && <p className="text-[12px] text-amber-200 mb-3">Corrige estos puntos en la sesión de construir la demo y vuelve a probar.</p>}
        {d?.tareaId && <p className="text-[12px] text-amber-200 mb-3">Enviado a Atlas en la tarea {d.tarea} ({d.tareaEstado}). Cuando termine, integra el sprint y despliega: la demo se prueba sola otra vez.</p>}
        {d?.estado === 'con_fallos' && !d.tareaId && vuelta > 2 && <p className="text-[12px] text-amber-200 mb-3">Ya se hicieron dos vueltas de corrección. Lo que ves sigue mal: revísalo a mano.</p>}

        {vars !== null && (conAcceso && !cambiar
          ? <p className="text-[12px] text-[#94a3b8] mb-3">Usuario de prueba guardado. <button onClick={() => setCambiar(true)} className="underline hover:text-white">Cambiar</button></p>
          : <div className="rounded-xl p-3 mb-3" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)' }}>
              <p className="text-[12px] text-gray-200 mb-2">Usuario de prueba, para pasar la pantalla de ingreso. Usa uno de ejemplo, nunca uno real. La IA no ve la contraseña.</p>
              <div className="flex flex-wrap gap-2">
                <input value={usuario} onChange={e => setUsuario(e.target.value)} placeholder="Usuario o correo" autoComplete="off" className="flex-1 min-w-[140px] rounded-lg px-2.5 py-1.5 text-[12px] text-gray-100 bg-black/30 border border-white/10 outline-none" />
                <input value={clave} onChange={e => setClave(e.target.value)} type="password" placeholder="Contraseña" autoComplete="new-password" className="flex-1 min-w-[140px] rounded-lg px-2.5 py-1.5 text-[12px] text-gray-100 bg-black/30 border border-white/10 outline-none" />
                <button onClick={() => void guardarAcceso()} disabled={ocupado || !usuario.trim() || !clave} className={boton}>Guardar</button>
              </div>
            </div>)}

        <div className="flex flex-wrap items-center gap-2">
          {d && d.estado !== 'probando' && <button onClick={() => void accion(url)} disabled={ocupado} className={boton}>{d.estado === 'sin_probar' ? 'Probar ahora' : 'Probar de nuevo'}</button>}
          <div className="flex-1" />
          {d?.estado === 'con_fallos' && !d.esDemo && !d.tareaId && vuelta <= 2 && <button onClick={() => void accion(`${url}/corregir`)} disabled={ocupado} className={naranja} style={{ background: '#f26b1d' }}>Enviar a Atlas para corregir</button>}
        </div>
      </div>
      {foto && (
        <div className="fixed inset-0 z-[61] flex items-center justify-center p-6 bg-black/85 cursor-zoom-out" onClick={e => { e.stopPropagation(); setFoto('') }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/jpeg;base64,${foto}`} alt="Captura del fallo" className="max-w-full max-h-full rounded-lg" />
        </div>)}
    </div>, document.body)
}
