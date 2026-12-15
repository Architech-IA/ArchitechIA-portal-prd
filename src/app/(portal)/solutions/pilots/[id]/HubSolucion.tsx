'use client'

import { useState, useRef, useEffect, use } from 'react'
import { createPortal } from 'react-dom'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useDestinoBacklog } from '@/lib/BacklogLink'
import {
  Sliders, LayoutGrid, FileText, Calendar, Code2,
  Loader2, FolderGit2, ExternalLink, Upload, Eye, Code, Wand2, List, BarChart3,
  Trash2, Save, Plus, ListPlus, AlertTriangle, Flag, ClipboardList, Play,
  Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, AlignJustify, Printer,
  Sparkles, X, Minimize2, Languages, CheckCircle2, Lightbulb, PenLine, Send, ChevronLeft, MessageSquare, Boxes, ClipboardCheck, Download,
} from 'lucide-react'
import ArchitectureCanvas, { type ArchNode, type ArchConnection } from '@/components/ArchitectureCanvas'
import diagramaInteractivo from './diagramaInteractivo'
import PlanVisualView from '@/components/PlanVisualView'
import CronogramaTimeline from '@/components/CronogramaTimeline'
import { extractStepsFromPlan } from '@/lib/planUtils'
import { useSetPageTitle } from '@/lib/pageTitleContext'
import { useSession } from 'next-auth/react'
import { apiJson } from './hubApi'
import { sanitizarHtml } from './sanitizar'
import { RichTextField, RichToolbar, execCmd } from './EditorRico'
import Cumplimiento from './Cumplimiento'
import Riesgos from './Riesgos'
import Cambios from './Cambios'
import Revision from './Revision'
import Entrega from './Entrega'
import Diagramas, { type Diagrama } from './Diagramas'
import FaseMotor from './FaseMotor'
import ArbolArtefactos, { TITULO_DE_TAB, ICONO_DE_TAB } from './ArbolArtefactos'
import CabeceraArtefacto from './CabeceraArtefacto'
import DockAgente from './DockAgente'
import CronogramaGantt, { aplicarDesplazamiento, type FaseGantt } from './CronogramaGantt'
import { CLAVE_DE_TAB, TAB_DE_CLAVE, posicionLibre, type ArtefactoMeta, type Propuesta } from './espacio'

const ESTADOS = ['ACTIVO', 'EN_DESARROLLO', 'PENDIENTE', 'PAUSADO', 'FINALIZADO']
const ESTADOS_FASE = ['PENDIENTE', 'EN_CURSO', 'COMPLETADA']

interface LeadOption {
  id: string
  companyName: string
  contactName: string
  solucion: { id: string } | null
}

interface FaseCronograma {
  id: string
  fase: string
  fechaInicio: string
  fechaFin: string
  estado: string
  backlogItemId?: string
  resultado?: string
  fechaEjecucion?: string
  horaEjecucion?: string
  horaFin?: string
  // Otra fase del cronograma que debe terminar antes de que esta empiece
  dependeDe?: string
  // Las fechas con las que se comprometió la fase, y si es un hito (una sola fecha)
  base?: { inicio: string; fin: string }
  hito?: boolean
}

const ESTADO_A_BACKLOG: Record<string, string> = {
  PENDIENTE: 'BACKLOG',
  EN_CURSO: 'IN_PROGRESS',
  COMPLETADA: 'DONE',
}

interface Riesgo {
  id: string
  titulo: string
  descripcion: string | null
  severidad: string
  probabilidad: string
  mitigacion: string | null
  estado: string
  responsable: string | null
}
const SEVERIDADES = ['BAJA', 'MEDIA', 'ALTA', 'CRITICA']
const PROBABILIDADES = ['BAJA', 'MEDIA', 'ALTA']
const ESTADOS_RIESGO = ['ABIERTO', 'MITIGADO', 'CERRADO']
const SEVERIDAD_COLOR: Record<string, string> = {
  BAJA: 'text-gray-400 border-gray-700', MEDIA: 'text-yellow-400 border-yellow-700/50',
  ALTA: 'text-orange-400 border-orange-700/50', CRITICA: 'text-red-400 border-red-700/50',
}

interface Hito {
  id: string
  titulo: string
  descripcion: string | null
  fechaComprometida: string | null
  fechaReal: string | null
  estado: string
}
const ESTADOS_HITO = ['PENDIENTE', 'CUMPLIDO', 'ATRASADO']
const ESTADO_HITO_COLOR: Record<string, string> = {
  PENDIENTE: 'text-gray-400 border-gray-700', CUMPLIDO: 'text-green-400 border-green-700/50',
  ATRASADO: 'text-red-400 border-red-700/50',
}

// Widget compacto de tareas del backlog para esta Solucion, en el tab PRD —
// no reemplaza el board completo de Backlog (eso vive en Oficina), solo
// muestra el estado de las tareas ya generadas y permite dispararlas sin
// cambiar de tab.
interface TareaBacklog {
  id: string
  taskCode: string | null
  title: string
  status: string
  prdRequisitoId: string | null
}
const ESTADO_TAREA_COLOR: Record<string, string> = {
  BACKLOG: 'text-gray-400 border-gray-700', IN_PROGRESS: 'text-orange-400 border-orange-700/50',
  DONE: 'text-green-400 border-green-700/50', FAILED: 'text-red-400 border-red-700/50',
  BLOCKED: 'text-yellow-400 border-yellow-700/50',
}

// PRD como documento robusto y desglosado (no una seccion de 4 parrafos):
// listas reales por seccion en vez de texto libre, prioridad/estado por
// requisito, requisitos no funcionales aparte de los funcionales, metricas
// como KPIs medibles, y un ciclo de vida propio (Borrador/En revision/
// Aprobado) que condiciona si se puede generar backlog desde este PRD.
type PrioridadRequisito = 'MUST' | 'SHOULD' | 'COULD' | 'WONT'
type EstadoRequisito = 'PROPUESTO' | 'APROBADO' | 'IMPLEMENTADO' | 'VERIFICADO'
type EstadoDocumentoPrd = 'BORRADOR' | 'EN_REVISION' | 'APROBADO'

interface Requisito {
  id: string
  tipo: 'historia' | 'caso_uso'
  texto: string
  criterioAceptacion: string
  prioridad: PrioridadRequisito
  estado: EstadoRequisito
  // Presente una vez que "Generar backlog desde PRD" crea la tarea real
  // asociada — evita duplicar la misma tarea si se aprieta el boton de nuevo.
  backlogItemId?: string
  // De dónde sale: lo prometió la propuesta, lo dijo el cliente en preventa, o lo infirió la IA
  fuente?: string
}
interface ItemTexto { id: string; texto: string }
interface Persona { id: string; rol: string; necesidad: string }
interface RequisitoNoFuncional { id: string; categoria: string; texto: string }
interface Metrica { id: string; nombre: string; meta: string; comoSeMide: string }

// Secciones que son simplemente listas de texto — mismo shape (ItemTexto[]),
// mismos handlers genericos (addSimpleItem/updateSimpleItem/removeSimpleItem)
// en vez de duplicar CRUD por cada una.
const SIMPLE_LIST_KEYS = ['objetivosEspecificos', 'dentroDeAlcance', 'fueraDeAlcance', 'supuestos', 'riesgos', 'dependencias', 'preguntasAbiertas'] as const
type SimpleListKey = typeof SIMPLE_LIST_KEYS[number]

interface PrdData {
  estadoDocumento: EstadoDocumentoPrd
  resumenEjecutivo: string
  problema: string
  objetivoGeneral: string
  objetivosEspecificos: ItemTexto[]
  dentroDeAlcance: ItemTexto[]
  fueraDeAlcance: ItemTexto[]
  personas: Persona[]
  requisitos: Requisito[]
  requisitosNoFuncionales: RequisitoNoFuncional[]
  metricas: Metrica[]
  riesgos: ItemTexto[]
  dependencias: ItemTexto[]
  supuestos: ItemTexto[]
  preguntasAbiertas: ItemTexto[]
}
const emptyPrd: PrdData = {
  estadoDocumento: 'BORRADOR',
  resumenEjecutivo: '', problema: '', objetivoGeneral: '',
  objetivosEspecificos: [], dentroDeAlcance: [], fueraDeAlcance: [],
  personas: [], requisitos: [], requisitosNoFuncionales: [], metricas: [],
  riesgos: [], dependencias: [], supuestos: [], preguntasAbiertas: [],
}

// Migra un PRD guardado con el shape viejo (campos de texto libre: objetivo,
// fueraDeAlcance, metricas, riesgos, personas, supuestos como strings) al
// shape nuevo desglosado — sin esto, las Soluciones que ya tenian un PRD
// real guardado (ej. La Promotora Seguros, generado con IA antes de este
// cambio) perderian ese contenido al abrir la pagina.
// El JSON que devuelve el generador de IA nunca trae "id" (no tiene forma
// de saber que nuestro estado de React lo necesita como key) — asignarlo
// aca, una sola vez, evita el bug real que se vio en produccion: items sin
// id terminaban con key={undefined} en los .map(), y React tira "Each
// child in a list should have a unique key prop" para CADA lista poblada
// por la IA (objetivos, alcance, requisitos no funcionales, metricas,
// riesgos, dependencias, supuestos, preguntas, personas).
function migrarPrd(raw: Record<string, unknown>): PrdData {
  const asItemTexto = (v: unknown): ItemTexto[] => {
    if (Array.isArray(v)) {
      return v
        .filter((x): x is { id?: string; texto?: string } => !!x && typeof x === 'object' && 'texto' in x)
        .map(x => ({ id: x.id ?? makeId(), texto: x.texto ?? '' }))
    }
    if (typeof v === 'string' && v.trim()) return [{ id: makeId(), texto: v }]
    return []
  }
  const objetivoViejo = typeof raw.objetivo === 'string' ? raw.objetivo : ''
  const metricasViejas = typeof raw.metricas === 'string' && raw.metricas.trim()
    ? [{ id: makeId(), nombre: 'Meta general', meta: raw.metricas as string, comoSeMide: '' }]
    : []
  const personasViejas = typeof raw.personas === 'string' && raw.personas.trim()
    ? [{ id: makeId(), rol: 'General', necesidad: raw.personas as string }]
    : []
  return {
    estadoDocumento: (raw.estadoDocumento as EstadoDocumentoPrd) ?? 'BORRADOR',
    resumenEjecutivo: escapeIfPlain(typeof raw.resumenEjecutivo === 'string' ? raw.resumenEjecutivo : ''),
    problema: escapeIfPlain(typeof raw.problema === 'string' ? raw.problema : ''),
    objetivoGeneral: escapeIfPlain(typeof raw.objetivoGeneral === 'string' ? raw.objetivoGeneral : objetivoViejo),
    objetivosEspecificos: asItemTexto(raw.objetivosEspecificos),
    dentroDeAlcance: asItemTexto(raw.dentroDeAlcance),
    fueraDeAlcance: asItemTexto(raw.fueraDeAlcance),
    personas: Array.isArray(raw.personas)
      ? (raw.personas as Partial<Persona>[]).map(p => ({ id: p.id ?? makeId(), rol: p.rol ?? '', necesidad: p.necesidad ?? '' }))
      : personasViejas,
    requisitos: Array.isArray(raw.requisitos)
      ? (raw.requisitos as Partial<Requisito>[]).map(r => ({
          id: r.id ?? makeId(),
          tipo: r.tipo === 'caso_uso' ? 'caso_uso' : 'historia',
          texto: escapeIfPlain(r.texto ?? ''),
          criterioAceptacion: escapeIfPlain(r.criterioAceptacion ?? ''),
          prioridad: r.prioridad ?? 'SHOULD',
          estado: r.estado ?? 'PROPUESTO',
          backlogItemId: r.backlogItemId,
          fuente: r.fuente,
        }))
      : [],
    requisitosNoFuncionales: Array.isArray(raw.requisitosNoFuncionales)
      ? (raw.requisitosNoFuncionales as Partial<RequisitoNoFuncional>[]).map(r => ({ id: r.id ?? makeId(), categoria: r.categoria ?? 'otro', texto: r.texto ?? '' }))
      : [],
    metricas: Array.isArray(raw.metricas)
      ? (raw.metricas as Partial<Metrica>[]).map(m => ({ id: m.id ?? makeId(), nombre: m.nombre ?? '', meta: m.meta ?? '', comoSeMide: m.comoSeMide ?? '' }))
      : metricasViejas,
    riesgos: asItemTexto(raw.riesgos),
    dependencias: asItemTexto(raw.dependencias),
    supuestos: asItemTexto(raw.supuestos),
    preguntasAbiertas: asItemTexto(raw.preguntasAbiertas),
  }
}

// Que secciones del PRD tienen sentido segun el tipo de Solucion — no todas
// aplican igual a un PoC de venta (DEMO) que a un proyecto real con cliente.
function prdSeccionesOpcionales(tipo: string) {
  return {
    requisitosNoFuncionales: tipo === 'PROJECT' || tipo === 'PARTNERSHIP',
    metricas: tipo === 'PROJECT' || tipo === 'PARTNERSHIP',
    riesgosYDependencias: tipo === 'PROJECT' || tipo === 'PARTNERSHIP',
    personasYSupuestosYPreguntas: tipo !== 'DEMO',
  }
}

interface FormState {
  nombre: string
  descripcion: string
  // BUG REAL encontrado generalizando esta pagina: handleSave hardcodeaba
  // tipo: 'DEMO' en cada guardado — cualquier Solucion PROJECT/PARTNERSHIP/
  // INTERN que se editara y guardara acá quedaba reclasificada en silencio
  // como DEMO (desaparecia de su listado real y aparecia en Pilots). Ahora
  // se preserva el tipo original cargado, nunca se asume.
  tipo: string
  estado: string
  valorEstimado: string
  leadId: string
  repositorio: string
  planTrabajo: string
}

const emptyForm: FormState = {
  nombre: '', descripcion: '', tipo: 'PROJECT', estado: 'ACTIVO', valorEstimado: '0', leadId: '', repositorio: '', planTrabajo: '',
}

type TabKey = 'arquitectura' | 'diagramas' | 'plan' | 'prd' | 'diseno' | 'plan-ejec' | 'cronograma' | 'riesgos' | 'cumplimiento' | 'cambios' | 'revision' | 'entrega' | 'codigo'
type DocMeta = { aprobacion?: { porNombre?: string; en?: string }; reabierto?: { porNombre?: string; en?: string; motivo?: string } } | null

const TABS: { key: TabKey; label: string; icon: typeof Sliders }[] = [
  { key: 'arquitectura', label: 'Arquitectura', icon: LayoutGrid },
  { key: 'prd', label: 'PRD', icon: ClipboardList },
  { key: 'diseno', label: 'Diseño Técnico', icon: Boxes },
  { key: 'diagramas', label: 'Diagramas', icon: LayoutGrid },
  { key: 'plan', label: 'Plan de Trabajo', icon: FileText },
  { key: 'plan-ejec', label: 'Plan de Ejecución', icon: ClipboardCheck },
  { key: 'cronograma', label: 'Cronograma', icon: Calendar },
  { key: 'riesgos', label: 'Riesgos', icon: AlertTriangle },
  { key: 'cumplimiento', label: 'Cumplimiento', icon: Flag },
  { key: 'cambios', label: 'Cambios', icon: Flag },
  { key: 'revision', label: 'Revisión', icon: CheckCircle2 },
  { key: 'entrega', label: 'Entrega', icon: Upload },
  { key: 'codigo', label: 'Código fuente', icon: Code2 },
]


// Diseño técnico: documento hermano del PRD (el "cómo" se construye, no el
// "qué"). Mismo patrón: secciones numeradas, ciclo de vida propio, IA por
// sección. Se persiste en Solucion.disenoTecnico (JSON).
interface Entidad { id: string; nombre: string; atributos: string; relaciones: string }
interface StackItem { id: string; capa: string; tecnologia: string; justificacion: string }
interface Integracion { id: string; sistema: string; proposito: string; detalle: string; siFalla: string }
interface DecisionTec { id: string; decision: string; alternativas: string; justificacion: string }
type DTListKey = 'entidades' | 'stack' | 'integraciones' | 'decisiones'

interface DisenoData {
  estadoDocumento: EstadoDocumentoPrd
  arquitectura: string
  entidades: Entidad[]
  stack: StackItem[]
  integraciones: Integracion[]
  decisiones: DecisionTec[]
  seguridad: string
  escalabilidad: string
}
const emptyDiseno: DisenoData = {
  estadoDocumento: 'BORRADOR', arquitectura: '', entidades: [], stack: [], integraciones: [],
  decisiones: [], seguridad: '', escalabilidad: '',
}

// Configuración de las 4 secciones-tabla: columnas, textos y clave de IA.
const DT_TABLAS: Record<DTListKey, {
  aiKey: string; n: number; titulo: string; addLabel: string; vacio: string
  cols: { campo: string; label: string; ph: string; ancho?: string }[]
}> = {
  entidades: {
    aiKey: 'dt_modelo', n: 2, titulo: 'Modelo de datos (entidades clave)', addLabel: 'Agregar entidad',
    vacio: 'Sin entidades todavía.',
    cols: [
      { campo: 'nombre', label: 'Entidad', ph: 'Ej: Cotización', ancho: 'w-40' },
      { campo: 'atributos', label: 'Atributos principales', ph: 'Ej: id, cliente, fecha, estado, total' },
      { campo: 'relaciones', label: 'Relaciones', ph: 'Ej: pertenece a Cliente; tiene muchas Ofertas' },
    ],
  },
  stack: {
    aiKey: 'dt_stack', n: 3, titulo: 'Stack tecnológico', addLabel: 'Agregar tecnología',
    vacio: 'Sin tecnologías todavía.',
    cols: [
      { campo: 'capa', label: 'Capa', ph: 'Ej: Frontend', ancho: 'w-32' },
      { campo: 'tecnologia', label: 'Tecnología', ph: 'Ej: Next.js + TypeScript', ancho: 'w-48' },
      { campo: 'justificacion', label: 'Por qué', ph: 'Razón concreta de la elección' },
    ],
  },
  integraciones: {
    aiKey: 'dt_integraciones', n: 4, titulo: 'Integraciones externas', addLabel: 'Agregar integración',
    vacio: 'Sin integraciones todavía.',
    cols: [
      { campo: 'sistema', label: 'Sistema', ph: 'Ej: API de Allianz', ancho: 'w-36' },
      { campo: 'proposito', label: 'Propósito', ph: 'Para qué se usa' },
      { campo: 'detalle', label: 'Cómo se conecta', ph: 'Protocolo, auth, formato' },
      { campo: 'siFalla', label: 'Si falla', ph: 'Qué pasa si no responde' },
    ],
  },
  decisiones: {
    aiKey: 'dt_decisiones', n: 5, titulo: 'Decisiones técnicas clave', addLabel: 'Agregar decisión',
    vacio: 'Sin decisiones registradas todavía.',
    cols: [
      { campo: 'decision', label: 'Decisión', ph: 'Qué se decidió', ancho: 'w-44' },
      { campo: 'alternativas', label: 'Alternativas consideradas', ph: 'Qué otras opciones se evaluaron' },
      { campo: 'justificacion', label: 'Justificación', ph: 'Por qué se eligió esta' },
    ],
  },
}

function itemVacioDT(key: DTListKey): Record<string, string> {
  const o: Record<string, string> = { id: makeId() }
  for (const c of DT_TABLAS[key].cols) o[c.campo] = ''
  return o
}

function migrarDiseno(raw: Record<string, unknown>): DisenoData {
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const lista = <T extends { id: string }>(v: unknown, campos: string[]): T[] =>
    Array.isArray(v)
      ? v.map((x: Record<string, unknown>) => {
          const o: Record<string, unknown> = { id: typeof x?.id === 'string' && x.id ? x.id : makeId() }
          for (const c of campos) o[c] = str(x?.[c])
          return o as unknown as T
        })
      : []
  const estado = raw.estadoDocumento
  return {
    estadoDocumento: estado === 'EN_REVISION' || estado === 'APROBADO' ? estado : 'BORRADOR',
    arquitectura: escapeIfPlain(str(raw.arquitectura)),
    entidades: lista<Entidad>(raw.entidades, ['nombre', 'atributos', 'relaciones']),
    stack: lista<StackItem>(raw.stack, ['capa', 'tecnologia', 'justificacion']),
    integraciones: lista<Integracion>(raw.integraciones, ['sistema', 'proposito', 'detalle', 'siFalla']),
    decisiones: lista<DecisionTec>(raw.decisiones, ['decision', 'alternativas', 'justificacion']),
    seguridad: escapeIfPlain(str(raw.seguridad)),
    escalabilidad: escapeIfPlain(str(raw.escalabilidad)),
  }
}

function disenoTieneContenido(d: DisenoData): boolean {
  return !!(d.arquitectura.trim() || d.seguridad.trim() || d.escalabilidad.trim()
    || d.entidades.length || d.stack.length || d.integraciones.length || d.decisiones.length)
}

// Plan de ejecución: tercer documento del flujo (PRD = qué, Diseño Técnico =
// cómo se construye, Plan de Ejecución = cómo nos organizamos para
// ejecutar). Mismo patrón que el Diseño Técnico. Se persiste en
// Solucion.planEjecucion (JSON).
interface Ambiente { id: string; ambiente: string; proposito: string; despliega: string; promocion: string }
interface RaciFila { id: string; actividad: string; responsable: string; aprueba: string; consultado: string; informado: string }
interface ComItem { id: string; que: string; audiencia: string; frecuencia: string; canal: string; responsable: string }
type PEListKey = 'ambientes' | 'raci' | 'comunicacion'

interface PlanEjecData {
  estadoDocumento: EstadoDocumentoPrd
  qa: string
  ambientes: Ambiente[]
  release: string
  raci: RaciFila[]
  cambios: string
  comunicacion: ComItem[]
}
const emptyPlanEj: PlanEjecData = {
  estadoDocumento: 'BORRADOR', qa: '', ambientes: [], release: '', raci: [], cambios: '', comunicacion: [],
}

