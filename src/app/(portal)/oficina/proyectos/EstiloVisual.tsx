'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Check, Loader2 } from 'lucide-react'
import { api, put, hace } from './api'
import Miniatura from './MiniaturaLayout'
import FuentesDemo from './FuentesDemo'
import { FONDOS, PALETAS, TIPOGRAFIAS, MOVIMIENTOS, LAYOUTS, INICIAL, codigo, cssFondo, urlFuentes, caras, fuentesDe, PERSONALIZADA, FUENTES_GOOGLE, type Archivo, type Seleccion } from './estilo'

interface Guardado { existe: boolean; seleccion?: Seleccion; actualizadoPor?: string; updatedAt?: string }

const Fondo = ({ p, capas }: { p: string; capas: number }) => <div className={`${p}-fondo`} aria-hidden="true">{Array.from({ length: capas }, (_, i) => <i key={i} />)}</div>

export default function EstiloVisual({ proyectoId, onCerrar }: { proyectoId: string; onCerrar: () => void }) {
  const [sel, setSel] = useState<Seleccion>(INICIAL)
  const [info, setInfo] = useState<Guardado | null>(null)
  const [archivos, setArchivos] = useState<Archivo[]>([])
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const base = `/api/proyectos/${proyectoId}/estilo`
  useEffect(() => {
    api<Guardado>(base).then(g => { setInfo(g); if (g.seleccion) setSel(g.seleccion) }).catch(e => setError(e instanceof Error ? e.message : 'No se pudo cargar'))
    api<Archivo[]>(`/api/proyectos/${proyectoId}/tipografias`).then(setArchivos).catch(() => setError('No se pudieron cargar las tipografías importadas'))
  }, [base, proyectoId])
  useEffect(() => {
    const t = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', t); return () => window.removeEventListener('keydown', t)
  }, [onCerrar])

  const cambiar = (c: Partial<Seleccion>) => { setSel(s => ({ ...s, ...c })); setAviso('') }
  const marca = sel.paleta.n === 'Marca del cliente'
  const elegido = LAYOUTS.find(l => l.n === sel.layout?.n)
  const tip = fuentesDe(sel)
  const aMedida = sel.tipografia === PERSONALIZADA

  async function guardar() {
    setGuardando(true); setError('')
    try { setInfo(await put<Guardado>(base, { seleccion: sel, codigo: codigo(sel, archivos) })); setAviso('Guardado. Las sesiones de este proyecto ya lo usan.') }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar') } finally { setGuardando(false) }
  }

  const chip = (on: boolean) => ({ background: on ? 'rgba(249,115,22,0.18)' : 'rgba(255,255,255,0.05)', border: `1px solid ${on ? 'rgba(249,115,22,0.7)' : 'rgba(255,255,255,0.12)'}` })
  const chipCls = 'text-[12px] px-3 py-1.5 rounded-lg text-gray-200'
  const titulo = 'text-[10px] uppercase tracking-wider text-[#7f8a9c] mb-1.5'
  const tarjeta = { background: 'var(--tarjeta)', border: '1px solid var(--borde)', borderRadius: 10, padding: 12 }

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(20px)' }} onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <link rel="stylesheet" href={urlFuentes([...new Set([...TIPOGRAFIAS.flatMap(t => [t.titulo, t.cuerpo]), ...Object.values(tip).filter(f => FUENTES_GOOGLE.includes(f))])])} />
      {archivos.length > 0 && <style>{caras(archivos, '/api/publico/fuentes/')}</style>}
      <style>{codigo(sel).replace(/@import[^\n]*\n/, '').replace(/:root\{/, '.ev-vista{').replace(/\nbody\{/, '\n.ev-vista{').replace(/h1,h2,h3\{/, '.ev-vista h3{')
        + FONDOS.map((f, i) => cssFondo(f, sel.paleta, `ev${i}`).css).join('\n')}</style>
      <div role="dialog" aria-label="Estilo visual de la demo" className="w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden" style={{ background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 24, backdropFilter: 'blur(40px) saturate(180%)', boxShadow: '0 8px 64px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-3 px-5 py-3 border-b border-white/10">
          <div className="flex-1 min-w-0">
            <h2 className="text-[15px] font-bold text-gray-100">Estilo visual de la demo</h2>
            <p className="text-[11px] text-[#7f8a9c]">{info?.existe ? `Guardado por ${info.actualizadoPor}${info.updatedAt ? `, ${hace(info.updatedAt)}` : ''}` : 'Todavía sin definir'}</p>
          </div>
          <button onClick={() => void guardar()} disabled={guardando || !info} className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-lg text-white font-semibold disabled:opacity-50" style={{ background: 'rgba(249,115,22,0.85)' }}>
            {guardando ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Guardar estilo</button>
          <button onClick={onCerrar} aria-label="Cerrar" className="text-[#94a3b8] p-1"><X size={16} /></button>
        </div>
        {(aviso || error) && <p className="px-5 py-1.5 text-[11px]" style={{ color: error ? '#fca5a5' : '#6ee7b7' }}>{error || aviso}</p>}
        <div className="flex-1 overflow-y-auto p-5 grid gap-5 lg:grid-cols-[340px_1fr] items-start">
          <div className="space-y-4">
            <div><p className={titulo}>Distribución de pantalla (layout)</p>
              <div className="grid grid-cols-2 gap-1.5">{LAYOUTS.map(l => (
                <button key={l.n} onClick={() => cambiar({ layout: { n: l.n, d: l.d } })} aria-pressed={sel.layout?.n === l.n} title={l.d} className="rounded-lg p-1.5 text-left" style={chip(sel.layout?.n === l.n)}>
                  <Miniatura l={l} color={sel.paleta.colores[0]} />
                  <span className="block mt-1 text-[11px] font-medium text-gray-200">{l.n}</span>
                  <span className="block text-[10px] text-[#7f8a9c]">{l.uso}</span>
                </button>))}
                <button onClick={() => cambiar({ layout: undefined })} aria-pressed={!sel.layout} className="rounded-lg p-1.5 text-left" style={chip(!sel.layout)}>
                  <span className="block text-[11px] font-medium text-gray-200">Sin preferencia</span>
                  <span className="block text-[10px] text-[#7f8a9c]">La IA decide</span>
                </button></div></div>
            <div><p className={titulo}>Fondo</p>
              <div className="grid grid-cols-4 gap-1.5">{FONDOS.map((f, i) => (
                <button key={f} onClick={() => cambiar({ fondo: f })} aria-pressed={sel.fondo === f} className="relative h-14 rounded-lg overflow-hidden" style={{ outline: sel.fondo === f ? '2px solid #f97316' : 'none', outlineOffset: 1 }}>
                  <Fondo p={`ev${i}`} capas={cssFondo(f, sel.paleta).capas} />
                  <span className="absolute left-1.5 bottom-1 text-[11px] font-medium" style={{ color: sel.paleta.texto }}>{f}</span>
                </button>))}</div></div>
            <div><p className={titulo}>Paleta</p>
              <div className="flex flex-wrap gap-1.5">{[...PALETAS, marca ? sel.paleta : { ...sel.paleta, n: 'Marca del cliente' }].map(p => (
                <button key={p.n} onClick={() => cambiar({ paleta: p })} className={`${chipCls} flex items-center gap-1.5`} style={chip(sel.paleta.n === p.n)}>
                  {p.colores.map((c, i) => <span key={i} className="w-2.5 h-2.5 rounded-full" style={{ background: c }} />)}{p.n}</button>))}</div>
              {marca && (
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-gray-300">
                  {(['Principal', 'Secundario', 'Acento'] as const).map((n, i) => (
                    <label key={n} className="flex items-center gap-1">{n}<input type="color" value={sel.paleta.colores[i]} onChange={e => { const colores = [...sel.paleta.colores] as [string, string, string]; colores[i] = e.target.value; cambiar({ paleta: { ...sel.paleta, colores } }) }} /></label>))}
                  <label className="flex items-center gap-1">Fondo<input type="color" value={sel.paleta.fondo} onChange={e => cambiar({ paleta: { ...sel.paleta, fondo: e.target.value } })} /></label>
                  <button onClick={() => cambiar({ paleta: { ...sel.paleta, oscuro: !sel.paleta.oscuro, texto: sel.paleta.oscuro ? '#0f172a' : '#f1f5f9' } })} className="underline text-indigo-300">Texto {sel.paleta.oscuro ? 'claro' : 'oscuro'} (cambiar)</button>
                </div>)}</div>
            <div><p className={titulo}>Tipografía</p>
              <div className="flex flex-wrap gap-1.5">{TIPOGRAFIAS.map(t => <button key={t.n} onClick={() => cambiar({ tipografia: t.n })} className={chipCls} style={{ ...chip(sel.tipografia === t.n), fontFamily: `'${t.titulo}'` }}>{t.n}</button>)}
                <button onClick={() => cambiar({ tipografia: PERSONALIZADA, fuentes: sel.fuentes ?? tip })} aria-pressed={aMedida} className={chipCls} style={chip(aMedida)}>{PERSONALIZADA}</button></div>
              {aMedida && <FuentesDemo proyectoId={proyectoId} fuentes={tip} archivos={archivos} onFuentes={fuentes => cambiar({ fuentes })} onArchivos={setArchivos} />}</div>
            <div><p className={titulo}>Movimiento</p>
              <div className="flex flex-wrap gap-1.5">{MOVIMIENTOS.map(m => <button key={m} onClick={() => cambiar({ movimiento: m })} className={chipCls} style={chip(sel.movimiento === m)}>{m}</button>)}</div></div>
          </div>
          <div className="lg:sticky lg:top-0">
            {elegido && (
              <div className="mb-3"><p className={titulo}>Distribución: {elegido.n}</p>
                <Miniatura l={elegido} color={sel.paleta.colores[0]} />
                <p className="mt-1.5 text-[11px] text-gray-400">{elegido.d}</p></div>)}
            <p className={titulo}>Vista previa (datos de ejemplo)</p>
            <div className="ev-vista relative rounded-xl overflow-hidden" style={{ minHeight: 360 }}>
              <Fondo p="ev" capas={cssFondo(sel.fondo, sel.paleta).capas} />
              <div className="relative p-5" style={{ color: 'var(--texto)', fontFamily: `'${tip.cuerpo}'` }}>
                <div className="flex justify-between flex-wrap gap-2 text-[12px]"><span className="font-medium">Tu producto</span><span>Inicio · Clientes · Reportes</span></div>
                <h3 className="text-[28px] mt-6 mb-1">Resumen del mes</h3>
                <p className="text-[13px] opacity-85">42 pendientes vencen en los próximos 15 días.</p>
                <div className="grid grid-cols-3 gap-2.5 my-5">{[['Pendientes', '42'], ['En gestión', '18'], ['Cerrados', '67%']].map(([n, v]) => (
                  <div key={n} style={tarjeta}><p className="text-[12px]">{n}</p><p className="text-[24px]" style={{ fontFamily: `'${tip.cifras}'`, fontVariantNumeric: 'tabular-nums' }}>{v}</p></div>))}</div>
                <span className="inline-block text-[13px] font-medium px-4 py-2 rounded-lg" style={{ background: 'var(--color-1)', color: '#fff' }}>Acción principal</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>, document.body)
}
