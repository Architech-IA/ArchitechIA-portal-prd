'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { api, post, put } from './api'

// Costos de la estimación: horas por parte y rol con las tarifas guardadas de la empresa. El costo y la ganancia se quedan aquí;
// al documento solo pasan las horas y el precio, porque de él se alimenta la propuesta del cliente.

interface Rol { nombre: string; tarifa: number }
interface Tarifas { roles: Rol[]; imprevistos: number; ganancia: number; iva: number }
interface Partida { parte: string; rol: string; horas: number; tarifa: number }
interface Gasto { concepto: string; valor: number }
interface Datos { partidas: Partida[]; gastos: Gasto[]; imprevistos: number; ganancia: number; iva: number }
interface Res { version: number; datos: Datos | null; por: string | null; en: string | null; tarifas: Tarifas; puedeTarifas: boolean }

const pesos = (n: number) => '$' + Math.round(n).toLocaleString('es-CO')
const nro = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 })
const campo = 'w-full rounded-md px-2 py-1.5 text-[12px] text-gray-100 bg-black/30 border border-white/10 outline-none focus:border-indigo-400/60 [color-scheme:dark]'
const boton = 'inline-flex items-center gap-1.5 text-[12px] font-medium px-3 py-2 rounded-lg border border-white/10 text-gray-200 hover:bg-white/10 disabled:opacity-40'
const naranja = 'inline-flex items-center gap-1.5 text-[12px] font-semibold px-4 py-2 rounded-lg text-white hover:brightness-110 disabled:opacity-40'
const PORC = [['imprevistos', 'Imprevistos'], ['ganancia', 'Ganancia sobre el costo'], ['iva', 'IVA']] as const

