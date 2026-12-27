// Catálogo de estilo visual. La vista previa usa EXACTAMENTE el CSS que se guarda y que recibe la IA.
export interface Paleta { n: string; fondo: string; texto: string; oscuro: boolean; colores: [string, string, string] }
/** `d` es la descripción que recibe la IA; `zonas` dibuja la miniatura (x, y, ancho, alto en una pantalla de 100x64). */
export interface Layout { n: string; d: string; uso: string; zonas: [number, number, number, number, ('menu' | 'barra' | 'contenido')][] }
export interface Seleccion { fondo: string; paleta: Paleta; tipografia: string; movimiento: string; layout?: { n: string; d: string }; fuentes?: Fuentes }
/** Familias elegidas en «Personalizada». */
export interface Fuentes { titulo: string; cuerpo: string; cifras: string }
/** Archivo de una tipografía importada; se sirve en una dirección pública. */
export interface Archivo { id: string; familia: string; peso: string; cursiva: boolean; formato: string; archivo: string }

export const LAYOUTS: Layout[] = [
  { n: 'Menú lateral', uso: 'Sistemas con muchos módulos',
    d: 'Sidebar fijo a la izquierda (unos 240 px) con la marca arriba, los módulos con icono y texto, y el usuario y Salir abajo. El contenido ocupa el resto. En celular el menú se abre y se cierra con un botón.',
    zonas: [[0, 0, 24, 64, 'menu'], [28, 6, 68, 12, 'contenido'], [28, 22, 68, 36, 'contenido']] },
  { n: 'Lateral compacto', uso: 'Tableros que necesitan ancho',
    d: 'Sidebar estrecho a la izquierda (unos 64 px) solo con iconos, con el nombre visible al pasar el cursor o enfocar y un botón para expandirlo. El contenido ocupa casi todo el ancho. En celular el menú se abre y se cierra con un botón.',
    zonas: [[0, 0, 10, 64, 'menu'], [14, 6, 40, 24, 'contenido'], [58, 6, 38, 24, 'contenido'], [14, 34, 82, 24, 'contenido']] },
  { n: 'Lateral y barra superior', uso: 'Paneles con búsqueda y avisos',
    d: 'Sidebar fijo a la izquierda con los módulos y, además, una barra superior sobre el contenido con el título de la pantalla, el buscador, los avisos y el usuario. En celular el menú se abre y se cierra con un botón.',
    zonas: [[0, 0, 22, 64, 'menu'], [22, 0, 78, 11, 'barra'], [27, 17, 68, 40, 'contenido']] },
  { n: 'Menú superior', uso: 'Aplicaciones con pocas secciones',
    d: 'Barra de navegación horizontal arriba con la marca, los módulos, el usuario y Salir. El contenido va centrado debajo. En celular los módulos se agrupan en un menú desplegable.',
    zonas: [[0, 0, 100, 12, 'menu'], [14, 18, 72, 14, 'contenido'], [14, 36, 72, 22, 'contenido']] },
  { n: 'Lista y detalle', uso: 'Bandejas, clientes, casos',
    d: 'Menú estrecho de iconos a la izquierda, una columna con la lista de registros y un panel amplio con el detalle del registro elegido. En celular se muestra la lista y el detalle abre en pantalla completa con botón para volver. Las pantallas sin registros usan todo el ancho.',
    zonas: [[0, 0, 9, 64, 'menu'], [12, 4, 28, 56, 'barra'], [44, 4, 52, 56, 'contenido']] },
]

