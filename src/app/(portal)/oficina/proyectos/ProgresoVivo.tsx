'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { LlamadaHerramienta, Mensaje } from './api'

// [en pasado, en curso]
const VERBO: Record<string, [string, string]> = {
  dev_leer: ['Leyó', 'Leyendo'], dev_listar: ['Listó archivos de', 'Listando archivos de'], dev_buscar: ['Buscó en el código', 'Buscando en el código'],
  dev_escribir: ['Escribió', 'Escribiendo'], dev_editar: ['Editó', 'Editando'], dev_borrar: ['Borró', 'Borrando'], dev_mover: ['Movió', 'Moviendo'],
  dev_ejecutar: ['Ejecutó', 'Ejecutando'], dev_commit: ['Hizo commit', 'Haciendo commit'], dev_diff: ['Revisó los cambios', 'Revisando los cambios'], dev_git: ['Usó git', 'Usando git'],
  dev_probar_flujo: ['Probó el flujo en un navegador', 'Probando el flujo en un navegador'], dev_verificar_interfaz: ['Verificó la interfaz', 'Verificando la interfaz'],
  dev_servicio: ['Gestionó el servicio de la app', 'Gestionando el servicio de la app'], dev_variables: ['Revisó variables', 'Revisando variables'],
  probar_demo: ['Lanzó el probador visual', 'Lanzando el probador visual'], resultado_probador: ['Consultó el resultado del probador', 'Esperando el resultado del probador'],
  proponer_despliegue: ['Propuso el despliegue', 'Proponiendo el despliegue'], buscar_en_web: ['Buscó en la web', 'Buscando en la web'], abrir_pagina: ['Abrió una página', 'Abriendo una página'],
  buscar_en_proyecto: ['Buscó en el proyecto', 'Buscando en el proyecto'], leer_documento: ['Leyó un documento', 'Leyendo un documento'], leer_artefacto: ['Leyó un artefacto', 'Leyendo un artefacto'],
  editar_documento: ['Editó un documento', 'Editando un documento'], proponer_documento: ['Propuso un documento', 'Proponiendo un documento'],
}
const ESCRIBE = new Set(['dev_escribir', 'dev_editar', 'dev_borrar', 'dev_mover'])

function detalle(args: string): string {
  const m = args.match(/"(?:ruta|path|archivo|file|comando|cmd|command|patron|url|query|consulta|q|accion|mensaje|hacia)"\s*:\s*"((?:[^"\\]|\\.){1,90})/)
  return m ? m[1].replace(/\\n/g, ' ').replace(/\\"/g, '"') : ''
}
const texto = (h: LlamadaHerramienta, i: 0 | 1) => {
  const v = VERBO[h.nombre]?.[i] ?? h.nombre.replace(/_/g, ' ')
  const d = detalle(h.args) || (h.nombre === 'dev_listar' ? 'la raíz del proyecto' : '')
  return d ? `${v} ${d}` : v
}
const hora = (t?: number) => (t ? new Date(t).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false }) : '')
function duracion(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
}

const FASES = ['Probar', 'Clasificar', 'Corregir', 'Publicar', 'Verificar']
const FASE_DE: Record<string, number> = {
  probar_demo: 0, resultado_probador: 0,
  dev_leer: 1, dev_buscar: 1, dev_listar: 1, dev_diff: 1, dev_git: 1,
  dev_editar: 2, dev_escribir: 2, dev_borrar: 2, dev_mover: 2, dev_ejecutar: 2, dev_probar_flujo: 2, dev_servicio: 2, dev_verificar_interfaz: 2, dev_variables: 2,
  dev_commit: 3, proponer_despliegue: 3,
}
// Solo para el ciclo de «Validar la demo»: en qué fase va según la última acción (la 1.ª pasada por el probador es «Probar»; las siguientes, «Verificar»).
function faseDelCiclo(prog: LlamadaHerramienta[], actual: LlamadaHerramienta | null) {
  const pruebas = prog.filter(h => h.nombre === 'probar_demo').length
  if (pruebas === 0 && actual?.nombre !== 'probar_demo') return null
  const ult = actual ?? prog[prog.length - 1]
  let f = FASE_DE[ult.nombre] ?? 1
  if (f === 0 && pruebas > 1) f = 4
  return { fase: f, pruebas: Math.max(pruebas, actual?.nombre === 'probar_demo' ? pruebas + 1 : pruebas) }
}

