'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getDateFullUTC5, getTimeStrUTC5, getDateStrUTC5 } from '@/lib/timezone';

interface Solicitud { id: string; titulo: string; enlace: string; estado: string; detalle: string | null; programadoPara: string; segundosAudio: number; borradorId: string | null; pedirSalir: boolean; tieneAudio: boolean }
interface Reunion { id: string; title: string; date: string; link?: string | null }

const ESTADOS: Record<string, [string, string]> = {
  PROGRAMADO: ['Programado', 'bg-white/10 text-gray-300'], ENTRANDO: ['Entrando', 'bg-blue-500/20 text-blue-300'],
  ESPERANDO: ['Esperando que lo admitan', 'bg-amber-500/20 text-amber-300'], GRABANDO: ['Grabando', 'bg-red-500/20 text-red-300'],
  POR_TRANSCRIBIR: ['En cola para transcribir', 'bg-blue-500/20 text-blue-300'], TRANSCRIBIENDO: ['Transcribiendo', 'bg-blue-500/20 text-blue-300'],
  LISTO: ['Listo', 'bg-green-500/20 text-green-300'], ERROR: ['Con error', 'bg-red-500/20 text-red-300'], CANCELADO: ['Cancelado', 'bg-white/10 text-gray-400'],
};
const ACTIVOS = ['PROGRAMADO', 'ENTRANDO', 'ESPERANDO', 'GRABANDO', 'POR_TRANSCRIBIR', 'TRANSCRIBIENDO'];

const campo = 'w-full rounded-lg bg-white/[0.04] border border-white/10 px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-orange-500/60';
const btn = 'px-3 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50';
const secundario = `${btn} border border-white/10 text-gray-300 hover:bg-white/[0.06]`;

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || `Error ${res.status}`);
  return d as T;
}
const enviar = (cuerpo: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : 'Algo falló');

