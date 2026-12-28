'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { api, post, put } from './api'

// Costos de la estimación: horas por parte y rol con las tarifas guardadas de la empresa. El costo y la ganancia se quedan aquí;
// al documento solo pasan las horas y el precio, porque de él se alimenta la propuesta del cliente.

/** `antes` es el nombre guardado mientras se edita: enlaza el rol con sus horas aunque se le cambie el nombre. */
interface Rol { nombre: string; tarifa: number; antes?: string }
interface Tarifas { roles: Rol[]; administrativos: number; imprevistos: number; comision: number; ganancia: number; iva: number }
interface Partida { parte: string; rol: string; horas: number; tarifa: number; desde: number }
interface Gasto { concepto: string; valor: number; desde: number }
/** Van del más básico al más completo: cada uno suma lo de los anteriores, y `desde` dice a partir de cuál entra una parte o un gasto. */
interface Plan { nombre: string; precio: number }
interface Datos { partidas: Partida[]; gastos: Gasto[]; planes: Plan[]; administrativos: number; imprevistos: number; comision: number; ganancia: number; iva: number }
interface Res { version: number; datos: Datos | null; por: string | null; en: string | null; tarifas: Tarifas; puedeTarifas: boolean }

const pesos = (n: number) => '$' + Math.round(n).toLocaleString('es-CO')
const nro = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 })
const campo = 'w-full rounded-lg px-2.5 py-1.5 text-[12px] text-gray-100 bg-white/5 border border-white/10 outline-none focus:border-indigo-400/60 focus:bg-white/10 transition-colors [color-scheme:dark]'
const vidrio = { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)', boxShadow: '0 1px 0 rgba(255,255,255,0.06) inset' }
const boton = 'inline-flex items-center gap-1.5 text-[12px] font-medium px-3 py-2 rounded-lg border border-white/10 text-gray-200 hover:bg-white/10 disabled:opacity-40'
const naranja = 'inline-flex items-center gap-1.5 text-[12px] font-semibold px-4 py-2 rounded-lg text-white hover:brightness-110 disabled:opacity-40'
const PORC = [['administrativos', 'Gastos administrativos'], ['imprevistos', 'Imprevistos'], ['comision', 'Comisión'], ['ganancia', 'Ganancia sobre el costo'], ['iva', 'IVA']] as const

