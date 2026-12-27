import type { FuenteCtx } from '@/lib/proyectos/tipos'

export type { FuenteCtx }

// Lo comercial se le vende a un cliente (PROJECT, DEMO, PARTNERSHIP); lo interno lo hace ArchitechIA para sí misma (PRODUCT, INTERN). Sale del campo tipo de la Solución.
export type Naturaleza = 'COMERCIAL' | 'INTERNO'
export type Bloque = 'PREVENTA' | 'DEFINICION' | 'EJECUCION'
export const ETIQUETA_BLOQUE: Record<string, string> = { PREVENTA: 'Preventa', DEFINICION: 'Definición', EJECUCION: 'Ejecución' }
export interface FaseLista {
  numero: number; nombre: string; bloque: Bloque; naturaleza?: Naturaleza; estadoMotor: 'EN_CURSO' | 'CERRADO_PERDIDO' | 'COMPLETADO'; totalFases: number
  puerta: { ok: number; total: number; lista: boolean; aprobador: string; tipo: 'NORMAL' | 'RESULTADO' }; leadId: string | null; cliente: string | null
}
export interface ProyectoLista {
  fase: FaseLista | null; naturaleza: Naturaleza
  id: string; nombre: string; tipo: string; estado: string; codigo: string | null
  sesiones: number; ultimaActividad: string | null; memoriaVersion: number; propuestasPendientes: number; adjuntos: number
}

export interface RolSesion { clave: string; titulo: string; tipo: string; objetivo: string; artefactos: string[]; resultado: string; cierre: string[] }
export interface CierreItem { texto: string; ok: boolean }

export interface SesionRes {
  faseClave: string | null; actividadClave?: string | null; rol: string | null; cierre: CierreItem[]
  id: string; titulo: string; tipo: string; estado: string; privada: boolean
  creadaPorId: string; creadaPorNombre: string; cierreEstado: string | null
  createdAt: string; updatedAt: string; mensajes: number; mia: boolean
}

export interface ArchivoEntregable {
  id: string; faseClave: string; entregableClave: string; titulo: string; nombre: string; mime: string; size: number; resumen: string | null
  estado: 'BORRADOR' | 'ACEPTADO' | 'RECHAZADO'; sesionId: string | null; creadoPorNombre: string | null; revisadoPorNombre: string | null; revisadoEn: string | null; createdAt: string
}

export interface DetalleProyecto {
  proyecto: { id: string; nombre: string; tipo: string; estado: string; solucionCode: string | null; leadId: string | null; updatedAt: string }
  yo: { id: string; nombre: string }
  sesiones: SesionRes[]
  memoriaVersion: number
  propuestasPendientes: number
  adjuntos: number
}

export interface SesionFull {
  faseClave: string | null; rol: string | null; cierre: CierreItem[]
  id: string; solucionId: string; titulo: string; tipo: string; estado: string; privada: boolean
  creadaPorId: string; creadaPorNombre: string; resumen: string; fuentesExcluidas: string[]
  cierreEstado: string | null; createdAt: string; updatedAt: string
}

// Uso real de tokens que reporta el proveedor en cada respuesta
export interface UsoTokens { promptTokens: number; cachedTokens: number; completionTokens: number; reasoningTokens: number }

export interface LlamadaHerramienta { nombre: string; args: string; chars: number; t?: number }

export interface FuenteMeta { clave: string; etiqueta: string; estado: string; chars: number; actualizado: string | null; nota: string | null }

export interface Mensaje {
  id: string; sesionId: string; orden: number; rol: 'user' | 'assistant'; contenido: string
  estado: 'GENERANDO' | 'LISTO' | 'ERROR'; error: string | null
  metadata: { contexto?: FuenteMeta[]; totalChars?: number; ms?: number; adjuntos?: { id: string; nombre: string }[]; origen?: string; uso?: UsoTokens | null; cortada?: boolean; documentos?: { fase: string; clave: string; titulo: string; propuesta?: boolean; artefacto?: boolean; enlace?: boolean; url?: string; subtitulo?: string }[]; herramientas?: LlamadaHerramienta[]; progreso?: LlamadaHerramienta[]; actual?: LlamadaHerramienta | null; usoParcial?: { promptTokens: number; cachedTokens: number; completionTokens: number } } | null
  autorId: string | null; autorNombre: string | null; createdAt: string; updatedAt: string
}

