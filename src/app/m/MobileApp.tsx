'use client';

import { useCallback, useEffect, useState } from 'react';

type Tab = 'inicio' | 'tareas' | 'agenda' | 'leads';

interface Tarea { id: string; title: string; description: string | null; priority: string; status: string; points: number | null; solucion: { nombre: string } | null }
interface Reunion { id: string; title: string; type: string; date: string; endDate: string | null; location: string | null; link: string | null; status: string }
interface Lead { id: string; companyName: string; contactName: string; status: string; estimatedValue: number; updatedAt: string }
interface Datos {
  user: { name: string; email: string };
  kpis: { leadsActivos: number; proyectos: number; backlogPendientes: number; backlogInProgress: number; reunionesPróximas: number; pipelineValue: number };
  myBacklog: Tarea[]; upcomingMeetings: Reunion[]; myLeads: Lead[];
}

const ESTADO: Record<string, string> = { BACKLOG: 'Pendiente', IN_PROGRESS: 'En progreso', REVIEW: 'En revisión', DONE: 'Listo' };
const PRIORIDAD: Record<string, string> = { LOW: 'Baja', MEDIUM: 'Media', HIGH: 'Alta', CRITICAL: 'Crítica' };
const COLOR_PRIO: Record<string, string> = { LOW: '#64748b', MEDIUM: '#0ea5e9', HIGH: '#f59e0b', CRITICAL: '#ef4444' };
const TABS: { id: Tab; nombre: string; d: string }[] = [
  { id: 'inicio', nombre: 'Inicio', d: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z' },
  { id: 'tareas', nombre: 'Tareas', d: 'M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11' },
  { id: 'agenda', nombre: 'Agenda', d: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z' },
  { id: 'leads', nombre: 'Leads', d: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75' },
];

const moneda = (n: number) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n || 0);
const hora = (s: string) => new Date(s).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' });
const dia = (s: string) => new Date(s).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' });

const tarjeta: React.CSSProperties = { background: 'rgba(255,255,255,0.045)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, padding: 14 };

export default function MobileApp() {
  const [tab, setTab] = useState<Tab>('inicio');
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [abierta, setAbierta] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true); setError('');
    try {
      const r = await fetch('/api/dashboard/personal', { cache: 'no-store' });
      if (r.status === 401) { window.location.href = '/login?callbackUrl=/m'; return; }
      if (!r.ok) throw new Error(String(r.status));
      setD(await r.json());
    } catch { setError('No se pudieron cargar los datos. Revisa tu conexión.'); }
    setCargando(false);
  }, []);

  useEffect(() => {
    cargar();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    const v = () => { if (document.visibilityState === 'visible') cargar(); };
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, [cargar]);

  const nombre = d?.user?.name?.split(' ')[0] ?? '';

  return (
    <div style={{ color: '#e5e7eb', fontFamily: 'var(--font-inter), -apple-system, system-ui, sans-serif', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(76px + env(safe-area-inset-bottom))' }}>
      <header style={{ padding: '18px 16px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <p style={{ margin: 0, fontSize: 12, color: '#8b95a7' }}>{new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' })}</p>
          <h1 style={{ margin: '2px 0 0', fontSize: 22, fontWeight: 700 }}>{nombre ? `Hola, ${nombre}` : 'ArchiTechIA'}</h1>
        </div>
        <button onClick={cargar} aria-label="Actualizar" style={{ width: 44, height: 44, borderRadius: 14, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: '#e5e7eb' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: cargando ? 'giro 1s linear infinite' : undefined }}><path d="M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5" /></svg>
        </button>
      </header>
      <style>{'@keyframes giro{to{transform:rotate(360deg)}} button{cursor:pointer;-webkit-tap-highlight-color:transparent}'}</style>

      <main style={{ padding: '8px 16px', display: 'grid', gap: 12 }}>
        {error && <div style={{ ...tarjeta, borderColor: 'rgba(239,68,68,0.4)', color: '#fca5a5', fontSize: 14 }}>{error}</div>}
        {cargando && !d && [0, 1, 2].map(i => <div key={i} style={{ ...tarjeta, height: 84, opacity: 0.5 }} />)}

        {d && tab === 'inicio' && (<>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {[
              ['Tareas abiertas', d.kpis.backlogPendientes, 'tareas'],
              ['En progreso', d.kpis.backlogInProgress, 'tareas'],
              ['Reuniones (14 días)', d.kpis.reunionesPróximas, 'agenda'],
              ['Leads activos', d.kpis.leadsActivos, 'leads'],
            ].map(([t, v, ir]) => (
              <button key={t as string} onClick={() => setTab(ir as Tab)} style={{ ...tarjeta, textAlign: 'left', color: 'inherit' }}>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{v as number}</div>
                <div style={{ fontSize: 12, color: '#8b95a7', marginTop: 2 }}>{t as string}</div>
              </button>
            ))}
          </div>
          <div style={tarjeta}>
            <div style={{ fontSize: 12, color: '#8b95a7' }}>Valor del pipeline</div>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>{moneda(d.kpis.pipelineValue)}</div>
          </div>
          <h2 style={{ fontSize: 14, margin: '8px 0 0', color: '#8b95a7', fontWeight: 600 }}>Próxima reunión</h2>
          {d.upcomingMeetings[0] ? <FilaReunion r={d.upcomingMeetings[0]} /> : <p style={{ color: '#8b95a7', fontSize: 14, margin: 0 }}>Sin reuniones en los próximos 14 días.</p>}
          <h2 style={{ fontSize: 14, margin: '8px 0 0', color: '#8b95a7', fontWeight: 600 }}>En progreso</h2>
          {d.myBacklog.filter(t => t.status === 'IN_PROGRESS').slice(0, 3).map(t => <FilaTarea key={t.id} t={t} abierta={abierta === t.id} onToggle={() => setAbierta(abierta === t.id ? null : t.id)} />)}
          {!d.myBacklog.some(t => t.status === 'IN_PROGRESS') && <p style={{ color: '#8b95a7', fontSize: 14, margin: 0 }}>Nada en progreso ahora.</p>}
        </>)}

        {d && tab === 'tareas' && (<>
          {d.myBacklog.length === 0 && <p style={{ color: '#8b95a7', fontSize: 14 }}>No tienes tareas abiertas.</p>}
          {d.myBacklog.map(t => <FilaTarea key={t.id} t={t} abierta={abierta === t.id} onToggle={() => setAbierta(abierta === t.id ? null : t.id)} />)}
        </>)}

        {d && tab === 'agenda' && (<>
          {d.upcomingMeetings.length === 0 && <p style={{ color: '#8b95a7', fontSize: 14 }}>Sin reuniones en los próximos 14 días.</p>}
          {d.upcomingMeetings.map((r, i) => (
            <div key={r.id} style={{ display: 'grid', gap: 6 }}>
              {(i === 0 || dia(d.upcomingMeetings[i - 1].date) !== dia(r.date)) && <h2 style={{ fontSize: 13, margin: '6px 0 0', color: '#8b95a7', fontWeight: 600, textTransform: 'capitalize' }}>{dia(r.date)}</h2>}
              <FilaReunion r={r} />
            </div>
          ))}
        </>)}

        {d && tab === 'leads' && (<>
          {d.myLeads.length === 0 && <p style={{ color: '#8b95a7', fontSize: 14 }}>No tienes leads asignados.</p>}
          {d.myLeads.map(l => (
            <div key={l.id} style={tarjeta}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <strong style={{ fontSize: 15 }}>{l.companyName}</strong>
                <span style={{ fontSize: 13, color: '#FF8A4C', whiteSpace: 'nowrap' }}>{moneda(l.estimatedValue)}</span>
              </div>
              <div style={{ fontSize: 13, color: '#8b95a7', marginTop: 4 }}>{l.contactName} · {l.status}</div>
            </div>
          ))}
        </>)}

        <a href="/" style={{ textAlign: 'center', fontSize: 13, color: '#8b95a7', padding: 14, textDecoration: 'underline' }}>Abrir el portal completo</a>
      </main>

      <nav style={{ position: 'fixed', left: 0, right: 0, bottom: 0, display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', background: 'rgba(10,10,24,0.94)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', borderTop: '1px solid rgba(255,255,255,0.08)', paddingBottom: 'env(safe-area-inset-bottom)', zIndex: 10 }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => { setTab(t.id); window.scrollTo(0, 0); }} aria-current={tab === t.id ? 'page' : undefined}
            style={{ background: 'none', border: 0, minHeight: 56, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, color: tab === t.id ? '#FF5A00' : '#8b95a7', fontSize: 11, fontWeight: 600 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={t.d} /></svg>
            {t.nombre}
          </button>
        ))}
      </nav>
    </div>
  );
}

function FilaTarea({ t, abierta, onToggle }: { t: Tarea; abierta: boolean; onToggle: () => void }) {
  return (
    <button onClick={onToggle} style={{ ...tarjeta, textAlign: 'left', color: 'inherit', width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: COLOR_PRIO[t.priority] ?? '#64748b' }}>{PRIORIDAD[t.priority] ?? t.priority}</span>
        <span style={{ fontSize: 11, color: '#8b95a7' }}>· {ESTADO[t.status] ?? t.status}</span>
        {t.points ? <span style={{ fontSize: 11, color: '#8b95a7', marginLeft: 'auto' }}>{t.points} pts</span> : null}
      </div>
      <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>{t.title}</div>
      {t.solucion && <div style={{ fontSize: 12, color: '#8b95a7', marginTop: 4 }}>{t.solucion.nombre}</div>}
      {abierta && t.description && <p style={{ fontSize: 13, color: '#b6bfcc', margin: '10px 0 0', whiteSpace: 'pre-wrap' }}>{t.description}</p>}
    </button>
  );
}

function FilaReunion({ r }: { r: Reunion }) {
  return (
    <div style={tarjeta}>
      <div style={{ fontSize: 12, color: '#FF8A4C', fontWeight: 600 }}>{hora(r.date)}{r.endDate ? ` – ${hora(r.endDate)}` : ''}</div>
      <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{r.title}</div>
      {r.location && <div style={{ fontSize: 12, color: '#8b95a7', marginTop: 4 }}>{r.location}</div>}
      {r.link && <a href={r.link} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: 10, background: '#FF5A00', color: '#fff', borderRadius: 12, padding: '10px 16px', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>Unirse a la reunión</a>}
    </div>
  );
}
