// Lógica pura de las actas a partir de transcripciones (sin base de datos ni red): se prueba con node:test.
import { extraerObjeto } from '../documentador/nucleo';

export const MAX_TEXTO = 400_000;
export const TAM_PARTE = 10_000;

export interface Punto { texto: string; cita: string; hora: string; respaldada: boolean }
export interface Tarea extends Punto { responsable: string; fechaLimite: string }
export interface Parte { resumen: string; temas: string[]; decisiones: Punto[]; tareas: Tarea[]; dudas: string[] }
export interface Resultado extends Parte { partes: number }
export interface Consolidado { resumen: string; temas: string[]; gruposDecisiones: number[][]; gruposTareas: number[][] }

// Divide por líneas sin perder texto. Una línea más larga que el tope se corta por espacios.
export function partir(texto: string, max = TAM_PARTE): string[] {
  const limpio = texto.replace(/\r\n?/g, '\n').trim();
  const partes: string[] = [];
  let actual = '';
  const cerrar = () => { if (actual.trim()) partes.push(actual.trim()); actual = ''; };
  for (let linea of limpio.split('\n')) {
    while (linea.length > max) {
      let corte = linea.lastIndexOf(' ', max);
      if (corte < max * 0.5) corte = max;
      cerrar();
      partes.push(linea.slice(0, corte).trim());
      linea = linea.slice(corte).trimStart();
    }
    if (actual.length + linea.length + 1 > max) cerrar();
    actual += (actual ? '\n' : '') + linea;
  }
  cerrar();
  return partes;
}

// Solo letras y números, sin tildes ni mayúsculas. Devuelve además de qué posición original sale cada carácter.
function aplanar(s: string): { plano: string; pos: number[] } {
  let plano = '';
  const pos: number[] = [];
  let espacio = true;
  for (let i = 0; i < s.length; i++) {
    const c = s[i].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (/^[\p{L}\p{N}]+$/u.test(c)) {
      for (const x of c) { plano += x; pos.push(i); }
      espacio = false;
    } else if (!espacio) { plano += ' '; pos.push(i); espacio = true; }
  }
  return { plano, pos };
}

// Marca de hora: sola en su línea o al comienzo de ella. Una hora dicha dentro de una frase no cuenta.
const MARCA = /^[ \t]*[[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?(?=[ \t]*$|[ \t]+\S|[ \t]*[-–|:])/gm;

export type Buscador = (cita: string) => { respaldada: boolean; hora: string };

export function buscadorDeCitas(texto: string): Buscador {
  const t = aplanar(texto);
  const marcas = [...texto.matchAll(MARCA)].map(m => ({ i: m.index ?? 0, hora: m[1] }));
  return (cita: string) => {
    const c = aplanar(cita).plano.trim();
    // Una cita muy corta («sí», «de acuerdo») aparece en cualquier parte: no respalda nada.
    if (c.length < 15 || c.split(' ').length < 3) return { respaldada: false, hora: '' };
    const k = (' ' + t.plano + ' ').indexOf(' ' + c + ' ');
    if (k < 0) return { respaldada: false, hora: '' };
    const original = t.pos[k] ?? 0;
    let hora = '';
    for (const m of marcas) { if (m.i > original) break; hora = m.hora; }
    return { respaldada: true, hora };
  };
}

const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const objetos = (v: unknown) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object') as Record<string, unknown>[];
const textos = (v: unknown, max: number) => (Array.isArray(v) ? v : []).map(x => txt(x, max)).filter(Boolean);
const esFecha = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f));

export function parsearParte(salida: string, buscar: Buscador): Parte | null {
  const o = extraerObjeto(salida);
  if (!o || !('decisiones' in o) || !('tareas' in o)) return null;
  const punto = (x: Record<string, unknown>): Punto => {
    const cita = txt(x.cita, 300);
    return { texto: txt(x.texto, 400), cita, ...buscar(cita) };
  };
  return {
    resumen: txt(o.resumen, 1500),
    temas: textos(o.temas, 200),
    decisiones: objetos(o.decisiones).map(punto).filter(p => p.texto),
    tareas: objetos(o.tareas).map(x => {
      const f = txt(x.fechaLimite, 10);
      return { ...punto(x), responsable: txt(x.responsable, 80), fechaLimite: esFecha(f) ? f : '' };
    }).filter(p => p.texto),
    dudas: textos(o.dudas, 300),
  };
}

export function parsearConsolidado(salida: string): Consolidado | null {
  const o = extraerObjeto(salida);
  if (!o || !txt(o.resumen, 10)) return null;
  const grupos = (v: unknown) => (Array.isArray(v) ? v : [])
    .map(g => (Array.isArray(g) ? g.filter((n): n is number => Number.isInteger(n)) : [])).filter(g => g.length > 1);
  return { resumen: txt(o.resumen, 3000), temas: textos(o.temas, 200).slice(0, 25), gruposDecisiones: grupos(o.gruposDecisiones), gruposTareas: grupos(o.gruposTareas) };
}