/** La misma cuenta que hace el servidor al guardar (costos.rs). Con un plan, el ingreso es su precio y la utilidad es lo que queda. */
function calcular(d: Datos, plan?: number) {
  const entra = (x: { desde: number }) => plan === undefined || x.desde <= plan, partidas = d.partidas.filter(entra), delPlan = d.gastos.filter(entra)
  const horas = partidas.reduce((s, p) => s + p.horas, 0), mano = partidas.reduce((s, p) => s + Math.round(p.horas * p.tarifa), 0), gastos = delPlan.reduce((s, g) => s + Math.round(g.valor), 0)
  const administrativos = Math.round((mano + gastos) * d.administrativos / 100), imprevistos = Math.round((mano + gastos) * d.imprevistos / 100), base = mano + gastos + administrativos + imprevistos
  // La comisión es una parte del ingreso (sin IVA); sin planes, el precio sube lo necesario para cubrirla
  const precio = plan === undefined ? Math.round((base + Math.round(base * d.ganancia / 100)) / (1 - d.comision / 100)) : Math.round(d.planes[plan].precio), comision = Math.round(precio * d.comision / 100), costo = base + comision, ganancia = precio - costo, iva = Math.round(precio * d.iva / 100)
  return { horas, mano, gastos, administrativos, imprevistos, comision, costo, ganancia, precio, iva, total: precio + iva }
}
/** Gasto que siempre sale de primero, con o sin valor: lo que cuesta construir la solución con agentes de IA. */
const AGENTICO = 'Costos de desarrollo agéntico'
const conAgentico = (gs: Gasto[]): Gasto[] => { const es = (g: Gasto) => g.concepto.trim().toLowerCase() === AGENTICO.toLowerCase(); return [gs.find(es) ?? { concepto: AGENTICO, valor: 0, desde: 0 }, ...gs.filter(g => !es(g))] }
/** Lo guardado antes de que existieran los gastos administrativos y los planes no los trae. */
const completar = (x: Res): Res => ({ ...x, tarifas: { ...x.tarifas, administrativos: x.tarifas.administrativos ?? 0, comision: x.tarifas.comision ?? 0 }, datos: x.datos && { ...x.datos, administrativos: x.datos.administrativos ?? 0, comision: x.datos.comision ?? 0, planes: x.datos.planes ?? [], partidas: x.datos.partidas.map(p => ({ ...p, desde: p.desde ?? 0 })), gastos: conAgentico(x.datos.gastos.map(g => ({ ...g, desde: g.desde ?? 0 }))) } })
const enPlanes = (planes: Plan[], desde: number) => !desde ? 'Todos' : desde === planes.length - 1 ? `Solo ${planes[desde].nombre || `plan ${desde + 1}`}` : `Desde ${planes[desde].nombre || `plan ${desde + 1}`}`
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Sección «Horas y valor» del documento: sin tarifas, costo interno, gastos administrativos ni ganancia. Un gasto en 0 no está en el precio, así que no se nombra. */
export function seccionHtml(d: Datos): string {
  const c = calcular(d), fila = (x: string[], e = 'td') => `<tr>${x.map(y => `<${e}>${y}</${e}>`).join('')}</tr>`
  const porPlan = d.planes.length > 1 && [...d.partidas, ...d.gastos].some(x => x.desde > 0), con = (x: string[], desde: number) => porPlan ? [...x, esc(enPlanes(d.planes, desde))] : x
  const partes = d.partidas.filter(p => p.parte && p.horas > 0).map(p => fila(con([esc(p.parte), esc(p.rol || 'Por definir'), nro(p.horas)], p.desde))).join('')
  const horas = d.planes.length > 1 ? d.planes.map((p, i) => fila([`<strong>Total ${esc(p.nombre)}</strong>`, '', `<strong>${nro(calcular(d, i).horas)}</strong>`, ...(porPlan ? [''] : [])])).join('') : fila(['<strong>Total</strong>', '', `<strong>${nro(c.horas)}</strong>`])
  const filas = d.planes.length ? d.planes.map((p, i) => ({ t: p.nombre, ...calcular(d, i) })) : [{ t: 'Valor', ...c }]
  const valor = `<thead>${fila([d.planes.length ? 'Plan' : 'Concepto', d.iva ? 'Valor sin IVA' : 'Valor', ...(d.iva ? [`IVA (${nro(d.iva)} %)`, 'Total'] : [])], 'th')}</thead><tbody>${filas.map(x => fila([esc(x.t), pesos(x.precio), ...(d.iva ? [pesos(x.iva), `<strong>${pesos(x.total)}</strong>`] : [])])).join('')}</tbody>`
  const g = d.gastos.filter(x => x.concepto && x.valor > 0).map(x => x.concepto + (x.desde ? ` (${enPlanes(d.planes, x.desde)})` : ''))
  return `<h2>Horas y valor</h2><table><thead>${fila(['Parte', 'Rol', 'Horas', ...(porPlan ? ['Planes'] : [])], 'th')}</thead><tbody>${partes}${horas}</tbody></table>`
    + (g.length ? `<p>El valor incluye estos gastos: ${esc(g.join(', '))}.</p>` : '') + `<table>${valor}</table>`
}

function Numero({ valor, onCambio, etiqueta, max }: { valor: number; onCambio: (n: number) => void; etiqueta: string; max?: number }) {
  const [t, setT] = useState<string | null>(null)
  return <input aria-label={etiqueta} inputMode="decimal" className={`${campo} text-right`} value={t ?? (valor ? valor.toLocaleString('es-CO', { maximumFractionDigits: 2 }) : '')} placeholder="0"
    onFocus={e => { setT(valor ? String(valor).replace('.', ',') : ''); const el = e.target; setTimeout(() => el.select(), 0) }} onBlur={() => setT(null)}
    onChange={e => { const x = e.target.value.replace(/[^\d,.]/g, ''); setT(x); const n = Number((/,/.test(x) ? x.replace(/\./g, '') : /^\d{1,3}(\.\d{3})+$/.test(x) ? x.replace(/\./g, '') : x).replace(',', '.')); onCambio(Number.isFinite(n) ? Math.min(n, max ?? 1e12) : 0) }} />
}