export interface Adjunto {
  id: string; nombre: string; mime: string | null; size: number; textoLen: number; legible: boolean
  sesionId: string | null; creadoPorNombre: string; createdAt: string
}

export interface Suscripcion {
  id: string; tipo: string; nombre: string; activa: boolean; intervaloMin: number
  ultimaEjecucion: string | null; ultimoResultado: string | null; createdAt: string
}

export interface ResultadoBusqueda {
  tipo: 'MENSAJE' | 'ADJUNTO' | 'MEMORIA'; id: string; sesionId: string | null; sesionTitulo: string | null
  titulo: string; fragmento: string; rank: number; fecha: string
}

// Motor de fases
export interface FaseCriterio { texto: string; ok: boolean; por: string | null; en: string | null }
export interface FaseActividadVista { clave: string; titulo: string; tipo: 'AGENTE' | 'HUMANA'; area: string; creada: boolean; backlogItemId: string | null; taskCode: string | null; status: string | null; destino?: string | null; assigneeName: string | null; entregable?: { clave: string; titulo: string; ok: boolean; manual?: boolean } | null }
export interface RecursoFase { tipo: string; etiqueta: string; descripcion: string; estado: string; nivel: 'ok' | 'medio' | 'vacio' | 'aviso'; href: string | null; panel: string | null }
export interface RequeridoFase {
  clave: string; titulo: string; ayuda: string | null; formato: string; tipo: string; ok: boolean; escrito?: boolean; detalle: string; manual: boolean; artefacto: string | null
  evidencia: string | null; por: string | null; en: string | null
}
export interface FaseVista {
  clave: string; numero: number; bloque: Bloque; nombre: string; objetivo: string
  estado: 'HECHA' | 'ACTUAL' | 'PENDIENTE' | 'CERRADA'; entregables: string[]
  puerta: { aprobador: string; tipo: 'NORMAL' | 'RESULTADO'; criterios: FaseCriterio[]; cumplida: boolean; entregablesOk?: boolean }
  actividades: { total: number; hechas: number; items: FaseActividadVista[] }
  recursos: RecursoFase[]
  sesiones?: RolSesion[]
  requeridos?: RequeridoFase[]
}
export interface FasesRes {
  iniciado: boolean
  solucion: { id: string; nombre: string; tipo: string; leadId: string | null }
  lead: { id: string; companyName: string; status: string; outcome: string | null; lostReason: string | null } | null
  puedeAprobar: boolean; esSuperadmin?: boolean
  faseSugerida?: string
  plantilla?: { codigo: string; nombre: string; descripcion?: string; fases?: number; version?: number }
  estado?: 'EN_CURSO' | 'CERRADO_PERDIDO' | 'COMPLETADO'; faseActual?: string
  fases?: FaseVista[]; ventaConfirmada?: boolean
  historial?: { fase: string; accion: string; usuarioNombre: string | null; nota: string | null; createdAt: string }[]
}

export class ErrorApi extends Error {
  status: number
  data: Record<string, unknown>
  constructor(msg: string, status: number, data: Record<string, unknown>) { super(msg); this.status = status; this.data = data }
}

export async function api<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const esForm = typeof FormData !== 'undefined' && init.body instanceof FormData
  const res = await fetch(url, { ...init, headers: { ...(esForm || !init.body ? {} : { 'Content-Type': 'application/json' }), ...(init.headers ?? {}) } })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ErrorApi((data as { error?: string }).error || `Error ${res.status}`, res.status, data as Record<string, unknown>)
  return data as T
}

export const post = <T,>(url: string, body?: unknown) => api<T>(url, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
export const patch = <T,>(url: string, body: unknown) => api<T>(url, { method: 'PATCH', body: JSON.stringify(body) })
export const put = <T,>(url: string, body: unknown) => api<T>(url, { method: 'PUT', body: JSON.stringify(body) })
export const del = <T,>(url: string) => api<T>(url, { method: 'DELETE' })

export function hace(iso: string | null | undefined): string {
  if (!iso) return '—'
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'ahora'
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`
  if (s < 86400 * 30) return `hace ${Math.floor(s / 86400)} d`
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Bogota' })
}

export const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' })

export const pctCache = (u: UsoTokens) => (u.promptTokens > 0 ? Math.round((u.cachedTokens / u.promptTokens) * 100) : 0)

export const kb = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`)
