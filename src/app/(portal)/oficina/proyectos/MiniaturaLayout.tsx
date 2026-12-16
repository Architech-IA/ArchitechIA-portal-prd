import type { Layout } from './estilo'

export default function MiniaturaLayout({ l, color }: { l: Layout; color: string }) {
  return (
    <svg viewBox="0 0 100 64" role="img" aria-label={`Esquema: ${l.n}`} className="w-full rounded" style={{ background: 'rgba(0,0,0,0.35)' }}>
      {l.zonas.map(([x, y, w, h, tipo], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} rx={tipo === 'contenido' ? 2 : 0}
          fill={tipo === 'menu' ? color : '#ffffff'} fillOpacity={tipo === 'menu' ? 0.85 : tipo === 'barra' ? 0.24 : 0.12} />
      ))}
    </svg>
  )
}
