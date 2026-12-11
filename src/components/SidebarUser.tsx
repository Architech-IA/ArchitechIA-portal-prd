'use client';

import FotoUsuario from '@/components/FotoUsuario';
import { useEffect, useState } from 'react';

const URL_APP_ESCRITORIO = '/descargas/escritorio/ArchiTechIA-Portal-Setup.exe';
import { useSession, signOut } from 'next-auth/react';

const ROLE_LABELS: Record<string, string> = {
  ADMIN:                     'Administrador',
  GERENTE_COMERCIAL:         'Gerente Comercial',
  GERENTE_ADMINISTRATIVO:    'Gerente Administrativo',
  GERENTE_OPERACIONES:       'Gerente de Operaciones',
  ARQUITECTO_SOLUCIONES:     'Arquitecto de Soluciones',
  PARTNER:                   'Socio',
  COLLABORATOR:              'Colaborador',
  SUPERADMIN:                'Super Admin',
};

async function logLogout(userId: string, email: string) {
  try {
    await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, email, action: 'LOGOUT', success: true }),
    });
  } catch {}
}

const avatarStyle = {
  background: '#FF5A00',
  boxShadow:  '0 0 10px rgba(255,90,0,0.25)',
} as const;

export default function SidebarUser({ collapsed = false }: { collapsed?: boolean }) {
  const { data: session } = useSession();

  const name    = session?.user?.name  ?? 'Usuario';
  const email   = session?.user?.email ?? '';
  const role    = (session?.user as { role?: string })?.role ?? '';
  const userId  = (session?.user as { id?: string })?.id ?? '';
  const avatarSesion = (session?.user as { avatar?: string | null })?.avatar ?? null;
  // La sesión guarda la foto del momento del login: se lee la actual del perfil para no exigir volver a entrar.
  const [avatarPerfil, setAvatarPerfil] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!session?.user) return;
    fetch('/api/profile').then(r => (r.ok ? r.json() : null)).then(d => { if (d && 'avatar' in d) setAvatarPerfil(d.avatar ?? null) }).catch(() => {});
  }, [session?.user]);
  const avatar  = avatarPerfil !== undefined ? avatarPerfil : avatarSesion;
  const initials = name
    .split(' ')
    .filter(w => w.length > 0)
    .slice(0, 2)
    .map(w => w.charAt(0).toUpperCase())
    .join('');

  const handleLogout = async () => {
    await logLogout(userId, email);
    signOut({ callbackUrl: '/login' });
  };

  const Avatar = ({ size = 32 }: { size?: number }) => (
    <div
      className="rounded-full border-2 border-orange-500/70 flex items-center justify-center overflow-hidden flex-shrink-0"
      style={{ width: size, height: size, ...avatarStyle }}
    >
      <FotoUsuario src={avatar} alt={name} className="w-full h-full object-cover">
        <span className="font-semibold text-white" style={{ fontSize: size * 0.36 }}>{initials}</span>
      </FotoUsuario>
    </div>
  );

  const [ofrecerApp, setOfrecerApp] = useState(false);
  useEffect(() => {
    const w = window as unknown as { architechiaDesktop?: unknown };
    setOfrecerApp(/Windows/i.test(navigator.userAgent) && !w.architechiaDesktop);
  }, []);
  const AYUDA_APP = 'App de escritorio para Windows. Se actualiza sola. Si Windows muestra «Windows protegió su PC», pulsa «Más información» y luego «Ejecutar de todas formas».';
  const DescargaIcon = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />
    </svg>
  );

  const LogoutIcon = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
    </svg>
  );

  if (collapsed) {
    return (
      <div
        className="p-2 flex flex-col items-center gap-2"
        style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
      >
        {ofrecerApp && (
          <a href={URL_APP_ESCRITORIO} title={AYUDA_APP} aria-label="Descargar app de escritorio"
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-all"
            style={{ color: '#FF7A2F', background: 'rgba(255,122,47,0.08)' }}>
            <DescargaIcon />
          </a>
        )}
        <div title={`${name} — ${ROLE_LABELS[role] ?? role}`}>
          <Avatar size={34} />
        </div>
        <button
          onClick={handleLogout}
          title="Cerrar sesión"
          className="w-8 h-8 rounded-lg flex items-center justify-center transition-all"
          style={{ color: '#7f8a9c' }}
          onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.color = '#f87171'; el.style.background = 'rgba(239,68,68,0.1)'; }}
          onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.color = '#475569'; el.style.background = 'transparent'; }}
        >
          <LogoutIcon />
        </button>
      </div>
    );
  }

  return (
    <div className="px-3 py-3" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
      {ofrecerApp && (
        <a href={URL_APP_ESCRITORIO} title={AYUDA_APP}
          className="flex items-center gap-2 mb-2.5 px-2.5 py-2 rounded-lg transition-all"
          style={{ fontSize: '11.5px', fontWeight: 500, color: '#FF7A2F', background: 'rgba(255,122,47,0.08)', border: '1px solid rgba(255,122,47,0.18)' }}>
          <DescargaIcon />
          <span className="flex-1 truncate">Descargar app de escritorio</span>
          <span style={{ fontSize: '10px', color: '#7f8a9c' }}>Windows</span>
        </a>
      )}
      <div className="flex items-center gap-2.5 px-1">
        <Avatar size={32} />
        <div className="flex-1 min-w-0">
          <p className="truncate" style={{ fontSize: '12px', fontWeight: 500, color: '#e2e8f0', lineHeight: 1.3 }}>
            {name}
          </p>
          <p className="truncate" style={{ fontSize: '10.5px', fontWeight: 300, color: '#7f8a9c', lineHeight: 1.3 }}>
            {ROLE_LABELS[role] ?? email}
          </p>
        </div>
        <button
          onClick={handleLogout}
          title="Cerrar sesión"
          className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 transition-all"
          style={{ color: '#7f8a9c' }}
          onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.color = '#f87171'; el.style.background = 'rgba(239,68,68,0.1)'; }}
          onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.color = '#475569'; el.style.background = 'transparent'; }}
        >
          <LogoutIcon />
        </button>
      </div>
    </div>
  );
}