/** La misma cuenta que hace el servidor al guardar (costos.rs). */
function calcular(d: Datos) {
  const horas = d.partidas.reduce((s, p) => s + p.horas, 0), mano = d.partidas.reduce((s, p) => s + Math.round(p.horas * p.tarifa), 0), gastos = d.gastos.reduce((s, g) => s + Math.round(g.valor), 0)
  const imprevistos = Math.round((mano + gastos) * d.imprevistos / 100), costo = mano + gastos + imprevistos, ganancia = Math.round(costo * d.ganancia / 100), precio = costo + ganancia, iva = Math.round(precio * d.iva / 100)
  return { horas, mano, gastos, imprevistos, costo, ganancia, precio, iva, total: precio + iva }
}
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Sección «Horas y valor» del documento: sin tarifas, costo interno ni ganancia. */
export function seccionHtml(d: Datos): string {
  const c = calcular(d), fila = (x: string[], e = 'td') => `<tr>${x.map(y => `<${e}>${y}</${e}>`).join('')}</tr>`
  const partes = d.partidas.filter(p => p.parte && p.horas > 0).map(p => fila([esc(p.parte), esc(p.rol || 'Por definir'), nro(p.horas)])).join('')
  const valor = [['Valor', pesos(c.precio)], ...(c.iva ? [[`IVA (${nro(d.iva)} %)`, pesos(c.iva)], ['<strong>Total</strong>', `<strong>${pesos(c.total)}</strong>`]] : [])]
  const g = d.gastos.map(x => x.concepto).filter(Boolean)
  return `<h2>Horas y valor</h2><table><thead>${fila(['Parte', 'Rol', 'Horas'], 'th')}</thead><tbody>${partes}${fila(['<strong>Total</strong>', '', `<strong>${nro(c.horas)}</strong>`])}</tbody></table>`
    + (g.length ? `<p>El valor incluye estos gastos: ${esc(g.join(', '))}.</p>` : '') + `<table><tbody>${valor.map(x => fila(x)).join('')}</tbody></table>`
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
  const [tar, setTar] = useState<Tarifas | null>(null) // tarifas en edición
  const [supuestos, setSupuestos] = useState<string[]>([])
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState<null | 'ia' | 'guardar' | 'tarifas'>(null)
  const vacio = (t: Tarifas): Datos => ({ partidas: [], gastos: [], imprevistos: t.imprevistos, ganancia: t.ganancia, iva: t.iva })
  const sucio = !!r && !!d && JSON.stringify(d) !== JSON.stringify(r.datos ?? vacio(r.tarifas))

  useEffect(() => {
    let vivo = true
    api<Res>(url).then(x => { if (!vivo) return; setR(x); setD(x.datos ?? vacio(x.tarifas)); if (!x.tarifas.roles.length && x.puedeTarifas) setTar({ ...x.tarifas, roles: [{ nombre: '', tarifa: 0 }] }) }).catch(e => { if (vivo) setError(e instanceof Error ? e.message : 'No se pudieron cargar los costos') })
    return () => { vivo = false }
  }, [url])
  const cerrar = () => { if (!sucio || window.confirm('Hay cambios sin guardar en los costos. ¿Cerrar y descartarlos?')) onCerrar() }
  const c = useMemo(() => (d ? calcular(d) : null), [d])
  const roles = r?.tarifas.roles ?? []
  const viejas = d?.partidas.some(p => { const x = roles.find(y => y.nombre === p.rol); return !!x && x.tarifa !== p.tarifa })
  const sinTarifa = d?.partidas.filter(p => p.horas > 0 && !p.tarifa).length ?? 0
  const partida = (i: number, x: Partial<Partida>) => setD(q => q && ({ ...q, partidas: q.partidas.map((p, j) => j === i ? { ...p, ...x } : p) }))
  const gasto = (i: number, x: Partial<Gasto>) => setD(q => q && ({ ...q, gastos: q.gastos.map((p, j) => j === i ? { ...p, ...x } : p) }))
  const correr = async (k: 'ia' | 'guardar' | 'tarifas', f: () => Promise<void>) => { setOcupado(k); setError(''); try { await f() } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar') } finally { setOcupado(null) } }

  const proponer = () => {
    if (d?.partidas.length && !window.confirm('La propuesta de la IA reemplaza las partes que ves aquí. Los gastos con valor se conservan. ¿Continuar?')) return
    void correr('ia', async () => {
      const x = await post<{ partidas: Partida[]; gastos: Gasto[]; supuestos: string[] }>(`${url}/proponer`, {})
      setD(q => { if (!q) return q; const g = q.gastos.filter(y => y.valor > 0); return { ...q, partidas: x.partidas, gastos: [...g, ...x.gastos.filter(y => !g.some(z => z.concepto.toLowerCase() === y.concepto.toLowerCase()))] } }); setSupuestos(x.supuestos)
    })
  }
  const guardar = () => correr('guardar', async () => { const x = await put<Res>(url, { datos: d, version: r?.version ?? 0 }); setR(x); const n = x.datos ?? d!; setD(n); onPoner(seccionHtml(n)); onCerrar() })
  const guardarTarifas = () => correr('tarifas', async () => {
    const t = await put<Tarifas>('/api/proyectos/tarifas-costo', tar)
    setR(q => q && ({ ...q, tarifas: t })); setTar(null); if (!r?.datos && !d?.partidas.length) setD(q => q && ({ ...q, imprevistos: t.imprevistos, ganancia: t.ganancia, iva: t.iva }))
  })
  const quitar = (f: () => void, t: string) => <button type="button" onClick={f} aria-label={t} title={t} className="p-1.5 rounded-md text-[#7f8a9c] hover:text-red-300 hover:bg-white/10"><Trash2 size={13} /></button>

  return createPortal(
    <div className="fixed inset-0 flex items-center justify-center p-4" style={{ zIndex: 90, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(20px)' }}>
      <div role="dialog" aria-modal="true" aria-label="Costos de la estimación" className="w-full max-w-4xl max-h-[92vh] overflow-y-auto p-5" style={{ background: 'rgba(15,23,42,0.92)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 24, boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
        <div className="flex items-center gap-2 mb-3">
          <h2 className="flex-1 text-[15px] font-semibold text-white">{tar ? 'Tarifas de la empresa' : 'Costos de la estimación'}</h2>
          {!tar && r?.puedeTarifas && <button onClick={() => setTar(r.tarifas.roles.length ? r.tarifas : { ...r.tarifas, roles: [{ nombre: '', tarifa: 0 }] })} className={boton}>Tarifas</button>}
          <button onClick={cerrar} aria-label="Cerrar" className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"><X size={16} /></button>
        </div>
        {error && <p role="alert" className="text-[12px] text-red-300 mb-3">{error}</p>}
        {!r && !error && <Loader2 size={18} className="animate-spin text-gray-400" />}

        {tar && (
          <div className="space-y-3">
            <p className="text-[12px] text-[#94a3b8]">Se usan en todos los proyectos nuevos. Escribe lo que le cuesta a la empresa una hora de cada rol, en pesos.</p>
            {tar.roles.map((x, i) => (
              <div key={i} className="flex items-center gap-2">
                <input aria-label={`Rol ${i + 1}`} value={x.nombre} maxLength={60} placeholder="Rol, por ejemplo Desarrollador" onChange={e => setTar({ ...tar, roles: tar.roles.map((y, j) => j === i ? { ...y, nombre: e.target.value } : y) })} className={campo} />
                <div className="w-40 flex-shrink-0"><Numero etiqueta={`Tarifa por hora del rol ${i + 1}`} valor={x.tarifa} onCambio={n => setTar(q => q && ({ ...q, roles: q.roles.map((y, j) => j === i ? { ...y, tarifa: n } : y) }))} /></div>
                {quitar(() => setTar({ ...tar, roles: tar.roles.filter((_, j) => j !== i) }), 'Quitar el rol')}
              </div>))}
            <button onClick={() => setTar({ ...tar, roles: [...tar.roles, { nombre: '', tarifa: 0 }] })} className={boton}><Plus size={13} /> Agregar rol</button>
            <div className="grid sm:grid-cols-3 gap-3">{PORC.map(([k, t]) => <label key={k} className="text-[11px] text-[#94a3b8]">{t} (%)<Numero etiqueta={t} valor={tar[k]} max={500} onCambio={n => setTar(q => q && ({ ...q, [k]: n }))} /></label>)}</div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => { setTar(null); setError('') }} className={boton}>Cancelar</button><span className="flex-1" />
              <button onClick={() => void guardarTarifas()} disabled={!!ocupado} className={naranja} style={{ background: '#f26b1d' }}>{ocupado === 'tarifas' && <Loader2 size={13} className="animate-spin" />}Guardar tarifas</button>
            </div>
          </div>)}

        {!tar && r && d && c && (
          <div className="space-y-4">
            {!roles.length && <p className="text-[12px] text-amber-200">Todavía no hay tarifas guardadas. Un administrador debe escribirlas en «Tarifas».</p>}
            <section>
              <div className="flex items-center gap-2 mb-2"><h3 className="flex-1 text-[12px] font-semibold text-gray-200">Horas por parte</h3>
                <button onClick={proponer} disabled={!!ocupado || !roles.length} className={boton}>{ocupado === 'ia' ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} {ocupado === 'ia' ? 'Estimando, puede tardar un par de minutos…' : 'Proponer horas con IA'}</button></div>
              <div className="overflow-x-auto"><table className="w-full text-[12px] text-gray-200" style={{ minWidth: 640 }}>
                <thead><tr className="text-left text-[11px] text-[#94a3b8]"><th className="font-normal pb-1">Parte</th><th className="font-normal pb-1 w-44">Rol</th><th className="font-normal pb-1 w-24 text-right">Horas</th><th className="font-normal pb-1 w-32 text-right">Costo</th><th className="w-8" /></tr></thead>
                <tbody>{d.partidas.map((p, i) => (
                  <tr key={i}>
                    <td className="py-0.5 pr-2"><input aria-label={`Parte ${i + 1}`} value={p.parte} maxLength={160} onChange={e => partida(i, { parte: e.target.value })} className={campo} /></td>
                    <td className="py-0.5 pr-2"><select aria-label={`Rol de la parte ${i + 1}`} value={p.rol} onChange={e => partida(i, { rol: e.target.value, tarifa: roles.find(x => x.nombre === e.target.value)?.tarifa ?? 0 })} className={campo} style={{ background: '#111827' }}>
                      <option value="">Elegir rol</option>{p.rol && !roles.some(x => x.nombre === p.rol) && <option value={p.rol}>{p.rol}</option>}{roles.map(x => <option key={x.nombre} value={x.nombre}>{x.nombre}</option>)}</select></td>
                    <td className="py-0.5 pr-2"><Numero etiqueta={`Horas de la parte ${i + 1}`} valor={p.horas} max={100000} onCambio={n => partida(i, { horas: n })} /></td>
                    <td className="py-0.5 text-right tabular-nums">{pesos(p.horas * p.tarifa)}</td>
                    <td>{quitar(() => setD({ ...d, partidas: d.partidas.filter((_, j) => j !== i) }), 'Quitar la parte')}</td>
                  </tr>))}</tbody>
              </table></div>
              <button onClick={() => setD({ ...d, partidas: [...d.partidas, { parte: '', rol: '', horas: 0, tarifa: 0 }] })} className={`${boton} mt-2`}><Plus size={13} /> Agregar parte</button>
              {viejas && <p className="text-[12px] text-amber-200 mt-2">Las tarifas cambiaron desde que se guardaron estos costos. <button onClick={() => setD({ ...d, partidas: d.partidas.map(p => ({ ...p, tarifa: roles.find(x => x.nombre === p.rol)?.tarifa ?? p.tarifa })) })} className="underline">Usar las nuevas</button></p>}
              {sinTarifa > 0 && <p className="text-[12px] text-amber-200 mt-2">{sinTarifa === 1 ? 'Una parte no tiene' : `${sinTarifa} partes no tienen`} rol con tarifa: no suman al costo.</p>}
              {supuestos.length > 0 && <div className="text-[12px] text-gray-300 mt-3"><p className="text-[#94a3b8] mb-1">Lo que la IA dio por hecho. Revísalo con quien conozca el trabajo:</p><ul className="list-disc pl-4 space-y-0.5">{supuestos.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
            </section>
            <section>
              <h3 className="text-[12px] font-semibold text-gray-200 mb-2">Gastos fijos</h3>
              {d.gastos.map((g, i) => (
                <div key={i} className="flex items-center gap-2 mb-1">
                  <input aria-label={`Gasto ${i + 1}`} value={g.concepto} maxLength={160} placeholder="Servidor, licencias, consumo de IA…" onChange={e => gasto(i, { concepto: e.target.value })} className={campo} />
                  <div className="w-40 flex-shrink-0"><Numero etiqueta={`Valor del gasto ${i + 1}`} valor={g.valor} onCambio={n => gasto(i, { valor: n })} /></div>
                  {quitar(() => setD({ ...d, gastos: d.gastos.filter((_, j) => j !== i) }), 'Quitar el gasto')}
                </div>))}
              <button onClick={() => setD({ ...d, gastos: [...d.gastos, { concepto: '', valor: 0 }] })} className={`${boton} mt-1`}><Plus size={13} /> Agregar gasto</button>
            </section>
            <section className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">{PORC.map(([k, t]) => <label key={k} className="flex items-center gap-2 text-[12px] text-gray-300"><span className="flex-1">{t} (%)</span><span className="w-24"><Numero etiqueta={t} valor={d[k]} max={500} onCambio={n => setD(q => q && ({ ...q, [k]: n }))} /></span></label>)}</div>
              <dl className="text-[12px] text-gray-300 space-y-1 tabular-nums">
                {([[`Trabajo (${nro(c.horas)} h)`, c.mano], ['Gastos fijos', c.gastos], ['Imprevistos', c.imprevistos], ['Costo para la empresa', c.costo, 1], ['Ganancia', c.ganancia], ['Precio al cliente', c.precio, 1], ['IVA', c.iva], ['Total con IVA', c.total, 1]] as [string, number, number?][]).map(([t, v, f]) => <div key={t} className={`flex gap-2 ${f ? 'font-semibold text-white' : ''}`}><dt className="flex-1">{t}</dt><dd>{pesos(v)}</dd></div>)}
              </dl>
            </section>
            <p className="text-[12px] text-[#94a3b8]">Al documento pasan las horas y el precio. Las tarifas, el costo y la ganancia se quedan en esta tabla.{r.version > 0 && r.por ? ` Última versión guardada: ${r.version}, por ${r.por}.` : ''}</p>
            <div className="flex gap-2">
              <button onClick={cerrar} className={boton}>Cancelar</button><span className="flex-1" />
              <button onClick={() => void guardar()} disabled={!!ocupado || !c.horas || sinTarifa > 0} className={naranja} style={{ background: '#f26b1d' }}>{ocupado === 'guardar' && <Loader2 size={13} className="animate-spin" />}Guardar y poner en el documento</button>
            </div>
          </div>)}
      </div>
    </div>, document.body)
}
