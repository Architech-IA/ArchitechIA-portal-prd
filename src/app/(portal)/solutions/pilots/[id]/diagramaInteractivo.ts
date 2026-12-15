// Versión HTML interactiva del diagrama, generada desde el lienzo: siempre está al día y no hay que importarla.
interface Nodo { id: string; label: string; type: string; x: number; y: number }
interface Flecha { from: string; to: string }
type Diagrama = { nodes: Nodo[]; connections: Flecha[] }

export default function diagramaInteractivo(actual: Diagrama, propuesto?: Diagrama): string {
  const fuera = ['nota', 'grupo']
  const nodos = [...actual.nodes.filter(n => !fuera.includes(n.type)).map(n => ({ ...n, p: false })), ...(propuesto?.nodes ?? []).map(n => ({ ...n, p: true }))]
  const flechas = [...actual.connections.map(c => ({ de: c.from, a: c.to, p: false })), ...(propuesto?.connections ?? []).map(c => ({ de: c.from, a: c.to, p: true }))]
  const datos = JSON.stringify({ nodos: nodos.map(n => ({ id: n.id, t: n.label, k: n.type, x: n.x, y: n.y, p: n.p })), flechas }).replace(/</g, '\\u003c')
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{user-select:none;-webkit-user-select:none;font-family:system-ui,sans-serif;background:#0b0c1c;color:#e5e7eb;height:100vh;overflow:hidden}
#v{position:absolute;inset:0;cursor:grab;touch-action:none;background-image:radial-gradient(#ffffff14 1px,transparent 1px);background-size:20px 20px}
#m{position:absolute;left:0;top:0;transform-origin:0 0}svg{position:absolute;overflow:visible;left:0;top:0}
.n{position:absolute;width:210px;min-height:74px;padding:9px 11px;border-radius:12px;border:1px solid var(--c);background:#14162b;text-align:left;color:inherit;font:inherit;cursor:pointer;transition:opacity .2s,box-shadow .2s}
.n small{display:block;font-size:10px;color:var(--c);text-transform:uppercase;letter-spacing:.04em;margin-bottom:3px}.n span{font-size:12px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.n.p{border-style:dashed}.n:hover,.n.s{box-shadow:0 0 0 2px var(--c)}.apagado{opacity:.18}
path{fill:none;stroke:#64748b;stroke-width:1.6;transition:opacity .2s}path.p{stroke:#f59e0b;stroke-dasharray:6 5}path.s{stroke:#22d3ee;stroke-width:2.6;stroke-dasharray:8 6;animation:f .7s linear infinite}@keyframes f{to{stroke-dashoffset:-14}}
#b{position:absolute;right:10px;bottom:10px;display:flex;gap:6px}#b button,#x{background:#1f2238;border:1px solid #ffffff22;color:#e5e7eb;border-radius:8px;padding:6px 11px;cursor:pointer;font-size:12px}
#d{position:absolute;right:10px;top:10px;width:270px;max-height:calc(100% - 70px);overflow:auto;background:#111327f2;border:1px solid #ffffff22;border-radius:14px;padding:14px;display:none;font-size:12px;line-height:1.45}
#d h3{font-size:13px;margin:4px 0 10px}#d h4{font-size:10px;color:#94a3b8;text-transform:uppercase;margin:10px 0 4px}#d ul{padding:0}#d li{list-style:none;padding:3px 0;cursor:pointer;color:#67e8f9}#x{float:right;padding:1px 8px}
@media (prefers-reduced-motion:reduce){path.s{animation:none}}
</style></head><body><div id="v"><div id="m"><svg><defs><marker id="f" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:#94a3b8;stroke:none"/></marker></defs></svg></div></div>
<div id="d"></div><div id="b"><button data-z="0.8" aria-label="Alejar">−</button><button data-z="1.25" aria-label="Acercar">+</button><button data-z="0">Ajustar</button></div>
<script>
const D=${datos}
const C={frontend:'#60a5fa',backend:'#a78bfa',database:'#34d399',api:'#22d3ee',ia:'#fb923c',queue:'#facc15',cache:'#fbbf24',externo:'#9ca3af'}
const NOMBRE={frontend:'Frontend',backend:'Backend',database:'Base de datos',api:'API',ia:'IA / LLM',queue:'Cola / job',cache:'Caché',externo:'Servicio externo'}
const W=210,H=74,v=document.getElementById('v'),m=document.getElementById('m'),svg=m.querySelector('svg'),d=document.getElementById('d')
const por={},el=(t,txt,cl)=>{const e=document.createElement(t);if(txt)e.textContent=txt;if(cl)e.className=cl;return e}
D.nodos.forEach(n=>{n.X=n.x*1.45;n.Y=n.y*1.15;por[n.id]=n
  const b=el('button','','n'+(n.p?' p':''));b.style.left=n.X+'px';b.style.top=n.Y+'px';b.style.setProperty('--c',C[n.k]||C.externo)
  b.append(el('small',(NOMBRE[n.k]||n.k)+(n.p?' · propuesto':'')),el('span',n.t));b.title=n.t;b.onclick=()=>elegir(n.id);m.append(b);n.b=b})
D.flechas=D.flechas.filter(f=>por[f.de]&&por[f.a])
D.flechas.forEach(f=>{const a=por[f.de],b=por[f.a];let x1,y1,x2,y2,c
  if(Math.abs(b.X-a.X)>=W){const s=b.X>a.X?1:-1;x1=a.X+(s>0?W:0);x2=b.X+(s>0?0:W);y1=a.Y+H/2;y2=b.Y+H/2;const k=(x2-x1)/2;c=[x1+k,y1,x2-k,y2]}
  else{const s=b.Y>a.Y?1:-1;x1=a.X+W/2;x2=b.X+W/2;y1=a.Y+(s>0?H:0);y2=b.Y+(s>0?0:H);const k=(y2-y1)/2;c=[x1,y1+k,x2,y2-k]}
  const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d','M'+x1+' '+y1+' C'+c.join(' ')+' '+x2+' '+y2);p.setAttribute('marker-end','url(#f)');if(f.p)p.classList.add('p');svg.append(p);f.path=p})
function elegir(id){
  const vec=new Set([id]);D.flechas.forEach(f=>{const toca=f.de===id||f.a===id;if(toca){vec.add(f.de);vec.add(f.a)}f.path.classList.toggle('s',toca);f.path.classList.toggle('apagado',!!id&&!toca)})
  D.nodos.forEach(n=>{n.b.classList.toggle('s',n.id===id);n.b.classList.toggle('apagado',!!id&&!vec.has(n.id))})
  const n=por[id];d.style.display=n?'block':'none';if(!n)return
  const x=el('button','×');x.id='x';x.onclick=()=>elegir(null);d.replaceChildren(x,el('small',NOMBRE[n.k]||n.k),el('h3',n.t))
  ;[['Envía a','de','a'],['Recibe de','a','de']].forEach(([t,yo,otro])=>{const l=D.flechas.filter(f=>f[yo]===id);if(!l.length)return;const u=el('ul');l.forEach(f=>{const li=el('li',por[f[otro]].t);li.onclick=()=>elegir(f[otro]);u.append(li)});d.append(el('h4',t),u)})
}
let z=1,px=0,py=0
const pintar=()=>{m.style.transform='translate('+px+'px,'+py+'px) scale('+z+')'}
function ajustar(){if(!D.nodos.length||v.clientWidth<80||v.clientHeight<80)return;const X=D.nodos.map(n=>n.X),Y=D.nodos.map(n=>n.Y),x0=Math.min(...X),y0=Math.min(...Y),an=Math.max(...X)+W-x0,al=Math.max(...Y)+H-y0
  z=Math.min(1.2,(v.clientWidth-40)/an,(v.clientHeight-40)/al)||1;px=(v.clientWidth-an*z)/2-x0*z;py=(v.clientHeight-al*z)/2-y0*z;pintar()}
function acercar(k,cx,cy){const n=Math.min(2.5,Math.max(.25,z*k));px=cx-(cx-px)*n/z;py=cy-(cy-py)*n/z;z=n;pintar()}
document.getElementById('b').onclick=e=>{const k=e.target.dataset.z;if(k===undefined)return;+k?acercar(+k,v.clientWidth/2,v.clientHeight/2):ajustar()}
v.onwheel=e=>{e.preventDefault();acercar(e.deltaY<0?1.1:1/1.1,e.clientX,e.clientY)}
v.onpointerdown=e=>{if(e.target.closest('.n'))return;const ix=e.clientX-px,iy=e.clientY-py,sx=e.clientX,sy=e.clientY;v.setPointerCapture(e.pointerId)
  v.onpointermove=ev=>{px=ev.clientX-ix;py=ev.clientY-iy;pintar()};v.onpointerup=ev=>{v.onpointermove=v.onpointerup=null;if(Math.hypot(ev.clientX-sx,ev.clientY-sy)<4)elegir(null)}}
// El recuadro puede medir casi nada al cargar: se reajusta cada vez que cambia de tamaño
new ResizeObserver(ajustar).observe(v);ajustar()
</script></body></html>`
}