const PE_TABLAS: Record<PEListKey, {
  aiKey: string; n: number; titulo: string; addLabel: string; vacio: string
  cols: { campo: string; label: string; ph: string; ancho?: string }[]
}> = {
  ambientes: {
    aiKey: 'pe_ambientes', n: 2, titulo: 'Ambientes y despliegue', addLabel: 'Agregar ambiente',
    vacio: 'Sin ambientes definidos todavía.',
    cols: [
      { campo: 'ambiente', label: 'Ambiente', ph: 'Ej: Staging', ancho: 'w-32' },
      { campo: 'proposito', label: 'Propósito', ph: 'Para qué se usa' },
      { campo: 'despliega', label: 'Quién / cómo despliega', ph: 'Ej: CI/CD automático al hacer merge' },
      { campo: 'promocion', label: 'Condición para promover', ph: 'Qué debe cumplirse para pasar al siguiente' },
    ],
  },
  raci: {
    aiKey: 'pe_raci', n: 4, titulo: 'Equipo y roles (matriz RACI)', addLabel: 'Agregar actividad',
    vacio: 'Sin actividades en la matriz todavía.',
    cols: [
      { campo: 'actividad', label: 'Actividad', ph: 'Ej: Aprobar el PRD', ancho: 'w-44' },
      { campo: 'responsable', label: 'R · Responsable', ph: 'Quién lo hace' },
      { campo: 'aprueba', label: 'A · Aprueba', ph: 'Quién responde por el resultado' },
      { campo: 'consultado', label: 'C · Consultado', ph: 'A quién se consulta' },
      { campo: 'informado', label: 'I · Informado', ph: 'A quién se avisa' },
    ],
  },
  comunicacion: {
    aiKey: 'pe_comunicacion', n: 6, titulo: 'Comunicación con el cliente', addLabel: 'Agregar comunicación',
    vacio: 'Sin rituales de comunicación definidos todavía.',
    cols: [
      { campo: 'que', label: 'Qué se comunica', ph: 'Ej: Reporte de avance', ancho: 'w-40' },
      { campo: 'audiencia', label: 'Audiencia', ph: 'Ej: Sponsor del cliente' },
      { campo: 'frecuencia', label: 'Frecuencia', ph: 'Ej: Semanal', ancho: 'w-28' },
      { campo: 'canal', label: 'Canal', ph: 'Ej: Email + reunión', ancho: 'w-32' },
      { campo: 'responsable', label: 'Responsable', ph: 'Quién lo envía' },
    ],
  },
}

function itemVacioPE(key: PEListKey): Record<string, string> {
  const o: Record<string, string> = { id: makeId() }
  for (const c of PE_TABLAS[key].cols) o[c.campo] = ''
  return o
}

function migrarPlanEj(raw: Record<string, unknown>): PlanEjecData {
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const lista = <T extends { id: string }>(v: unknown, campos: string[]): T[] =>
    Array.isArray(v)
      ? v.map((x: Record<string, unknown>) => {
          const o: Record<string, unknown> = { id: typeof x?.id === 'string' && x.id ? x.id : makeId() }
          for (const c of campos) o[c] = str(x?.[c])
          return o as unknown as T
        })
      : []
  const estado = raw.estadoDocumento
  return {
    estadoDocumento: estado === 'EN_REVISION' || estado === 'APROBADO' ? estado : 'BORRADOR',
    qa: escapeIfPlain(str(raw.qa)),
    ambientes: lista<Ambiente>(raw.ambientes, ['ambiente', 'proposito', 'despliega', 'promocion']),
    release: escapeIfPlain(str(raw.release)),
    raci: lista<RaciFila>(raw.raci, ['actividad', 'responsable', 'aprueba', 'consultado', 'informado']),
    cambios: escapeIfPlain(str(raw.cambios)),
    comunicacion: lista<ComItem>(raw.comunicacion, ['que', 'audiencia', 'frecuencia', 'canal', 'responsable']),
  }
}

function planEjecTieneContenido(p: PlanEjecData): boolean {
  return !!(p.qa.trim() || p.release.trim() || p.cambios.trim()
    || p.ambientes.length || p.raci.length || p.comunicacion.length)
}

// Stepper de "fase del proyecto" (venta confirmada → cierre). Todo derivado
// de datos que ya existen en esta pagina — no hay un campo nuevo que
// mantener a mano. Las fases cuyo documento/proceso todavia no existe en el
// portal se muestran como "proximamente" (no clickeables) para que el mapa
// completo sea visible sin fingir que ya funcionan.
type EstadoFase = 'hecho' | 'progreso' | 'pendiente' | 'proximamente'
interface FaseProyecto { key: string; label: string; estado: EstadoFase; tab?: TabKey; hint: string }

function calcularFases(prd: PrdData, diseno: DisenoData, plan: PlanEjecData, archNodesCount: number, tareas: TareaBacklog[]): FaseProyecto[] {
  const prdTieneContenido = !!(prd.resumenEjecutivo.trim() || prd.problema.trim() || prd.requisitos.length > 0)
  const estadoPrd: EstadoFase = prd.estadoDocumento === 'APROBADO' ? 'hecho' : prdTieneContenido ? 'progreso' : 'pendiente'

  const estadoDiseno: EstadoFase = diseno.estadoDocumento === 'APROBADO' ? 'hecho'
    : (disenoTieneContenido(diseno) || archNodesCount > 0) ? 'progreso' : 'pendiente'

  const estadoPlan: EstadoFase = plan.estadoDocumento === 'APROBADO' ? 'hecho' : planEjecTieneContenido(plan) ? 'progreso' : 'pendiente'

  const reqs = prd.requisitos
  const conBacklog = reqs.filter(r => r.backlogItemId).length
  const estadoBacklog: EstadoFase = reqs.length > 0 && conBacklog === reqs.length ? 'hecho' : conBacklog > 0 ? 'progreso' : 'pendiente'

  const hayActividad = tareas.some(t => t.status === 'IN_PROGRESS' || t.status === 'DONE' || t.status === 'FAILED')
  const todasDone = tareas.length > 0 && tareas.every(t => t.status === 'DONE')
  const estadoEjec: EstadoFase = todasDone ? 'hecho' : hayActividad ? 'progreso' : 'pendiente'

  return [
    { key: 'prd', label: 'PRD', estado: estadoPrd, tab: 'prd', hint: 'Hecho cuando el documento está en estado Aprobado.' },
    { key: 'diseno', label: 'Diseño técnico', estado: estadoDiseno, tab: 'diseno', hint: 'Hecho cuando el documento de Diseño Técnico está en estado Aprobado.' },
    { key: 'plan-ejec', label: 'Plan de ejecución', estado: estadoPlan, tab: 'plan-ejec', hint: 'Hecho cuando el Plan de Ejecución (QA, ambientes, RACI, cambios, comunicación) está en estado Aprobado.' },
    { key: 'backlog', label: 'Backlog', estado: estadoBacklog, tab: 'prd', hint: 'Requisitos del PRD convertidos en tareas reales del backlog.' },
    { key: 'ejecucion', label: 'Ejecución', estado: estadoEjec, tab: 'prd', hint: 'Tareas del backlog generadas desde este PRD (en curso / terminadas).' },
  ]
}