export default function CostosEstimacion({ proyectoId, onPoner, onCerrar }: { proyectoId: string; onPoner: (html: string) => void; onCerrar: () => void }) {
  const url = `/api/proyectos/${proyectoId}/costos`
  const [r, setR] = useState<Res | null>(null)
  const [d, setD] = useState<Datos | null>(null)
  const [tab, setTab] = useState<'proyecto' | 'tarifas'>('proyecto')
  const [tar, setTar] = useState<Tarifas | null>(null) // tarifas en edición; se conservan al cambiar de pestaña
  const [supuestos, setSupuestos] = useState<string[]>([])
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState<null | 'ia' | 'planes' | 'guardar' | 'tarifas'>(null)
  const vacio = (t: Tarifas): Datos => ({ partidas: [], gastos: conAgentico([]), planes: [], administrativos: t.administrativos, imprevistos: t.imprevistos, comision: t.comision, ganancia: t.ganancia, iva: t.iva })
  const sucio = !!r && !!d && JSON.stringify(d) !== JSON.stringify(r.datos ?? vacio(r.tarifas))
  const editable = (t: Tarifas): Tarifas => t.roles.length ? { ...t, roles: t.roles.map(x => ({ nombre: x.nombre, tarifa: x.tarifa, antes: x.nombre })) } : { ...t, roles: [{ nombre: '', tarifa: 0 }] }
  const tarSucio = !!r && !!tar && JSON.stringify(tar) !== JSON.stringify(editable(r.tarifas))

  useEffect(() => {
    let vivo = true
    api<Res>(url).then(y => { if (!vivo) return; const x = completar(y); setR(x); setD(x.datos ?? vacio(x.tarifas)); if (x.puedeTarifas) { setTar(editable(x.tarifas)); if (!x.tarifas.roles.length) setTab('tarifas') } }).catch(e => { if (vivo) setError(e instanceof Error ? e.message : 'No se pudieron cargar los costos') })
    return () => { vivo = false }
  }, [url])
  const cerrar = () => { if (!(sucio || tarSucio) || window.confirm('Hay cambios sin guardar. ¿Cerrar y descartarlos?')) onCerrar() }
  const c = useMemo(() => (d ? calcular(d) : null), [d])
  const porPlan = useMemo(() => d?.planes.map((_, i) => calcular(d, i)) ?? [], [d])
  const planesListos = d?.planes.every(p => p.nombre.trim() && p.precio > 0) ?? true
  const roles = r?.tarifas.roles ?? []
  const viejas = d?.partidas.some(p => { const x = roles.find(y => y.nombre === p.rol); return !!x && x.tarifa !== p.tarifa })
  /** Partes del proyecto con el nombre y la tarifa de esa lista de roles; las que no están en la lista quedan igual. */
  const conRoles = (ps: Partida[], lista: Rol[]) => ps.map(p => { const x = p.rol ? lista.find(y => (y.antes ?? y.nombre) === p.rol) : undefined; return x ? { ...p, rol: x.nombre, tarifa: x.tarifa } : p })
  const usarNuevas = () => setD(q => q && ({ ...q, partidas: conRoles(q.partidas, roles) }))
  // Horas de este proyecto por rol, con las tarifas que se están escribiendo. Salen de las mismas partes de la primera pestaña.
  const sumar = (ps: Partida[]) => ({ horas: ps.reduce((s, p) => s + p.horas, 0), valor: ps.reduce((s, p) => s + Math.round(p.horas * p.tarifa), 0) })
  const deRol = (x: Rol) => sumar((d?.partidas ?? []).filter(p => p.rol && p.rol === (x.antes ?? x.nombre)).map(p => ({ ...p, tarifa: x.tarifa })))
  const totalRoles = sumar(conRoles(d?.partidas ?? [], tar?.roles ?? []))
  const otras = sumar((d?.partidas ?? []).filter(p => !p.rol || !tar?.roles.some(x => (x.antes ?? x.nombre) === p.rol)))
  const sinTarifa = d?.partidas.filter(p => p.horas > 0 && !p.tarifa).length ?? 0
  const partida = (i: number, x: Partial<Partida>) => setD(q => q && ({ ...q, partidas: q.partidas.map((p, j) => j === i ? { ...p, ...x } : p) }))
  const gasto = (i: number, x: Partial<Gasto>) => setD(q => q && ({ ...q, gastos: q.gastos.map((p, j) => j === i ? { ...p, ...x } : p) }))
  const correr = async (k: 'ia' | 'planes' | 'guardar' | 'tarifas', f: () => Promise<void>) => { setOcupado(k); setError(''); try { await f() } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar') } finally { setOcupado(null) } }

  const proponer = () => {
    if (d?.partidas.length && !window.confirm('La propuesta de la IA reemplaza las partes que ves aquí. Los gastos con valor se conservan. ¿Continuar?')) return
    void correr('ia', async () => {
      const x = await post<{ partidas: Partida[]; gastos: Gasto[]; supuestos: string[] }>(`${url}/proponer`, {})
      setD(q => { if (!q) return q; const g = q.gastos.filter(y => y.valor > 0); return { ...q, partidas: x.partidas.map(p => ({ ...p, desde: 0 })), gastos: conAgentico([...g, ...x.gastos.map(y => ({ ...y, desde: 0 })).filter(y => !g.some(z => z.concepto.toLowerCase() === y.concepto.toLowerCase()))]) } }); setSupuestos(x.supuestos)
    })
  }
  const plan = (i: number, x: Partial<Plan>) => setD(q => q && ({ ...q, planes: q.planes.map((p, j) => j === i ? { ...p, ...x } : p) }))
  const quitarPlan = (i: number) => setD(q => { if (!q) return q; const planes = q.planes.filter((_, j) => j !== i), mover = <T extends { desde: number }>(x: T): T => ({ ...x, desde: Math.max(0, Math.min(x.desde > i ? x.desde - 1 : x.desde, planes.length - 1)) }); return { ...q, planes, partidas: q.partidas.map(mover), gastos: q.gastos.map(mover) } })
  const traerPlanes = () => {
    if (!d || (d.planes.length && !window.confirm('Los planes de la propuesta reemplazan los que ves aquí. ¿Continuar?'))) return
    void correr('planes', async () => {
      const x = await post<{ planes: Plan[]; partes: number[]; gastos: number[] }>(`${url}/planes`, { partes: d.partidas.map(p => p.parte), gastos: d.gastos.map(g => g.concepto) })
      setD(q => q && ({ ...q, planes: x.planes, partidas: q.partidas.map((p, i) => ({ ...p, desde: x.partes[i] ?? 0 })), gastos: q.gastos.map((g, i) => ({ ...g, desde: x.gastos[i] ?? 0 })) }))
    })
  }
  const elegirPlan = (desde: number, onCambio: (n: number) => void, etiqueta: string) => <select aria-label={etiqueta} value={desde} onChange={e => onCambio(Number(e.target.value))} className={`${campo} [&>option]:bg-gray-900`}>{d!.planes.map((_, i) => <option key={i} value={i}>{enPlanes(d!.planes, i)}</option>)}</select>
  const guardar = () => correr('guardar', async () => { if (tarSucio && !window.confirm('Cambiaste las tarifas y no las has guardado. ¿Seguir y descartar esos cambios?')) return; const x = completar(await put<Res>(url, { datos: d, version: r?.version ?? 0 })); setR(x); const n = x.datos ?? d!; setD(n); onPoner(seccionHtml(n)); onCerrar() })
  const guardarTarifas = () => correr('tarifas', async () => {
    const t = await put<Tarifas>('/api/proyectos/tarifas-costo', tar)
    setR(q => q && ({ ...q, tarifas: t })); setD(q => q && ({ ...q, partidas: conRoles(q.partidas, tar?.roles ?? []) })); setTar(editable(t)); setTab('proyecto'); if (!r?.datos && !d?.partidas.length) setD(q => q && ({ ...q, administrativos: t.administrativos, imprevistos: t.imprevistos, comision: t.comision, ganancia: t.ganancia, iva: t.iva }))
  })
  const quitar = (f: () => void, t: string) => <button type="button" onClick={f} aria-label={t} title={t} className="p-1.5 rounded-md text-[#7f8a9c] hover:text-red-300 hover:bg-white/10"><Trash2 size={13} /></button>

  return createPortal(
    <div className="fixed inset-0 flex items-center justify-center p-4" style={{ zIndex: 90, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(20px) saturate(160%)', WebkitBackdropFilter: 'blur(20px) saturate(160%)' }}>
      <div role="dialog" aria-modal="true" aria-label="Costos de la estimación" className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden" style={{ background: 'linear-gradient(145deg, rgba(30,27,60,0.62), rgba(14,10,28,0.55))', backdropFilter: 'blur(48px) saturate(200%)', WebkitBackdropFilter: 'blur(48px) saturate(200%)', border: '1px solid rgba(255,255,255,0.12)', boxShadow: '0 0 0 1px rgba(255,255,255,0.06) inset, 0 40px 80px rgba(0,0,0,0.65), 0 0 60px rgba(99,102,241,0.12)', animation: 'liquidModalIn 0.25s cubic-bezier(0.34,1.56,0.64,1) both' }}>
        <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2) 50%, transparent)' }} />
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 flex-shrink-0" style={{ background: 'linear-gradient(135deg,rgba(249,115,22,0.12),rgba(234,88,12,0.06),rgba(255,255,255,0.03))', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <h2 className="text-[15px] font-semibold text-white">Costos</h2>
          {r?.puedeTarifas && (
            <div className="order-4 sm:order-2 inline-flex flex-wrap p-0.5 rounded-xl" style={vidrio} role="tablist" aria-label="Costos">
              {([['proyecto', 'Modelo de estimación y financiero'], ['tarifas', 'Tarifas y gastos administrativos']] as const).map(([k, t]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setError('') }} className="px-3 py-1.5 text-[12px] rounded-[10px] transition-colors" style={tab === k ? { background: 'rgba(255,255,255,0.14)', color: '#fff', boxShadow: '0 1px 0 rgba(255,255,255,0.14) inset' } : { color: '#a5afc0' }}>{t}</button>))}
            </div>)}
          <span className="order-2 sm:order-3 flex-1" />
          <button onClick={cerrar} aria-label="Cerrar" className="order-3 sm:order-4 p-1 rounded-lg text-[#9ca3af] hover:text-gray-100 hover:bg-white/10"><X size={16} /></button>
        </div>
        <div className="overflow-y-auto p-5 pr-4 mt-1 mb-2 mr-1">
        {error && <p role="alert" className="text-[12px] text-red-300 mb-3">{error}</p>}
        {!r && !error && <Loader2 size={18} className="animate-spin text-gray-400" />}

        {tab === 'tarifas' && tar && (
          <div className="space-y-4">
            <p className="text-[12px] text-[#a5afc0]">Se guardan una sola vez para toda la empresa y se aplican a este proyecto y a los nuevos.</p>
            <section className="rounded-xl p-4 space-y-2" style={vidrio}>
            <h3 className="text-[12px] font-semibold text-gray-200">Tarifas por hora</h3>
            <p className="text-[12px] text-[#a5afc0]">Lo que le cuesta a la empresa una hora de cada rol, en pesos. Las horas son las de este proyecto: se suman solas desde «Horas por parte».</p>
            <div className="overflow-x-auto"><div className="space-y-2" style={{ minWidth: 560 }}>
            <div className="flex items-center gap-2 text-[11px] text-[#a5afc0]"><span className="flex-1">Rol</span><span className="w-32 text-right">Valor por hora</span><span className="w-20 text-right">Horas</span><span className="w-28 text-right">Total</span><span className="w-[25px]" /></div>
            {tar.roles.map((x, i) => (
              <div key={i} className="flex items-center gap-2">
                <input aria-label={`Rol ${i + 1}`} value={x.nombre} maxLength={60} placeholder="Rol, por ejemplo Desarrollador" onChange={e => setTar({ ...tar, roles: tar.roles.map((y, j) => j === i ? { ...y, nombre: e.target.value } : y) })} className={campo} />
                <div className="w-32 flex-shrink-0"><Numero etiqueta={`Tarifa por hora del rol ${i + 1}`} valor={x.tarifa} onCambio={n => setTar(q => q && ({ ...q, roles: q.roles.map((y, j) => j === i ? { ...y, tarifa: n } : y) }))} /></div>
                <span className="w-20 flex-shrink-0 text-right text-[12px] text-gray-300 tabular-nums">{nro(deRol(x).horas)}</span>
                <span className="w-28 flex-shrink-0 text-right text-[12px] text-gray-100 tabular-nums">{pesos(deRol(x).valor)}</span>
                {quitar(() => setTar({ ...tar, roles: tar.roles.filter((_, j) => j !== i) }), 'Quitar el rol')}
              </div>))}
            {otras.horas > 0 && <div className="flex items-center gap-2 text-[12px] text-amber-200 tabular-nums"><span className="flex-1">Partes sin un rol de esta lista</span><span className="w-20 text-right">{nro(otras.horas)}</span><span className="w-28 text-right">{pesos(otras.valor)}</span><span className="w-[25px]" /></div>}
            <div className="flex items-center gap-2 pt-2 text-[12px] font-semibold text-white tabular-nums" style={{ borderTop: '1px solid rgba(255,255,255,0.12)' }}><span className="flex-1">Total de este proyecto</span><span className="w-20 text-right">{nro(totalRoles.horas)}</span><span className="w-28 text-right">{pesos(totalRoles.valor)}</span><span className="w-[25px]" /></div>
            </div></div>
            {c && totalRoles.valor !== c.mano && <p className="text-[12px] text-amber-200">{tarSucio ? 'Al guardar las tarifas, «Horas por parte» queda con este mismo total.' : <>«Horas por parte» todavía usa tarifas anteriores ({pesos(c.mano)}). <button onClick={usarNuevas} className="underline">Usar estas tarifas</button></>}</p>}
            <button onClick={() => setTar({ ...tar, roles: [...tar.roles, { nombre: '', tarifa: 0 }] })} className={boton}><Plus size={13} /> Agregar rol</button>
            </section>
            <section className="rounded-xl p-4 space-y-2" style={vidrio}>
              <h3 className="text-[12px] font-semibold text-gray-200">Gastos administrativos y otros porcentajes</h3>
              <p className="text-[12px] text-[#a5afc0]">Los gastos administrativos son los de la empresa que no son de un solo proyecto: arriendo, contabilidad, internet, licencias. Escribe qué porcentaje se suma al costo de cada proyecto para cubrirlos. La comisión es el porcentaje del ingreso, sin IVA, que se paga a quien vende.</p>
              <div className="grid sm:grid-cols-2 gap-3">{PORC.map(([k, t]) => <label key={k} className="text-[12px] text-gray-300 space-y-1"><span className="block">{t} (%)</span><Numero etiqueta={t} valor={tar[k]} max={k === 'comision' ? 90 : 500} onCambio={n => setTar(q => q && ({ ...q, [k]: n }))} /></label>)}</div>
            </section>
            <div className="flex gap-2 pt-1">
              <button onClick={() => { if (r) setTar(editable(r.tarifas)); setTab('proyecto'); setError('') }} className={boton}>Cancelar</button><span className="flex-1" />
              <button onClick={() => void guardarTarifas()} disabled={!!ocupado} className={naranja} style={{ background: '#f26b1d' }}>{ocupado === 'tarifas' && <Loader2 size={13} className="animate-spin" />}Guardar tarifas</button>
            </div>
          </div>)}

        {tab === 'proyecto' && r && d && c && (
          <div className="space-y-4">
            {!roles.length && <p className="text-[12px] text-amber-200">Todavía no hay tarifas guardadas. Un administrador debe escribirlas en «Tarifas y gastos administrativos».</p>}
            <section className="rounded-xl p-4" style={vidrio}>
              <div className="flex flex-wrap items-center gap-2"><h3 className="flex-1 text-[12px] font-semibold text-gray-200">Ingresos por plan</h3>
                <button onClick={traerPlanes} disabled={!!ocupado} className={boton}>{ocupado === 'planes' ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} {ocupado === 'planes' ? 'Leyendo la propuesta…' : 'Traer de la propuesta'}</button></div>
              <p className="text-[12px] text-[#a5afc0] mt-0.5 mb-2">Lo que paga el cliente por cada plan, sin IVA, del más básico al más completo. Cada plan incluye lo de los anteriores.</p>
              {d.planes.map((p, i) => (
                <div key={i} className="flex items-center gap-2 mb-1">
                  <input aria-label={`Plan ${i + 1}`} value={p.nombre} maxLength={60} placeholder="Plan, por ejemplo Esencial" onChange={e => plan(i, { nombre: e.target.value })} className={campo} />
                  <div className="w-32 sm:w-40 flex-shrink-0"><Numero etiqueta={`Precio del plan ${i + 1}`} valor={p.precio} onCambio={n => plan(i, { precio: n })} /></div>
                  {quitar(() => quitarPlan(i), 'Quitar el plan')}
                </div>))}
              {d.planes.length < 5 && <button onClick={() => setD({ ...d, planes: [...d.planes, { nombre: '', precio: 0 }] })} className={`${boton} mt-1`}><Plus size={13} /> Agregar plan</button>}
              {!planesListos && <p className="text-[12px] text-amber-200 mt-2">Cada plan lleva nombre y precio.</p>}
            </section>
            <section className="rounded-xl p-4" style={vidrio}>
              <div className="flex items-center gap-2 mb-2"><h3 className="flex-1 text-[12px] font-semibold text-gray-200">Horas por parte</h3>
                <button onClick={proponer} disabled={!!ocupado || !roles.length} className={boton}>{ocupado === 'ia' ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} {ocupado === 'ia' ? 'Estimando, puede tardar un par de minutos…' : 'Proponer horas con IA'}</button></div>
              <div className="overflow-x-auto"><table className="w-full text-[12px] text-gray-200" style={{ minWidth: d.planes.length > 1 ? 800 : 640 }}>
                <thead><tr className="text-left text-[11px] text-[#94a3b8]"><th className="font-normal pb-1">Parte</th><th className="font-normal pb-1 w-56">Rol</th>{d.planes.length > 1 && <th className="font-normal pb-1 w-36">Planes</th>}<th className="font-normal pb-1 w-24 text-right">Horas</th><th className="font-normal pb-1 w-32 text-right">Costo</th><th className="w-8" /></tr></thead>
                <tbody>{d.partidas.map((p, i) => (
                  <tr key={i}>
                    <td className="py-0.5 pr-2"><input aria-label={`Parte ${i + 1}`} value={p.parte} maxLength={160} onChange={e => partida(i, { parte: e.target.value })} className={campo} /></td>
                    <td className="py-0.5 pr-2"><select aria-label={`Rol de la parte ${i + 1}`} value={p.rol} onChange={e => partida(i, { rol: e.target.value, tarifa: roles.find(x => x.nombre === e.target.value)?.tarifa ?? 0 })} className={`${campo} [&>option]:bg-gray-900`}>
                      <option value="">Elegir rol</option>{p.rol && !roles.some(x => x.nombre === p.rol) && <option value={p.rol}>{p.rol}</option>}{roles.map(x => <option key={x.nombre} value={x.nombre}>{x.nombre}</option>)}</select></td>
                    {d.planes.length > 1 && <td className="py-0.5 pr-2">{elegirPlan(p.desde, n => partida(i, { desde: n }), `Planes de la parte ${i + 1}`)}</td>}
                    <td className="py-0.5 pr-2"><Numero etiqueta={`Horas de la parte ${i + 1}`} valor={p.horas} max={100000} onCambio={n => partida(i, { horas: n })} /></td>
                    <td className="py-0.5 text-right tabular-nums">{pesos(p.horas * p.tarifa)}</td>
                    <td>{quitar(() => setD({ ...d, partidas: d.partidas.filter((_, j) => j !== i) }), 'Quitar la parte')}</td>
                  </tr>))}</tbody>
                {d.partidas.length > 0 && <tfoot><tr className="font-semibold text-white tabular-nums"><td className="pt-2" colSpan={d.planes.length > 1 ? 3 : 2}>Total</td><td className="pt-2 pr-4 text-right">{nro(c.horas)}</td><td className="pt-2 text-right">{pesos(c.mano)}</td><td /></tr></tfoot>}
              </table></div>
              <button onClick={() => setD({ ...d, partidas: [...d.partidas, { parte: '', rol: '', horas: 0, tarifa: 0, desde: 0 }] })} className={`${boton} mt-2`}><Plus size={13} /> Agregar parte</button>
              {viejas && <p className="text-[12px] text-amber-200 mt-2">Las tarifas cambiaron desde que se guardaron estos costos. <button onClick={usarNuevas} className="underline">Usar las nuevas</button></p>}
              {sinTarifa > 0 && <p className="text-[12px] text-amber-200 mt-2">{sinTarifa === 1 ? 'Una parte no tiene' : `${sinTarifa} partes no tienen`} rol con tarifa: no suman al costo.</p>}
              {supuestos.length > 0 && <div className="text-[12px] text-gray-300 mt-3"><p className="text-[#94a3b8] mb-1">Lo que la IA dio por hecho. Revísalo con quien conozca el trabajo:</p><ul className="list-disc pl-4 space-y-0.5">{supuestos.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
            </section>
            <section className="rounded-xl p-4" style={vidrio}>
              <h3 className="text-[12px] font-semibold text-gray-200">Gastos del proyecto</h3>
              <p className="text-[12px] text-[#a5afc0] mt-0.5 mb-2">Lo que paga la empresa solo para este proyecto. Los que quedan en 0 no se nombran en el documento.</p>
              {d.gastos.map((g, i) => (
                <div key={i} className="flex items-center gap-2 mb-1">
                  <input aria-label={`Gasto ${i + 1}`} value={g.concepto} maxLength={160} placeholder="Servidor, licencias, consumo de IA…" onChange={e => gasto(i, { concepto: e.target.value })} className={campo} />
                  {d.planes.length > 1 && <div className="w-28 sm:w-36 flex-shrink-0">{elegirPlan(g.desde, n => gasto(i, { desde: n }), `Planes del gasto ${i + 1}`)}</div>}
                  <div className="w-24 sm:w-40 flex-shrink-0"><Numero etiqueta={`Valor del gasto ${i + 1}`} valor={g.valor} onCambio={n => gasto(i, { valor: n })} /></div>
                  {quitar(() => setD({ ...d, gastos: d.gastos.filter((_, j) => j !== i) }), 'Quitar el gasto')}
                </div>))}
              <button onClick={() => setD({ ...d, gastos: [...d.gastos, { concepto: '', valor: 0, desde: 0 }] })} className={`${boton} mt-1`}><Plus size={13} /> Agregar gasto</button>
            </section>
            <section className={`grid gap-6 rounded-xl p-4 ${d.planes.length ? '' : 'sm:grid-cols-2'}`} style={vidrio}>
              <div className={d.planes.length ? 'grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2' : 'space-y-2'}>{PORC.filter(([k]) => k !== 'ganancia' || !d.planes.length).map(([k, t]) => <label key={k} className={`text-[12px] text-gray-300 ${d.planes.length ? 'flex flex-col justify-end gap-1' : 'flex items-center gap-2'}`}><span className={d.planes.length ? '' : 'flex-1'}>{t} (%)</span><span className={d.planes.length ? '' : 'w-24'}><Numero etiqueta={t} valor={d[k]} max={k === 'comision' ? 90 : 500} onCambio={n => setD(q => q && ({ ...q, [k]: n }))} /></span></label>)}
                {!d.administrativos && r.tarifas.administrativos > 0 && <p className="text-[12px] text-amber-200 col-span-full">Este proyecto no suma gastos administrativos. <button onClick={() => setD({ ...d, administrativos: r.tarifas.administrativos })} className="underline">Usar el {nro(r.tarifas.administrativos)} % de la empresa</button></p>}</div>
              {d.planes.length > 0 ? (
                <div className="overflow-x-auto"><table className="w-full text-[12px] text-gray-300 tabular-nums" style={{ minWidth: 200 + d.planes.length * 110 }}>
                  <thead><tr className="text-[11px] text-[#a5afc0]"><th className="font-normal text-left pb-1.5">Resultado por plan</th>{d.planes.map((p, i) => <th key={i} className="font-normal text-right pb-1.5 pl-3">{p.nombre || `Plan ${i + 1}`}</th>)}</tr></thead>
                  <tbody>{([['Ingreso (sin IVA)', 'precio', 1], ['Trabajo', 'mano'], ['Gastos del proyecto', 'gastos'], ['Gastos administrativos', 'administrativos'], ['Imprevistos', 'imprevistos'], ['Comisión sobre el ingreso', 'comision'], ['Costo total', 'costo', 1]] as const).map(([t, k, f]) => <tr key={k} className={f ? 'font-semibold text-white' : ''}><td className="py-0.5">{t}</td>{porPlan.map((x, i) => <td key={i} className="py-0.5 pl-3 text-right">{pesos(x[k])}{k === 'mano' && <span className="text-[#a5afc0]"> · {nro(x.horas)} h</span>}</td>)}</tr>)}
                    {([['Utilidad', x => (x.ganancia < 0 ? '-' : '') + pesos(Math.abs(x.ganancia))], ['Margen sobre el ingreso', x => x.precio ? `${nro(x.ganancia / x.precio * 100)} %` : '—']] as [string, (x: ReturnType<typeof calcular>) => string][]).map(([t, v], j) => <tr key={t} className="font-semibold" style={j ? undefined : { borderTop: '1px solid rgba(255,255,255,0.12)' }}><td className="py-1 text-white">{t}</td>{porPlan.map((x, i) => <td key={i} className={`py-1 pl-3 text-right ${x.ganancia < 0 ? 'text-red-300' : 'text-emerald-300'}`}>{v(x)}</td>)}</tr>)}</tbody>
                </table>
                  {porPlan.some((x, i) => d.planes[i].precio > 0 && x.ganancia < 0) && <p className="text-[12px] text-red-300 mt-2">Hay un plan que se vende por menos de lo que cuesta.</p>}</div>
              ) : <dl className="text-[12px] text-gray-300 space-y-1 tabular-nums">
                {([[`Trabajo (${nro(c.horas)} h)`, c.mano], ['Gastos del proyecto', c.gastos], ['Gastos administrativos', c.administrativos], ['Imprevistos', c.imprevistos], ['Comisión', c.comision], ['Costo para la empresa', c.costo, 1], ['Ganancia', c.ganancia], ['Precio al cliente', c.precio, 1], ['IVA', c.iva], ['Total con IVA', c.total, 1]] as [string, number, number?][]).map(([t, v, f]) => <div key={t} className={`flex gap-2 ${f ? 'font-semibold text-white' : ''}`}><dt className="flex-1">{t}</dt><dd>{pesos(v)}</dd></div>)}
              </dl>}
            </section>
            <p className="text-[12px] text-[#94a3b8]">Al documento pasan las horas y el precio{d.planes.length > 0 ? ' de cada plan' : ''}. Las tarifas, el costo, los gastos administrativos, la comisión y la {d.planes.length > 0 ? 'utilidad' : 'ganancia'} se quedan en esta ventana.{r.version > 0 && r.por ? ` Última versión guardada: ${r.version}, por ${r.por}.` : ''}</p>
            <div className="flex gap-2">
              <button onClick={cerrar} className={boton}>Cancelar</button><span className="flex-1" />
              <button onClick={() => void guardar()} disabled={!!ocupado || !c.horas || sinTarifa > 0 || !planesListos} className={naranja} style={{ background: '#f26b1d' }}>{ocupado === 'guardar' && <Loader2 size={13} className="animate-spin" />}Guardar y poner en el documento</button>
            </div>
          </div>)}
        </div>
      </div>
    </div>, document.body)
}