// Bloque de progreso en vivo mientras la IA trabaja: qué hace ahora, cuánto lleva y sus últimas acciones.
export default function ProgresoVivo({ m }: { m: Mensaje }) {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 1000); return () => clearInterval(t) }, [])
  const prog = m.metadata?.progreso ?? []
  const actual = m.metadata?.actual ?? null
  const ultima = prog[prog.length - 1]
  const archivos = new Set(prog.filter(h => ESCRIBE.has(h.nombre)).map(h => detalle(h.args)).filter(Boolean)).size
  const uso = m.metadata?.usoParcial
  const reciente = prog.slice(-3).reverse()
  const ciclo = faseDelCiclo(prog, actual)
  return (
    <div className="text-[11px] text-indigo-200" role="status" aria-live="off">
      <div className="flex items-center gap-2 text-indigo-300">
        <Loader2 size={12} className="animate-spin shrink-0" />
        <span className="font-medium">Trabajando · hace {duracion(ahora - new Date(m.createdAt).getTime())}</span>
        {prog.length > 0 && <span className="text-[#9ca3af]">· {prog.length} acci{prog.length === 1 ? 'ón' : 'ones'}{archivos > 0 ? ` · ${archivos} archivo${archivos === 1 ? '' : 's'} tocado${archivos === 1 ? '' : 's'}` : ''}</span>}
      </div>
      {ciclo && (
        <div className="mt-2">
          <div className="grid grid-cols-5 gap-1" aria-label={`Fase ${FASES[ciclo.fase]}`}>
            {FASES.map((f, i) => <div key={f} className={`h-1 rounded-full ${i < ciclo.fase ? 'bg-emerald-400' : i === ciclo.fase ? 'bg-indigo-400 animate-pulse' : 'bg-white/15'}`} />)}
          </div>
          <div className="grid grid-cols-5 gap-1 mt-1 text-[10px] text-center">
            {FASES.map((f, i) => <span key={f} className={i === ciclo.fase ? 'text-indigo-200 font-medium' : 'text-[#7f8a9c]'}>{f}</span>)}
          </div>
          <p className="mt-1 text-[10px] text-[#9ca3af]">Fase {ciclo.fase + 1} de 5 · pruebas del probador {Math.min(ciclo.pruebas, 3)} de 3</p>
        </div>
      )}
      <p className="mt-1 text-[12px] text-indigo-100 break-words">
        {actual ? texto(actual, 1) : ultima ? 'Decidiendo el siguiente paso' : 'Pensando con el contexto del proyecto'}…
      </p>
      {reciente.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 border-t border-indigo-400/15 pt-1.5">
          {reciente.map((h, i) => (
            <li key={prog.length - i} className="flex gap-2 text-[#9ca3af] break-words">
              <span className="font-mono text-[10px] text-[#7f8a9c] min-w-[34px]">{hora(h.t)}</span>
              <span>{texto(h, 0)}</span>
            </li>
          ))}
        </ul>
      )}
      {uso && uso.promptTokens > 0 && (
        <p className="mt-1 text-[10px] text-[#9ca3af]" title="Tokens acumulados de esta respuesta hasta la última ronda">
          entrada {Math.round(uso.promptTokens / 1000).toLocaleString('es-CO')}k (caché {Math.round(100 * uso.cachedTokens / uso.promptTokens)} %) · salida {Math.round(uso.completionTokens / 1000).toLocaleString('es-CO')}k
        </p>
      )}
    </div>
  )
}