function FaseStepper({ fases, onIr }: { fases: FaseProyecto[]; onIr: (t: TabKey) => void }) {
  const color: Record<EstadoFase, string> = {
    hecho: 'border-emerald-600/60 bg-emerald-900/20 text-emerald-300',
    progreso: 'border-orange-600/60 bg-orange-900/20 text-orange-300',
    pendiente: 'border-gray-700 bg-gray-900/40 text-gray-400',
    proximamente: 'border-dashed border-gray-800 bg-transparent text-gray-600',
  }
  return (
    <div className="flex items-center gap-1 px-4 py-2 overflow-x-auto print:hidden" style={{ background: 'rgba(8,8,26,0.5)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
      {fases.map((f, i) => {
        const clickable = !!f.tab && f.estado !== 'proximamente'
        return (
          <div key={f.key} className="flex items-center gap-1 flex-shrink-0">
            <button type="button" disabled={!clickable} onClick={() => f.tab && onIr(f.tab)} title={f.hint}
              className={'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors ' + color[f.estado] + (clickable ? ' hover:brightness-125 cursor-pointer' : ' cursor-default')}>
              {f.estado === 'hecho' ? <CheckCircle2 size={12} /> : <span className="text-[11px] opacity-70">{i + 1}</span>}
              {f.label}
              {f.estado === 'proximamente' && <span className="text-[10px] uppercase tracking-wide opacity-70">pronto</span>}
            </button>
            {i < fases.length - 1 && <span className="text-gray-700 text-xs">›</span>}
          </div>
        )
      })}
    </div>
  )
}

// Los campos narrativos del PRD se guardan como HTML (RichTextField): al
// mandarlos al backlog hay que pasarlos a texto plano, si no el titulo de la
// tarea (y el criterio que ve el agente) salen con etiquetas.
function htmlAPlano(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function makeId() {
  return Math.random().toString(36).slice(2, 10)
}

// Textarea que crece con el contenido en vez de scrollear adentro de una
// caja chica — asi el PRD se lee como un documento real (Word/Docs), no
// como un formulario con `rows` fijo. Definido a nivel de modulo (no
// adentro del render del tab PRD): un componente redefinido en cada render
// hace que React lo desmonte y remonte en cada tecla, perdiendo el foco.
function AutoTextarea({ value, onChange, placeholder, className }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      rows={1}
      className={className}
      // Los navegadores le ponen overflow:auto a cualquier textarea por
      // defecto — sin esto, un redondeo de 1px entre scrollHeight y el
      // height que le asignamos alcanza para que aparezca una barra de
      // scroll finita aunque el contenido entero ya se vea. Como este
      // textarea SIEMPRE crece con el contenido, nunca necesita scroll
      // interno propio.
      style={{ overflow: 'hidden' }}
    />
  )
}

// Texto plano (recien generado por la IA, o migrado del shape viejo de
// PrdData) que ahora se guarda como HTML editable con formato (bold/
// italic/alineacion). Si ya parece HTML (el usuario ya lo edito con el
// editor rico), se deja tal cual. Si es texto plano, se escapan entidades
// y los saltos de linea se convierten en <br> para que se vea igual que
// antes en el textarea plano.
function escapeIfPlain(s: string): string {
  if (!s) return s
  if (/<[a-z][\s\S]*>/i.test(s)) return s
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
}

// Opciones del panel lateral de IA por sección del PRD. Solo "generar" y
// "mejorar" están conectadas de verdad — abre una mini-entrevista (preguntas
// del modelo si hace falta info, hasta generar el contenido final). El resto
// sigue siendo solo visual por ahora, sin acción real conectada todavía.
const AI_OPCIONES_SECCION = [
  { id: 'generar', label: 'Generar sección con IA', desc: 'Te hace preguntas si hace falta info, y genera el contenido final de esta sección.', icon: Wand2, accion: true },
  { id: 'mejorar', label: 'Mejorar sección', desc: 'Dile a la IA qué está mal, qué no se entiende o qué se puede omitir, y ajusta el texto de esta sección.', icon: PenLine, accion: true, modo: 'mejorar' as const },
  { id: 'expandir', label: 'Expandir / detallar', desc: 'Agrega más profundidad, contexto y ejemplos concretos.', icon: Sparkles },
  { id: 'resumir', label: 'Resumir', desc: 'Condensa el contenido de esta sección a lo esencial.', icon: Minimize2 },
  { id: 'traducir', label: 'Traducir a inglés', desc: 'Genera una versión en inglés de esta sección.', icon: Languages },
  { id: 'revisar', label: 'Revisar y corregir', desc: 'Corrige gramática, ortografía y consistencia.', icon: CheckCircle2 },
  { id: 'sugerir', label: 'Sugerir alternativas', desc: 'Propone otros enfoques u opciones para esta sección.', icon: Lightbulb },
] as const

// Opciones del panel de IA cuando se abre DESDE un requisito puntual (no
// desde el título de toda la sección) — a diferencia de arriba, esta sí
// está conectada de entrada: no hay nada "solo visual" que mostrar todavía
// a nivel de un ítem individual.
const AI_OPCIONES_ITEM = [
  { id: 'debatir_texto', label: 'Debatir historia de usuario / caso de uso', desc: 'La IA cuestiona y propone mejoras puntuales solo sobre el texto, no toca el criterio de aceptación.', icon: MessageSquare, accion: true, campo: 'texto' as const },
  { id: 'debatir_criterio', label: 'Debatir criterio de aceptación', desc: 'La IA cuestiona y propone mejoras puntuales solo sobre el criterio de aceptación, no toca el texto.', icon: CheckCircle2, accion: true, campo: 'criterioAceptacion' as const },
] as const

// Shape esperado del "valor" que devuelve el chat de IA por sección — usado
// tanto para armar valorActual (lo que ya hay en el PRD) como para aplicar
// lo que el modelo genera al terminar la entrevista. Debe reflejar
// SECCION_INFO del backend (prd-seccion-chat/route.ts).
// `opciones` solo aplica a preguntas del asistente: 5 respuestas sugeridas
// de un click, ademas de poder escribir cualquier otra cosa en el input.
// Atajos del modo "Mejorar sección": frases que la persona puede mandar con un clic
// en vez de escribirlas (siempre puede escribir lo suyo).
const AI_SUGERENCIAS_MEJORA = [
  'No se entiende bien: hazlo más claro y directo',
  'Hay partes que sobran: omite lo que no aporta',
  'Le falta detalle y ejemplos concretos',
  'El tono no es profesional: mejora la redacción',
  'Es demasiado largo: resúmelo a lo esencial',
] as const

type AiChatMsg = { role: 'user' | 'assistant'; content: string; opciones?: string[] }

/** En su ruta (/solutions/pilots/<id>) el id sale de la URL; dentro de la Oficina (?view=solutions&tab=pilots&id=…) llega por `params`. */
export interface HubProps {
  params?: Promise<{ id: string }>
  /** Id de la solución cuando el hub vive dentro de otra pantalla (Oficina › Proyectos). */
  idDirecto?: string
  /** Sin barra lateral, sin título de página y con la pestaña controlada desde fuera. */
  embebido?: boolean
  tabExterna?: TabKey | null
  onTabChange?: (t: TabKey) => void
  onMeta?: (meta: Record<string, ArtefactoMeta>, pendientes: number) => void
  onSucio?: (sucio: boolean) => void
}

export default function HubSolucion({ params: paramsProp, idDirecto, embebido = false, tabExterna = null, onTabChange, onMeta, onSucio }: HubProps = {}) {
  const params = useParams()
  const router = useRouter()
  const destinoBacklog = useDestinoBacklog()
  const dePropiedad = paramsProp ? use(paramsProp) : null
  const id = String(idDirecto ?? dePropiedad?.id ?? params?.id)

  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  // Popup de edicion de la informacion de la solucion (antes era el tab General)
  const [editOpen, setEditOpen] = useState(false)
  // ?seccion=prd|diseno|plan-ejec|codigo… abre el hub en esa pestaña (lo usan los enlaces "dónde está" de las fases del proyecto)
  const seccionUrl = useSearchParams().get('seccion')
  const seccionValida = !embebido && TABS.some(x => x.key === seccionUrl) ? (seccionUrl as TabKey) : null
  const [activeTab, setActiveTab] = useState<TabKey>(tabExterna ?? seccionValida ?? 'arquitectura')
  useEffect(() => { if (seccionValida) setActiveTab(seccionValida) }, [seccionValida])
  useEffect(() => { if (tabExterna) setActiveTab(tabExterna) }, [tabExterna])
  useEffect(() => { onTabChange?.(activeTab) }, [activeTab]) // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState<FormState>(emptyForm)
  const [archNodes, setArchNodes] = useState<ArchNode[]>([])
  const [archConnections, setArchConnections] = useState<ArchConnection[]>([])
  const [fases, setFases] = useState<FaseCronograma[]>([])
  const [prd, setPrd] = useState<PrdData>(emptyPrd)
  // Snapshot del PRD ya guardado, para el indicador de "cambios sin
  // guardar" dentro del propio documento (el guardado real sigue siendo
  // el boton grande de toda la pagina, este solo avisa si hace falta usarlo).
  const prdSavedSnapshot = useRef<string>(JSON.stringify(emptyPrd))
  const [prdDirty, setPrdDirty] = useState(false)
  useEffect(() => {
    setPrdDirty(JSON.stringify(prd) !== prdSavedSnapshot.current)
  }, [prd])
  // Diseño técnico (tab hermano del PRD), mismo esquema de "cambios sin guardar".
  const [diseno, setDiseno] = useState<DisenoData>(emptyDiseno)
  const disenoSavedSnapshot = useRef<string>(JSON.stringify(emptyDiseno))
  const [disenoDirty, setDisenoDirty] = useState(false)
  useEffect(() => {
    setDisenoDirty(JSON.stringify(diseno) !== disenoSavedSnapshot.current)
  }, [diseno])
  // Plan de ejecución (tercer documento del flujo), mismo esquema de "cambios sin guardar".
  const [planEj, setPlanEj] = useState<PlanEjecData>(emptyPlanEj)
  const planEjSavedSnapshot = useRef<string>(JSON.stringify(emptyPlanEj))
  const [planEjDirty, setPlanEjDirty] = useState(false)
  useEffect(() => {
    setPlanEjDirty(JSON.stringify(planEj) !== planEjSavedSnapshot.current)
  }, [planEj])
  // Panel lateral de IA por sección del PRD (estilo blade de Azure/AWS). La
  // opción "Generar sección con IA" abre una mini-entrevista: el chat vive
  // en su propio estado, separado del panel, para que cerrar/reabrir el
  // panel en la MISMA sección no pierda la conversación en curso (solo se
  // resetea si se cambia a otra sección, via el efecto de abajo).
  // `itemId` solo se usa para el boton de IA DENTRO de un requisito puntual
  // (debate sobre ese unico requisito) — cuando esta ausente, el panel es a
  // nivel de seccion completa (comportamiento de siempre).
  const [aiPanel, setAiPanel] = useState<{ n: number; key: string; titulo: string; itemId?: string } | null>(null)
  const [aiChat, setAiChat] = useState<{
    seccionKey: string
    itemId?: string
    // Solo aplica al debate de un requisito puntual: cuál de los dos campos
    // se está debatiendo ahora (nunca ambos a la vez).
    campo?: 'texto' | 'criterioAceptacion'
    mensajes: AiChatMsg[]
    cargando: boolean
    error: string | null
    listo: boolean
    // 'mejorar': la persona dice qué está mal y la IA corrige la sección (sin entrevista previa)
    modo?: 'mejorar'
    // Valor de la sección justo antes del último cambio aplicado (para deshacer)
    previo?: unknown
  } | null>(null)
  const [aiChatInput, setAiChatInput] = useState('')
  // "Ocultar" es distinto de cerrar: el panel sale de la vista pero aiPanel y aiChat
  // (conversación y contexto) siguen intactos hasta que se vuelve a mostrar.
  const [aiOculto, setAiOculto] = useState(false)
  useEffect(() => { setAiOculto(false) }, [aiPanel?.key, aiPanel?.itemId])
  useEffect(() => { setAiChat(null); setAiChatInput('') }, [aiPanel?.key, aiPanel?.itemId])
  const [leads, setLeads] = useState<LeadOption[]>([])
  const [loadingLeads, setLoadingLeads] = useState(true)
  const [currentLeadId, setCurrentLeadId] = useState<string | null>(null)
  const { data: session } = useSession()
  const esAdmin = ['ADMIN', 'SUPERADMIN'].includes((session?.user as { role?: string })?.role ?? '')
  // Los documentos como estaban en el servidor al abrir (o al guardar la última vez): sirven para enviar solo lo que cambió
  // y para que el servidor detecte que otra persona o proceso los modificó mientras tanto.
  const baseRaw = useRef<Record<string, string | null>>({})
  const formSaved = useRef<FormState>(emptyForm)
  const archSavedSnapshot = useRef<string>('')
  const cronoSavedSnapshot = useRef<string>('')
  const htmlSavedSnapshot = useRef<string>('')
  const diagramasSavedSnapshot = useRef<string>('[]')
  const [diagramas, setDiagramas] = useState<Diagrama[]>([])
  const [tokenCliente, setTokenCliente] = useState<string | null>(null)
  const [parentId, setParentId] = useState<string | null>(null)
  const [docMeta, setDocMeta] = useState<Record<'prd' | 'diseno' | 'plan', DocMeta>>({ prd: null, diseno: null, plan: null })
  const [conflicto, setConflicto] = useState<{ campos: string[]; vigente: Record<string, string> } | null>(null)
  const [refrescoValor, setRefrescoValor] = useState(0)
  const [verVersiones, setVerVersiones] = useState(false)
  const [tareasPorId, setTareasPorId] = useState<Record<string, TareaBacklog>>({})
  const [dirtyOtros, setDirtyOtros] = useState({ arquitectura: false, cronograma: false, diagramas: false, plan: false, info: false })
  const otrosDirty = Object.values(dirtyOtros).some(Boolean)
  // Estado, comentarios y propuestas de cada pieza (lo que muestran el árbol, la cabecera y el panel del agente)
  const [metaArt, setMetaArt] = useState<Record<string, ArtefactoMeta>>({})
  const [pendientes, setPendientes] = useState<Propuesta[]>([])
  const [guardarAuto, setGuardarAuto] = useState(false)

  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [cargandoBacklogMasivo, setCargandoBacklogMasivo] = useState(false)

  const [arquitecturaHtml, setArquitecturaHtml] = useState<string | null>(null)
  const [verImportado, setVerImportado] = useState(false)
  const [verInfoArq, setVerInfoArq] = useState(false)
  const [archView, setArchView] = useState<'canvas' | 'html'>('canvas')
  // Generacion del diagrama con IA a partir de todo el contexto de la solucion
  const [archGenerando, setArchGenerando] = useState(false)
  const [archError, setArchError] = useState<string | null>(null)
  const [archInfo, setArchInfo] = useState<{ resumen: string; supuestos: string[]; fuentes: string[] } | null>(null)

  const [draggiingPlan, setDraggingPlan] = useState(false)
  const [planFileError, setPlanFileError] = useState('')
  const [planView, setPlanView] = useState<'markdown' | 'visual'>('visual')
  const [cronogramaView, setCronogramaView] = useState<'gantt' | 'lista' | 'linea'>('gantt')
  const planFileInputRef = useRef<HTMLInputElement>(null)
  const htmlFileInputRef = useRef<HTMLInputElement>(null)

  // Riesgos y Cumplimiento son tablas propias (Riesgo/Hito), no un blob JSON
  // dentro de Solucion como el Cronograma — se persisten al toque (crear/
  // editar/borrar pega directo a su API), no dependen del boton Guardar
  // grande de esta pagina.
  const [generandoPrd, setGenerandoPrd] = useState(false)
  const [prdGenError, setPrdGenError] = useState('')
  const [generandoBacklogPrd, setGenerandoBacklogPrd] = useState(false)
  const [backlogPrdError, setBacklogPrdError] = useState('')
  const [tareasBacklog, setTareasBacklog] = useState<TareaBacklog[]>([])
  const [creadaEn, setCreadaEn] = useState<string | null>(null)
  const [loadingTareasBacklog, setLoadingTareasBacklog] = useState(true)
  const [dispatchingTareaId, setDispatchingTareaId] = useState<string | null>(null)
  const [dispatchTareaError, setDispatchTareaError] = useState('')

  useSetPageTitle(embebido ? null : (form.nombre || null))

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch(`/api/soluciones/${id}`)
        if (res.status === 404) { if (!cancelled) { setNotFound(true); setLoading(false) }; return }
        const s = await res.json()
        if (cancelled) return
        aplicarSolucion(s)
      } catch {
        setNotFound(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    async function loadLeads() {
      try {
        const res = await fetch('/api/leads')
        const data = await res.json()
        if (!cancelled) setLeads(Array.isArray(data) ? data : [])
      } catch {
        if (!cancelled) setLeads([])
      } finally {
        if (!cancelled) setLoadingLeads(false)
      }
    }
    async function loadTareasBacklog() {
      try {
        const res = await fetch(`/api/backlog?ligero=1&solucionId=${id}`)
        const data = await res.json()
        // Solo tareas que nacieron de ESTE PRD (prdRequisitoId real) — no
        // todo el historial de la Solucion. El widget muestra "que genero
        // este documento", no "toda la actividad de este proyecto" (eso ya
        // esta en Oficina > Backlog); mostrar tareas viejas sin relacion al
        // PRD actual confundia mas de lo que ayudaba.
        if (!cancelled) guardarTareas(data)
      } catch {
        if (!cancelled) guardarTareas([])
      } finally {
        if (!cancelled) setLoadingTareasBacklog(false)
      }
    }
    load()
    void recargarEspacio()
    loadLeads()
    loadTareasBacklog()
    return () => { cancelled = true }
  }, [id])

  /** Carga en pantalla lo que devolvió el servidor (al abrir y tras guardar) y recuerda cómo estaba para detectar cambios y ediciones simultáneas. */
  function aplicarSolucion(s: Record<string, any>, solo?: string[]) { // eslint-disable-line @typescript-eslint/no-explicit-any
    const quiere = (k: string) => !solo || solo.includes(k)
    if (!solo) {
      const f: FormState = {
        nombre: s.nombre, descripcion: s.descripcion || '', tipo: s.tipo, estado: s.estado, valorEstimado: String(s.valorEstimado ?? 0),
        leadId: s.leadId || '', repositorio: s.repositorio || '', planTrabajo: s.planTrabajo || '',
      }
      setForm(f); formSaved.current = f
      setCurrentLeadId(s.leadId || null)
      setCreadaEn(typeof s.createdAt === 'string' ? s.createdAt : null)
      setTokenCliente(s.tokenCliente || null)
      setParentId(s.parentId || null)
    } else if (quiere('planTrabajo')) {
      setForm(f => ({ ...f, planTrabajo: s.planTrabajo || '' }))
      formSaved.current = { ...formSaved.current, planTrabajo: s.planTrabajo || '' }
    }
    const meta = (raw: unknown): DocMeta => {
      try { const o = typeof raw === 'string' ? JSON.parse(raw) : null; return o && (o.aprobacion || o.reabierto) ? { aprobacion: o.aprobacion, reabierto: o.reabierto } : null } catch { return null }
    }
    if (quiere('arquitecturaHtml')) { setArquitecturaHtml(s.arquitecturaHtml || null); htmlSavedSnapshot.current = s.arquitecturaHtml || '' }
    if (quiere('arquitectura')) {
      let nodes: ArchNode[] = []
      let conns: ArchConnection[] = []
      try {
        const p = s.arquitectura ? JSON.parse(s.arquitectura) : null
        if (Array.isArray(p)) nodes = p
        else if (p && typeof p === 'object') { nodes = Array.isArray(p.nodes) ? p.nodes : []; conns = Array.isArray(p.connections) ? p.connections : [] }
      } catch { /* arquitectura vacía o inválida */ }
      setArchNodes(nodes); setArchConnections(conns)
      archSavedSnapshot.current = JSON.stringify({ nodes, connections: conns })
    }
    if (quiere('cronograma')) {
      let fs: FaseCronograma[] = []
      try { fs = s.cronograma ? JSON.parse(s.cronograma) : [] } catch { fs = [] }
      setFases(fs); cronoSavedSnapshot.current = JSON.stringify(fs)
    }
    if (quiere('prd')) {
      let cargado = emptyPrd
      try { const p = s.prd ? JSON.parse(s.prd) : null; if (p && typeof p === 'object') cargado = migrarPrd(p) } catch { /* PRD vacío o inválido */ }
      setPrd(cargado); prdSavedSnapshot.current = JSON.stringify(cargado)
      setDocMeta(m => ({ ...m, prd: meta(s.prd) }))
    }
    if (quiere('disenoTecnico')) {
      let cargado = emptyDiseno
      try { const p = s.disenoTecnico ? JSON.parse(s.disenoTecnico) : null; if (p && typeof p === 'object') cargado = migrarDiseno(p) } catch { /* vacío o inválido */ }
      setDiseno(cargado); disenoSavedSnapshot.current = JSON.stringify(cargado)
      setDocMeta(m => ({ ...m, diseno: meta(s.disenoTecnico) }))
    }
    if (quiere('planEjecucion')) {
      let cargado = emptyPlanEj
      try { const p = s.planEjecucion ? JSON.parse(s.planEjecucion) : null; if (p && typeof p === 'object') cargado = migrarPlanEj(p) } catch { /* vacío o inválido */ }
      setPlanEj(cargado); planEjSavedSnapshot.current = JSON.stringify(cargado)
      setDocMeta(m => ({ ...m, plan: meta(s.planEjecucion) }))
    }
    if (quiere('diagramas')) {
      let d: Diagrama[] = []
      try { const p = s.diagramas ? JSON.parse(s.diagramas) : []; if (Array.isArray(p)) d = p } catch { /* vacío o inválido */ }
      setDiagramas(d); diagramasSavedSnapshot.current = JSON.stringify(d)
    }
    const claves = ['arquitectura', 'arquitecturaHtml', 'planTrabajo', 'cronograma', 'prd', 'disenoTecnico', 'planEjecucion', 'diagramas']
    baseRaw.current = { ...baseRaw.current, ...Object.fromEntries(claves.filter(quiere).map(k => [k, (s[k] as string | null | undefined) ?? null])) }
  }

  function guardarTareas(data: unknown) {
    const arr = (Array.isArray(data) ? data : []) as TareaBacklog[]
    setTareasPorId(Object.fromEntries(arr.map(t => [t.id, t])))
    setTareasBacklog(arr.filter(t => !!t.prdRequisitoId))
  }
  async function recargarTareas() {
    try { guardarTareas(await apiJson(`/api/backlog?ligero=1&solucionId=${id}`)) } catch { /* se queda la lista que había */ }
  }
  /** Trae el valor vigente (un cambio aprobado lo modifica en el servidor) sin tocar lo demás que se esté editando. */
  async function refrescarValor() {
    try {
      const s = await apiJson<Record<string, any>>(`/api/soluciones/${id}`) // eslint-disable-line @typescript-eslint/no-explicit-any
      const v = String(s.valorEstimado ?? 0)
      setForm(f => ({ ...f, valorEstimado: v }))
      formSaved.current = { ...formSaved.current, valorEstimado: v }
      setRefrescoValor(n => n + 1)
    } catch { /* se queda como estaba */ }
  }

  /** Vuelve a leer el estado, los comentarios y las propuestas de todas las piezas. */
  async function recargarEspacio() {
    try {
      const [a, p] = await Promise.all([
        apiJson<ArtefactoMeta[]>(`/api/soluciones/${id}/artefactos`),
        apiJson<Propuesta[]>(`/api/soluciones/${id}/propuestas?estado=PENDIENTE`),
      ])
      setMetaArt(Object.fromEntries((Array.isArray(a) ? a : []).map(m => [m.clave, m])))
      setPendientes(Array.isArray(p) ? p : [])
    } catch { /* se queda lo que había */ }
  }
  /** El servidor cambió una pieza (se aprobó, se aceptó una propuesta…): traer su contenido y su estado. */
  async function refrescarArtefacto(clave: string) {
    try {
      const sol = await apiJson<Record<string, any>>(`/api/soluciones/${id}`) // eslint-disable-line @typescript-eslint/no-explicit-any
      aplicarSolucion(sol, [clave])
    } catch { /* se queda como estaba */ }
    await recargarEspacio()
  }
  /** Trae una versión anterior al editor (queda sin guardar hasta pulsar Guardar). */
  function restaurarArtefacto(clave: string, contenido: string) {
    try {
      if (clave === 'prd') setPrd(migrarPrd(JSON.parse(contenido)))
      else if (clave === 'disenoTecnico') setDiseno(migrarDiseno(JSON.parse(contenido)))
      else if (clave === 'planEjecucion') setPlanEj(migrarPlanEj(JSON.parse(contenido)))
      else if (clave === 'arquitectura') {
        const p = JSON.parse(contenido)
        setArchNodes(Array.isArray(p) ? p : Array.isArray(p?.nodes) ? p.nodes : [])
        setArchConnections(Array.isArray(p?.connections) ? p.connections : [])
      } else if (clave === 'cronograma') setFases(JSON.parse(contenido))
      else if (clave === 'diagramas') setDiagramas(JSON.parse(contenido))
      else if (clave === 'planTrabajo') setForm(f => ({ ...f, planTrabajo: contenido }))
      setError('')
    } catch { setError('No se pudo leer esa versión.') }
  }

  async function dispatchTarea(taskId: string) {
    setDispatchingTareaId(taskId)
    setDispatchTareaError('')
    try {
      const res = await fetch('/api/executor/dispatch', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data?.error || 'No se pudo disparar la tarea.')
      }
      setTareasBacklog(prev => prev.map(t => t.id === taskId ? { ...t, status: 'IN_PROGRESS' } : t))
    } catch (err: unknown) {
      setDispatchTareaError(err instanceof Error ? err.message : 'Error inesperado al disparar la tarea.')
    } finally {
      setDispatchingTareaId(null)
    }
  }

  function importPlanFile(file: File | undefined) {
    if (!file) return
    const okExt = /\.(md|markdown|txt)$/i.test(file.name)
    if (!okExt) { setPlanFileError('Solo se aceptan archivos .md, .markdown o .txt.'); return }
    setPlanFileError('')
    const reader = new FileReader()
    reader.onload = () => setForm(f => ({ ...f, planTrabajo: String(reader.result || '') }))
    reader.onerror = () => setPlanFileError('No se pudo leer el archivo.')
    reader.readAsText(file)
  }

  async function generarArquitecturaIA() {
    if (archNodes.length > 0 && !window.confirm(
      `El lienzo ya tiene ${archNodes.length} componente(s). La IA los toma como base y va a reemplazar el diagrama actual por una versión completa. ¿Continuar?`
    )) return
    setArchGenerando(true); setArchError(null)
    try {
      if (hayCambios && !(await handleSave({ silencioso: true }))) { setArchError('No se pudo guardar antes de generar: revisa el aviso de guardado.'); return }
      // La IA lee lo GUARDADO en base de datos: si hay cambios recientes en el PRD,
      // el diseño técnico o el lienzo, hay que guardarlos antes para que cuenten.
      const res = await fetch(`/api/soluciones/${id}/arquitectura-generate`, { method: 'POST' })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'No se pudo generar la arquitectura')
      setArchNodes(d.nodes)
      setArchConnections(d.connections)
      setArchInfo({ resumen: d.resumen || '', supuestos: d.supuestos || [], fuentes: d.fuentes || [] })
      setArchView('canvas')
    } catch (e) {
      setArchError(e instanceof Error ? e.message : 'No se pudo generar la arquitectura')
    } finally { setArchGenerando(false) }
  }

  const [disGenerando, setDisGenerando] = useState(false)
  const [menuDescDis, setMenuDescDis] = useState(false)
  const [avisoDescDis, setAvisoDescDis] = useState('')
  const [disError, setDisError] = useState<string | null>(null)
  const [disInfo, setDisInfo] = useState<{ supuestos: string[]; fuentes: string[] } | null>(null)

  async function generarDisenoIA() {
    if (disenoTieneContenido(diseno) && !window.confirm('La IA va a reemplazar el contenido del Diseño técnico por una versión completa. ¿Continuar?')) return
    setDisGenerando(true); setDisError(null)
    try {
      if (hayCambios && !(await handleSave({ silencioso: true }))) { setDisError('No se pudo guardar antes de generar: revisa el aviso de guardado.'); return }
      const res = await fetch(`/api/soluciones/${id}/diseno-generate`, { method: 'POST' })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'No se pudo generar el diseño técnico')
      setDiseno(prev => ({ ...migrarDiseno(d.diseno ?? {}), estadoDocumento: prev.estadoDocumento }))
      setDisInfo({ supuestos: Array.isArray(d.diseno?.supuestos) ? d.diseno.supuestos.map(String) : [], fuentes: d.fuentes || [] })
    } catch (e) {
      setDisError(e instanceof Error ? e.message : 'No se pudo generar el diseño técnico')
    } finally { setDisGenerando(false) }
  }

  function importHtmlFile(file: File | undefined) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setArquitecturaHtml(String(reader.result || ''))
    reader.readAsText(file)
  }

  function addFase() {
    setFases(prev => [...prev, { id: makeId(), fase: '', fechaInicio: '', fechaFin: '', estado: 'PENDIENTE' }])
  }
  function updateFase(fid: string, patch: Partial<FaseCronograma>) {
    setFases(prev => prev.map(f => f.id === fid ? { ...f, ...patch } : f))
  }
  function removeFase(fid: string) {
    setFases(prev => prev.filter(f => f.id !== fid))
  }

  function updatePrdField<K extends keyof PrdData>(key: K, value: PrdData[K]) {
    setPrd(prev => ({ ...prev, [key]: value }))
  }

  // Plan de ejecución: handlers genericos para sus 3 secciones-tabla.
  function updatePlanEjField<K extends keyof PlanEjecData>(key: K, value: PlanEjecData[K]) {
    setPlanEj(prev => ({ ...prev, [key]: value }))
  }
  function addPEItem(key: PEListKey) {
    setPlanEj(prev => ({ ...prev, [key]: [...(prev[key] as unknown as Record<string, string>[]), itemVacioPE(key)] }) as PlanEjecData)
  }
  function updatePEItem(key: PEListKey, itemId: string, campo: string, valor: string) {
    setPlanEj(prev => ({
      ...prev,
      [key]: (prev[key] as unknown as Record<string, string>[]).map(it => it.id === itemId ? { ...it, [campo]: valor } : it),
    }) as PlanEjecData)
  }
  function removePEItem(key: PEListKey, itemId: string) {
    setPlanEj(prev => ({
      ...prev,
      [key]: (prev[key] as unknown as Record<string, string>[]).filter(it => it.id !== itemId),
    }) as PlanEjecData)
  }

  // Diseño técnico: handlers genericos para sus 4 secciones-tabla.
  function updateDisenoField<K extends keyof DisenoData>(key: K, value: DisenoData[K]) {
    setDiseno(prev => ({ ...prev, [key]: value }))
  }
  function addDTItem(key: DTListKey) {
    setDiseno(prev => ({ ...prev, [key]: [...(prev[key] as unknown as Record<string, string>[]), itemVacioDT(key)] }) as DisenoData)
  }
  function updateDTItem(key: DTListKey, itemId: string, campo: string, valor: string) {
    setDiseno(prev => ({
      ...prev,
      [key]: (prev[key] as unknown as Record<string, string>[]).map(it => it.id === itemId ? { ...it, [campo]: valor } : it),
    }) as DisenoData)
  }
  function removeDTItem(key: DTListKey, itemId: string) {
    setDiseno(prev => ({
      ...prev,
      [key]: (prev[key] as unknown as Record<string, string>[]).filter(it => it.id !== itemId),
    }) as DisenoData)
  }

  // Lo que ya hay en el PRD para una sección, en la forma "plana" que espera
  // el backend del chat de IA (sin ids internos ni HTML de edicion) — para
  // que la entrevista sepa que ya existe y pueda completar/mejorar en vez de
  // ignorarlo.
  function valorActualDeSeccion(seccionKey: string): unknown {
    switch (seccionKey) {
      case 'resumen': return prd.resumenEjecutivo
      case 'problema': return prd.problema
      case 'objetivoGeneral': return prd.objetivoGeneral
      case 'objetivosEspecificos': case 'dentroDeAlcance': case 'fueraDeAlcance':
      case 'riesgos': case 'dependencias': case 'supuestos': case 'preguntasAbiertas':
        return prd[seccionKey as SimpleListKey].map(it => it.texto)
      case 'personas': return prd.personas.map(p => ({ rol: p.rol, necesidad: p.necesidad }))
      case 'requisitos': return prd.requisitos.map(r => ({ tipo: r.tipo, texto: r.texto, criterioAceptacion: r.criterioAceptacion, prioridad: r.prioridad }))
      case 'rnf': return prd.requisitosNoFuncionales.map(r => ({ categoria: r.categoria, texto: r.texto }))
      case 'metricas': return prd.metricas.map(m => ({ nombre: m.nombre, meta: m.meta, comoSeMide: m.comoSeMide }))
      case 'dt_arquitectura': return diseno.arquitectura
      case 'dt_seguridad': return diseno.seguridad
      case 'dt_escalabilidad': return diseno.escalabilidad
      case 'dt_modelo': return diseno.entidades.map(({ id: _i, ...r }) => r)
      case 'dt_stack': return diseno.stack.map(({ id: _i, ...r }) => r)
      case 'dt_integraciones': return diseno.integraciones.map(({ id: _i, ...r }) => r)
      case 'dt_decisiones': return diseno.decisiones.map(({ id: _i, ...r }) => r)
      case 'pe_qa': return planEj.qa
      case 'pe_release': return planEj.release
      case 'pe_cambios': return planEj.cambios
      case 'pe_ambientes': return planEj.ambientes.map(({ id: _i, ...r }) => r)
      case 'pe_raci': return planEj.raci.map(({ id: _i, ...r }) => r)
      case 'pe_comunicacion': return planEj.comunicacion.map(({ id: _i, ...r }) => r)
      default: return null
    }
  }

  // Antes "Generar sección con IA" pisaba lo que ya había en esa sección sin
  // avisar (texto libre → string no vacío; listas/tablas → longitud > 0).
  // Se usa para pedir confirmación antes de arrancar la entrevista si hay
  // algo que se perdería.
  function seccionTieneContenido(seccionKey: string): boolean {
    const v = valorActualDeSeccion(seccionKey)
    if (typeof v === 'string') return v.trim().length > 0
    if (Array.isArray(v)) return v.length > 0
    return false
  }

  // Aplica el "valor" final que devolvio el chat de IA (tipo: "contenido") a
  // la seccion correspondiente del PRD, generando ids nuevos para cada item
  // (el modelo nunca los incluye).
  function aplicarContenidoIA(seccionKey: string, valor: unknown) {
    switch (seccionKey) {
      case 'resumen': updatePrdField('resumenEjecutivo', escapeIfPlain(String(valor ?? ''))); break
      case 'problema': updatePrdField('problema', escapeIfPlain(String(valor ?? ''))); break
      case 'objetivoGeneral': updatePrdField('objetivoGeneral', escapeIfPlain(String(valor ?? ''))); break
      case 'objetivosEspecificos': case 'dentroDeAlcance': case 'fueraDeAlcance':
      case 'riesgos': case 'dependencias': case 'supuestos': case 'preguntasAbiertas': {
        const items = Array.isArray(valor) ? valor.map(v => String(v)) : []
        updatePrdField(seccionKey as SimpleListKey, items.map(texto => ({ id: makeId(), texto })))
        break
      }
      case 'personas': {
        const items = Array.isArray(valor) ? valor : []
        updatePrdField('personas', items.map((p: any) => ({ id: makeId(), rol: String(p?.rol ?? ''), necesidad: String(p?.necesidad ?? '') })))
        break
      }
      case 'requisitos': {
        const items = Array.isArray(valor) ? valor : []
        const prioridadesValidas: PrioridadRequisito[] = ['MUST', 'SHOULD', 'COULD', 'WONT']
        updatePrdField('requisitos', items.map((r: any) => ({
          id: makeId(),
          tipo: r?.tipo === 'caso_uso' ? 'caso_uso' : 'historia',
          texto: escapeIfPlain(String(r?.texto ?? '')),
          criterioAceptacion: escapeIfPlain(String(r?.criterioAceptacion ?? '')),
          prioridad: prioridadesValidas.includes(r?.prioridad) ? r.prioridad : 'SHOULD',
          estado: 'PROPUESTO' as EstadoRequisito,
        })))
        break
      }
      case 'rnf': {
        const items = Array.isArray(valor) ? valor : []
        updatePrdField('requisitosNoFuncionales', items.map((r: any) => ({ id: makeId(), categoria: String(r?.categoria ?? 'otro'), texto: String(r?.texto ?? '') })))
        break
      }
      case 'metricas': {
        const items = Array.isArray(valor) ? valor : []
        updatePrdField('metricas', items.map((m: any) => ({ id: makeId(), nombre: String(m?.nombre ?? ''), meta: String(m?.meta ?? ''), comoSeMide: String(m?.comoSeMide ?? '') })))
        break
      }
      case 'dt_arquitectura': updateDisenoField('arquitectura', escapeIfPlain(String(valor ?? ''))); break
      case 'dt_seguridad': updateDisenoField('seguridad', escapeIfPlain(String(valor ?? ''))); break
      case 'dt_escalabilidad': updateDisenoField('escalabilidad', escapeIfPlain(String(valor ?? ''))); break
      case 'dt_modelo': case 'dt_stack': case 'dt_integraciones': case 'dt_decisiones': {
        const key = ({ dt_modelo: 'entidades', dt_stack: 'stack', dt_integraciones: 'integraciones', dt_decisiones: 'decisiones' } as const)[seccionKey]
        const items = Array.isArray(valor) ? valor : []
        const nuevos = items.map((x: Record<string, unknown>) => {
          const o: Record<string, string> = { id: makeId() }
          for (const c of DT_TABLAS[key].cols) o[c.campo] = String(x?.[c.campo] ?? '')
          return o
        })
        setDiseno(prev => ({ ...prev, [key]: nuevos }) as DisenoData)
        break
      }
      case 'pe_qa': updatePlanEjField('qa', escapeIfPlain(String(valor ?? ''))); break
      case 'pe_release': updatePlanEjField('release', escapeIfPlain(String(valor ?? ''))); break
      case 'pe_cambios': updatePlanEjField('cambios', escapeIfPlain(String(valor ?? ''))); break
      case 'pe_ambientes': case 'pe_raci': case 'pe_comunicacion': {
        const key = ({ pe_ambientes: 'ambientes', pe_raci: 'raci', pe_comunicacion: 'comunicacion' } as const)[seccionKey]
        const items = Array.isArray(valor) ? valor : []
        const nuevos = items.map((x: Record<string, unknown>) => {
          const o: Record<string, string> = { id: makeId() }
          for (const c of PE_TABLAS[key].cols) o[c.campo] = String(x?.[c.campo] ?? '')
          return o
        })
        setPlanEj(prev => ({ ...prev, [key]: nuevos }) as PlanEjecData)
        break
      }
    }
  }

  // Un turno de la mini-entrevista de IA por sección: manda el historial +
  // (opcionalmente) la nueva respuesta del usuario, y segun el "tipo" que
  // devuelve el backend, o agrega la pregunta siguiente al chat, o aplica el
  // contenido final directamente al PRD.
  async function enviarTurnoAI(seccionKey: string, historialPrevio: AiChatMsg[], mensajeUsuario?: string, itemId?: string, campo?: 'texto' | 'criterioAceptacion', modo?: 'mejorar') {
    const historial = mensajeUsuario ? [...historialPrevio, { role: 'user' as const, content: mensajeUsuario }] : historialPrevio
    const coincide = (c: typeof aiChat) => !!c && c.seccionKey === seccionKey && c.itemId === itemId && c.campo === campo
    setAiChat(prev => coincide(prev) ? { ...prev!, mensajes: historial, cargando: true, error: null } : prev)
    try {
      // Debate de UN requisito puntual (itemId presente): el "valorActual" es
      // SOLO el campo elegido (texto O criterioAceptacion, nunca los dos a
      // la vez) — el otro campo se manda aparte como contexto de lectura.
      const requisitoDebate = itemId ? prd.requisitos.find(r => r.id === itemId) : undefined
      const valorActual = itemId
        ? (requisitoDebate ? requisitoDebate[campo === 'criterioAceptacion' ? 'criterioAceptacion' : 'texto'] : null)
        : valorActualDeSeccion(seccionKey)

      const res = await fetch(`/api/soluciones/${id}/prd-seccion-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seccionKey,
          itemId,
          campo,
          modo,
          valorActual,
          contextoRequisito: requisitoDebate ? { texto: requisitoDebate.texto, criterioAceptacion: requisitoDebate.criterioAceptacion } : undefined,
          historial,
          // Solo relevante para "requisitos" (el backend lo usa para exigir
          // que TODO lo que ya está definido en alcance/personas/objetivos
          // quede cubierto por al menos un requisito, no solo el flujo
          // principal) — se manda igual para las demás secciones, el
          // backend simplemente lo ignora si no aplica.
          contextoPrd: {
            dentroDeAlcance: prd.dentroDeAlcance.map(it => it.texto).filter(Boolean),
            objetivosEspecificos: prd.objetivosEspecificos.map(it => it.texto).filter(Boolean),
            personas: prd.personas.map(p => `${p.rol}: ${p.necesidad}`).filter(s => s.trim() !== ':'),
            requisitos: prd.requisitos.map(r => `[${r.prioridad}] ${r.texto.replace(/<[^>]+>/g, ' ')}`).filter(t => t.length > 12),
            requisitosNoFuncionales: prd.requisitosNoFuncionales.map(r => `${r.categoria}: ${r.texto}`).filter(t => t.length > 12),
            stack: diseno.stack.map(x => `${x.capa}: ${x.tecnologia}`).filter(t => t.length > 3),
            integraciones: diseno.integraciones.map(x => `${x.sistema}: ${x.proposito}`).filter(t => t.length > 3),
          },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'No se pudo continuar la conversación.')
      if (data.tipo === 'pregunta') {
        const opciones = Array.isArray(data.opciones) ? data.opciones.map((o: unknown) => String(o)).filter(Boolean).slice(0, 5) : []
        setAiChat(prev => coincide(prev)
          ? { ...prev!, mensajes: [...historial, { role: 'assistant', content: String(data.mensaje ?? ''), opciones }], cargando: false }
          : prev)
      } else if (data.tipo === 'respuesta') {
        setAiChat(prev => coincide(prev)
          ? { ...prev!, mensajes: [...historial, { role: 'assistant', content: String(data.mensaje ?? '') }], cargando: false }
          : prev)
      } else if (data.tipo === 'contenido') {
        if (itemId && campo) {
          updateRequisito(itemId, { [campo]: escapeIfPlain(String(data.valor ?? '')) })
        } else {
          aplicarContenidoIA(seccionKey, data.valor)
        }
        if (modo === 'mejorar' && !itemId) {
          // Se queda abierto para seguir afinando; guarda el valor previo para poder deshacer
          const previo = JSON.parse(JSON.stringify(valorActual ?? null))
          const cambios = typeof data.cambios === 'string' && data.cambios.trim() ? data.cambios.trim() : 'Sección actualizada.'
          setAiChat(prev => coincide(prev)
            ? { ...prev!, mensajes: [...historial, { role: 'assistant', content: 'Listo, apliqué los cambios. ' + cambios + ' ¿Algo más que ajustar?' }], cargando: false, previo }
            : prev)
        } else {
          setAiChat(prev => coincide(prev)
            ? { ...prev!, mensajes: [...historial, { role: 'assistant', content: itemId ? 'Versión revisada aplicada.' : 'Contenido generado y aplicado a la sección.' }], cargando: false, listo: true }
            : prev)
        }
      } else {
        throw new Error('Respuesta inesperada del asistente.')
      }
    } catch (err: unknown) {
      setAiChat(prev => coincide(prev)
        ? { ...prev!, cargando: false, error: err instanceof Error ? err.message : 'Error inesperado.' }
        : prev)
    }
  }

  // Handlers genericos para las 7 secciones que son listas de texto simples
  // (objetivosEspecificos, dentroDeAlcance, fueraDeAlcance, supuestos,
  // riesgos, dependencias, preguntasAbiertas) — mismo shape, mismo CRUD.
  function addSimpleItem(key: SimpleListKey) {
    setPrd(prev => ({ ...prev, [key]: [...prev[key], { id: makeId(), texto: '' }] }))
  }
  function updateSimpleItem(key: SimpleListKey, itemId: string, texto: string) {
    setPrd(prev => ({ ...prev, [key]: prev[key].map(it => it.id === itemId ? { ...it, texto } : it) }))
  }
  function removeSimpleItem(key: SimpleListKey, itemId: string) {
    setPrd(prev => ({ ...prev, [key]: prev[key].filter(it => it.id !== itemId) }))
  }

  function addRequisito() {
    setPrd(prev => ({ ...prev, requisitos: [...prev.requisitos, { id: makeId(), tipo: 'historia', texto: '', criterioAceptacion: '', prioridad: 'SHOULD', estado: 'PROPUESTO' }] }))
  }
  function updateRequisito(rid: string, patch: Partial<Requisito>) {
    setPrd(prev => ({ ...prev, requisitos: prev.requisitos.map(r => r.id === rid ? { ...r, ...patch } : r) }))
  }
  function removeRequisito(rid: string) {
    setPrd(prev => ({ ...prev, requisitos: prev.requisitos.filter(r => r.id !== rid) }))
  }

  function addPersona() {
    setPrd(prev => ({ ...prev, personas: [...prev.personas, { id: makeId(), rol: '', necesidad: '' }] }))
  }
  function updatePersona(pid: string, patch: Partial<Persona>) {
    setPrd(prev => ({ ...prev, personas: prev.personas.map(p => p.id === pid ? { ...p, ...patch } : p) }))
  }
  function removePersona(pid: string) {
    setPrd(prev => ({ ...prev, personas: prev.personas.filter(p => p.id !== pid) }))
  }

  function addRnF() {
    setPrd(prev => ({ ...prev, requisitosNoFuncionales: [...prev.requisitosNoFuncionales, { id: makeId(), categoria: 'performance', texto: '' }] }))
  }
  function updateRnF(rid: string, patch: Partial<RequisitoNoFuncional>) {
    setPrd(prev => ({ ...prev, requisitosNoFuncionales: prev.requisitosNoFuncionales.map(r => r.id === rid ? { ...r, ...patch } : r) }))
  }
  function removeRnF(rid: string) {
    setPrd(prev => ({ ...prev, requisitosNoFuncionales: prev.requisitosNoFuncionales.filter(r => r.id !== rid) }))
  }

  function addMetrica() {
    setPrd(prev => ({ ...prev, metricas: [...prev.metricas, { id: makeId(), nombre: '', meta: '', comoSeMide: '' }] }))
  }
  function updateMetrica(mid: string, patch: Partial<Metrica>) {
    setPrd(prev => ({ ...prev, metricas: prev.metricas.map(m => m.id === mid ? { ...m, ...patch } : m) }))
  }
  function removeMetrica(mid: string) {
    setPrd(prev => ({ ...prev, metricas: prev.metricas.filter(m => m.id !== mid) }))
  }

  // Genera un borrador con IA a partir de nombre/descripcion/tipo/planTrabajo
  // ya guardados en la Solucion. Solo completa las secciones vacias —
  // nunca pisa lo que el usuario ya escribio a mano.
  async function generarPrdConIA() {
    // Guardia contra doble-disparo (doble click antes de que el boton se
    // deshabilite): dos llamadas concurrentes usan el mismo x-opencode-session
    // (fijo por Solucion, no por request) del lado del servidor, y una de
    // las dos puede volver con error mientras la otra si genero contenido —
    // exactamente el caso real reportado (contenido visible + error visible
    // al mismo tiempo).
    if (generandoPrd) return
    setGenerandoPrd(true)
    setPrdGenError('')
    try {
      const res = await fetch(`/api/soluciones/${id}/prd-generate`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'No se pudo generar el borrador.')
      const draft = migrarPrd((data.prd ?? {}) as Record<string, unknown>)
      if (Array.isArray(data.avisos) && data.avisos.length > 0) setPrdGenError(data.avisos.join(' '))
      setPrd(prev => ({
        estadoDocumento: prev.estadoDocumento,
        resumenEjecutivo: prev.resumenEjecutivo.trim() ? prev.resumenEjecutivo : draft.resumenEjecutivo,
        problema: prev.problema.trim() ? prev.problema : draft.problema,
        objetivoGeneral: prev.objetivoGeneral.trim() ? prev.objetivoGeneral : draft.objetivoGeneral,
        objetivosEspecificos: prev.objetivosEspecificos.length > 0 ? prev.objetivosEspecificos : draft.objetivosEspecificos,
        dentroDeAlcance: prev.dentroDeAlcance.length > 0 ? prev.dentroDeAlcance : draft.dentroDeAlcance,
        fueraDeAlcance: prev.fueraDeAlcance.length > 0 ? prev.fueraDeAlcance : draft.fueraDeAlcance,
        personas: prev.personas.length > 0 ? prev.personas : draft.personas,
        requisitos: prev.requisitos.length > 0 ? prev.requisitos : draft.requisitos,
        requisitosNoFuncionales: prev.requisitosNoFuncionales.length > 0 ? prev.requisitosNoFuncionales : draft.requisitosNoFuncionales,
        metricas: prev.metricas.length > 0 ? prev.metricas : draft.metricas,
        riesgos: prev.riesgos.length > 0 ? prev.riesgos : draft.riesgos,
        dependencias: prev.dependencias.length > 0 ? prev.dependencias : draft.dependencias,
        supuestos: prev.supuestos.length > 0 ? prev.supuestos : draft.supuestos,
        preguntasAbiertas: prev.preguntasAbiertas.length > 0 ? prev.preguntasAbiertas : draft.preguntasAbiertas,
      }))
    } catch (err: unknown) {
      setPrdGenError(err instanceof Error ? err.message : 'Error inesperado al generar el borrador.')
    } finally {
      setGenerandoPrd(false)
    }
  }

  // Crea un BacklogItem real por cada requisito que todavia no tenga uno
  // (evita duplicados via backlogItemId). El link se guarda en prdRequisitoId
  // para que dispatchTask() pueda despues inyectar el criterio de aceptacion
  // real al agente, y el verificador lo use para decidir DONE/FAILED
  // (MASD-0003-0007 / MASD-0004-0004). Igual que "cargar en backlog" del
  // Cronograma: el link queda en memoria hasta que se aprieta "Guardar cambios".
  const PRIORIDAD_A_BACKLOG: Record<PrioridadRequisito, string> = {
    MUST: 'HIGH', SHOULD: 'MEDIUM', COULD: 'LOW', WONT: 'LOW',
  }

  // Solo se puede generar backlog desde un PRD ya Aprobado — evita crear
  // tareas reales de un documento a medio escribir que despues cambia.
  async function generarBacklogDesdePRD() {
    if (prd.estadoDocumento !== 'APROBADO' || diseno.estadoDocumento !== 'APROBADO') {
      setBacklogPrdError('El PRD y el Diseño Técnico deben estar en estado "Aprobado" antes de generar backlog.')
      return
    }
    if (prdDirty || disenoDirty) {
      setBacklogPrdError('Guarda los cambios del PRD y del diseño antes de generar el backlog: se genera desde lo guardado.')
      return
    }
    setGenerandoBacklogPrd(true)
    setBacklogPrdError('')
    try {
      const r = await apiJson<{ creadas: number; omitidas: number }>(`/api/soluciones/${id}/backlog-desde-prd`, { method: 'POST' })
      const sol = await apiJson<Record<string, any>>(`/api/soluciones/${id}`) // eslint-disable-line @typescript-eslint/no-explicit-any
      aplicarSolucion(sol, ['prd'])
      await recargarTareas()
      if (r.creadas === 0) setBacklogPrdError('Todos los requisitos ya tenían su tarea en el backlog.')
    } catch (err: unknown) {
      setBacklogPrdError(err instanceof Error ? err.message : 'Error inesperado generando el backlog.')
    } finally {
      setGenerandoBacklogPrd(false)
    }
  }

  function generarCronogramaDesdePlan() {
    const steps = extractStepsFromPlan(form.planTrabajo)
    if (steps.length === 0) {
      setError('No se encontraron pasos numerados en el Plan de Trabajo.')
      return
    }
    if (fases.length > 0 && !window.confirm(`Esto va a reemplazar las ${fases.length} fase(s) actuales por ${steps.length} fase(s) extraída(s) del plan. ¿Continuar?`)) return
    setError('')
    setFases(steps.map(s => ({ id: makeId(), fase: s, fechaInicio: '', fechaFin: '', estado: 'PENDIENTE' })))
  }

  async function cargarTodasAlBacklog() {
    const pendientes = fases.filter(f => !f.backlogItemId)
    if (pendientes.length === 0) return
    if (!window.confirm(`Esto va a crear ${pendientes.length} tarea(s) nueva(s) en el Backlog (las que ya están cargadas se omiten). ¿Continuar?`)) return
    setCargandoBacklogMasivo(true)
    setError('')
    try {
      for (const f of pendientes) {
        const res = await fetch('/api/backlog', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: f.fase || 'Sin nombre',
            solucionId: id,
            type: 'TASK',
            priority: 'MEDIUM',
            status: ESTADO_A_BACKLOG[f.estado] || 'BACKLOG',
          }),
        })
        if (!res.ok) continue
        const created = await res.json()
        updateFase(f.id, { backlogItemId: created.id })
      }
    } catch {
      setError('Hubo un error cargando algunas fases al backlog.')
    } finally {
      setCargandoBacklogMasivo(false)
      // El vínculo fase → tarea vive en el cronograma: se guarda de inmediato para no duplicar tareas si se cierra la pantalla.
      setGuardarAuto(true)
      void recargarTareas()
    }
  }

  function handleLeadChange(leadId: string) {
    setForm(f => ({ ...f, leadId }))
  }

  /**
   * Guarda SOLO lo que cambió, cada documento con la base con la que se abrió: si otra persona o un proceso lo modificó
   * mientras tanto, el servidor responde 409 y aquí se pregunta qué hacer en vez de pisar su trabajo.
   */
  async function handleSave(opts?: { forzar?: boolean; silencioso?: boolean }): Promise<boolean> {
    if (!form.nombre.trim()) { setError('El nombre es obligatorio.'); setEditOpen(true); return false }
    const cambios: Record<string, unknown> = {}
    const base: Record<string, string | null> = {}
    const doc = (clave: string, actual: string, guardado: string) => {
      if (actual !== guardado) { cambios[clave] = actual; base[clave] = baseRaw.current[clave] ?? null }
    }
    doc('prd', JSON.stringify(prd), prdSavedSnapshot.current)
    doc('disenoTecnico', JSON.stringify(diseno), disenoSavedSnapshot.current)
    doc('planEjecucion', JSON.stringify(planEj), planEjSavedSnapshot.current)
    doc('arquitectura', JSON.stringify({ nodes: archNodes, connections: archConnections }), archSavedSnapshot.current)
    doc('cronograma', JSON.stringify(fases), cronoSavedSnapshot.current)
    doc('diagramas', JSON.stringify(diagramas), diagramasSavedSnapshot.current)
    doc('arquitecturaHtml', arquitecturaHtml || '', htmlSavedSnapshot.current)
    doc('planTrabajo', form.planTrabajo.trim(), formSaved.current.planTrabajo.trim())
    const f0 = formSaved.current
    if (form.nombre.trim() !== f0.nombre) cambios.nombre = form.nombre.trim()
    if (form.descripcion.trim() !== f0.descripcion.trim()) cambios.descripcion = form.descripcion.trim() || null
    if (form.tipo !== f0.tipo) cambios.tipo = form.tipo
    if (form.estado !== f0.estado) cambios.estado = form.estado
    if (form.valorEstimado !== f0.valorEstimado) cambios.valorEstimado = parseFloat(form.valorEstimado) || 0
    if (form.leadId !== f0.leadId) cambios.leadId = form.leadId || null
    if (form.repositorio.trim() !== f0.repositorio.trim()) cambios.repositorio = form.repositorio.trim() || null
    if (Object.keys(cambios).length === 0) {
      if (!opts?.silencioso) setSavedAt(Date.now())
      return true
    }
    setSaving(true)
    setError('')
    try {
      const sol = await apiJson<Record<string, any>>(`/api/soluciones/${id}`, { // eslint-disable-line @typescript-eslint/no-explicit-any
        method: 'PUT',
        body: JSON.stringify({ ...cambios, base, ...(opts?.forzar ? { forzar: true } : {}) }),
      })
      aplicarSolucion(sol)
      setConflicto(null)
      setSavedAt(Date.now())
      setRefrescoValor(n => n + 1)
      void recargarEspacio()
      return true
    } catch (err: unknown) {
      const e = err as { status?: number; data?: { conflictos?: string[]; vigente?: Record<string, string> } }
      if (e?.status === 409 && e.data?.conflictos?.length) {
        setConflicto({ campos: e.data.conflictos, vigente: e.data.vigente ?? {} })
      } else {
        setError(err instanceof Error ? err.message : 'Error inesperado.')
      }
      return false
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm('¿Eliminar esta Solución? Esta acción no se puede deshacer.')) return
    setDeleting(true)
    try {
      let res = await fetch(`/api/soluciones/${id}`, { method: 'DELETE' })
      if (res.status === 409) {
        const d = await res.json().catch(() => ({}))
        const c = d?.cuentas ?? {}
        if (!window.confirm(`Esta solución tiene ${c.backlog ?? 0} tarea(s) de backlog y ${c.sprints ?? 0} sprint(s) que quedarán sin proyecto. ¿Eliminarla de todos modos?`)) { setDeleting(false); return }
        res = await fetch(`/api/soluciones/${id}?forzar=1`, { method: 'DELETE' })
      }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d?.error || 'No se pudo eliminar la Solución.')
      }
      router.push(destinoBacklog('/solutions/pilots'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo eliminar la Solución.')
      setDeleting(false)
    }
  }

  const hayCambios = prdDirty || disenoDirty || planEjDirty || otrosDirty
  useEffect(() => { onMeta?.(metaArt, pendientes.length) }, [metaArt, pendientes]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onSucio?.(hayCambios) }, [hayCambios]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f0 = formSaved.current
    setDirtyOtros({
      arquitectura: JSON.stringify({ nodes: archNodes, connections: archConnections }) !== archSavedSnapshot.current,
      cronograma: JSON.stringify(fases) !== cronoSavedSnapshot.current,
      diagramas: JSON.stringify(diagramas) !== diagramasSavedSnapshot.current,
      plan: form.planTrabajo.trim() !== f0.planTrabajo.trim(),
      info: (arquitecturaHtml || '') !== htmlSavedSnapshot.current
        || form.nombre.trim() !== f0.nombre || form.descripcion.trim() !== f0.descripcion.trim()
        || form.tipo !== f0.tipo || form.estado !== f0.estado || form.valorEstimado !== f0.valorEstimado
        || form.leadId !== f0.leadId || form.repositorio.trim() !== f0.repositorio.trim(),
    })
  }, [archNodes, archConnections, fases, diagramas, arquitecturaHtml, form, savedAt])
  useEffect(() => {
    if (guardarAuto) { setGuardarAuto(false); void handleSave({ silencioso: true }) }
  }, [guardarAuto])  // eslint-disable-line react-hooks/exhaustive-deps
  // Aviso del navegador si se intenta salir con cambios sin guardar
  useEffect(() => {
    if (!hayCambios) return
    const f = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [hayCambios])

  const availableLeads = leads.filter(l => !l.solucion || l.id === currentLeadId || l.id === form.leadId)

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="text-cyan-500 animate-spin" size={28} />
      </div>
    )
  }

  if (notFound) {
    return (
      <div className="p-4 md:p-8">
        <div className="card p-8 text-center">
          <p className="text-white font-semibold">Solución no encontrada</p>
          <p className="text-gray-500 text-sm mt-1">Puede que haya sido eliminada.</p>
        </div>
      </div>
    )
  }

  // Panel izquierdo persistente (mismo esquema que el Hub de Lead): info de la
  // solucion + mapa de fases. Todo derivado de datos ya cargados en la pagina.
  const hoyStr = new Date().toISOString().slice(0, 10)
  const sucioPorTab: Partial<Record<TabKey, boolean>> = {
    prd: prdDirty, diseno: disenoDirty, 'plan-ejec': planEjDirty,
    arquitectura: dirtyOtros.arquitectura, cronograma: dirtyOtros.cronograma, diagramas: dirtyOtros.diagramas, plan: dirtyOtros.plan,
  }
  // Lo que propone el motor para la arquitectura (componentes y conexiones punteados) y para el cronograma (cómo quedarían las fechas)
  const fantasmasArq = (() => {
    const nodes: ArchNode[] = []
    const connections: ArchConnection[] = []
    for (const p of pendientes.filter(x => x.clave === 'arquitectura')) {
      for (const o of p.ops) {
        const v = (o.valor ?? {}) as Record<string, unknown>
        if (o.ruta === 'nodes') {
          const pos = typeof v.x === 'number' && typeof v.y === 'number' ? { x: v.x as number, y: v.y as number } : posicionLibre([...archNodes, ...nodes])
          nodes.push({ id: String(v.id ?? `prop-${p.id}-${nodes.length}`), label: String(v.label ?? 'Componente'), type: (v.type as ArchNode['type']) ?? 'externo', x: pos.x, y: pos.y })
        } else if (o.ruta === 'connections') {
          connections.push({ id: String(v.id ?? `prop-c-${p.id}-${connections.length}`), from: String(v.from ?? ''), to: String(v.to ?? '') })
        }
      }
    }
    return nodes.length || connections.length ? { nodes, connections } : undefined
  })()
  const fantasmaCrono = (() => {
    const ps = pendientes.filter(x => x.clave === 'cronograma')
    if (ps.length === 0) return undefined
    return ps.reduce((acc, p) => p.ops.reduce((a, o) => (o.op === 'desplazar' && o.dias ? aplicarDesplazamiento(a, o.dias, o.desdeId) : a), acc), fases as unknown as FaseGantt[])
  })()
  const leadSel = leads.find(l => l.id === (form.leadId || currentLeadId))
  const fasesPanel = calcularFases(prd, diseno, planEj, archNodes.length, tareasBacklog)
  const valorTxt = '$' + (Number(form.valorEstimado) || 0).toLocaleString('es-CO')
  const repoTxt = form.repositorio.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const glassCard: React.CSSProperties = {
    background: 'linear-gradient(135deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.03) 100%)',
    backdropFilter: 'blur(40px) saturate(200%)',
    WebkitBackdropFilter: 'blur(40px) saturate(200%)',
    border: '1px solid rgba(255,255,255,0.11)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.13), inset 0 -1px 0 rgba(0,0,0,0.18), 0 24px 56px rgba(0,0,0,0.35)',
  }
  const faseColor: Record<EstadoFase, string> = {
    hecho: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300',
    progreso: 'border-orange-500/60 bg-orange-500/15 text-orange-300',
    pendiente: 'border-white/15 bg-white/[0.03] text-gray-500',
    proximamente: 'border-dashed border-white/10 bg-transparent text-gray-700',
  }
  const faseTxt: Record<EstadoFase, string> = { hecho: 'Hecho', progreso: 'En curso', pendiente: 'Pendiente', proximamente: 'Próximamente' }

  return (
    <div>

      {/* Panel lateral de IA por seccion, estilo "blade" de
          Azure/AWS (y de widgets tipo Intercom/soporte): panel
          angosto anclado a la derecha, con el fondo oscurecido
          cubriendo TODA la pagina detras. Renderizado con un
          portal a document.body a proposito: el tab de PRD vive
          adentro de la tarjeta "glass" (backdropFilter: blur(...))
          que envuelve todos los tabs de esta pagina, y un
          backdrop-filter en un ancestor crea su propio "containing
          block" para position:fixed — sin el portal, este panel
          quedaba atrapado dentro de esa tarjeta (empezaba debajo
          de la barra de tabs y no llegaba al fondo real de la
          pantalla) en vez de cubrir el viewport completo. Se
          mantiene siempre montado (no condicional) para que la
          transicion de entrada/salida se vea, alternando solo las
          clases de opacidad/traslacion segun aiPanel. */}
      {typeof document !== 'undefined' && createPortal(
        <>
          <div onClick={() => setAiPanel(null)}
            className={`fixed inset-0 bg-black/60 z-40 print:hidden transition-opacity duration-200 ${aiPanel && !aiOculto ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`} />
          <div className={`fixed top-0 right-0 h-full w-full sm:w-[420px] bg-white shadow-2xl z-50 flex flex-col print:hidden transition-transform duration-300 ease-out ${aiPanel && !aiOculto ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="flex items-center justify-between gap-2 px-6 py-4 border-b border-gray-100">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wide text-cyan-600 font-semibold">
              Asistente IA · {aiPanel?.itemId ? 'Requisito' : `Sección ${aiPanel?.n ?? ''}`}
            </p>
            <h3 className="text-base font-bold text-[#111827] truncate">{aiPanel?.titulo}</h3>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button type="button" onClick={() => setAiOculto(true)} title="Ocultar (la conversación se conserva)" aria-label="Ocultar panel"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-[#374151] hover:bg-gray-100 transition-colors">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 17 5-5-5-5" /><path d="m13 17 5-5-5-5" /></svg>
            </button>
            <button type="button" onClick={() => setAiPanel(null)} title="Cerrar (termina la conversación)" aria-label="Cerrar panel"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-[#374151] hover:bg-gray-100 transition-colors">
              <X size={18} />
            </button>
          </div>
        </div>

        {aiPanel && aiChat && aiChat.seccionKey === aiPanel.key && aiChat.itemId === aiPanel.itemId ? (
          // Vista de entrevista: la IA puede preguntar (hasta 3
          // veces, segun el prompt del backend) antes de generar
          // el contenido final de esta sección y aplicarlo al PRD.
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-6 py-4">
              <div className="max-w-2xl w-full mx-auto space-y-2.5">
              <button type="button" onClick={() => setAiChat(null)}
                className="text-[11px] text-gray-400 hover:text-cyan-600 flex items-center gap-0.5 mb-1 transition-colors">
                <ChevronLeft size={12} /> Volver a opciones
              </button>
              {aiChat.modo === 'mejorar' && aiChat.mensajes.length === 0 && !aiChat.cargando && !aiChat.listo && (
                <div className="space-y-2">
                  <div className="text-xs leading-relaxed rounded-xl px-3 py-2 max-w-[92%] bg-cyan-50 text-[#1f2937] rounded-tl-sm">
                    Cuéntame qué está mal en esta sección: que no se entiende, que algo se puede omitir, que falta detalle, que el tono no sirve… Escribe lo que necesites o elige un atajo, y ajusto el texto.
                  </div>
                  <div className="flex flex-col items-start gap-1.5">
                    {AI_SUGERENCIAS_MEJORA.map(t => (
                      <button key={t} type="button"
                        onClick={() => enviarTurnoAI(aiChat.seccionKey, aiChat.mensajes, t, aiChat.itemId, aiChat.campo, aiChat.modo)}
                        className="text-left text-xs text-cyan-700 bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 rounded-lg px-3 py-1.5 max-w-[92%] transition-colors">
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {aiChat.mensajes.length === 0 && aiChat.cargando && (
                <p className="text-xs text-gray-400 italic">{aiChat.modo === 'mejorar' ? 'Revisando la sección…' : 'Pensando en la primera pregunta...'}</p>
              )}
              {aiChat.mensajes.map((m, i) => (
                <div key={i}>
                  <div className={`text-xs leading-relaxed rounded-xl px-3 py-2 max-w-[88%] ${m.role === 'assistant' ? 'bg-cyan-50 text-[#1f2937] mr-auto rounded-tl-sm' : 'bg-[#111827] text-white ml-auto rounded-tr-sm'}`}>
                    {m.content}
                  </div>
                  {/* 5 respuestas sugeridas de un click + la opcion
                      6 (el input de abajo, para escribir cualquier
                      otra cosa) — solo en la pregunta mas reciente,
                      mientras siga sin responderse. */}
                  {m.role === 'assistant' && i === aiChat.mensajes.length - 1 && !aiChat.listo && !aiChat.cargando
                    && m.opciones && m.opciones.length > 0 && (
                    <div className="mt-2 flex flex-col items-start gap-1.5">
                      {m.opciones.map((op, oi) => (
                        <button key={oi} type="button"
                          onClick={() => enviarTurnoAI(aiChat.seccionKey, aiChat.mensajes, op, aiChat.itemId, aiChat.campo, aiChat.modo)}
                          className="text-left text-xs text-cyan-700 bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 rounded-lg px-3 py-1.5 max-w-[92%] transition-colors">
                          {op}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {aiChat.cargando && aiChat.mensajes.length > 0 && (
                <p className="text-xs text-gray-400 italic">Escribiendo...</p>
              )}
              {aiChat.error && <p className="text-xs text-red-500">{aiChat.error}</p>}
              </div>
            </div>
            {!aiChat.listo ? (
              <div className="border-t border-gray-100">
                <div className="max-w-2xl w-full mx-auto">
                  {aiChat.modo === 'mejorar' && aiChat.previo !== undefined && !aiChat.cargando && (
                    <div className="px-6 pt-3 flex items-center gap-2">
                      <button type="button"
                        onClick={() => { aplicarContenidoIA(aiChat.seccionKey, aiChat.previo); setAiChat(prev => prev ? { ...prev, previo: undefined, mensajes: [...prev.mensajes, { role: 'assistant', content: 'Deshice el último cambio: la sección volvió a como estaba.' }] } : prev) }}
                        className="flex-1 text-[11px] text-gray-500 hover:text-cyan-600 border border-dashed border-gray-200 hover:border-cyan-300 rounded-lg py-1.5 transition-colors">
                        Deshacer último cambio
                      </button>
                      <button type="button" onClick={() => setAiPanel(null)}
                        className="flex-1 text-[11px] text-white bg-cyan-600 hover:bg-cyan-700 rounded-lg py-1.5 transition-colors">
                        Listo, cerrar
                      </button>
                    </div>
                  )}
                  {aiChat.modo !== 'mejorar' && aiChat.mensajes.length > 0 && !aiChat.cargando && (
                    <div className="px-6 pt-3">
                      <button type="button"
                        onClick={() => enviarTurnoAI(
                          aiChat.seccionKey, aiChat.mensajes,
                          aiChat.itemId ? 'Aplicá ya tu mejor versión, no sigas debatiendo.' : 'Generá la sección ya con la información disponible, no preguntes más.',
                          aiChat.itemId, aiChat.campo, aiChat.modo
                        )}
                        className="w-full text-[11px] text-gray-400 hover:text-cyan-600 border border-dashed border-gray-200 hover:border-cyan-300 rounded-lg py-1.5 transition-colors">
                        {aiChat.itemId ? 'Aplicar ya la mejor versión' : 'Generar ya con lo que tengo'}
                      </button>
                    </div>
                  )}
                  {aiChat.mensajes.length > 0 && aiChat.mensajes[aiChat.mensajes.length - 1]?.opciones?.length ? (
                    <p className="px-6 pt-2 text-[11px] text-gray-400">O escribí tu propia respuesta:</p>
                  ) : null}
                  <div className="px-6 py-3 flex items-center gap-2">
                    <input type="text" value={aiChatInput} onChange={e => setAiChatInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && aiChatInput.trim() && !aiChat.cargando) {
                          enviarTurnoAI(aiChat.seccionKey, aiChat.mensajes, aiChatInput.trim(), aiChat.itemId, aiChat.campo, aiChat.modo)
                          setAiChatInput('')
                        }
                      }}
                      placeholder={aiChat.modo === 'mejorar' ? 'Dile a la IA qué está mal o qué cambiar…' : 'Escribí tu respuesta...'} disabled={aiChat.cargando}
                      className="flex-1 text-xs text-[#111827] bg-white placeholder:text-[#9ca3af] border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-400 disabled:opacity-50 disabled:bg-gray-50" />
                    <button type="button" disabled={aiChat.cargando || !aiChatInput.trim()}
                      onClick={() => { enviarTurnoAI(aiChat.seccionKey, aiChat.mensajes, aiChatInput.trim(), aiChat.itemId, aiChat.campo, aiChat.modo); setAiChatInput('') }}
                      className="w-8 h-8 flex-shrink-0 rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-40 text-white flex items-center justify-center transition-colors">
                      <Send size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-6 py-3 border-t border-gray-100">
                <div className="max-w-2xl w-full mx-auto">
                  <button type="button" onClick={() => setAiPanel(null)}
                    className="w-full text-xs font-medium text-white bg-cyan-600 hover:bg-cyan-700 rounded-lg py-2 transition-colors">
                    Listo, cerrar
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-6 py-4">
            <div className="max-w-2xl w-full mx-auto space-y-2">
              <p className="text-xs text-gray-400 mb-2">
                {aiPanel?.itemId ? 'Elegí qué querés hacer con este requisito.' : 'Elegí qué querés que la IA haga con esta sección.'}
              </p>
              {((aiPanel?.itemId ? AI_OPCIONES_ITEM : AI_OPCIONES_SECCION) as readonly (typeof AI_OPCIONES_SECCION[number] | typeof AI_OPCIONES_ITEM[number])[]).filter(op => 'accion' in op && op.accion).map(op => (
                <button key={op.id} type="button"
                  onClick={() => {
                    if ('accion' in op && op.accion && aiPanel) {
                      // Reemplazo de toda la sección: si ya había
                      // contenido (a mano o de una generación
                      // anterior), se perdería sin este aviso. El
                      // debate de un requisito puntual no reemplaza
                      // nada sin que el usuario lo acuerde durante
                      // la charla, asi que no hace falta confirmar
                      // antes de arrancar.
                      if ('modo' in op && op.modo === 'mejorar') {
                        // Mejorar necesita algo que mejorar: sin contenido no hay nada que corregir
                        if (!seccionTieneContenido(aiPanel.key)) {
                          setAiChat({ seccionKey: aiPanel.key, mensajes: [], cargando: false, listo: true, modo: 'mejorar',
                            error: 'Esta sección todavía está vacía. Primero escribe algo o genérala con IA, y después puedo mejorarla.' })
                        } else {
                          setAiChat({ seccionKey: aiPanel.key, mensajes: [], cargando: false, error: null, listo: false, modo: 'mejorar' })
                        }
                        return
                      }
                      if (!aiPanel.itemId && seccionTieneContenido(aiPanel.key) && !window.confirm(
                        'Esta sección ya tiene contenido. Generarla con IA va a reemplazarlo por completo. ¿Continuar?'
                      )) return
                      const campo = 'campo' in op ? op.campo : undefined
                      setAiChat({ seccionKey: aiPanel.key, itemId: aiPanel.itemId, campo, mensajes: [], cargando: true, error: null, listo: false })
                      enviarTurnoAI(aiPanel.key, [], undefined, aiPanel.itemId, campo)
                    }
                  }}
                  className="w-full flex items-start gap-3 text-left px-3 py-2.5 rounded-xl border border-gray-100 hover:border-cyan-200 hover:bg-cyan-50/50 transition-colors">
                  <span className="w-8 h-8 flex-shrink-0 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center">
                    <op.icon size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-[#1f2937]">{op.label}</span>
                    <span className="block text-[11px] text-gray-400 mt-0.5">{op.desc}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
          </div>
          {aiPanel && aiOculto && (
            <button type="button" onClick={() => setAiOculto(false)} title="Mostrar el asistente de IA"
              className="fixed right-4 bottom-4 z-50 inline-flex items-center gap-2 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold pl-3 pr-4 py-2.5 shadow-lg print:hidden transition-colors">
              {aiChat?.cargando ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              Asistente IA · {aiPanel.itemId ? 'Requisito' : `Sección ${aiPanel.n}`}
              <span className="opacity-80 font-normal">— Mostrar</span>
            </button>
          )}
        </>,
        document.body
      )}



      {conflicto && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="w-full max-w-lg rounded-2xl p-5 bg-[#0e0a1c] border border-amber-500/40 space-y-3">
            <h3 className="text-sm font-semibold text-amber-300 flex items-center gap-2"><AlertTriangle size={15} /> Alguien más cambió esto mientras lo editabas</h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              Estos documentos se modificaron en el servidor (otra persona, una sesión de IA o el motor) después de que los abriste:{' '}
              <b className="text-gray-200">{conflicto.campos.map(c => ({ prd: 'PRD', disenoTecnico: 'Diseño técnico', planEjecucion: 'Plan de ejecución', arquitectura: 'Arquitectura', cronograma: 'Cronograma', planTrabajo: 'Plan de trabajo', diagramas: 'Diagramas', arquitecturaHtml: 'Arquitectura (HTML)' } as Record<string, string>)[c] ?? c).join(', ')}</b>.
              Guardar ahora borraría esos cambios.
            </p>
            <div className="flex flex-col gap-2">
              <button type="button" onClick={() => { void (async () => { const sol = await apiJson<Record<string, any>>(`/api/soluciones/${id}`); aplicarSolucion(sol, conflicto.campos); setConflicto(null) })().catch(e => setError(e instanceof Error ? e.message : 'No se pudo cargar')) }}
                className="px-3 py-2 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-semibold text-left">Cargar la versión vigente <span className="font-normal opacity-80">— descarta mis cambios solo en esos documentos; lo demás que edité se conserva</span></button>
              <button type="button" onClick={() => void handleSave({ forzar: true })}
                className="px-3 py-2 rounded-lg border border-red-500/40 text-red-300 hover:bg-red-950/30 text-xs font-semibold text-left">Guardar encima <span className="font-normal opacity-80">— sobrescribe lo que cambió el otro (queda el PRD anterior en el historial)</span></button>
              <button type="button" onClick={() => setConflicto(null)} className="px-3 py-2 rounded-lg border border-gray-700 text-gray-400 text-xs text-left">Cancelar y seguir editando</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {editOpen && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" onClick={() => setEditOpen(false)}>
          <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl p-5" onClick={e => e.stopPropagation()}
            style={{ ...glassCard, background: 'linear-gradient(135deg, rgba(30,26,52,0.96) 0%, rgba(14,10,28,0.97) 100%)' }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-gray-100">Editar información</h3>
              <button type="button" onClick={() => setEditOpen(false)} aria-label="Cerrar" className="text-gray-500 hover:text-gray-200"><X size={16} /></button>
            </div>
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    Lead asociado <span className="text-gray-600 font-normal">(opcional)</span>
                  </label>
                  {loadingLeads ? (
                    <div className="flex items-center gap-2 text-gray-500 text-sm py-3">
                      <Loader2 size={14} className="animate-spin" /> Cargando leads…
                    </div>
                  ) : (
                    <select
                      value={form.leadId}
                      onChange={e => handleLeadChange(e.target.value)}
                      disabled={saving}
                      className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 transition-colors disabled:opacity-60 appearance-none cursor-pointer"
                    >
                      <option value="">Sin lead (iniciativa interna o solución adicional)</option>
                      {availableLeads.map(l => (
                        <option key={l.id} value={l.id}>{l.companyName} – {l.contactName}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    Nombre <span className="text-cyan-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.nombre}
                    onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}
                    disabled={saving}
                    className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 transition-colors disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Estado</label>
                  <select
                    value={form.estado}
                    onChange={e => setForm(f => ({ ...f, estado: e.target.value }))}
                    disabled={saving}
                    className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 transition-colors disabled:opacity-60 appearance-none cursor-pointer"
                  >
                    {ESTADOS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Valor estimado ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.valorEstimado}
                    onChange={e => setForm(f => ({ ...f, valorEstimado: e.target.value }))}
                    disabled={saving}
                    className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 transition-colors disabled:opacity-60"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-300 mb-1.5 flex items-center gap-1.5">
                    <FolderGit2 size={14} className="text-gray-500" />
                    Repositorio <span className="text-gray-600 font-normal">(opcional)</span>
                  </label>
                  <input
                    type="url"
                    value={form.repositorio}
                    onChange={e => setForm(f => ({ ...f, repositorio: e.target.value }))}
                    placeholder="https://github.com/Architech-IA/..."
                    disabled={saving}
                    className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 transition-colors disabled:opacity-60"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    Descripción <span className="text-gray-600 font-normal">(opcional)</span>
                  </label>
                  <textarea
                    value={form.descripcion}
                    onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))}
                    rows={5}
                    disabled={saving}
                    className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-600 text-sm resize-none focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 transition-colors disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="border border-red-900/40 bg-red-950/10 rounded-xl p-4 mt-6">
                <p className="text-red-400 text-sm font-semibold mb-1">Eliminar esta Solución</p>
                <p className="text-gray-500 text-xs mb-3">Esta acción no se puede deshacer – se borra junto con su arquitectura, plan, cronograma y código asociado.</p>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting || saving}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-900/30 hover:bg-red-900/50 text-red-400 hover:text-red-300 text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  Eliminar Solución
                </button>
              </div>

            </div>
            <div className="mt-5 flex items-center justify-end gap-3">
              {savedAt && !saving && <p className="text-emerald-400 text-xs">Guardado {new Date(savedAt).toLocaleTimeString('es-CO')}</p>}
              <button type="button" onClick={() => setEditOpen(false)} className="px-4 py-2 rounded-lg border border-white/10 text-sm text-gray-300 hover:text-white">Cerrar</button>
              <button type="button" onClick={() => void handleSave()} disabled={saving || deleting}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-cyan-800 text-white text-sm font-semibold transition-colors">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <div className="flex items-start">
      {!embebido && <aside className="hidden md:flex flex-col gap-3 w-64 shrink-0 p-3 sticky top-0 self-start max-h-screen overflow-y-auto print:hidden">
        <div className="rounded-2xl p-4" style={glassCard}>
          <p className="text-[11px] uppercase tracking-wider text-slate-600 font-bold mb-3">Info solución</p>
          <dl className="space-y-2 text-[11px]">
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Cliente</dt>
              <dd className="text-right font-normal truncate">
                {leadSel ? <a href={`/leads/${leadSel.id}/hub`} className="text-slate-400 underline decoration-white/30 hover:text-orange-400">{leadSel.companyName}</a> : <span className="text-gray-600">—</span>}
              </dd></div>
            {leadSel?.contactName && <div className="flex justify-between gap-3"><dt className="text-slate-600">Contacto</dt><dd className="text-slate-400 font-normal text-right">{leadSel.contactName}</dd></div>}
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Estado</dt><dd className="text-slate-400 font-normal">{form.estado}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Valor</dt><dd className="text-slate-400 font-normal">{valorTxt}</dd></div>
            {form.repositorio && <div className="flex justify-between gap-3"><dt className="text-slate-600">Repositorio</dt>
              <dd className="text-right truncate min-w-0"><a href={form.repositorio} target="_blank" rel="noreferrer" className="text-orange-300 hover:text-orange-200" title={form.repositorio}>{repoTxt}</a></dd></div>}
            {creadaEn && <div className="flex justify-between gap-3"><dt className="text-slate-600">Creada</dt>
              <dd className="text-slate-400 font-normal">{new Date(creadaEn).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' })}</dd></div>}
          </dl>
          <button type="button" onClick={() => setEditOpen(true)}
            className="mt-4 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-white/10 text-[11px] font-normal text-slate-400 hover:text-white hover:bg-white/5 transition-colors">
            <PenLine size={12} /> Editar información
          </button>
          <a href={`/oficina?view=proyectos&p=${id}`}
            className="mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-indigo-500/30 text-[11px] text-indigo-300 hover:text-indigo-200 hover:bg-indigo-500/10 transition-colors">
            <MessageSquare size={12} /> Sesiones con IA del proyecto
          </a>
        </div>

        <FaseMotor solucionId={id} esAdmin={esAdmin} glass={glassCard} />

        <div className="rounded-2xl p-4" style={glassCard}>
          <ArbolArtefactos activo={activeTab} onIr={setActiveTab} meta={metaArt} sucios={sucioPorTab} />
        </div>
      </aside>}

      <div className="flex-1 min-w-0">
      {/* Tabs — mismo tamaño/estilo que la barra de tabs del Hub de Lead
          (leads/[id]/hub/page.tsx) para que ambos hubs se vean consistentes */}
      {!embebido && <div className="md:hidden" style={{ display: 'flex', gap: '2px', padding: '0 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', flexShrink: 0, background: 'rgba(8,8,26,0.7)', overflowX: 'auto' }}>
        {TABS.map(t => {
          const active = activeTab === t.key
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-t-md border-0 border-b-2 transition-all duration-150 flex-shrink-0 ${
                active
                  ? 'border-b-orange-500 bg-orange-500/[0.07] text-orange-400'
                  : 'border-b-transparent bg-transparent text-slate-500 hover:text-slate-300 hover:bg-white/[0.04]'
              }`}
            >
              {t.label}
            </button>
          )
        })}
      </div>}

      <div className="p-4 space-y-4">
        <CabeceraArtefacto
          solucionId={id}
          clave={CLAVE_DE_TAB[activeTab] ?? null}
          titulo={TITULO_DE_TAB[activeTab]}
          Icono={ICONO_DE_TAB[activeTab]}
          meta={CLAVE_DE_TAB[activeTab] ? metaArt[CLAVE_DE_TAB[activeTab]!] : undefined}
          esAdmin={esAdmin}
          sucio={CLAVE_DE_TAB[activeTab] ? !!sucioPorTab[activeTab] : hayCambios}
          otrosCambios={hayCambios}
          guardando={saving}
          onGuardar={() => void handleSave()}
          onCambio={c => void refrescarArtefacto(c)}
          onRestaurar={restaurarArtefacto}
          extra={embebido ? (
            <button type="button" onClick={() => setEditOpen(true)} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 text-[11px] text-slate-400 hover:text-white hover:bg-white/5 transition-colors">
              <PenLine size={11} /> Editar información de la solución
            </button>
          ) : null}
        />
        {/* Mismo tratamiento "premium" de liquid glass que TabbedNotes.tsx
            (Hub de Lead) — antes esta pagina usaba la clase .card estandar
            del portal (blur 20px, sin gradiente ni brillo especular). */}
        <div className="relative overflow-hidden p-4 space-y-5" style={{
          background: 'linear-gradient(135deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.03) 100%)',
          backdropFilter: 'blur(40px) saturate(200%)',
          WebkitBackdropFilter: 'blur(40px) saturate(200%)',
          border: '1px solid rgba(255,255,255,0.11)',
          borderRadius: 'var(--radius, 12px)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.13), inset 0 -1px 0 rgba(0,0,0,0.18), 0 24px 56px rgba(0,0,0,0.45)',
        }}>
          {/* Specular highlight strip */}
          <div className="absolute top-0 left-0 right-0 h-px pointer-events-none" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.18) 40%, rgba(255,255,255,0.08) 60%, transparent)' }} />

          {/* Tab: Arquitectura */}
          {activeTab === 'arquitectura' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5 bg-gray-800 border border-gray-700 rounded-lg p-0.5">
                  <button type="button" onClick={() => setArchView('canvas')}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${archView === 'canvas' ? 'bg-cyan-600 text-white' : 'text-gray-300 hover:text-white'}`}>
                    <LayoutGrid size={12} /> Canvas
                  </button>
                  <button type="button" onClick={() => setArchView('html')}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${archView === 'html' ? 'bg-cyan-600 text-white' : 'text-gray-300 hover:text-white'}`}>
                    <Code size={12} /> HTML
                  </button>
                </div>
                {archView === 'canvas' && (
                  <button type="button" onClick={() => { void generarArquitecturaIA() }} disabled={archGenerando || saving}
                    title="Genera el diagrama con IA usando todo el contexto guardado de la solución y su lead"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-wait">
                    {archGenerando ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    {archGenerando ? 'Generando arquitectura…' : 'Generar con IA'}
                  </button>
                )}
                {archView === 'html' && arquitecturaHtml && (
                  <button type="button" onClick={() => setVerImportado(v => !v)} className="ml-auto px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs">
                    {verImportado ? 'Ver el generado' : 'Ver el importado'}
                  </button>
                )}
                {archView === 'html' && (
                  <button type="button" onClick={() => htmlFileInputRef.current?.click()} disabled={saving}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white text-xs font-medium transition-colors disabled:opacity-50">
                    <Upload size={12} /> Importar HTML
                  </button>
                )}
                <input ref={htmlFileInputRef} type="file" accept=".html" className="hidden"
                  onChange={e => { importHtmlFile(e.target.files?.[0]); e.target.value = '' }} />
              </div>
              {archError && <p className="text-xs text-red-400">{archError}</p>}
              {archInfo && archView === 'canvas' && (
                <div className="flex items-center gap-2 rounded-lg border border-orange-500/25 bg-orange-500/[0.06] pl-3 pr-1.5 py-1.5 text-xs">
                  <Sparkles size={12} className="text-orange-300 flex-shrink-0" />
                  <p className="text-gray-300 truncate">
                    <span className="text-orange-300 font-semibold">Generada con IA</span>
                    {archInfo.supuestos.length > 0 && ` · ${archInfo.supuestos.length} supuesto${archInfo.supuestos.length === 1 ? '' : 's'}`}
                    {' · pulsa «Guardar» para conservarla'}
                  </p>
                  <button type="button" onClick={() => setVerInfoArq(true)} className="ml-auto flex-shrink-0 px-2.5 py-1 rounded-md border border-orange-500/40 text-orange-300 font-semibold hover:bg-orange-500/15">Ver detalles</button>
                  <button type="button" onClick={() => setArchInfo(null)} aria-label="Cerrar aviso" className="p-1 text-gray-500 hover:text-gray-200 flex-shrink-0"><X size={13} /></button>
                </div>
              )}
              {/* En un portal: los contenedores con desenfoque romperían la posición fija del panel */}
              {archInfo && verInfoArq && createPortal(
                <div className="fixed inset-0 z-[80] flex justify-end bg-black/40" onClick={() => setVerInfoArq(false)}>
                  <div role="dialog" aria-modal="true" aria-label="Detalles de la generación" onClick={e => e.stopPropagation()}
                    className="h-full w-full max-w-md overflow-y-auto border-l border-white/10 bg-[#111327] p-5 text-xs text-gray-300 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-orange-300">Cómo se generó</p>
                      <button type="button" autoFocus onClick={() => setVerInfoArq(false)} aria-label="Cerrar detalles" className="p-1 text-gray-400 hover:text-white"><X size={15} /></button>
                    </div>
                    {archInfo.supuestos.length > 0 && (
                      <div>
                        <p className="text-gray-500 mb-1">Supuestos (por falta de información):</p>
                        <ul className="list-disc pl-4 space-y-1.5 leading-relaxed">{archInfo.supuestos.map((t, i) => <li key={i}>{t}</li>)}</ul>
                      </div>
                    )}
                    {archInfo.resumen && <div><p className="text-gray-500 mb-1">Resumen:</p><p className="leading-relaxed">{archInfo.resumen}</p></div>}
                    {archInfo.fuentes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-gray-500">Contexto usado:</span>
                        {archInfo.fuentes.map(f => <span key={f} className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[11px]">{f}</span>)}
                      </div>
                    )}
                  </div>
                </div>, document.body)}
              {archView === 'canvas' ? (
                <ArchitectureCanvas
                  nodes={archNodes}
                  connections={archConnections}
                  onChange={(n, c) => { setArchNodes(n); setArchConnections(c) }}
                  fantasmas={fantasmasArq}
                />
              ) : (arquitecturaHtml && verImportado) || archNodes.length + (fantasmasArq?.nodes.length ?? 0) > 0 ? (
                <iframe
                  srcDoc={arquitecturaHtml && verImportado ? arquitecturaHtml : diagramaInteractivo({ nodes: archNodes, connections: archConnections }, fantasmasArq)}
                  className="w-full rounded-xl border border-gray-700"
                  style={{ height: '680px' }}
                  title="Diagrama de arquitectura"
                  sandbox="allow-scripts"
                />
              ) : (
                <div
                  className="flex flex-col items-center justify-center py-16 rounded-xl border-2 border-dashed border-gray-700 cursor-pointer hover:border-cyan-500/40 transition-colors"
                  onClick={() => htmlFileInputRef.current?.click()}
                >
                  <Upload size={24} className="text-gray-600 mb-3" />
                  <p className="text-gray-400 text-sm font-medium">Importar diagrama HTML</p>
                  <p className="text-gray-600 text-xs mt-1">Hacé clic para seleccionar un archivo .html</p>
                </div>
              )}
            </div>
          )}

          {/* Tab: Plan de Trabajo */}
          {activeTab === 'plan' && (
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
                <label className="text-sm font-medium text-gray-300 flex items-center gap-1.5">
                  <FileText size={14} className="text-gray-500" />
                  Plan de trabajo
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-0.5 bg-gray-800 rounded-lg p-0.5">
                    <button type="button" onClick={() => setPlanView('visual')}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${planView === 'visual' ? 'bg-cyan-600 text-white' : 'text-gray-400 hover:text-white'}`}>
                      <Eye size={12} /> Vista visual
                    </button>
                    <button type="button" onClick={() => setPlanView('markdown')}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${planView === 'markdown' ? 'bg-cyan-600 text-white' : 'text-gray-400 hover:text-white'}`}>
                      <Code size={12} /> Markdown
                    </button>
                  </div>
                  <button type="button" onClick={() => planFileInputRef.current?.click()} disabled={saving}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white text-xs font-medium transition-colors disabled:opacity-50">
                    <Upload size={12} /> Subir archivo
                  </button>
                  <input ref={planFileInputRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" className="hidden"
                    onChange={e => { importPlanFile(e.target.files?.[0]); e.target.value = '' }} />
                </div>
              </div>

              <div
                onDragOver={e => { e.preventDefault(); setDraggingPlan(true) }}
                onDragLeave={() => setDraggingPlan(false)}
                onDrop={e => { e.preventDefault(); setDraggingPlan(false); importPlanFile(e.dataTransfer.files?.[0]) }}
                className="rounded-xl border-2 border-dashed transition-colors mb-3 px-4 py-3 flex items-center gap-2.5"
                style={{ borderColor: draggiingPlan ? 'rgba(6,182,212,0.6)' : 'rgba(255,255,255,0.08)', background: draggiingPlan ? 'rgba(6,182,212,0.06)' : 'transparent' }}
              >
                <Upload size={14} className="text-gray-500 flex-shrink-0" />
                <p className="text-gray-500 text-xs">Arrastrá acá un archivo <span className="text-gray-400">.md / .markdown / .txt</span> para importarlo, o usá el botón de arriba.</p>
              </div>
              {planFileError && <p className="text-red-400 text-xs mb-2">{planFileError}</p>}

              {planView === 'visual' ? (
                <PlanVisualView markdown={form.planTrabajo} />
              ) : (
                <>
                  <textarea
                    value={form.planTrabajo}
                    onChange={e => setForm(f => ({ ...f, planTrabajo: e.target.value }))}
                    placeholder={'# Plan de trabajo\n\n# Contexto\n...\n\n# Pasos de ejecución\n1. ...'}
                    rows={24}
                    disabled={saving}
                    className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-600 text-xs font-mono leading-relaxed resize-none focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 transition-colors disabled:opacity-60"
                  />
                  <p className="text-gray-600 text-xs mt-1.5">Los títulos <code className="bg-gray-800 px-1 rounded">#</code> y <code className="bg-gray-800 px-1 rounded">##</code> se usan para armar la Vista visual.</p>
                </>
              )}
            </div>
          )}

          {/* Tab: PRD — Documento de Requisitos de Producto. Robusto y
              desglosado: cada seccion es una lista real de items (no un
              parrafo suelto), los requisitos tienen prioridad MoSCoW y
              estado propio, y el documento en si tiene un ciclo de vida
              (Borrador/En revision/Aprobado) que condiciona si se puede
              generar backlog desde el. Las secciones condicionales varian
              segun el tipo de Solucion (un DEMO no necesita el mismo nivel
              de detalle que un PROJECT real con cliente). */}
          {activeTab === 'prd' && (() => {
            const opc = prdSeccionesOpcionales(form.tipo)

            const ESTADO_DOC_COLOR: Record<EstadoDocumentoPrd, string> = {
              BORRADOR: 'text-gray-400 border-gray-700 bg-gray-900',
              EN_REVISION: 'text-yellow-400 border-yellow-700/50 bg-yellow-900/10',
              APROBADO: 'text-green-400 border-green-700/50 bg-green-900/10',
            }
            const PRIORIDAD_LABEL: Record<PrioridadRequisito, string> = { MUST: 'Must', SHOULD: 'Should', COULD: 'Could', WONT: "Won't" }
            const ESTADO_REQ_COLOR: Record<EstadoRequisito, string> = {
              PROPUESTO: 'bg-gray-100 text-gray-600', APROBADO: 'bg-cyan-100 text-cyan-700',
              IMPLEMENTADO: 'bg-orange-100 text-orange-700', VERIFICADO: 'bg-green-100 text-green-700',
            }

            // Look "hoja de documento" (Word/Docs/LaTeX): pagina clara con
            // titulos numerados, en vez de la pila de cajitas grises del
            // formulario original. Los campos narrativos se ven como texto
            // corrido (sin borde, sin fondo) y solo se resaltan al enfocar;
            // las listas se ven como listas reales (numeradas o con vineta),
            // no como filas con recuadro. La barra de herramientas (estado,
            // generar IA, tareas del backlog) se queda en el tema oscuro del
            // portal, afuera de la "hoja" — no es parte del documento en si.
            const narrativeCls = "w-full bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-gray-300 text-gray-800 text-[14px] leading-relaxed resize-none focus:outline-none placeholder-gray-400 py-0.5 transition-colors"
            const tableInputCls = "w-full bg-transparent border-0 text-gray-800 text-[13px] focus:outline-none placeholder-gray-400 px-2 py-1.5"

            // Numeracion de secciones precalculada (sin contador mutable en
            // el cuerpo del render): un `let` que se incrementaba dentro de
            // <Titulo> se duplicaba en dev porque React vuelve a invocar el
            // render de cada elemento JSX una vez mas (Strict Mode) — eso
            // hacia que la numeracion saltara de 2 en 2 (2, 4, 6...). Con el
            // orden calculado una sola vez, afuera del render de cada
            // titulo, el resultado es siempre el mismo sin importar cuantas
            // veces React invoque el componente.
            const seccionesVisibles: string[] = [
              'resumen', 'problema', 'objetivoGeneral', 'objetivosEspecificos', 'dentroDeAlcance', 'fueraDeAlcance',
              ...(opc.personasYSupuestosYPreguntas ? ['personas'] : []),
              'requisitos',
              ...(opc.requisitosNoFuncionales ? ['rnf'] : []),
              ...(opc.metricas ? ['metricas'] : []),
              ...(opc.riesgosYDependencias ? ['riesgos', 'dependencias'] : []),
              ...(opc.personasYSupuestosYPreguntas ? ['supuestos', 'preguntasAbiertas'] : []),
            ]
            const numeroDe = (key: string) => seccionesVisibles.indexOf(key) + 1

            function Titulo({ n, k, children }: { n: number; k: string; children: React.ReactNode }) {
              return (
                <div className="flex items-center gap-2 mt-8 first:mt-0 mb-2 pb-1.5 border-b border-gray-200 group/titulo">
                  <h2 id={`prd-seccion-${n}`} className="text-[17px] font-bold text-gray-900 scroll-mt-6 flex-1 min-w-0">
                    {n}. {children}
                  </h2>
                  <button type="button"
                    onClick={() => setAiPanel({ n, key: k, titulo: typeof children === 'string' ? children : `Sección ${n}` })}
                    title="Asistente de IA para esta sección"
                    className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-cyan-600/60 border border-cyan-200 hover:text-white hover:bg-cyan-600 hover:border-cyan-600 transition-colors print:hidden opacity-0 group-hover/titulo:opacity-100 focus:opacity-100">
                    <Sparkles size={12} />
                  </button>
                </div>
              )
            }
            const totalSecciones = seccionesVisibles.length
            function irASeccion(n: number) {
              document.getElementById(`prd-seccion-${n}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }

            // Renderiza una de las 7 secciones "lista de texto simple" como
            // una lista real (vineta + texto corrido), no filas con recuadro.
            function renderSimpleList(key: SimpleListKey, label: string, placeholder: string) {
              return (
                <div className="mb-6">
                  <Titulo n={numeroDe(key)} k={key}>{label}</Titulo>
                  <div>
                    {prd[key].length === 0 && <p className="text-gray-400 text-xs italic py-1">Sin ítems todavía.</p>}
                    {prd[key].map(item => (
                      <div key={item.id} className="flex items-start gap-2 group py-0.5">
                        <span className="text-gray-400 text-sm mt-0.5 select-none">•</span>
                        <input type="text" value={item.texto} onChange={e => updateSimpleItem(key, item.id, e.target.value)}
                          placeholder={placeholder} className={narrativeCls + ' flex-1'} />
                        <button type="button" onClick={() => removeSimpleItem(key, item.id)}
                          className="w-6 h-6 flex-shrink-0 rounded text-gray-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={() => addSimpleItem(key)}
                    className="mt-1.5 flex items-center gap-1 text-xs text-gray-400 hover:text-cyan-600 transition-colors">
                    <Plus size={12} /> Agregar ítem
                  </button>
                </div>
              )
            }

            return (
              <div className="space-y-4">
                {/* Barra de herramientas — tema oscuro del portal, no forma parte de "la hoja". print:hidden para que no salga al imprimir/exportar. */}
                <div className="flex items-center justify-between gap-2 flex-wrap print:hidden">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-gray-500">Estado del documento:</label>
                      <select value={prd.estadoDocumento} onChange={e => updatePrdField('estadoDocumento', e.target.value as EstadoDocumentoPrd)}
                        className={`text-xs font-semibold px-2 py-1 rounded-lg border focus:outline-none cursor-pointer ${ESTADO_DOC_COLOR[prd.estadoDocumento]}`}>
                        <option value="BORRADOR">Borrador</option>
                        <option value="EN_REVISION">En revisión</option>
                        <option value="APROBADO" disabled={!esAdmin}>Aprobado{!esAdmin ? ' (solo administradores)' : ''}</option>
                      </select>
                      {docMeta.prd?.aprobacion && <span className="text-[11px] text-green-400/80">Aprobado por {docMeta.prd.aprobacion.porNombre} · {docMeta.prd.aprobacion.en ? new Date(docMeta.prd.aprobacion.en).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span>}
                      {docMeta.prd?.reabierto && !docMeta.prd?.aprobacion && <span className="text-[11px] text-yellow-400/80" title={docMeta.prd.reabierto.motivo}>Volvió a revisión por una edición ({docMeta.prd.reabierto.porNombre})</span>}
                    </div>
                    {/* Indicador de cambios sin guardar en ESTE documento — el
                        guardado real sigue siendo el boton grande de toda la
                        pagina, esto solo avisa si hace falta usarlo. */}
                    <span className={`text-[11px] flex items-center gap-1 ${prdDirty ? 'text-orange-400' : 'text-gray-600'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${prdDirty ? 'bg-orange-400' : 'bg-gray-600'}`} />
                      {prdDirty ? 'Cambios sin guardar' : 'Guardado'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <RichToolbar />
                    <button type="button" onClick={() => window.print()}
                      title="Imprimir / Exportar a PDF"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300 text-xs font-medium transition-colors">
                      <Printer size={12} /> Imprimir / PDF
                    </button>
                    <button type="button" onClick={generarPrdConIA} disabled={generandoPrd}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-900/40 hover:bg-cyan-800/50 border border-cyan-700/40 text-cyan-300 text-xs font-medium transition-colors disabled:opacity-50">
                      {generandoPrd ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />}
                      {generandoPrd ? 'Generando...' : 'Generar con IA'}
                    </button>
                    {/* Atajo al guardado global de la pagina (el mismo
                        handleSave/estado que el boton grande de abajo) —
                        pedido por el usuario para no tener que bajar hasta
                        el final de una pagina larga cada vez que edita el
                        PRD. El boton de abajo se deja igual, sigue
                        funcionando en todos los tabs. */}
                    <button type="button" onClick={() => void handleSave()} disabled={saving || deleting}
                      title={savedAt && !saving ? `Guardado ${new Date(savedAt).toLocaleTimeString('es-CO')}` : undefined}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-cyan-800 text-white text-xs font-semibold transition-colors">
                      {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                      {saving ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                  </div>
                </div>
                {prdGenError && <p className="text-red-400 text-xs print:hidden">{prdGenError}</p>}

                {/* Widget compacto de tareas del backlog: no reemplaza el
                    board completo (eso vive en Oficina > Config > Backlog),
                    solo muestra el estado de las tareas ya generadas desde
                    este PRD y permite dispararlas sin cambiar de tab. */}
                {tareasBacklog.length > 0 && (
                  <div className="bg-gray-950 border border-gray-800 rounded-xl p-3 print:hidden">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-gray-400 flex items-center gap-1.5">
                        <ListPlus size={12} className="text-gray-600" /> Tareas del backlog ({tareasBacklog.length})
                      </label>
                      {loadingTareasBacklog && <Loader2 size={12} className="animate-spin text-gray-600" />}
                    </div>
                    {dispatchTareaError && <p className="text-red-400 text-xs mb-2">{dispatchTareaError}</p>}
                    {/* max-h + scroll interno: sin esto, una Solucion con
                        muchas tareas (ej. 17+) empujaba todo el resto del
                        documento PRD fuera de la vista — parecia que el PRD
                        habia desaparecido cuando en realidad solo estaba
                        muy abajo del scroll. */}
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {tareasBacklog.map(t => {
                        const puedeDisparar = t.status === 'BACKLOG' || t.status === 'FAILED'
                        return (
                          <div key={t.id} className="flex items-center gap-2 bg-gray-900 border border-gray-800 rounded-lg px-2.5 py-1.5">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border flex-shrink-0 ${ESTADO_TAREA_COLOR[t.status] ?? 'text-gray-400 border-gray-700'}`}>
                              {t.status}
                            </span>
                            <span className="text-xs text-gray-300 flex-1 truncate" title={t.title}>
                              {t.taskCode ? `${t.taskCode} — ` : ''}{t.title}
                            </span>
                            {t.prdRequisitoId && (
                              <span className="text-[10px] text-cyan-400/70 flex-shrink-0">PRD</span>
                            )}
                            <button type="button" onClick={() => dispatchTarea(t.id)} disabled={!puedeDisparar || dispatchingTareaId === t.id}
                              title={puedeDisparar ? 'Disparar tarea' : 'Solo se puede disparar desde BACKLOG o FAILED'}
                              className="w-6 h-6 flex-shrink-0 rounded-md bg-gray-800 hover:bg-cyan-900/40 text-gray-500 hover:text-cyan-300 flex items-center justify-center transition-colors disabled:opacity-30 disabled:hover:bg-gray-800 disabled:hover:text-gray-500">
                              {dispatchingTareaId === t.id ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* La hoja del documento — papel claro, tipografia de
                    documento, dentro del panel oscuro del portal. Al
                    imprimir: sin sombra ni ancho maximo, ocupa toda la
                    pagina como un documento real. */}
                <div className="bg-white rounded-sm shadow-2xl mx-auto max-w-[840px] print:shadow-none print:rounded-none print:mx-0 print:max-w-none"
                  style={{ fontFamily: 'var(--font-archivo)' }}>
                  <div className="px-10 sm:px-16 py-12">
                    <h1 className="text-2xl font-bold text-gray-900 mb-1">{form.nombre || 'Sin nombre'} — PRD</h1>
                    <p className="text-gray-400 text-xs mb-8">Documento de Requisitos de Producto</p>

                    <div className="mb-6">
                      <Titulo n={numeroDe('resumen')} k="resumen">Resumen ejecutivo</Titulo>
                      <RichTextField value={prd.resumenEjecutivo} onChange={v => updatePrdField('resumenEjecutivo', v)}
                        placeholder="2-3 líneas: lo primero que debería leer cualquiera sobre esta Solución." className={narrativeCls} />
                    </div>

                    <div className="mb-6">
                      <Titulo n={numeroDe('problema')} k="problema">Problema / contexto</Titulo>
                      <RichTextField value={prd.problema} onChange={v => updatePrdField('problema', v)}
                        placeholder="¿Qué necesidad o dolor motiva esta Solución? Justificá con evidencia si es posible, no solo intuición." className={narrativeCls} />
                    </div>

                    <div className="mb-6">
                      <Titulo n={numeroDe('objetivoGeneral')} k="objetivoGeneral">Objetivo general</Titulo>
                      <RichTextField value={prd.objetivoGeneral} onChange={v => updatePrdField('objetivoGeneral', v)}
                        placeholder="¿Qué se va a lograr, en una frase?" className={narrativeCls} />
                    </div>

                {renderSimpleList('objetivosEspecificos', 'Objetivos específicos', 'Un objetivo concreto y medible')}
                {renderSimpleList('dentroDeAlcance', 'Dentro de alcance', 'Qué SÍ entra en esta versión')}
                {renderSimpleList('fueraDeAlcance', 'Fuera de alcance', 'Qué explícitamente NO entra, para evitar negociaciones tardías')}

                {opc.personasYSupuestosYPreguntas && (
                  <div className="mb-6">
                    <Titulo n={numeroDe('personas')} k="personas">Usuarios / personas</Titulo>
                    {prd.personas.length === 0 && <p className="text-gray-400 text-xs italic py-1">Sin personas registradas todavía.</p>}
                    {prd.personas.length > 0 && (
                      <table className="w-full border-collapse mb-1">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
                            <th className="font-semibold pb-1 pr-2 w-40">Rol</th>
                            <th className="font-semibold pb-1">Necesidad principal</th>
                            <th className="w-6"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {prd.personas.map(p => (
                            <tr key={p.id} className="border-t border-gray-100 group">
                              <td className="align-top"><AutoTextarea value={p.rol} onChange={v => updatePersona(p.id, { rol: v })}
                                placeholder="Ej: Ejecutivo de ventas" className={tableInputCls + ' font-medium'} /></td>
                              <td className="align-top"><AutoTextarea value={p.necesidad} onChange={v => updatePersona(p.id, { necesidad: v })}
                                placeholder="Necesidad principal" className={tableInputCls} /></td>
                              <td className="align-top">
                                <button type="button" onClick={() => removePersona(p.id)}
                                  className="w-6 h-6 rounded text-gray-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Trash2 size={12} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <button type="button" onClick={addPersona}
                      className="mt-1.5 flex items-center gap-1 text-xs text-gray-400 hover:text-cyan-600 transition-colors">
                      <Plus size={12} /> Agregar persona
                    </button>
                  </div>
                )}

                <div className="mb-6">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Titulo n={numeroDe('requisitos')} k="requisitos">Requisitos funcionales (historias de usuario / casos de uso)</Titulo>
                  </div>
                  {/* Reactivado (estuvo oculto por pedido del usuario). Gate: PRD
                      y Diseño Técnico Aprobados — el backlog nace sabiendo qué se
                      construye Y cómo. Cada requisito sin tarea genera una real
                      con prdRequisitoId, que es lo que le inyecta el criterio de
                      aceptación al agente y al verificador. */}
                  {prd.requisitos.length > 0 && (
                    <div className="flex justify-end -mt-1 mb-2 print:hidden">
                      <button type="button" onClick={generarBacklogDesdePRD}
                        disabled={generandoBacklogPrd || prd.estadoDocumento !== 'APROBADO' || diseno.estadoDocumento !== 'APROBADO'}
                        title={prd.estadoDocumento !== 'APROBADO' || diseno.estadoDocumento !== 'APROBADO'
                          ? 'El PRD y el Diseño Técnico deben estar Aprobados para generar backlog'
                          : 'Crea una tarea real por cada requisito que todavía no tenga una'}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-cyan-700 text-xs font-medium transition-colors disabled:opacity-40">
                        {generandoBacklogPrd ? <Loader2 size={12} className="animate-spin" /> : <ListPlus size={12} />}
                        {generandoBacklogPrd ? 'Generando...' : 'Generar backlog desde PRD'}
                      </button>
                    </div>
                  )}
                  {backlogPrdError && <p className="text-red-500 text-xs mb-2">{backlogPrdError}</p>}
                  <div className="divide-y divide-gray-100">
                    {prd.requisitos.length === 0 && (
                      <p className="text-gray-400 text-sm text-center py-4 italic">Sin requisitos registrados todavía.</p>
                    )}
                    {prd.requisitos.map((r, i) => (
                      <div key={r.id} className="py-3 group">
                        <div className="flex items-center gap-2 flex-wrap mb-1.5">
                          <span className="text-gray-400 text-xs font-mono">R{i + 1}</span>
                          <select value={r.tipo} onChange={e => updateRequisito(r.id, { tipo: e.target.value as Requisito['tipo'] })}
                            title="Tipo de requisito"
                            className="bg-gray-50 border border-gray-200 rounded px-2 py-1 text-gray-700 text-[11px] focus:outline-none focus:border-cyan-400 transition-colors appearance-none cursor-pointer">
                            <option value="historia">Historia de usuario</option>
                            <option value="caso_uso">Caso de uso</option>
                          </select>
                          <select value={r.prioridad} onChange={e => updateRequisito(r.id, { prioridad: e.target.value as PrioridadRequisito })}
                            title="Prioridad (MoSCoW)"
                            className="bg-gray-50 border border-gray-200 rounded px-2 py-1 text-gray-700 text-[11px] focus:outline-none focus:border-cyan-400 transition-colors appearance-none cursor-pointer">
                            {(Object.keys(PRIORIDAD_LABEL) as PrioridadRequisito[]).map(p => <option key={p} value={p}>{PRIORIDAD_LABEL[p]}</option>)}
                          </select>
                          <select value={r.estado} onChange={e => updateRequisito(r.id, { estado: e.target.value as EstadoRequisito })}
                            title="Estado del requisito"
                            className={`border-0 rounded-full px-2 py-1 text-[11px] font-medium focus:outline-none appearance-none cursor-pointer ${ESTADO_REQ_COLOR[r.estado]}`}>
                            <option value="PROPUESTO">Propuesto</option>
                            <option value="APROBADO">Aprobado</option>
                            <option value="IMPLEMENTADO">Implementado</option>
                            <option value="VERIFICADO">Verificado</option>
                          </select>
                          {r.backlogItemId && (
                            <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
                              En backlog
                            </span>
                          )}
                          {r.fuente && (
                            <span title={r.fuente === 'inferido' ? 'La IA lo dedujo; nadie lo pidió expresamente: confírmalo con el cliente' : r.fuente === 'propuesta' ? 'Lo promete la propuesta comercial' : 'Sale de las notas de preventa del cliente'}
                              className={`text-[11px] rounded-full px-2 py-0.5 border ${r.fuente === 'inferido' ? 'text-amber-700 bg-amber-50 border-amber-200' : 'text-sky-700 bg-sky-50 border-sky-200'}`}>
                              {r.fuente === 'inferido' ? 'Inferido por la IA' : r.fuente === 'propuesta' ? 'De la propuesta' : 'De la preventa'}
                            </span>
                          )}
                          <button type="button"
                            onClick={() => setAiPanel({ n: numeroDe('requisitos'), key: 'requisito_item', titulo: `Requisito R${i + 1}`, itemId: r.id })}
                            title="Asistente de IA para este requisito"
                            className="w-6 h-6 flex-shrink-0 ml-auto rounded-full flex items-center justify-center text-cyan-600/60 border border-cyan-200 hover:text-white hover:bg-cyan-600 hover:border-cyan-600 transition-colors print:hidden opacity-0 group-hover:opacity-100 focus:opacity-100">
                            <Sparkles size={12} />
                          </button>
                          <button type="button" onClick={() => removeRequisito(r.id)}
                            className="w-6 h-6 flex-shrink-0 rounded text-gray-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <RichTextField value={r.texto} onChange={v => updateRequisito(r.id, { texto: v })}
                          placeholder={r.tipo === 'historia' ? 'Como [rol], quiero [acción], para [beneficio]' : 'Actor, precondiciones, flujo principal...'}
                          className={narrativeCls} />
                        <p className="text-[11px] uppercase tracking-wide text-gray-400 mt-1.5 mb-0.5">Criterio de aceptación</p>
                        <RichTextField value={r.criterioAceptacion} onChange={v => updateRequisito(r.id, { criterioAceptacion: v })}
                          placeholder="¿Cuándo se considera terminado este requisito?"
                          className={narrativeCls} />
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={addRequisito}
                    className="mt-3 w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-gray-300 text-gray-400 hover:text-cyan-600 hover:border-cyan-300 text-sm transition-colors">
                    <Plus size={14} /> Agregar requisito
                  </button>
                </div>

                {opc.requisitosNoFuncionales && (
                  <div className="mb-6">
                    <Titulo n={numeroDe('rnf')} k="rnf">Requisitos no funcionales</Titulo>
                    {prd.requisitosNoFuncionales.length === 0 && <p className="text-gray-400 text-xs italic py-1">Sin requisitos no funcionales todavía.</p>}
                    {prd.requisitosNoFuncionales.length > 0 && (
                      <table className="w-full border-collapse mb-1">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
                            <th className="font-semibold pb-1 pr-2 w-36">Categoría</th>
                            <th className="font-semibold pb-1">Requisito</th>
                            <th className="w-6"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {prd.requisitosNoFuncionales.map(r => (
                            <tr key={r.id} className="border-t border-gray-100 group">
                              <td className="align-top">
                                <select value={r.categoria} onChange={e => updateRnF(r.id, { categoria: e.target.value })}
                                  className="bg-transparent border-0 text-gray-700 text-[12px] focus:outline-none appearance-none cursor-pointer py-1.5">
                                  <option value="performance">Performance</option>
                                  <option value="seguridad">Seguridad</option>
                                  <option value="compatibilidad">Compatibilidad</option>
                                  <option value="escalabilidad">Escalabilidad</option>
                                  <option value="otro">Otro</option>
                                </select>
                              </td>
                              <td className="align-top"><AutoTextarea value={r.texto} onChange={v => updateRnF(r.id, { texto: v })}
                                placeholder="Ej: tiempo de respuesta < 2s bajo carga normal" className={tableInputCls} /></td>
                              <td className="align-top">
                                <button type="button" onClick={() => removeRnF(r.id)}
                                  className="w-6 h-6 rounded text-gray-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Trash2 size={12} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <button type="button" onClick={addRnF}
                      className="mt-1.5 flex items-center gap-1 text-xs text-gray-400 hover:text-cyan-600 transition-colors">
                      <Plus size={12} /> Agregar requisito no funcional
                    </button>
                  </div>
                )}

                {opc.metricas && (
                  <div className="mb-6">
                    <Titulo n={numeroDe('metricas')} k="metricas">Métricas de éxito (KPIs)</Titulo>
                    {prd.metricas.length === 0 && <p className="text-gray-400 text-xs italic py-1">Sin métricas registradas todavía.</p>}
                    {prd.metricas.length > 0 && (
                      <table className="w-full border-collapse mb-1">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
                            <th className="font-semibold pb-1 pr-2">KPI</th>
                            <th className="font-semibold pb-1 pr-2">Meta</th>
                            <th className="font-semibold pb-1">Cómo se mide</th>
                            <th className="w-6"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {prd.metricas.map(m => (
                            <tr key={m.id} className="border-t border-gray-100 group">
                              <td className="align-top"><AutoTextarea value={m.nombre} onChange={v => updateMetrica(m.id, { nombre: v })}
                                placeholder="KPI" className={tableInputCls + ' font-medium'} /></td>
                              <td className="align-top"><AutoTextarea value={m.meta} onChange={v => updateMetrica(m.id, { meta: v })}
                                placeholder="Meta" className={tableInputCls} /></td>
                              <td className="align-top"><AutoTextarea value={m.comoSeMide} onChange={v => updateMetrica(m.id, { comoSeMide: v })}
                                placeholder="Cómo se mide" className={tableInputCls} /></td>
                              <td className="align-top">
                                <button type="button" onClick={() => removeMetrica(m.id)}
                                  className="w-6 h-6 rounded text-gray-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Trash2 size={12} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <button type="button" onClick={addMetrica}
                      className="mt-1.5 flex items-center gap-1 text-xs text-gray-400 hover:text-cyan-600 transition-colors">
                      <Plus size={12} /> Agregar métrica
                    </button>
                  </div>
                )}

                {opc.riesgosYDependencias && (
                  <>
                    {renderSimpleList('riesgos', 'Riesgos', 'Un riesgo — el detalle formal (mitigación, severidad) va en la pestaña Riesgos')}
                    {renderSimpleList('dependencias', 'Dependencias técnicas / de otros equipos', 'Qué bloquea o es bloqueado por esto')}
                  </>
                )}

                {opc.personasYSupuestosYPreguntas && (
                  <>
                    {renderSimpleList('supuestos', 'Supuestos', 'Qué se asume cierto pero no está validado')}
                    {renderSimpleList('preguntasAbiertas', 'Preguntas abiertas', 'Una duda sin resolver que no bloquea el arranque')}
                  </>
                )}
                  </div>
                </div>

                {/* Indice lateral flotante — con el documento ya bastante
                    largo (10-12 requisitos + todas las secciones), poder
                    saltar directo a una seccion vale la pena. Solo en
                    pantallas anchas, y nunca al imprimir. */}
                <div className="hidden xl:flex flex-col gap-1 fixed right-6 top-40 print:hidden z-10">
                  {Array.from({ length: totalSecciones }, (_, i) => i + 1).map(n => (
                    <button key={n} type="button" onClick={() => irASeccion(n)} title={`Ir a la sección ${n}`}
                      className="w-6 h-6 rounded-full bg-gray-900/80 border border-gray-700 text-gray-400 hover:bg-cyan-900/60 hover:text-cyan-300 hover:border-cyan-600 text-[11px] font-semibold flex items-center justify-center transition-colors">
                      {n}
                    </button>
                  ))}
                </div>

              </div>
            )
          })()}

          {/* Tab: Diseño Técnico — documento hermano del PRD (el "como" se
              construye). Misma "hoja" clara, mismos componentes de módulo
              (RichTextField/AutoTextarea) y mismo panel de IA por sección;
              solo cambia el contenido de las secciones. */}
          {activeTab === 'diseno' && (() => {
            const ESTADO_DOC_COLOR: Record<EstadoDocumentoPrd, string> = {
              BORRADOR: 'text-gray-400 border-gray-700 bg-gray-900',
              EN_REVISION: 'text-yellow-400 border-yellow-700/50 bg-yellow-900/10',
              APROBADO: 'text-green-400 border-green-700/50 bg-green-900/10',
            }
            const narrativeCls = "w-full bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-gray-300 text-gray-800 text-[14px] leading-relaxed resize-none focus:outline-none placeholder-gray-400 py-0.5 transition-colors"
            const tableInputCls = "w-full bg-transparent border-0 text-gray-800 text-[13px] focus:outline-none placeholder-gray-400 px-2 py-1.5"

            function TituloDT({ n, k, children }: { n: number; k: string; children: React.ReactNode }) {
              return (
                <div className="flex items-center gap-2 mt-8 first:mt-0 mb-2 pb-1.5 border-b border-gray-200 group/titulo">
                  <h2 className="text-[17px] font-bold text-gray-900 flex-1 min-w-0">{n}. {children}</h2>
                  <button type="button"
                    onClick={() => setAiPanel({ n, key: k, titulo: typeof children === 'string' ? children : `Sección ${n}` })}
                    title="Asistente de IA para esta sección"
                    className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-cyan-600/60 border border-cyan-200 hover:text-white hover:bg-cyan-600 hover:border-cyan-600 transition-colors print:hidden opacity-0 group-hover/titulo:opacity-100 focus:opacity-100">
                    <Sparkles size={12} />
                  </button>
                </div>
              )
            }

            return (
              <div className="space-y-4">
                {!embebido && prd.estadoDocumento !== 'APROBADO' && (
                  <div className="text-xs text-yellow-300/90 bg-yellow-900/10 border border-yellow-700/40 rounded-lg px-3 py-2 print:hidden">
                    El PRD todavía no está en estado <b>Aprobado</b>. Conviene cerrarlo antes de fijar el diseño técnico — no se diseña la solución antes de saber qué hay que construir. (Aviso, no bloquea la edición.)
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 flex-wrap print:hidden">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-gray-500">Estado del documento:</label>
                      <select value={diseno.estadoDocumento} onChange={e => updateDisenoField('estadoDocumento', e.target.value as EstadoDocumentoPrd)}
                        className={`text-xs font-semibold px-2 py-1 rounded-lg border focus:outline-none cursor-pointer ${ESTADO_DOC_COLOR[diseno.estadoDocumento]}`}>
                        <option value="BORRADOR">Borrador</option>
                        <option value="EN_REVISION">En revisión</option>
                        <option value="APROBADO" disabled={!esAdmin}>Aprobado{!esAdmin ? ' (solo administradores)' : ''}</option>
                      </select>
                      {docMeta.diseno?.aprobacion && <span className="text-[11px] text-green-400/80">Aprobado por {docMeta.diseno.aprobacion.porNombre} · {docMeta.diseno.aprobacion.en ? new Date(docMeta.diseno.aprobacion.en).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span>}
                      {docMeta.diseno?.reabierto && !docMeta.diseno?.aprobacion && <span className="text-[11px] text-yellow-400/80" title={docMeta.diseno.reabierto.motivo}>Volvió a revisión por una edición ({docMeta.diseno.reabierto.porNombre})</span>}
                    </div>
                    <span className={`text-[11px] flex items-center gap-1 ${disenoDirty ? 'text-orange-400' : 'text-gray-600'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${disenoDirty ? 'bg-orange-400' : 'bg-gray-600'}`} />
                      {disenoDirty ? 'Cambios sin guardar' : 'Guardado'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => { void generarDisenoIA() }} disabled={disGenerando || saving || diseno.estadoDocumento === 'APROBADO'}
                      title="Llena todo el documento con IA a partir del contexto del proyecto"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 text-xs font-semibold transition-colors disabled:opacity-50">
                      {disGenerando ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                      {disGenerando ? 'Generando…' : 'Generar con IA'}
                    </button>
                    <RichToolbar />
                    <div className="relative">
                      <button type="button" onClick={() => setMenuDescDis(o => !o)} aria-haspopup="menu" aria-expanded={menuDescDis} title="Descargar como"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300 text-xs font-medium transition-colors">
                        <Download size={12} /> Descargar
                      </button>
                      {menuDescDis && (
                        <div className="absolute right-0 top-full mt-1.5 z-30 w-44 rounded-xl overflow-hidden bg-slate-900 border border-white/15 shadow-xl">
                          {([['docx', 'Word (.docx)'], ['pdf', 'PDF (.pdf)'], ['html', 'HTML (.html)'], ['md', 'Markdown (.md)']] as const).map(([f, t]) => (
                            <button key={f} type="button" onClick={() => {
                              setMenuDescDis(false)
                              if (disenoDirty) { setAvisoDescDis('Tienes cambios sin guardar: la descarga usa la última versión guardada. Guarda primero.'); return }
                              setAvisoDescDis(''); window.location.href = `/api/proyectos/${id}/diseno-tecnico/exportar?formato=${f}`
                            }} className="w-full text-left px-3 py-2 text-[12px] text-gray-100 hover:bg-white/5 border-b border-white/5 last:border-b-0">{t}</button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button type="button" onClick={() => window.print()}
                      title="Imprimir / Exportar a PDF"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300 text-xs font-medium transition-colors">
                      <Printer size={12} /> Imprimir / PDF
                    </button>
                    <button type="button" onClick={() => void handleSave()} disabled={saving || deleting}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-cyan-800 text-white text-xs font-semibold transition-colors">
                      {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                      {saving ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                  </div>
                </div>

                {(disError || avisoDescDis) && <p className="text-xs text-red-400 print:hidden">{disError || avisoDescDis}</p>}
                {disInfo && (
                  <details className="rounded-lg border border-orange-500/25 bg-orange-500/[0.06] px-3 py-1.5 text-xs text-gray-300 print:hidden">
                    <summary className="cursor-pointer text-orange-300 font-semibold">Generado con IA · {disInfo.supuestos.length} supuestos · pulsa «Guardar» para conservarlo</summary>
                    <ul className="list-disc pl-4 mt-2 space-y-1">{disInfo.supuestos.map((x, k) => <li key={k}>{x}</li>)}</ul>
                    <p className="mt-2 text-gray-400">Contexto usado: {disInfo.fuentes.join(', ')}</p>
                  </details>
                )}

                <div className="dt-doc bg-white rounded-sm shadow-2xl mx-auto max-w-[840px] print:shadow-none print:rounded-none print:mx-0 print:max-w-none"
                  style={{ fontFamily: "'Poppins', var(--font-archivo), sans-serif", color: '#1a1a1a' }}>
                  <style>{`.dt-doc h1,.dt-doc h2{color:#111827 !important}.dt-doc p:not(.text-gray-400):not(.text-gray-500),.dt-doc [contenteditable],.dt-doc [contenteditable] *{color:#1a1a1a !important}`}</style>
                  <div className="px-10 sm:px-16 py-12">
                    <h1 className="text-2xl font-bold text-gray-900 mb-1">{form.nombre || 'Sin nombre'} — Diseño Técnico</h1>
                    <p className="text-gray-400 text-xs mb-8">Cómo se construye lo que define el PRD</p>

                    <div className="mb-6">
                      <TituloDT n={1} k="dt_arquitectura">Arquitectura general</TituloDT>
                      <RichTextField value={diseno.arquitectura} onChange={v => updateDisenoField('arquitectura', v)}
                        placeholder="Describí los componentes principales, cómo se comunican y por qué se estructuran así."
                        className={narrativeCls} />
                      <p className="text-[11px] text-gray-400 mt-2 print:hidden">
                        {archNodes.length > 0
                          ? `El diagrama tiene ${archNodes.length} componente(s) en el tab Arquitectura.`
                          : 'Todavía no hay diagrama en el tab Arquitectura.'}{' '}
                        <button type="button" onClick={() => setActiveTab('arquitectura')} className="text-cyan-600 hover:underline">Ir al diagrama</button>
                      </p>
                    </div>

                    {(Object.keys(DT_TABLAS) as DTListKey[]).map(key => {
                      const cfg = DT_TABLAS[key]
                      const lista = diseno[key] as unknown as Record<string, string>[]
                      return (
                        <div key={key} className="mb-6">
                          <TituloDT n={cfg.n} k={cfg.aiKey}>{cfg.titulo}</TituloDT>
                          {lista.length === 0 && <p className="text-gray-400 text-xs italic py-1">{cfg.vacio}</p>}
                          {lista.length > 0 && (
                            <div className="overflow-x-auto">
                              <table className="w-full border-collapse mb-1">
                                <thead>
                                  <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
                                    {cfg.cols.map(c => (
                                      <th key={c.campo} className={`font-semibold pb-1 pr-2 ${c.ancho ?? ''}`}>{c.label}</th>
                                    ))}
                                    <th className="w-6"></th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {lista.map(it => (
                                    <tr key={it.id} className="border-t border-gray-100 group">
                                      {cfg.cols.map(c => (
                                        <td key={c.campo} className="align-top">
                                          <AutoTextarea value={it[c.campo] ?? ''} onChange={v => updateDTItem(key, it.id, c.campo, v)}
                                            placeholder={c.ph} className={tableInputCls} />
                                        </td>
                                      ))}
                                      <td className="align-top">
                                        <button type="button" onClick={() => removeDTItem(key, it.id)}
                                          className="w-6 h-6 rounded text-gray-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                          <Trash2 size={12} />
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                          <button type="button" onClick={() => addDTItem(key)}
                            className="mt-1.5 flex items-center gap-1 text-xs text-gray-400 hover:text-cyan-600 transition-colors print:hidden">
                            <Plus size={12} /> {cfg.addLabel}
                          </button>
                        </div>
                      )
                    })}

                    <div className="mb-6">
                      <TituloDT n={6} k="dt_seguridad">Consideraciones de seguridad</TituloDT>
                      <RichTextField value={diseno.seguridad} onChange={v => updateDisenoField('seguridad', v)}
                        placeholder="Autenticación, autorización, manejo de datos sensibles, cifrado, cumplimiento."
                        className={narrativeCls} />
                    </div>

                    <div className="mb-6">
                      <TituloDT n={7} k="dt_escalabilidad">Escalabilidad y rendimiento</TituloDT>
                      <RichTextField value={diseno.escalabilidad} onChange={v => updateDisenoField('escalabilidad', v)}
                        placeholder="Carga esperada, cuellos de botella previstos, cómo crece el sistema, monitoreo."
                        className={narrativeCls} />
                    </div>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Tab: Plan de Ejecución — como nos organizamos para ejecutar
              (QA, ambientes y release, RACI, gestion de cambios,
              comunicacion). Mismo patron y componentes que Diseño Técnico. */}
          {activeTab === 'plan-ejec' && (() => {
            const ESTADO_DOC_COLOR: Record<EstadoDocumentoPrd, string> = {
              BORRADOR: 'text-gray-400 border-gray-700 bg-gray-900',
              EN_REVISION: 'text-yellow-400 border-yellow-700/50 bg-yellow-900/10',
              APROBADO: 'text-green-400 border-green-700/50 bg-green-900/10',
            }
            const narrativeCls = "w-full bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-gray-300 text-gray-800 text-[14px] leading-relaxed resize-none focus:outline-none placeholder-gray-400 py-0.5 transition-colors"
            const tableInputCls = "w-full bg-transparent border-0 text-gray-800 text-[13px] focus:outline-none placeholder-gray-400 px-2 py-1.5"

            function TituloPE({ n, k, children }: { n: number; k: string; children: React.ReactNode }) {
              return (
                <div className="flex items-center gap-2 mt-8 first:mt-0 mb-2 pb-1.5 border-b border-gray-200 group/titulo">
                  <h2 className="text-[17px] font-bold text-gray-900 flex-1 min-w-0">{n}. {children}</h2>
                  <button type="button"
                    onClick={() => setAiPanel({ n, key: k, titulo: typeof children === 'string' ? children : `Sección ${n}` })}
                    title="Asistente de IA para esta sección"
                    className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-cyan-600/60 border border-cyan-200 hover:text-white hover:bg-cyan-600 hover:border-cyan-600 transition-colors print:hidden opacity-0 group-hover/titulo:opacity-100 focus:opacity-100">
                    <Sparkles size={12} />
                  </button>
                </div>
              )
            }

            function tabla(key: PEListKey) {
              const cfg = PE_TABLAS[key]
              const lista = planEj[key] as unknown as Record<string, string>[]
              return (
                <div key={key} className="mb-6">
                  <TituloPE n={cfg.n} k={cfg.aiKey}>{cfg.titulo}</TituloPE>
                  {lista.length === 0 && <p className="text-gray-400 text-xs italic py-1">{cfg.vacio}</p>}
                  {lista.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse mb-1">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
                            {cfg.cols.map(c => (
                              <th key={c.campo} className={`font-semibold pb-1 pr-2 ${c.ancho ?? ''}`}>{c.label}</th>
                            ))}
                            <th className="w-6"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {lista.map(it => (
                            <tr key={it.id} className="border-t border-gray-100 group">
                              {cfg.cols.map(c => (
                                <td key={c.campo} className="align-top">
                                  <AutoTextarea value={it[c.campo] ?? ''} onChange={v => updatePEItem(key, it.id, c.campo, v)}
                                    placeholder={c.ph} className={tableInputCls} />
                                </td>
                              ))}
                              <td className="align-top">
                                <button type="button" onClick={() => removePEItem(key, it.id)}
                                  className="w-6 h-6 rounded text-gray-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Trash2 size={12} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <button type="button" onClick={() => addPEItem(key)}
                    className="mt-1.5 flex items-center gap-1 text-xs text-gray-400 hover:text-cyan-600 transition-colors print:hidden">
                    <Plus size={12} /> {cfg.addLabel}
                  </button>
                </div>
              )
            }

            const previosAprobados = prd.estadoDocumento === 'APROBADO' && diseno.estadoDocumento === 'APROBADO'

            return (
              <div className="space-y-4">
                {!previosAprobados && (
                  <div className="text-xs text-yellow-300/90 bg-yellow-900/10 border border-yellow-700/40 rounded-lg px-3 py-2 print:hidden">
                    Conviene tener el <b>PRD</b> y el <b>Diseño Técnico</b> en estado Aprobado antes de cerrar el plan de ejecución
                    (QA, ambientes y responsables dependen de qué se construye y cómo). Aviso, no bloquea la edición.
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 flex-wrap print:hidden">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-gray-500">Estado del documento:</label>
                      <select value={planEj.estadoDocumento} onChange={e => updatePlanEjField('estadoDocumento', e.target.value as EstadoDocumentoPrd)}
                        className={`text-xs font-semibold px-2 py-1 rounded-lg border focus:outline-none cursor-pointer ${ESTADO_DOC_COLOR[planEj.estadoDocumento]}`}>
                        <option value="BORRADOR">Borrador</option>
                        <option value="EN_REVISION">En revisión</option>
                        <option value="APROBADO" disabled={!esAdmin}>Aprobado{!esAdmin ? ' (solo administradores)' : ''}</option>
                      </select>
                      {docMeta.plan?.aprobacion && <span className="text-[11px] text-green-400/80">Aprobado por {docMeta.plan.aprobacion.porNombre} · {docMeta.plan.aprobacion.en ? new Date(docMeta.plan.aprobacion.en).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span>}
                      {docMeta.plan?.reabierto && !docMeta.plan?.aprobacion && <span className="text-[11px] text-yellow-400/80" title={docMeta.plan.reabierto.motivo}>Volvió a revisión por una edición ({docMeta.plan.reabierto.porNombre})</span>}
                    </div>
                    <span className={`text-[11px] flex items-center gap-1 ${planEjDirty ? 'text-orange-400' : 'text-gray-600'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${planEjDirty ? 'bg-orange-400' : 'bg-gray-600'}`} />
                      {planEjDirty ? 'Cambios sin guardar' : 'Guardado'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <RichToolbar />
                    <button type="button" onClick={() => window.print()}
                      title="Imprimir / Exportar a PDF"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300 text-xs font-medium transition-colors">
                      <Printer size={12} /> Imprimir / PDF
                    </button>
                    <button type="button" onClick={() => void handleSave()} disabled={saving || deleting}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-cyan-800 text-white text-xs font-semibold transition-colors">
                      {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                      {saving ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                  </div>
                </div>

                <div className="bg-white rounded-sm shadow-2xl mx-auto max-w-[840px] print:shadow-none print:rounded-none print:mx-0 print:max-w-none"
                  style={{ fontFamily: 'var(--font-archivo)' }}>
                  <div className="px-10 sm:px-16 py-12">
                    <h1 className="text-2xl font-bold text-gray-900 mb-1">{form.nombre || 'Sin nombre'} — Plan de Ejecución</h1>
                    <p className="text-gray-400 text-xs mb-8">Cómo nos organizamos para ejecutar lo que definen el PRD y el Diseño Técnico</p>

                    <div className="mb-6">
                      <TituloPE n={1} k="pe_qa">Plan de pruebas / QA</TituloPE>
                      <RichTextField value={planEj.qa} onChange={v => updatePlanEjField('qa', v)}
                        placeholder="Niveles de prueba (unitarias, integración, extremo a extremo), qué se automatiza y qué es manual, cómo se verifican los criterios de aceptación, UAT con el cliente y criterio de salida a producción."
                        className={narrativeCls} />
                    </div>

                    {tabla('ambientes')}

                    <div className="mb-6">
                      <TituloPE n={3} k="pe_release">Estrategia de release y rollback</TituloPE>
                      <RichTextField value={planEj.release} onChange={v => updatePlanEjField('release', v)}
                        placeholder="Cómo se libera (ventanas, feature flags, por etapas), qué se monitorea al liberar y cuándo y cómo se revierte."
                        className={narrativeCls} />
                    </div>

                    {tabla('raci')}

                    <div className="mb-6">
                      <TituloPE n={5} k="pe_cambios">Gestión de cambios</TituloPE>
                      <RichTextField value={planEj.cambios} onChange={v => updatePlanEjField('cambios', v)}
                        placeholder="Cómo se solicita, evalúa (impacto en alcance, costo y plazo), aprueba y registra un cambio; quién decide y cómo se refleja en el PRD y el cronograma."
                        className={narrativeCls} />
                    </div>

                    {tabla('comunicacion')}
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Tab: Cronograma */}
          {activeTab === 'cronograma' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-0.5 bg-gray-800 border border-gray-700 rounded-lg p-0.5">
                  <button type="button" onClick={() => setCronogramaView('gantt')}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${cronogramaView === 'gantt' ? 'bg-cyan-600 text-white' : 'text-gray-300 hover:text-white'}`}>
                    <BarChart3 size={12} /> Gantt
                  </button>
                  <button type="button" onClick={() => setCronogramaView('lista')}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${cronogramaView === 'lista' ? 'bg-cyan-600 text-white' : 'text-gray-300 hover:text-white'}`}>
                    <List size={12} /> Lista
                  </button>
                  <button type="button" onClick={() => setCronogramaView('linea')}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${cronogramaView === 'linea' ? 'bg-cyan-600 text-white' : 'text-gray-300 hover:text-white'}`}>
                    <BarChart3 size={12} /> Línea de tiempo
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={cargarTodasAlBacklog} disabled={cargandoBacklogMasivo || fases.length === 0}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-800 border border-gray-700 hover:bg-gray-700 text-gray-200 hover:text-white text-xs font-medium transition-colors disabled:opacity-50">
                    {cargandoBacklogMasivo ? <Loader2 size={12} className="animate-spin" /> : <ListPlus size={12} />}
                    {cargandoBacklogMasivo ? 'Cargando…' : 'Agregar todas al backlog'}
                  </button>
                  <button type="button" onClick={generarCronogramaDesdePlan} disabled={saving}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-800 border border-gray-700 hover:bg-gray-700 text-gray-200 hover:text-white text-xs font-medium transition-colors disabled:opacity-50">
                    <Wand2 size={12} /> Generar desde el Plan
                  </button>
                </div>
              </div>

              {cronogramaView === 'gantt' ? (
                <CronogramaGantt fases={fases as unknown as FaseGantt[]} onChange={f => setFases(f as unknown as FaseCronograma[])} tareasPorId={tareasPorId} fantasma={fantasmaCrono} />
              ) : cronogramaView === 'linea' ? (
                <CronogramaTimeline fases={fases} onUpdate={updateFase} onRemove={removeFase} solucionId={id} planMarkdown={form.planTrabajo} />
              ) : (
                <>
                  {fases.length === 0 && (
                    <p className="text-gray-600 text-sm text-center py-4">Sin fases todavía. Agregá la primera abajo, o generálas desde el Plan de Trabajo.</p>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {fases.map(f => (
                      <div key={f.id} className="bg-gray-950 border border-gray-700 rounded-xl p-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <input type="text" value={f.fase} onChange={e => updateFase(f.id, { fase: e.target.value })}
                            placeholder="Nombre de la fase" disabled={saving}
                            className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-60" />
                          <button type="button" onClick={() => removeFase(f.id)} disabled={saving}
                            className="w-8 h-8 flex-shrink-0 rounded-lg bg-gray-900 hover:bg-red-900/30 text-gray-500 hover:text-red-400 flex items-center justify-center transition-colors disabled:opacity-50">
                            <Trash2 size={14} />
                          </button>
                        </div>
                        <div className="grid grid-cols-5 gap-2">
                          <input type="date" value={f.fechaInicio} onChange={e => updateFase(f.id, { fechaInicio: e.target.value })} disabled={saving}
                            title="Fecha inicio"
                            className="bg-gray-900 border border-gray-700 rounded-lg px-2 py-1.5 text-white text-xs focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-60" />
                          <input type="date" value={f.fechaFin} onChange={e => updateFase(f.id, { fechaFin: e.target.value })} disabled={saving}
                            title="Fecha fin"
                            className="bg-gray-900 border border-gray-700 rounded-lg px-2 py-1.5 text-white text-xs focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-60" />
                          <input type="time" value={f.horaEjecucion ?? ''} onChange={e => updateFase(f.id, { horaEjecucion: e.target.value })} disabled={saving}
                            title="Hora de inicio"
                            className="bg-gray-900 border border-gray-700 rounded-lg px-2 py-1.5 text-white text-xs focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-60" />
                          <input type="time" value={f.horaFin ?? ''} onChange={e => updateFase(f.id, { horaFin: e.target.value })} disabled={saving}
                            title="Hora de fin"
                            className="bg-gray-900 border border-gray-700 rounded-lg px-2 py-1.5 text-white text-xs focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-60" />
                          <select value={f.estado} onChange={e => updateFase(f.id, { estado: e.target.value })} disabled={saving}
                            className="bg-gray-900 border border-gray-700 rounded-lg px-2 py-1.5 text-white text-xs focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-60 appearance-none cursor-pointer">
                            {ESTADOS_FASE.map(es => <option key={es} value={es}>{es}</option>)}
                          </select>
                        </div>
                        {(() => {
                          const t = f.backlogItemId ? tareasPorId[f.backlogItemId] : undefined
                          const dep = f.dependeDe ? fases.find(x => x.id === f.dependeDe) : undefined
                          const vencida = !!f.fechaFin && f.fechaFin < hoyStr && f.estado !== 'COMPLETADA'
                          const choque = !!dep && !!dep.fechaFin && !!f.fechaInicio && f.fechaInicio < dep.fechaFin
                          return (
                            <div className="space-y-1">
                              <label className="flex items-center gap-2 text-[11px] text-gray-500">Depende de
                                <select value={f.dependeDe ?? ''} onChange={e => updateFase(f.id, { dependeDe: e.target.value || undefined })} disabled={saving}
                                  className="flex-1 min-w-0 bg-gray-900 border border-gray-700 rounded-lg px-2 py-1 text-white text-xs focus:outline-none focus:border-cyan-500 cursor-pointer">
                                  <option value="">— ninguna —</option>
                                  {fases.filter(x => x.id !== f.id).map(x => <option key={x.id} value={x.id}>{x.fase || 'Sin nombre'}</option>)}
                                </select>
                              </label>
                              {t && (
                                <p className="text-[11px] text-gray-500 flex items-center gap-2 flex-wrap">
                                  Tarea en el backlog: <span className={`font-semibold px-1.5 rounded border ${ESTADO_TAREA_COLOR[t.status] ?? 'text-gray-400 border-gray-700'}`}>{t.status}</span>
                                  {t.status === 'DONE' && f.estado !== 'COMPLETADA' && <button type="button" onClick={() => updateFase(f.id, { estado: 'COMPLETADA' })} className="text-cyan-400 hover:underline">Marcar la fase completada</button>}
                                </p>
                              )}
                              {vencida && <p className="text-[11px] text-red-400">Pasó su fecha de fin sin completarse.</p>}
                              {choque && <p className="text-[11px] text-amber-300">Empieza antes de que termine «{dep?.fase}».</p>}
                            </div>
                          )
                        })()}
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={addFase} disabled={saving}
                    className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-dashed border-gray-700 text-gray-500 hover:text-cyan-400 hover:border-cyan-500/40 text-sm transition-colors disabled:opacity-50">
                    <Plus size={14} /> Agregar fase
                  </button>
                </>
              )}
            </div>
          )}

          {/* Tabs con su propio componente (cargan y guardan lo suyo) */}
          {activeTab === 'riesgos' && <Riesgos solucionId={id} />}
          {activeTab === 'cumplimiento' && <Cumplimiento solucionId={id} esAdmin={esAdmin} refrescarClave={refrescoValor} />}
          {activeTab === 'cambios' && <Cambios solucionId={id} esAdmin={esAdmin} alCambiarValor={() => void refrescarValor()} />}
          {activeTab === 'diagramas' && (
            <Diagramas solucionId={id} diagramas={diagramas} onChange={setDiagramas} guardarAntes={() => handleSave({ silencioso: true })} hayCambios={hayCambios} />
          )}
          {activeTab === 'revision' && <Revision solucionId={id} hayCambios={hayCambios} onIr={t => setActiveTab(t as TabKey)} tienePropuestas={!!currentLeadId} />}
          {activeTab === 'entrega' && (
            <Entrega solucionId={id} nombre={form.nombre} esAdmin={esAdmin} tokenCliente={tokenCliente} onToken={setTokenCliente} hayCambios={hayCambios}
              parentId={parentId} irASolucion={sid => router.push(destinoBacklog(`/solutions/pilots/${sid}`))} />
          )}

          {/* Tab: Código fuente */}
          {activeTab === 'codigo' && (
            <div className="space-y-3">
              {form.repositorio ? (
                <a href={form.repositorio} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-3 bg-gray-950 border border-gray-700 hover:border-cyan-500/40 rounded-xl px-4 py-3.5 transition-colors group max-w-md">
                  <div className="w-9 h-9 rounded-lg bg-cyan-600/15 flex items-center justify-center flex-shrink-0">
                    <FolderGit2 size={16} className="text-cyan-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium truncate">{form.repositorio}</p>
                    <p className="text-gray-500 text-xs">Abrir repositorio</p>
                  </div>
                  <ExternalLink size={14} className="text-gray-500 group-hover:text-cyan-400 transition-colors flex-shrink-0" />
                </a>
              ) : (
                <div className="text-center py-8">
                  <FolderGit2 size={28} className="text-gray-700 mx-auto mb-2" />
                  <p className="text-gray-500 text-sm">Todavía no registraste un repositorio.</p>
                  <button type="button" onClick={() => setEditOpen(true)} className="text-cyan-400 hover:text-cyan-300 text-xs mt-1.5 transition-colors">
                    Agregarlo en la pestaña General →
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 bg-red-900/30 border border-red-800/50 rounded-xl px-4 py-3">
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}
        </div>

        {CLAVE_DE_TAB[activeTab] && (
          <DockAgente
            propuestas={pendientes.filter(p => p.clave === CLAVE_DE_TAB[activeTab])}
            sucio={!!sucioPorTab[activeTab]}
            tareas={tareasBacklog}
            onDecidida={() => void refrescarArtefacto(CLAVE_DE_TAB[activeTab]!)}
          />
        )}

        {/* Guardar cambios */}
        <div className="flex items-center justify-end gap-3 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
          {savedAt && !saving && (
            <p className="text-emerald-400 text-xs">Guardado {new Date(savedAt).toLocaleTimeString('es-CO')}</p>
          )}
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || deleting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-cyan-800 text-white text-sm font-semibold transition-colors"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </div>
      </div>
      </div>
    </div>
  )
}

