'use client'

import { useCallback, useEffect, useState } from 'react'
import { Building2, BarChart3, FileText, Palette, ScanEye } from 'lucide-react'
import ProbadorVisual from './ProbadorVisual'
import EstiloVisual from './EstiloVisual'
import { api } from './api'
import TipoProyecto from './TipoProyecto'
import { CLAVE_DE_TAB, PUNTO_ESTADO, ETIQUETA_ESTADO, type ArtefactoMeta, type TabKey } from '../../solutions/pilots/[id]/espacio'
import { TITULO_DE_TAB, ICONO_DE_TAB } from '../../solutions/pilots/[id]/ArbolArtefactos'

interface DocFase { fase: string; clave: string; titulo: string; version: number; chars: number; propuesta: boolean; updatedAt: string }

const GRUPOS: { titulo: string; items: TabKey[] }[] = [
  { titulo: 'Documentos', items: ['prd', 'diseno', 'plan-ejec', 'plan'] },
  { titulo: 'Diagramas y tiempos', items: ['arquitectura', 'diagramas', 'cronograma'] },
  { titulo: 'Control', items: ['riesgos', 'cumplimiento', 'cambios'] },
  { titulo: 'Cierre', items: ['revision', 'entrega', 'codigo'] },
]

/** Los artefactos del proyecto como lista agrupada: estado, propuestas del motor y comentarios abiertos de cada uno. */
export default function PanelArtefactos({ activo, onIr, meta, ficha, onAbrirFicha, proyecto }: {
  activo: TabKey | null; onIr: (t: TabKey) => void; meta: Record<string, ArtefactoMeta>
  ficha?: { nombre: string; ok: number; total: number } | null; onAbrirFicha?: () => void
  proyecto?: { id: string; tipo: string; onCambio: () => void; avisos: number; onResumen: () => void; estiloDisponible: boolean } | null
}) {
  const completa = !!ficha && ficha.ok === ficha.total
  const [docs, setDocs] = useState<DocFase[]>([])
  const [verEstilo, setVerEstilo] = useState(false)
  const [verProbador, setVerProbador] = useState(false)
  const pid = proyecto?.id
  // «Probar la demo» solo tiene sentido con la demo publicada.
  const [demoViva, setDemoViva] = useState(false)
  useEffect(() => {
    setDemoViva(false)
    if (pid) api<{ deployStatus?: string | null; demoStatus?: string | null }>(`/api/proyectos/${pid}/deploy`).then(d => setDemoViva(d?.deployStatus === 'LIVE' || d?.demoStatus === 'LIVE')).catch(() => {})
  }, [pid, activo])
  const cargarDocs = useCallback(() => { if (pid) api<DocFase[]>(`/api/proyectos/${pid}/documentos`).then(l => setDocs(Array.isArray(l) ? l : [])).catch(() => setDocs([])) }, [pid])
  useEffect(() => { cargarDocs() }, [cargarDocs])
  return (
    <div className="p-3 space-y-3" role="tablist" aria-label="Artefactos del proyecto">
      {proyecto && (
        <div>
          <p className="text-[9px] uppercase tracking-wider text-[#6b7280] mb-1">Proyecto</p>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 px-0.5"><span className="text-[11px] text-[#7f8a9c]">Tipo</span><TipoProyecto proyectoId={proyecto.id} tipo={proyecto.tipo} onCambio={proyecto.onCambio} /></div>
            <button onClick={proyecto.onResumen} title="Resumen: avance, avisos y costo del proyecto" className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12px] transition-colors"
              style={proyecto.avisos > 0 ? { background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.3)', color: '#fcd34d' } : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#cbd5e1' }}>
              <BarChart3 size={13} className="flex-shrink-0 opacity-80" />
              <span className="flex-1 truncate">Resumen</span>
              {proyecto.avisos > 0 && <span className="text-[9px] px-1.5 rounded-full bg-amber-500/25 text-amber-300" title={proyecto.avisos + ' aviso(s) abiertos'}>{proyecto.avisos}</span>}
            </button>
            <button onClick={() => setVerEstilo(true)} disabled={!proyecto.estiloDisponible} title={proyecto.estiloDisponible ? 'Fondo, paleta, tipografía y movimiento de la demo' : 'Se elige en las fases 3 (Diagnóstico) y 4 (Demo)'} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12px] disabled:opacity-40 disabled:cursor-not-allowed" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#cbd5e1' }}>
              <Palette size={13} className="flex-shrink-0 opacity-80" />
              <span className="flex-1 truncate">Estilo visual</span>
            </button>
            <button onClick={() => setVerProbador(true)} disabled={!demoViva} title={demoViva ? 'Usa la demo desplegada y anota lo que no cumple la spec' : 'Disponible cuando la demo esté desplegada'} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12px] disabled:opacity-40 disabled:cursor-not-allowed" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#cbd5e1' }}>
              <ScanEye size={13} className="flex-shrink-0 opacity-80" />
              <span className="flex-1 truncate">Probar la demo</span>
            </button>
            {(!proyecto.estiloDisponible || !demoViva) && <p className="text-[10px] leading-snug text-[#6b7280] px-0.5">
              {!proyecto.estiloDisponible && 'Estilo visual: solo en las fases 3 y 4. '}{!demoViva && 'Probar la demo: cuando la demo esté desplegada.'}</p>}
            {verProbador && <ProbadorVisual proyectoId={proyecto.id} onCerrar={() => setVerProbador(false)} />}
            {verEstilo && <EstiloVisual proyectoId={proyecto.id} onCerrar={() => setVerEstilo(false)} />}
          </div>
        </div>)}
      {ficha && onAbrirFicha && (
        <div>
          <p className="text-[9px] uppercase tracking-wider text-[#6b7280] mb-1">Cliente</p>
          <button onClick={onAbrirFicha} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12px] transition-colors" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#cbd5e1' }}>
            <Building2 size={13} className="flex-shrink-0 opacity-80" />
            <span className="flex-1 truncate">Ficha del cliente</span>
            <span className="flex items-center gap-1 text-[10px] flex-shrink-0" style={{ color: completa ? '#6ee7b7' : '#fcd34d' }} title={ficha.nombre}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: completa ? '#10b981' : '#f59e0b' }} />{completa ? 'Completa' : `${ficha.ok}/${ficha.total}`}
            </span>
          </button>
        </div>)}
      {docs.length > 0 && (
        <div>
          <p className="text-[9px] uppercase tracking-wider text-[#6b7280] mb-1">Documentos de la fase</p>
          <div className="space-y-0.5">
            {docs.map(d => (
              <button key={d.fase + d.clave} onClick={() => window.dispatchEvent(new CustomEvent('abrir-documento', { detail: { proyectoId: pid, fase: d.fase, clave: d.clave, titulo: d.titulo } }))} title={`Abrir «${d.titulo}»`} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12px] transition-colors" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#cbd5e1' }}>
                <FileText size={13} className="flex-shrink-0 opacity-80" />
                <span className="flex-1 truncate">{d.titulo}</span>
                <span className="text-[10px] text-[#7f8a9c] flex-shrink-0 capitalize">{d.fase}</span>
                {d.propuesta
                  ? <span className="text-[9px] px-1.5 rounded-full bg-amber-500/25 text-amber-300" title="La IA dejó una propuesta para revisar">Propuesta</span>
                  : <span className="flex items-center gap-1 text-[10px] text-[#7f8a9c] flex-shrink-0"><span className="w-1.5 h-1.5 rounded-full" style={{ background: '#10b981' }} />v{d.version}</span>}
              </button>))}
          </div>
        </div>)}
      {GRUPOS.map(g => (
        <div key={g.titulo}>
          <p className="text-[9px] uppercase tracking-wider text-[#6b7280] mb-1">{g.titulo}</p>
          <div className="space-y-0.5">
            {g.items.map(t => {
              const Icono = ICONO_DE_TAB[t]
              const clave = CLAVE_DE_TAB[t]
              const m = clave ? meta[clave] : undefined
              const on = activo === t
              return (
                <button key={t} role="tab" aria-selected={on} onClick={() => onIr(t)} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12px] transition-colors"
                  style={on ? { background: 'rgba(249,115,22,0.16)', border: '1px solid rgba(249,115,22,0.5)', color: '#fff' } : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#cbd5e1' }}>
                  <Icono size={13} className="flex-shrink-0 opacity-80" />
                  <span className="flex-1 truncate">{TITULO_DE_TAB[t]}</span>
                  {!!m && m.propuestas > 0 && <span className="text-[9px] px-1.5 rounded-full bg-amber-500/25 text-amber-300" title={`${m.propuestas} propuesta(s) del motor`}>{m.propuestas}</span>}
                  {!!m && m.comentarios > 0 && <span className="text-[9px] px-1.5 rounded-full bg-sky-500/20 text-sky-300" title={`${m.comentarios} comentario(s) abiertos`}>{m.comentarios}</span>}
                  {m && (
                    <span className="flex items-center gap-1 text-[10px] text-[#7f8a9c] flex-shrink-0" title={ETIQUETA_ESTADO[m.estado]}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: PUNTO_ESTADO[m.estado], opacity: m.conContenido || m.estado !== 'BORRADOR' ? 1 : 0.35 }} />
                      {m.conContenido || m.estado !== 'BORRADOR' ? ETIQUETA_ESTADO[m.estado] : 'Vacío'}
                    </span>)}
                </button>)
            })}
          </div>
        </div>))}
    </div>
  )
}