export default function BotReunion({ onBorrador, onVer }: { onBorrador: () => void; onVer: (id: string) => void }) {
  const [lista, setLista] = useState<Solicitud[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [reuniones, setReuniones] = useState<Reunion[]>([]);
  const [enlace, setEnlace] = useState('');
  const [titulo, setTitulo] = useState('');
  const [cuando, setCuando] = useState('');
  const [meetingId, setMeetingId] = useState('');
  const [acepto, setAcepto] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const listos = useRef('');

  const cargar = useCallback(async () => {
    try {
      const l = await pedir<Solicitud[]>('/api/bot-reunion');
      setLista(l);
      const ahora = l.filter(x => x.borradorId).map(x => x.borradorId).join();
      if (ahora !== listos.current) { listos.current = ahora; onBorrador(); }
    } catch (e) { setError(mensajeDe(e)); }
  }, [onBorrador]);
  useEffect(() => { void cargar(); }, [cargar]);
  const activas = lista.some(x => ACTIVOS.includes(x.estado));
  useEffect(() => {
    if (!activas) return;
    const t = setInterval(() => { void cargar(); }, 5000);
    return () => clearInterval(t);
  }, [activas, cargar]);

  // Reuniones del calendario que ya tienen enlace de Meet.
  useEffect(() => {
    if (!abierto) return;
    pedir<Reunion[]>('/api/meetings').then(todas => setReuniones(todas
      .filter(m => m.link?.includes('meet.google.com/') && new Date(m.date).getTime() > Date.now() - 2 * 3600_000)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, 30))).catch(() => {});
  }, [abierto]);

  function elegir(id: string) {
    setMeetingId(id);
    const m = reuniones.find(x => x.id === id);
    if (!m) return;
    setTitulo(m.title);
    setEnlace(m.link || '');
    setCuando(new Date(m.date).getTime() > Date.now() + 120_000 ? `${getDateStrUTC5(m.date)}T${getTimeStrUTC5(m.date)}` : '');
    setAcepto(false);
  }
  async function crear() {
    setEnviando(true); setError('');
    try {
      await pedir('/api/bot-reunion', enviar({ enlace, titulo, cuando, meetingId, consentimiento: acepto }));
      setEnlace(''); setTitulo(''); setCuando(''); setMeetingId(''); setAcepto(false);
      await cargar();
    } catch (e) { setError(mensajeDe(e)); }
    finally { setEnviando(false); }
  }
  async function accion(id: string, a: string) {
    setError('');
    try { await pedir(`/api/bot-reunion/${id}`, enviar({ accion: a })); } catch (e) { setError(mensajeDe(e)); }
    await cargar();
  }

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.02] p-4 mb-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-white">Bot para Google Meet <span className="ml-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">En pruebas</span></h2>
          <p className="text-[11px] text-[#7f8a9c]">Entra como «Notas ArchiTechIA (graba audio)». Alguien debe admitirlo. La transcripción se hace al terminar.</p>
        </div>
        <button onClick={() => setAbierto(v => !v)} aria-expanded={abierto} className={secundario}>{abierto ? 'Ocultar' : 'Enviar el bot'}</button>
      </div>

      {abierto && (
        <div className="mt-3 space-y-3">
          {reuniones.length > 0 && (
            <label className="block text-xs text-gray-300">Tomar de una reunión del calendario (opcional)
              <select value={meetingId} onChange={e => elegir(e.target.value)} className={`${campo} mt-1`} style={{ colorScheme: 'dark' }}>
                <option value="">Escribir los datos a mano</option>
                {reuniones.map(m => <option key={m.id} value={m.id}>{getDateStrUTC5(m.date)} {getTimeStrUTC5(m.date)} · {m.title}</option>)}
              </select>
            </label>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="text-xs text-gray-300">Enlace de Meet<input value={enlace} onChange={e => setEnlace(e.target.value)} placeholder="https://meet.google.com/abc-defg-hij" className={`${campo} mt-1`} /></label>
            <label className="text-xs text-gray-300">Título para el acta<input value={titulo} onChange={e => setTitulo(e.target.value)} className={`${campo} mt-1`} /></label>
            <label className="text-xs text-gray-300">Cuándo entra (vacío: ahora)<input type="datetime-local" value={cuando} onChange={e => setCuando(e.target.value)} className={`${campo} mt-1`} style={{ colorScheme: 'dark' }} /></label>
          </div>
          <label className="flex items-start gap-2 text-sm text-gray-300">
            <input type="checkbox" checked={acepto} onChange={e => setAcepto(e.target.checked)} className="mt-1 accent-orange-600" />
            Los participantes sabrán que se graba antes de admitir al bot y están de acuerdo.
          </label>
          <button onClick={() => { void crear(); }} disabled={enviando || !enlace.trim() || !titulo.trim() || !acepto} className={`${btn} bg-orange-600 hover:bg-orange-500 text-white`}>{enviando ? 'Enviando…' : cuando ? 'Programar el bot' : 'Enviar el bot ahora'}</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-400 mt-2">{error}</p>}

      {lista.length > 0 && (
        <ul className="mt-3 divide-y divide-white/5">
          {lista.slice(0, abierto || activas ? 8 : 3).map(x => {
            const [nombre, color] = ESTADOS[x.estado] ?? [x.estado, 'bg-white/10 text-gray-300'];
            const atrasado = x.estado === 'PROGRAMADO' && Date.now() - new Date(x.programadoPara).getTime() > 3 * 60_000;
            return (
              <li key={x.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-sm text-white break-words min-w-0">{x.titulo}</span>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${color}`}>{x.pedirSalir && ['ENTRANDO', 'ESPERANDO', 'GRABANDO'].includes(x.estado) ? 'Saliendo' : nombre}</span>
                <span className="text-[11px] text-[#7f8a9c]">{getDateFullUTC5(x.programadoPara)} · {getTimeStrUTC5(x.programadoPara)}{x.segundosAudio > 0 ? ` · ${Math.ceil(x.segundosAudio / 60)} min grabados` : ''}</span>
                <span className="ml-auto flex gap-2">
                  {['PROGRAMADO', 'ENTRANDO', 'ESPERANDO', 'GRABANDO'].includes(x.estado) && <button disabled={x.pedirSalir} onClick={() => { void accion(x.id, 'detener'); }} className={secundario}>{x.estado === 'PROGRAMADO' ? 'Cancelar' : 'Sacar el bot'}</button>}
                  {['ERROR', 'CANCELADO'].includes(x.estado) && <button onClick={() => { void accion(x.id, 'reintentar'); }} className={secundario}>{x.tieneAudio ? 'Reintentar transcripción' : 'Enviar de nuevo'}</button>}
                  {x.borradorId && <button onClick={() => onVer(x.borradorId!)} className={secundario}>Ver borrador</button>}
                </span>
                {(x.detalle || atrasado) && <p className="basis-full text-[11px] text-[#7f8a9c]">{atrasado ? 'Está esperando turno: el bot graba una reunión a la vez. Si no hay otra en curso, el servicio puede estar detenido.' : x.detalle}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
