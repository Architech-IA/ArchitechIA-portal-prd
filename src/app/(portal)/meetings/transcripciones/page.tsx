'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import BotReunion from './BotReunion';
import { getDateFullUTC5, getTimeStrUTC5, getDateStrUTC5 } from '@/lib/timezone';

interface Fila { id: string; titulo: string; fecha: string; estado: string; totalPartes: number; error: string | null; creadoPor: string; resueltoPor: string | null; detenido: boolean }
interface Punto { texto: string; cita: string; hora: string; respaldada: boolean }
interface Tarea extends Punto { responsable: string; fechaLimite: string }
interface Resultado { resumen: string; temas: string[]; decisiones: Punto[]; tareas: Tarea[]; dudas: string[]; partes: number }
interface Detalle extends Fila { texto: string; resultado: Resultado | null; partesListas: number; meetingId: string | null }
interface Reunion { id: string; title: string; date: string }
type Editable<T> = T & { i: number; incluir: boolean };

const ESTADOS: Record<string, [string, string]> = {
  EN_COLA: ['En cola', 'bg-white/10 text-gray-300'], PROCESANDO: ['Analizando', 'bg-blue-500/20 text-blue-300'],
  PENDIENTE: ['Por aprobar', 'bg-orange-500/20 text-orange-300'], APROBADA: ['Aprobada', 'bg-green-500/20 text-green-300'],
  DESCARTADA: ['Descartada', 'bg-white/10 text-gray-400'], ERROR: ['Con error', 'bg-red-500/20 text-red-300'],
};
const TIPOS = [['INTERNAL_WORKSHOP', 'Interna - Workshop'], ['INTERNAL_DAILY', 'Interna - Daily'], ['COMMERCIAL', 'Comercial'], ['ADVISORY', 'Asesoría'], ['PROVIDER', 'Proveedores'], ['PROJECT', 'Proyecto']];

const campo = 'w-full rounded-lg bg-white/[0.04] border border-white/10 px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-orange-500/60';
const tarjeta = 'rounded-xl border border-white/10 bg-white/[0.02] p-4';
const btn = 'px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50';
const primario = `${btn} bg-orange-600 hover:bg-orange-500 text-white`;
const secundario = `${btn} border border-white/10 text-gray-300 hover:bg-white/[0.06]`;

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || `Error ${res.status}`);
  return d as T;
}
const enviar = (cuerpo: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : 'Algo falló');

function Chip({ estado }: { estado: string }) {
  const [t, c] = ESTADOS[estado] ?? [estado, 'bg-white/10 text-gray-300'];
  return <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${c}`}>{t}</span>;
}

function Respaldo({ p }: { p: Punto }) {
  if (!p.respaldada) return <p className="text-[11px] text-amber-300 mt-1">Sin cita verificada: no encontré el respaldo en el texto. Revísalo antes de aprobar.</p>;
  return <p className="text-[11px] text-[#7f8a9c] mt-1">{p.hora ? `Min. ${p.hora} · ` : ''}«{p.cita}»</p>;
}

export default function Transcripciones() {
  const [filas, setFilas] = useState<Fila[]>([]);
  const [abierto, setAbierto] = useState('');
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try { setFilas(await pedir<Fila[]>('/api/actas-borrador')); setError(''); } catch (e) { setError(mensajeDe(e)); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  const activas = filas.some(f => f.estado === 'PROCESANDO' && !f.detenido);
  useEffect(() => {
    if (!activas) return;
    const t = setInterval(() => { void cargar(); }, 5000);
    return () => clearInterval(t);
  }, [activas, cargar]);

  return (
    <div className="page-wrap">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-lg font-semibold text-white">Actas desde transcripciones</h1>
          <p className="text-sm text-gray-400">El texto se analiza completo y queda como borrador. Nada llega a una reunión sin tu aprobación.</p>
        </div>
        <Link href="/meetings" className={secundario}>Volver a Reuniones</Link>
      </div>
      {error && <p role="alert" className="text-sm text-red-400 mb-3">{error}</p>}
      <BotReunion onBorrador={cargar} onVer={setAbierto} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="space-y-3">
          <button onClick={() => setAbierto('')} className={`${primario} w-full`}>Cargar una transcripción</button>
          {filas.map(f => (
            <button key={f.id} onClick={() => setAbierto(f.id)} className={`w-full text-left ${tarjeta} hover:bg-white/[0.05] ${abierto === f.id ? 'border-orange-500/60' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium text-white break-words min-w-0">{f.titulo}</span>
                <Chip estado={f.detenido ? 'ERROR' : f.estado} />
              </div>
              <p className="text-[11px] text-[#7f8a9c] mt-1">{getDateFullUTC5(f.fecha)} · {getTimeStrUTC5(f.fecha)} · {f.creadoPor}</p>
            </button>
          ))}
          {!filas.length && !error && <p className="text-sm text-[#7f8a9c]">Todavía no hay transcripciones.</p>}
        </div>
        <div className="lg:col-span-2">
          {abierto
            ? <Borrador key={abierto} id={abierto} onCambio={cargar} />
            : <Carga onCreada={id => { setAbierto(id); void cargar(); }} />}
        </div>
      </div>
    </div>
  );
}