// Une repetidos. Nunca pierde un punto que el modelo no haya agrupado; un índice solo puede usarse una vez.
function agrupar<T extends Punto>(items: T[], grupos: number[][], unir: (base: T, otros: T[]) => T): T[] {
  const usados = new Set<number>();
  const reemplazo = new Map<number, T>();
  for (const g of grupos) {
    const ids = [...new Set(g)].filter(i => i >= 0 && i < items.length && !usados.has(i)).sort((a, b) => a - b);
    if (ids.length < 2) continue;
    ids.forEach(i => usados.add(i));
    reemplazo.set(ids[0], unir(items[ids[0]], ids.slice(1).map(i => items[i])));
  }
  return items.flatMap((x, i) => (reemplazo.has(i) ? [reemplazo.get(i)!] : usados.has(i) ? [] : [x]));
}

export function todos(partes: Parte[]): { decisiones: Punto[]; tareas: Tarea[] } {
  return { decisiones: partes.flatMap(p => p.decisiones), tareas: partes.flatMap(p => p.tareas) };
}

export function fusionar(partes: Parte[], c: Consolidado): Resultado {
  const t = todos(partes);
  const dudas = [...new Set(partes.flatMap(p => p.dudas))];
  const respaldo = <T extends Punto>(base: T, otros: T[]): T => {
    if (base.respaldada) return base;
    const con = otros.find(x => x.respaldada);
    return con ? { ...base, cita: con.cita, hora: con.hora, respaldada: true } : base;
  };
  const decisiones = agrupar(t.decisiones, c.gruposDecisiones, respaldo);
  const tareas = agrupar(t.tareas, c.gruposTareas, (base, otros) => {
    const r = { ...respaldo(base, otros) };
    for (const campo of ['responsable', 'fechaLimite'] as const) {
      const valores = [...new Set([base, ...otros].map(x => x[campo]).filter(Boolean))];
      // Si dos menciones se contradicen no se elige ninguna: lo decide una persona.
      if (valores.length > 1) {
        r[campo] = '';
        dudas.push(`«${base.texto}»: hay más de un ${campo === 'responsable' ? 'responsable' : 'plazo'} (${valores.join(' / ')}). Confirmar.`);
      } else r[campo] = valores[0] ?? '';
    }
    return r;
  });
  return { resumen: c.resumen, temas: c.temas, decisiones, tareas, dudas, partes: partes.length };
}

const donde = (p: Punto) => (!p.respaldada ? 'sin cita verificada' : p.hora ? `min. ${p.hora}` : 'cita verificada');

export function resultadoAMarkdown(r: Resultado, fuente: string): string {
  const l: string[] = [];
  if (r.resumen) l.push('## Resumen', r.resumen, '');
  if (r.temas.length) l.push('## Temas tratados', ...r.temas.map(x => `- ${x}`), '');
  if (r.decisiones.length) l.push('## Decisiones', ...r.decisiones.map(x => `- ${x.texto} (${donde(x)})`), '');
  if (r.tareas.length) l.push('## Tareas', ...r.tareas.map(x => `- ${x.texto} (quién: ${x.responsable || 'Por confirmar'}; cuándo: ${x.fechaLimite || 'Por confirmar'}; ${donde(x)})`), '');
  if (r.dudas.length) l.push('## Por confirmar', ...r.dudas.map(x => `- ${x}`), '');
  l.push(`*${fuente}*`);
  return l.join('\n');
}

// Lo que la persona corrigió en pantalla. La cita, la hora y el respaldo se conservan del borrador: no se editan.
export function aplicarEdicion(original: Resultado, cambios: unknown): Resultado {
  const o = (cambios && typeof cambios === 'object' ? cambios : {}) as Record<string, unknown>;
  const elegir = <T extends Punto>(lista: T[], v: unknown, extra: (x: Record<string, unknown>, base: T) => T): T[] => {
    if (!Array.isArray(v)) return lista;
    const vistos = new Set<number>();
    return objetos(v).flatMap(x => {
      const i = x.i;
      if (typeof i !== 'number' || !lista[i] || vistos.has(i)) return [];
      vistos.add(i);
      const base = { ...lista[i], texto: txt(x.texto, 400) || lista[i].texto };
      return [extra(x, base)];
    });
  };
  return {
    ...original,
    resumen: typeof o.resumen === 'string' ? txt(o.resumen, 3000) : original.resumen,
    decisiones: elegir(original.decisiones, o.decisiones, (_x, b) => b),
    tareas: elegir(original.tareas, o.tareas, (x, b) => {
      const f = typeof x.fechaLimite === 'string' ? x.fechaLimite.trim() : b.fechaLimite;
      return { ...b, responsable: typeof x.responsable === 'string' ? txt(x.responsable, 80) : b.responsable, fechaLimite: f === '' || esFecha(f) ? f : b.fechaLimite };
    }),
  };
}
