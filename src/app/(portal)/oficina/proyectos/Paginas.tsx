'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronUp, ChevronDown } from 'lucide-react'

const GAP = 28 // separación entre hojas, la misma que usa la paginación del documento

const hoja = () => document.querySelector<HTMLElement>('.hoja-pag')

/** Manejo de páginas como en un lector de PDF: página actual, total, anterior, siguiente e ir a un número. */
export default function Paginas() {
  const [p, setP] = useState({ actual: 1, total: 0 })
  const [escrito, setEscrito] = useState<string | null>(null)

  const medir = useCallback(() => {
    const h = hoja()
    const caja = h?.closest<HTMLElement>('[data-desplaza]')
    if (!h || !caja) return
    const paso = Math.round((h.clientWidth * 297) / 210) + GAP
    const total = Math.max(1, Math.round((h.offsetHeight + GAP) / paso))
    // Cuenta la hoja que ocupa la parte alta de la vista; al llegar al fondo, la última.
    const visto = caja.getBoundingClientRect().top + caja.clientHeight / 3 - h.getBoundingClientRect().top
    const alFondo = caja.scrollTop + caja.clientHeight >= caja.scrollHeight - 4
    const actual = alFondo && caja.scrollTop > 0 ? total : Math.min(total, Math.max(1, Math.floor(visto / paso) + 1))
    setP(a => (a.actual === actual && a.total === total ? a : { actual, total }))
  }, [])

  useEffect(() => {
    medir()
    document.addEventListener('scroll', medir, true)
    const t = setInterval(medir, 600) // la paginación se recalcula al cargar y al escribir
    return () => { document.removeEventListener('scroll', medir, true); clearInterval(t) }
  }, [medir])

  function ir(n: number) {
    const h = hoja()
    const caja = h?.closest<HTMLElement>('[data-desplaza]')
    if (!h || !caja) return
    const pagina = Math.min(p.total, Math.max(1, n))
    const paso = Math.round((h.clientWidth * 297) / 210) + GAP
    const arriba = h.getBoundingClientRect().top - caja.getBoundingClientRect().top + caja.scrollTop
    // Sin animación: la repaginación del editor cortaba el desplazamiento suave a mitad de camino.
    caja.scrollTop = pagina === 1 ? 0 : arriba + (pagina - 1) * paso - 8
  }

  if (!p.total) return null
  const boton = 'p-1.5 rounded-md text-gray-300 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-30 disabled:pointer-events-none'
  return (
    <div role="group" aria-label="Páginas" className="flex items-center gap-1 flex-shrink-0 ml-2 px-1.5 py-1 rounded-lg border border-white/10 bg-white/[0.03]">
      <button onClick={() => ir(p.actual - 1)} disabled={p.actual <= 1} aria-label="Página anterior" title="Página anterior" className={boton}><ChevronUp size={14} /></button>
      <input value={escrito ?? p.actual} inputMode="numeric" aria-label="Ir a la página" title="Escribe un número y pulsa Enter"
        onFocus={e => e.target.select()} onChange={e => setEscrito(e.target.value.replace(/\D/g, ''))} onBlur={() => setEscrito(null)}
        onKeyDown={e => { if (e.key === 'Enter') { if (escrito) ir(Number(escrito)); setEscrito(null); e.currentTarget.blur() } }}
        className="w-8 text-center text-[12px] text-gray-100 bg-white/5 border border-white/10 rounded outline-none focus:border-indigo-400" />
      <span className="text-[12px] text-[#94a3b8] whitespace-nowrap">/ {p.total}</span>
      <button onClick={() => ir(p.actual + 1)} disabled={p.actual >= p.total} aria-label="Página siguiente" title="Página siguiente" className={boton}><ChevronDown size={14} /></button>
    </div>
  )
}