function Carga({ onCreada }: { onCreada: (id: string) => void }) {
  const [titulo, setTitulo] = useState('');
  const [fecha, setFecha] = useState('');
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function archivo(f: File | undefined) {
    if (!f) return;
    if (!/\.(txt|md|vtt|srt)$/i.test(f.name)) { setError('Solo archivos de texto (.txt, .md, .vtt, .srt). Si tienes Word, PDF o Google Docs, copia el texto y pégalo.'); return; }
    if (f.size > 2_000_000) { setError('El archivo es demasiado grande.'); return; }
    setError(''); setTexto(await f.text());
    if (!titulo) setTitulo(f.name.replace(/\.[^.]+$/, ''));
  }
  async function crear() {
    setEnviando(true); setError('');
    try { onCreada((await pedir<{ id: string }>('/api/actas-borrador', enviar({ titulo, fecha, texto }))).id); }
    catch (e) { setError(mensajeDe(e)); }
    finally { setEnviando(false); }
  }
  return (
    <div className={`${tarjeta} space-y-3`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs text-gray-300">Título de la reunión<input value={titulo} onChange={e => setTitulo(e.target.value)} className={`${campo} mt-1`} /></label>
        <label className="text-xs text-gray-300">Fecha y hora (Colombia)<input type="datetime-local" value={fecha} onChange={e => setFecha(e.target.value)} className={`${campo} mt-1`} style={{ colorScheme: 'dark' }} /></label>
      </div>
      <label className="block text-xs text-gray-300">Archivo de texto (opcional)<input type="file" accept=".txt,.md,.vtt,.srt,text/plain" onChange={e => { void archivo(e.target.files?.[0]); }} className="block mt-1 text-xs text-gray-400" /></label>
      <label className="block text-xs text-gray-300">Transcripción (pégala aquí, con nombres y horas)
        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={14} className={`${campo} mt-1 resize-y`} />
      </label>
      <p className="text-[11px] text-[#7f8a9c]">{texto.length.toLocaleString('es-CO')} caracteres. El texto se envía al modelo de IA del portal. Confirma que quienes participaron estén de acuerdo.</p>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <button onClick={() => { void crear(); }} disabled={enviando || !titulo.trim() || !fecha || texto.trim().length < 200} className={primario}>{enviando ? 'Cargando…' : 'Crear borrador'}</button>
    </div>
  );
}

function Borrador({ id, onCambio }: { id: string; onCambio: () => void }) {
  const [d, setD] = useState<Detalle | null>(null);
  const [resumen, setResumen] = useState('');
  const [decisiones, setDecisiones] = useState<Editable<Punto>[]>([]);
  const [tareas, setTareas] = useState<Editable<Tarea>[]>([]);
  const [preparado, setPreparado] = useState(false);
  const [reuniones, setReuniones] = useState<Reunion[]>([]);
  const [destino, setDestino] = useState('');
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState('INTERNAL_WORKSHOP');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try { setD(await pedir<Detalle>(`/api/actas-borrador/${id}`)); } catch (e) { setError(mensajeDe(e)); }
  }, [id]);
  useEffect(() => { void cargar(); }, [cargar]);
  // Cuando cambia el estado del borrador, la lista se actualiza de una vez.
  useEffect(() => { if (d?.estado) onCambio(); }, [d?.estado, onCambio]);
  useEffect(() => {
    if (d?.estado !== 'PROCESANDO' || d.detenido) return;
    const t = setTimeout(() => { void cargar(); }, 4000);
    return () => clearTimeout(t);
  }, [d, cargar]);

  // Los campos editables se llenan una sola vez, cuando el borrador está listo.
  useEffect(() => {
    if (preparado || !d?.resultado) return;
    setResumen(d.resultado.resumen);
    setDecisiones(d.resultado.decisiones.map((x, i) => ({ ...x, i, incluir: true })));
    setTareas(d.resultado.tareas.map((x, i) => ({ ...x, i, incluir: true })));
    setTitulo(d.titulo);
    setPreparado(true);
    pedir<Reunion[]>('/api/meetings').then(todas => {
      const cuando = new Date(d.fecha).getTime();
      const cercanas = todas.filter(m => Math.abs(new Date(m.date).getTime() - cuando) < 15 * 86_400_000)
        .sort((a, b) => Math.abs(new Date(a.date).getTime() - cuando) - Math.abs(new Date(b.date).getTime() - cuando));
      setReuniones(cercanas.slice(0, 40));
      // Si el borrador ya viene ligado a una reunión (bot enviado desde el calendario), queda preseleccionada.
      if (d.meetingId && cercanas.slice(0, 40).some(m => m.id === d.meetingId)) setDestino(d.meetingId);
    }).catch(() => setError('No pude cargar las reuniones; puedes crear una nueva.'));
  }, [d, preparado]);

  async function accion(cuerpo: Record<string, unknown>) {
    setOcupado(true); setError('');
    try {
      const r = await pedir<{ mensaje?: string }>(`/api/actas-borrador/${id}`, enviar(cuerpo));
      if (r.mensaje) setAviso(r.mensaje);
      await cargar(); onCambio();
    } catch (e) { setError(mensajeDe(e)); }
    finally { setOcupado(false); }
  }
  const descartar = () => { if (window.confirm('Se borrará el texto de la transcripción y el borrador. No se puede deshacer. ¿Descartar?')) void accion({ accion: 'descartar' }); };
  const aprobar = () => accion({
    accion: 'aprobar',
    ...(destino === 'nueva' ? { nueva: { titulo, tipo } } : { meetingId: destino }),
    edicion: {
      resumen,
      decisiones: decisiones.filter(x => x.incluir).map(x => ({ i: x.i, texto: x.texto })),
      tareas: tareas.filter(x => x.incluir).map(x => ({ i: x.i, texto: x.texto, responsable: x.responsable, fechaLimite: x.fechaLimite })),
    },
  });

  if (!d) return <div className={tarjeta}><p className="text-sm text-gray-400">{error || 'Cargando…'}</p></div>;
  const pendiente = d.estado === 'PENDIENTE';
  const sinRespaldo = d.resultado ? [...d.resultado.decisiones, ...d.resultado.tareas].filter(x => !x.respaldada).length : 0;
  const cambiar = <T extends { i: number }>(set: React.Dispatch<React.SetStateAction<T[]>>, i: number, v: Partial<T>) => set(l => l.map(x => (x.i === i ? { ...x, ...v } : x)));

  return (
    <div className={`${tarjeta} space-y-5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-white break-words">{d.titulo}</h2>
          <p className="text-[11px] text-[#7f8a9c]">{getDateFullUTC5(d.fecha)} · {getTimeStrUTC5(d.fecha)}{d.texto ? ` · ${d.texto.length.toLocaleString('es-CO')} caracteres` : ''}</p>
        </div>
        <Chip estado={d.detenido ? 'ERROR' : d.estado} />
      </div>

      {aviso && <p role="status" className="text-sm text-green-300">{aviso}</p>}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      {d.estado === 'PROCESANDO' && !d.detenido && (
        <div role="status">
          <p className="text-sm text-gray-300">{d.totalPartes && d.partesListas >= d.totalPartes ? 'Uniendo las partes…' : `Analizando: ${d.partesListas} de ${d.totalPartes || '…'} partes listas.`}</p>
          <p className="text-[11px] text-[#7f8a9c] mt-1">Puedes salir de esta pantalla; el análisis sigue en el servidor.</p>
        </div>
      )}
      {(d.estado === 'ERROR' || d.estado === 'EN_COLA' || d.detenido) && (
        <div className="space-y-2">
          <p className="text-sm text-red-300">{d.detenido ? 'El análisis se detuvo sin terminar.' : d.error || 'El análisis no ha empezado.'}</p>
          <p className="text-[11px] text-[#7f8a9c]">No hay borrador incompleto para aprobar. Al reintentar se continúa desde la última parte terminada.</p>
          <div className="flex gap-2"><button disabled={ocupado} onClick={() => { void accion({ accion: 'reintentar' }); }} className={primario}>Reintentar</button><button disabled={ocupado} onClick={descartar} className={secundario}>Descartar</button></div>
        </div>
      )}

      {d.resultado && preparado && (
        <>
          {pendiente && sinRespaldo > 0 && <p className="text-sm text-amber-300">{sinRespaldo} punto(s) sin cita verificada. Están marcados abajo.</p>}
          <p className="text-[11px] text-[#7f8a9c]">Texto analizado completo ({d.resultado.partes} {d.resultado.partes === 1 ? 'parte' : 'partes'}).La cita verificada confirma que la frase está en la transcripción, no que el punto esté bien interpretado.</p>

          <section>
            <h3 className="text-sm font-semibold text-white mb-2">Resumen</h3>
            <textarea aria-label="Resumen" value={resumen} onChange={e => setResumen(e.target.value)} disabled={!pendiente} rows={8} className={`${campo} resize-y`} />
          </section>
          {d.resultado.temas.length > 0 && <section><h3 className="text-sm font-semibold text-white mb-2">Temas tratados</h3><ul className="list-disc pl-5 text-sm text-gray-300 space-y-1">{d.resultado.temas.map((t, i) => <li key={i}>{t}</li>)}</ul></section>}

          <section>
            <h3 className="text-sm font-semibold text-white mb-2">Decisiones ({decisiones.filter(x => x.incluir).length})</h3>
            {!decisiones.length && <p className="text-sm text-[#7f8a9c]">No se identificaron decisiones.</p>}
            <ul className="space-y-3">{decisiones.map(x => (
              <li key={x.i} className={`flex gap-2 ${x.incluir ? '' : 'opacity-50'}`}>
                {pendiente && <input type="checkbox" aria-label="Incluir esta decisión" checked={x.incluir} onChange={e => cambiar(setDecisiones, x.i, { incluir: e.target.checked })} className="mt-3 accent-orange-600" />}
                <div className="flex-1 min-w-0">
                  <textarea aria-label="Decisión" value={x.texto} onChange={e => cambiar(setDecisiones, x.i, { texto: e.target.value })} disabled={!pendiente} rows={2} className={`${campo} resize-y`} />
                  <Respaldo p={x} />
                </div>
              </li>
            ))}</ul>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-white mb-2">Tareas ({tareas.filter(x => x.incluir).length})</h3>
            {!tareas.length && <p className="text-sm text-[#7f8a9c]">No se identificaron tareas.</p>}
            <ul className="space-y-4">{tareas.map(x => (
              <li key={x.i} className={`flex gap-2 ${x.incluir ? '' : 'opacity-50'}`}>
                {pendiente && <input type="checkbox" aria-label="Incluir esta tarea" checked={x.incluir} onChange={e => cambiar(setTareas, x.i, { incluir: e.target.checked })} className="mt-3 accent-orange-600" />}
                <div className="flex-1 min-w-0">
                  <textarea aria-label="Tarea" value={x.texto} onChange={e => cambiar(setTareas, x.i, { texto: e.target.value })} disabled={!pendiente} rows={2} className={`${campo} resize-y`} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                    <input aria-label="Responsable" placeholder="Responsable por confirmar" value={x.responsable} onChange={e => cambiar(setTareas, x.i, { responsable: e.target.value })} disabled={!pendiente} className={campo} />
                    <input aria-label="Fecha límite" type="date" value={x.fechaLimite} onChange={e => cambiar(setTareas, x.i, { fechaLimite: e.target.value })} disabled={!pendiente} className={campo} style={{ colorScheme: 'dark' }} />
                  </div>
                  <Respaldo p={x} />
                </div>
              </li>
            ))}</ul>
          </section>

          {d.resultado.dudas.length > 0 && <section><h3 className="text-sm font-semibold text-white mb-2">Por confirmar</h3><ul className="list-disc pl-5 text-sm text-amber-200/90 space-y-1">{d.resultado.dudas.map((t, i) => <li key={i}>{t}</li>)}</ul></section>}

          {d.texto && <details><summary className="cursor-pointer text-sm text-gray-400 hover:text-white">Ver la transcripción completa</summary><pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap text-xs text-gray-300 font-sans">{d.texto}</pre></details>}

          {pendiente && (
            <section className="border-t border-white/10 pt-4 space-y-3">
              <label className="block text-xs text-gray-300">¿A qué reunión pertenece?
                <select value={destino} onChange={e => setDestino(e.target.value)} className={`${campo} mt-1`} style={{ colorScheme: 'dark' }}>
                  <option value="">Elige una opción</option>
                  <option value="nueva">Crear una reunión nueva</option>
                  {reuniones.map(m => <option key={m.id} value={m.id}>{getDateStrUTC5(m.date)} {getTimeStrUTC5(m.date)} · {m.title}</option>)}
                </select>
              </label>
              {destino === 'nueva' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input aria-label="Título de la reunión nueva" value={titulo} onChange={e => setTitulo(e.target.value)} className={campo} />
                  <select aria-label="Tipo de reunión" value={tipo} onChange={e => setTipo(e.target.value)} className={campo} style={{ colorScheme: 'dark' }}>{TIPOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button onClick={() => { void aprobar(); }} disabled={ocupado || !destino || (destino === 'nueva' && !titulo.trim())} className={primario}>{ocupado ? 'Guardando…' : 'Aprobar y guardar'}</button>
                <button onClick={descartar} disabled={ocupado} className={secundario}>Descartar</button>
              </div>
              <p className="text-[11px] text-[#7f8a9c]">Si tienes esa reunión abierta en otra pestaña, ciérrala antes de aprobar para que su autoguardado no borre el acta.</p>
            </section>
          )}
          {d.estado === 'APROBADA' && <p className="text-sm text-green-300">Aprobada por {d.resueltoPor}. La encuentras en Reuniones, en el hub de esa reunión.</p>}
        </>
      )}
      {d.estado === 'DESCARTADA' && <p className="text-sm text-gray-400">Descartada por {d.resueltoPor}. El texto se borró.</p>}
    </div>
  );
}