export const FONDOS = ['Blobs', 'Gradiente', 'Liquid', 'Aurora', 'Malla', 'Puntos', 'Ondas', 'Grano']
export const PALETAS: Paleta[] = [
  { n: 'Noche índigo', fondo: '#0b1020', texto: '#f1f5f9', oscuro: true, colores: ['#6366f1', '#22d3ee', '#a855f7'] },
  { n: 'Atardecer', fondo: '#1c0f14', texto: '#fff7ed', oscuro: true, colores: ['#f97316', '#ec4899', '#facc15'] },
  { n: 'Bosque', fondo: '#08140f', texto: '#ecfdf5', oscuro: true, colores: ['#10b981', '#84cc16', '#0ea5e9'] },
  { n: 'Grafito', fondo: '#111113', texto: '#f4f4f5', oscuro: true, colores: ['#f59e0b', '#71717a', '#ef4444'] },
  { n: 'Papel claro', fondo: '#f7f5f0', texto: '#1c1917', oscuro: false, colores: ['#60a5fa', '#f9a8d4', '#fcd34d'] },
  { n: 'Corporativo', fondo: '#f5f8fc', texto: '#0f172a', oscuro: false, colores: ['#1d4ed8', '#38bdf8', '#94a3b8'] },
]
export const TIPOGRAFIAS = [
  { n: 'Moderna', titulo: 'Space Grotesk', cuerpo: 'DM Sans' },
  { n: 'Editorial', titulo: 'Fraunces', cuerpo: 'Inter' },
  { n: 'Amable', titulo: 'Sora', cuerpo: 'Manrope' },
  { n: 'Técnica', titulo: 'IBM Plex Mono', cuerpo: 'IBM Plex Sans' },
]
export const PERSONALIZADA = 'Personalizada'
export const FUENTES_GOOGLE = ['Archivo', 'Barlow', 'Bricolage Grotesque', 'Cormorant Garamond', 'DM Sans', 'EB Garamond', 'Figtree', 'Fira Code', 'Fraunces', 'IBM Plex Mono', 'IBM Plex Sans', 'Inter', 'JetBrains Mono', 'Karla', 'Lato', 'Lexend', 'Libre Baskerville', 'Lora', 'Manrope', 'Merriweather', 'Montserrat', 'Mulish', 'Nunito', 'Nunito Sans', 'Open Sans', 'Oswald', 'Outfit', 'Playfair Display', 'Plus Jakarta Sans', 'Poppins', 'Public Sans', 'Quicksand', 'Raleway', 'Roboto', 'Roboto Mono', 'Roboto Slab', 'Rubik', 'Sora', 'Source Sans 3', 'Source Serif 4', 'Space Grotesk', 'Space Mono', 'Urbanist', 'Work Sans']
/** Las familias que se usan de verdad, venga el estilo de un atajo o a medida. */
export function fuentesDe(s: Seleccion): Fuentes {
  if (s.tipografia === PERSONALIZADA && s.fuentes) return s.fuentes
  const t = TIPOGRAFIAS.find(x => x.n === s.tipografia) ?? TIPOGRAFIAS[0]
  return { titulo: t.titulo, cuerpo: t.cuerpo, cifras: t.titulo }
}
const SERVIDOR = 'https://portal.architechia.co/api/publico/fuentes/'
export const caras = (l: Archivo[], base = SERVIDOR) => l.map(a => `@font-face{font-family:'${a.familia}';src:url('${base}${a.id}.${a.formato}') format('${({ ttf: 'truetype', otf: 'opentype' } as Record<string, string>)[a.formato] ?? a.formato}');font-weight:${a.peso};font-style:${a.cursiva ? 'italic' : 'normal'};font-display:swap}`).join('\n')
export const MOVIMIENTOS = ['Ninguno', 'Sutil', 'Protagonista']
export const INICIAL: Seleccion = { fondo: 'Blobs', paleta: PALETAS[0], tipografia: 'Moderna', movimiento: 'Sutil' }

export const urlFuentes = (nombres: string[]) =>
  'https://fonts.googleapis.com/css2?' + nombres.map(n => `family=${n.replace(/ /g, '+')}:wght@400;500;600;700`).join('&') + '&display=swap'

