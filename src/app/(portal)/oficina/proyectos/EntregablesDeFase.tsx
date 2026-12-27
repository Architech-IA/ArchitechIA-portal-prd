'use client'

import ReunionPopup from './ReunionPopup'
import { useCallback, useEffect, useState } from 'react'
import { Check, Circle, Loader2, ExternalLink, Sparkles, Download, FileText, Upload, Eye, X } from 'lucide-react'
import type { TabKey } from '../../solutions/pilots/[id]/espacio'
import { api, post, type ArchivoEntregable, type FaseVista, type RequeridoFase, type SesionRes } from './api'
import { FORMATO, EXTENSION } from './formatos'

const fechaCorta = (v: string) => { const d = new Date(v); return isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' }) }

/** Lo mínimo que debe existir para cerrar la fase. Se comprueba solo con lo que hay en el sistema; lo que no se puede comprobar lo marca una persona con su evidencia. */
// Formatos que la IA puede producir como archivo (los demás los sube o los enlaza una persona)
const GENERABLES = ['texto', 'pdf', 'hoja', 'md', 'html', 'txt', 'csv']
// Los que se pueden leer dentro del portal; el resto se descarga
const VISIBLES = ['md', 'txt', 'csv', 'html']
const extDe = (nombre: string) => (nombre.split('.').pop() ?? '').toLowerCase()
const ESTADO_ARCHIVO: Record<string, string> = { BORRADOR: 'Borrador por revisar', ACEPTADO: 'Aceptado como evidencia', RECHAZADO: 'Rechazado' }

// El entregable de reunión guarda un enlace /meetings?m=<id>: de ahí se saca el id para abrirla sin salir del proyecto
const idReunion = (ev: string | null | undefined) => { const m = (ev ?? '').match(/[?&]m=([^&]+)/); return m ? decodeURIComponent(m[1]) : null }

export default function EntregablesDeFase({ proyectoId, fase, editable, onCambio, onAbrirArtefacto, onAbrirFicha, onAbrirLead, sesiones = [], solo, embebido = false }: {
  onAbrirLead?: () => void; sesiones?: SesionRes[]
  /** Solo este entregable (el de una actividad); con `embebido` va dentro de la actividad: sin título repetido y sin los botones de marcar, que son los de la actividad */
  solo?: string; embebido?: boolean
  proyectoId: string; fase: FaseVista; editable: boolean; onCambio: () => void; onAbrirArtefacto?: (t: TabKey) => void; onAbrirFicha?: () => void
}) {
  const [evid, setEvid] = useState<Record<string, string>>({})
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [reunionAbierta, setReunionAbierta] = useState<string | null>(null)
  const [vista, setVista] = useState<{ nombre: string; ext: string; texto: string; url: string } | null>(null)
  const lista: RequeridoFase[] = (fase.requeridos ?? []).filter(r => !solo || r.clave === solo)
  const [archivos, setArchivos] = useState<ArchivoEntregable[]>([])
  const cargarArchivos = useCallback(() => {
    api<ArchivoEntregable[]>(`/api/proyectos/${proyectoId}/entregables/archivos?fase=${fase.clave}`).then(l => setArchivos(Array.isArray(l) ? l : [])).catch(() => setArchivos([]))
  }, [proyectoId, fase.clave])
  useEffect(() => { cargarArchivos() }, [cargarArchivos])
  // La sesión más reciente de esta fase que sigue abierta: de ahí sale la conversación para redactar el entregable
  const sesionDeFase = [...sesiones].filter(s => s.faseClave === fase.clave && s.estado !== 'CERRADA' && s.estado !== 'ARCHIVADA').sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))[0]
  async function generar(r: RequeridoFase) {
    if (!sesionDeFase) { setError('Abre primero una sesión de esta fase: el entregable se redacta con su conversación.'); return }
    if (!window.confirm(`Se redactará «${r.titulo}» con la conversación de la sesión «${sesionDeFase.titulo}» y el contexto del proyecto. Quedará como BORRADOR para que lo revises. Puede tardar 1–2 minutos. ¿Continuar?`)) return
    setOcupado('gen-' + r.clave); setError('')
    try { await post(`/api/proyectos/${proyectoId}/sesiones/${sesionDeFase.id}/entregables/${r.clave}/generar`); cargarArchivos() }
    catch (er) { setError(er instanceof Error ? er.message : 'No se pudo generar') } finally { setOcupado(null) }
  }
  async function subirArchivo(r: RequeridoFase, f: File) {
    const ext = EXTENSION[r.formato]
    if (extDe(f.name) !== ext) { setError(`Este entregable espera un archivo .${ext} y el tuyo es .${extDe(f.name) || '(sin extensión)'}. Elige otro archivo o cambia el formato del entregable en la plantilla.`); return }
    setOcupado('sub-' + r.clave); setError('')
    try {
      const fd = new FormData(); fd.append('file', f)
      await api(`/api/proyectos/${proyectoId}/entregables/${fase.clave}/${r.clave}/archivo`, { method: 'POST', body: fd })
      cargarArchivos(); onCambio()
    } catch (er) { setError(er instanceof Error ? er.message : 'No se pudo subir el archivo') } finally { setOcupado(null) }
  }
  async function verArchivo(x: ArchivoEntregable) {
    const url = `/api/proyectos/${proyectoId}/entregables/archivos/${x.id}/descargar`
    setOcupado('ver-' + x.id); setError('')
    try {
      const res = await fetch(url, { credentials: 'include' })
      if (!res.ok) throw new Error('No se pudo abrir el archivo')
      setVista({ nombre: x.nombre, ext: extDe(x.nombre), texto: await res.text(), url })
    } catch (er) { setError(er instanceof Error ? er.message : 'No se pudo abrir el archivo') } finally { setOcupado(null) }
  }
  async function decidirArchivo(x: ArchivoEntregable, accion: 'aceptar' | 'rechazar') {
    setOcupado('arch-' + x.id); setError('')
    try { await post(`/api/proyectos/${proyectoId}/entregables/archivos/${x.id}/decidir`, { accion }); cargarArchivos(); if (accion === 'aceptar') onCambio() }
    catch (er) { setError(er instanceof Error ? er.message : 'No se pudo guardar') } finally { setOcupado(null) }
  }
  // Fases que se cerraron antes de que existiera esta exigencia: se muestran como referencia, sin alarmar.
  const cerrada = fase.estado === 'HECHA'
  if (!lista.length) return embebido ? null : <p className="text-[11px] text-[#7f8a9c]">Esta fase no define entregables obligatorios.</p>

  async function marcar(r: RequeridoFase, ok: boolean) {
    setOcupado(r.clave); setError('')
    try { await post(`/api/proyectos/${proyectoId}/fases/entregable`, { fase: fase.clave, clave: r.clave, ok, evidencia: (evid[r.clave] ?? r.evidencia ?? '').trim() || undefined }); onCambio() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar') } finally { setOcupado(null) }
  }

  return (
    <div className="space-y-2">
      {cerrada && lista.some(r => !r.ok) && <p className="text-[10px] text-[#7f8a9c]">Fase ya cerrada: lo que figura como pendiente no estaba registrado en el sistema (se cerró antes de exigir entregables o se hizo fuera de él).</p>}
      {reunionAbierta && <ReunionPopup id={reunionAbierta} onCerrar={() => setReunionAbierta(null)} />}
      {lista.map(r => {
        // Cada entregable se abre donde se trabaja: la ficha, el lead o el artefacto
        const abrir = r.tipo.startsWith('ficha') ? onAbrirFicha : r.tipo === 'lead_registrado' ? onAbrirLead : r.tipo === 'video_demo' ? () => window.dispatchEvent(new Event('abrir-video-demo')) : r.artefacto && onAbrirArtefacto ? () => onAbrirArtefacto(r.artefacto as TabKey) : undefined
        // Un entregable automático solo muestra su título (el detalle va en el globo al pasar el cursor, y al pulsarlo se abre donde se trabaja); lo manual conserva su evidencia y sus botones
        const compacto = !embebido && !r.manual && r.tipo !== 'documento_fase'
        return (
        <div key={r.clave} title={compacto ? [r.detalle, r.ayuda].filter(Boolean).join(' · ') : undefined} onClick={abrir ? ev => { if (!(ev.target as HTMLElement).closest('button,input,a,select,textarea')) abrir() } : undefined}
          className={`rounded-lg ${embebido ? '' : 'px-3 py-2'} empty:hidden transition-colors ${abrir ? 'cursor-pointer hover:brightness-125' : ''}`} role={abrir ? 'button' : undefined} tabIndex={abrir ? 0 : undefined}
          onKeyDown={abrir ? ev => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) abrir() } : undefined} style={embebido ? undefined : { background: r.ok ? 'rgba(16,185,129,0.08)' : 'rgba(255,255,255,0.04)', border: `1px solid ${r.ok ? 'rgba(16,185,129,0.25)' : 'rgba(255,255,255,0.06)'}` }}>
          {/* Dentro de una actividad, un documento muestra solo su botón */}
          {embebido && r.tipo !== 'documento_fase' && (() => {
            const num = (re: RegExp) => Number(r.detalle.match(re)?.[1] ?? 0)
            const filas: { nombre: string; ok: boolean; cuenta?: number; ir?: () => void }[] = r.clave === 'esbozo_arquitectura'
              ? [{ nombre: 'Diagrama', ok: r.ok || num(/(\d+) componente/) > 0, cuenta: num(/(\d+) componente/), ir: onAbrirArtefacto && (() => onAbrirArtefacto('arquitectura')) },
                 { nombre: 'Modelo de datos', ok: r.ok || num(/(\d+) entidad/) > 0, cuenta: num(/(\d+) entidad/), ir: onAbrirArtefacto && (() => onAbrirArtefacto('diseno')) }]
              : abrir ? [{ nombre: r.titulo, ok: r.ok, ir: abrir }] : []
            return filas.map(f => (
              <button key={f.nombre} type="button" onClick={f.ir} disabled={!f.ir} className="flex items-center gap-2 w-full text-left py-1 rounded-md hover:bg-white/10 transition-colors">
                {f.ok ? <Check size={13} className="text-emerald-400 flex-shrink-0" /> : <Circle size={13} className="text-amber-300 flex-shrink-0" />}
                <span className="flex-1 min-w-0 truncate text-[11px] text-gray-200">{f.nombre}</span>
                {!!f.cuenta && <span className="text-[10px] text-[#7f8a9c]">{f.cuenta}</span>}
                <ExternalLink size={11} className="text-indigo-300 flex-shrink-0" />
              </button>))
          })()}
          {embebido && r.manual && r.evidencia && <p className="text-[10px] text-gray-300 break-words">{/\/meetings\?m=/.test(r.evidencia) ? <button type="button" onClick={() => setReunionAbierta(idReunion(r.evidencia))} className="text-indigo-300 underline">Abrir la reunión</button> : /^(https?:\/\/|\/api\/)/.test(r.evidencia) ? <a href={r.evidencia} target="_blank" rel="noreferrer" className="text-indigo-300 underline">Ver evidencia</a> : r.evidencia}</p>}
          {!embebido && <div className={`flex items-start gap-2 ${embebido ? 'flex-wrap' : ''}`}>
            {r.ok ? <Check size={14} className="text-emerald-400 mt-0.5 flex-shrink-0" /> : <Circle size={14} className="text-[#6b7280] mt-0.5 flex-shrink-0" />}
            <div className={`min-w-0 flex-1 ${embebido ? 'basis-[calc(100%-30px)]' : ''}`}>
              {!embebido && <p className="text-[12px] text-gray-100 leading-snug">{r.titulo}{!compacto && <span className="ml-1 text-[9px] px-1.5 py-0.5 rounded-full align-middle" style={{ background: 'rgba(99,102,241,0.18)', color: '#a5b4fc' }} title="Formato en el que se espera este entregable">{FORMATO[r.formato] ?? r.formato}</span>}</p>}
              {embebido && !r.ok && !cerrada && <p className="text-[9px] uppercase tracking-wide text-[#7f8a9c] mb-0.5">Qué debe quedar</p>}
              {!compacto && !(embebido && r.manual && r.ok) && !(embebido && !r.ok && r.detalle.startsWith('Falta cerrar')) && <p className="text-[10px] mt-0.5" style={{ color: r.ok ? '#6ee7b7' : cerrada ? '#9ca3af' : '#fcd34d' }}>{/reunion/i.test(r.clave) && !r.ok ? 'Falta registrar la reunión: elige una con el botón «Asignar o crear reunión».' : r.detalle}{r.manual && r.ok && r.por ? ` · ${r.por}${r.en ? ` · ${fechaCorta(r.en)}` : ''}` : ''}</p>}
              {(() => { const roles = (fase.sesiones ?? []).filter(x => !!r.artefacto && x.artefactos.includes(r.artefacto as string)); return !compacto && roles.length > 0 && !r.ok && !cerrada ? <p className="text-[10px] text-indigo-300/80 mt-0.5 leading-snug" title="Sesiones de la fase que trabajan sobre este artefacto">Se produce en la sesión: {roles.map(x => x.titulo).join(' · ')}</p> : null })()}
              {!compacto && !r.ok && !cerrada && r.ayuda && !/reunion/i.test(r.clave) && <p className={`mt-0.5 leading-snug ${embebido ? 'text-[11px] text-gray-200' : 'text-[10px] text-[#7f8a9c]'}`}>{r.ayuda}</p>}
              {(() => { const acts = (fase.actividades?.items ?? []).filter(a => a.entregable?.clave === r.clave); return acts.length > 0 && !cerrada && !compacto && !embebido ? <p className="text-[10px] text-indigo-300/80 mt-0.5 leading-snug" title="Actividades de la fase que contribuyen a este entregable">Se trabaja en: {acts.map(a => a.titulo).join(' · ')}</p> : null })()}
              {r.manual && r.ok && r.evidencia && <p className="text-[10px] text-gray-300 mt-0.5 break-words">{/\/meetings\?m=/.test(r.evidencia) ? <button type="button" onClick={() => setReunionAbierta(idReunion(r.evidencia))} className="text-indigo-300 underline">Abrir la reunión asignada</button> : <>Evidencia: {/^(https?:\/\/|\/api\/)/.test(r.evidencia) ? <a href={r.evidencia} target="_blank" rel="noreferrer" className="text-indigo-300 underline">{r.evidencia}</a> : r.evidencia}</>}</p>}
            </div>
            {!compacto && r.tipo.startsWith('ficha') && onAbrirFicha && <button onClick={onAbrirFicha} className="flex items-center gap-1 text-[10px] text-indigo-300 hover:text-indigo-200 flex-shrink-0"><ExternalLink size={10} /> Abrir ficha</button>}
            {!compacto && r.artefacto && onAbrirArtefacto && <button onClick={() => onAbrirArtefacto(r.artefacto as TabKey)} className={`${embebido ? 'ml-[22px] ' : ''}flex items-center gap-1 text-[10px] text-indigo-300 hover:text-indigo-200 flex-shrink-0`}><ExternalLink size={10} /> {r.clave === 'esbozo_arquitectura' ? 'Diagrama' : 'Abrir'}</button>}
            {!compacto && r.clave === 'esbozo_arquitectura' && onAbrirArtefacto && <button onClick={() => onAbrirArtefacto('diseno')} className="flex items-center gap-1 text-[10px] text-indigo-300 hover:text-indigo-200 flex-shrink-0"><ExternalLink size={10} /> Modelo de datos</button>}
          </div>}
          {r.tipo === 'documento_fase' && (
            <div className={`flex flex-wrap items-center gap-2 ${embebido ? '' : 'mt-2 pl-6'}`}>
              <button onClick={() => window.dispatchEvent(new CustomEvent('abrir-documento', { detail: { proyectoId, fase: fase.clave, clave: r.clave, titulo: r.titulo } }))} className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg flex-shrink-0" style={{ background: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.4)', color: '#fed7aa', fontWeight: 600 }}>
                <FileText size={11} /> {editable && !cerrada ? (r.ok || r.escrito ? 'Abrir y editar el documento' : 'Escribir el documento') : 'Ver el documento'}</button>
            </div>)}
          {r.manual && editable && !cerrada && EXTENSION[r.formato] && (
            <div className="flex flex-wrap items-center gap-2 mt-2 pl-6">
              <label title={`Solo se acepta un archivo .${EXTENSION[r.formato]}. Al subirlo, el entregable y su actividad quedan listos`}
                className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg flex-shrink-0 cursor-pointer text-gray-200" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)', opacity: ocupado === 'sub-' + r.clave ? 0.5 : 1 }}>
                {ocupado === 'sub-' + r.clave ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />} {r.ok ? 'Reemplazar archivo' : `Subir archivo .${EXTENSION[r.formato]}`}
                <input type="file" accept={`.${EXTENSION[r.formato]}`} className="hidden" disabled={ocupado === 'sub-' + r.clave}
                  onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void subirArchivo(r, f) }} />
              </label>
            </div>)}
          {r.manual && editable && !r.ok && GENERABLES.includes(r.formato) && (
            <div className="flex items-center gap-2 mt-2 pl-6">
              <button disabled={ocupado === 'gen-' + r.clave} onClick={() => void generar(r)} title="La IA redacta este entregable con la conversación de la sesión y el contexto del proyecto; tú lo revisas antes de aceptarlo"
                className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg disabled:opacity-50 flex-shrink-0" style={{ background: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.4)', color: '#fed7aa', fontWeight: 600 }}>
                {ocupado === 'gen-' + r.clave ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />} {ocupado === 'gen-' + r.clave ? 'Redactando…' : 'Generar con IA'}</button>
              {!sesionDeFase && <span className="text-[10px] text-[#7f8a9c]">Necesita una sesión abierta de esta fase.</span>}
            </div>)}
          {archivos.filter(x => x.entregableClave === r.clave).slice(0, 3).map(x => (
            <div key={x.id} className="flex items-center gap-2 mt-2 pl-6 rounded-md px-2 py-1.5" style={{ background: 'rgba(255,255,255,0.04)', border: '1px dashed rgba(217,119,6,0.4)' }}>
              <FileText size={13} className="text-amber-300 flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-gray-200 truncate">{x.nombre} <span className="text-[#7f8a9c]">· {ESTADO_ARCHIVO[x.estado] ?? x.estado}</span></p>
                {x.resumen && <p className="text-[10px] text-[#7f8a9c] truncate">{x.resumen}</p>}
              </div>
              {VISIBLES.includes(extDe(x.nombre)) && <button disabled={ocupado === 'ver-' + x.id} onClick={() => void verArchivo(x)} className="flex items-center gap-1 text-[10px] text-indigo-300 hover:text-indigo-200 flex-shrink-0 disabled:opacity-50"><Eye size={10} /> Ver</button>}
              <a href={`/api/proyectos/${proyectoId}/entregables/archivos/${x.id}/descargar`} className="flex items-center gap-1 text-[10px] text-indigo-300 hover:text-indigo-200 flex-shrink-0"><Download size={10} /> Descargar</a>
              {x.estado === 'BORRADOR' && editable && !r.ok && (<>
                <button disabled={ocupado === 'arch-' + x.id} onClick={() => void decidirArchivo(x, 'aceptar')} title="Lo revisaste y sirve como evidencia del entregable" className="text-[10px] px-2 py-1 rounded-lg text-white disabled:opacity-40 flex-shrink-0" style={{ background: 'rgba(16,185,129,0.7)' }}>Aceptar</button>
                <button disabled={ocupado === 'arch-' + x.id} onClick={() => void decidirArchivo(x, 'rechazar')} className="text-[10px] px-2 py-1 rounded-lg text-gray-300 border border-white/10 disabled:opacity-40 flex-shrink-0">Rechazar</button>
              </>)}
            </div>))}
          {r.manual && editable && !embebido && (
            <div className="flex items-center gap-2 mt-2 pl-6">
              {!r.ok && <input value={evid[r.clave] ?? r.evidencia ?? ''} onChange={e => setEvid(p => ({ ...p, [r.clave]: e.target.value }))} placeholder={`Enlace (https://…) a: ${FORMATO[r.formato] ?? r.formato}`} maxLength={500}
                className="flex-1 min-w-0 rounded-md px-2 py-1 text-[11px] text-gray-200 bg-black/30 border border-white/10 outline-none focus:border-indigo-500/50" />}
              <button disabled={ocupado === r.clave || (!r.ok && !/^https?:\/\//.test((evid[r.clave] ?? r.evidencia ?? '').trim()))} onClick={() => void marcar(r, !r.ok)} className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg text-white disabled:opacity-40 flex-shrink-0"
                style={{ background: r.ok ? 'rgba(255,255,255,0.1)' : 'rgba(16,185,129,0.7)' }}>
                {ocupado === r.clave ? <Loader2 size={11} className="animate-spin" /> : null}{r.ok ? 'Desmarcar' : 'Marcar como listo'}</button>
            </div>)}
        </div>)
      })}
      {error && <p className="text-[11px] text-red-300">{error}</p>}
      {vista && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }} onClick={() => setVista(null)}>
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl overflow-hidden" style={{ background: 'rgba(15,23,42,0.97)', border: '1px solid rgba(255,255,255,0.12)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-4 py-3 border-b border-white/10">
              <FileText size={14} className="text-amber-300" /><span className="text-[13px] font-semibold text-gray-100 flex-1 truncate">{vista.nombre}</span>
              <a href={vista.url} className="flex items-center gap-1 text-[11px] text-indigo-300 hover:text-indigo-200"><Download size={11} /> Descargar</a>
              <button onClick={() => setVista(null)} aria-label="Cerrar" className="text-[#94a3b8] hover:text-white"><X size={15} /></button>
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              {vista.ext === 'html'
                ? <iframe title={vista.nombre} sandbox="" srcDoc={vista.texto} className="w-full bg-white" style={{ height: '70vh', border: 0 }} />
                : <pre className="p-4 text-[12px] text-gray-200 whitespace-pre-wrap break-words" style={{ fontFamily: vista.ext === 'md' ? 'inherit' : 'var(--font-mono, monospace)' }}>{vista.texto}</pre>}
            </div>
          </div>
        </div>)}
    </div>
  )
}