/** CSS y cuántas capas <i> lleva el fondo. `p` es el prefijo de clase, para que las miniaturas no se pisen. */
export function cssFondo(fondo: string, pal: Paleta, p = 'ev'): { css: string; capas: number } {
  const [a, b, c] = pal.colores
  let capas: string[] = []
  if (fondo === 'Blobs') capas = [
    `width:55%;aspect-ratio:1;left:-10%;top:-15%;border-radius:50%;background:${a};opacity:.75;filter:blur(40px)`,
    `width:45%;aspect-ratio:1;right:-8%;top:20%;border-radius:50%;background:${b};opacity:.6;filter:blur(40px)`,
    `width:40%;aspect-ratio:1;left:30%;bottom:-25%;border-radius:50%;background:${c};opacity:.65;filter:blur(40px)`]
  else if (fondo === 'Gradiente') capas = [`inset:-25%;background:linear-gradient(125deg,${a},${pal.fondo} 45%,${c});opacity:.85`]
  else if (fondo === 'Liquid') capas = [
    `width:70%;height:90%;left:-12%;top:25%;border-radius:42% 58% 63% 37%;background:linear-gradient(135deg,${a},${c});opacity:.85`,
    `width:55%;height:75%;right:-10%;top:-30%;border-radius:60% 40% 35% 65%;background:linear-gradient(135deg,${b},${a});opacity:.8`]
  else if (fondo === 'Aurora') capas = [a, b, c].map((k, i) => `width:140%;height:38%;left:-20%;top:${i * 24}%;rotate:${-14 + i * 7}deg;background:linear-gradient(90deg,transparent,${k},transparent);filter:blur(28px);opacity:.65`)
  else if (fondo === 'Malla') capas = [`inset:-25%;background:radial-gradient(at 20% 25%,${a} 0,transparent 45%),radial-gradient(at 80% 20%,${b} 0,transparent 42%),radial-gradient(at 70% 80%,${c} 0,transparent 45%),radial-gradient(at 20% 85%,${b} 0,transparent 35%);opacity:.8`]
  else if (fondo === 'Puntos') capas = [`inset:-25%;background-image:radial-gradient(${a} 1.5px,transparent 2px);background-size:18px 18px;opacity:.6`]
  else if (fondo === 'Ondas') capas = [a, b, c].map((k, i) => `width:200%;height:200%;left:-50%;top:${58 + i * 11}%;border-radius:44% 56% 47% 53%;background:${k};opacity:${(0.35 + i * 0.1).toFixed(2)}`)
  else capas = [`inset:-25%;background:linear-gradient(135deg,${a},transparent 60%,${c});opacity:.55`,
    `inset:-25%;background-image:radial-gradient(${pal.texto} .6px,transparent .9px),radial-gradient(${pal.texto} .6px,transparent .9px);background-size:5px 5px,7px 7px;opacity:.18`]
  const css = [`.${p}-fondo{position:absolute;inset:0;overflow:hidden;background:${pal.fondo}}`, `.${p}-fondo>i{position:absolute;display:block}`,
    ...capas.map((x, i) => `.${p}-fondo>i:nth-child(${i + 1}){${x}}`)].join('\n')
  return { css, capas: capas.length }
}

const cssMovimiento = (m: string, p: string) => m === 'Ninguno' ? '' :
  `.${p}-fondo>i{animation:${p}-mv ${m === 'Sutil' ? 7 : 3}s ease-in-out infinite alternate}\n@keyframes ${p}-mv{to{transform:translate(9%,7%) rotate(25deg) scale(1.2)}}\n@media (prefers-reduced-motion:reduce){.${p}-fondo>i{animation:none}}`

/** Todo lo que hace falta para reproducir el estilo en la demo. */
export function codigo(s: Seleccion, archivos: Archivo[] = []): string {
  const t = fuentesDe(s), familias = [...new Set([t.titulo, t.cuerpo, t.cifras])]
  const propias = archivos.filter(a => familias.includes(a.familia)), google = familias.filter(f => !propias.some(a => a.familia === f))
  const f = cssFondo(s.fondo, s.paleta)
  const [a, b, c] = s.paleta.colores
  return `${google.length ? `@import url('${urlFuentes(google)}');\n` : ''}${propias.length ? caras(propias) + '\n' : ''}:root{--fondo:${s.paleta.fondo};--texto:${s.paleta.texto};--color-1:${a};--color-2:${b};--color-3:${c};--fuente-titulo:'${t.titulo}',sans-serif;--fuente-cuerpo:'${t.cuerpo}',sans-serif;--fuente-cifras:'${t.cifras}',sans-serif;--tarjeta:${s.paleta.oscuro ? 'rgba(255,255,255,.09)' : 'rgba(255,255,255,.78)'};--borde:${s.paleta.oscuro ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.08)'}}
body{background:var(--fondo);color:var(--texto);font-family:var(--fuente-cuerpo)}
h1,h2,h3{font-family:var(--fuente-titulo)}
/* Cifras, totales, indicadores y columnas numéricas llevan la clase «cifra» */
.cifra{font-family:var(--fuente-cifras);font-variant-numeric:tabular-nums}
${f.css}
${cssMovimiento(s.movimiento, 'ev')}
/* HTML del fondo, detrás del contenido: <div class="ev-fondo" aria-hidden="true">${'<i></i>'.repeat(f.capas)}</div> */`
}
