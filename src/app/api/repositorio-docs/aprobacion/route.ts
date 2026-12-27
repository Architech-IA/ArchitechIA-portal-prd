import { NextRequest, NextResponse } from 'next/server';
import { usuarioActual, NO_AUTENTICADO } from '@/lib/proyectos/auth';
import { aprobar, estado } from '@/lib/documentos/aprobacion';

export const dynamic = 'force-dynamic';

// GET ?solucionId=: aprobación y último envío de la propuesta comercial del proyecto.
export async function GET(req: NextRequest) {
  const u = await usuarioActual(req);
  if (!u) return NO_AUTENTICADO();
  const id = req.nextUrl.searchParams.get('solucionId');
  if (!id) return NextResponse.json({ error: 'Falta el proyecto.' }, { status: 400 });
  return NextResponse.json(await estado(id, u.id));
}

// POST { solucionId, version, valor, nota? }: un administrador aprueba esa versión con su valor. La clave interna de automatizaciones no puede.
export async function POST(req: NextRequest) {
  const u = await usuarioActual(req);
  if (!u || u.sistema) return NO_AUTENTICADO();
  const b = await req.json().catch(() => ({})) as Record<string, unknown>;
  if (typeof b.solucionId !== 'string' || !Number.isInteger(b.version) || typeof b.valor !== 'number') return NextResponse.json({ error: 'Falta el proyecto, la versión o el valor.' }, { status: 400 });
  const r = await aprobar({ solucionId: b.solucionId, version: b.version as number, valor: b.valor, nota: typeof b.nota === 'string' ? b.nota : undefined, usuario: { id: u.id, nombre: u.nombre } });
  return r.ok ? NextResponse.json(await estado(b.solucionId, u.id)) : NextResponse.json({ error: r.error }, { status: 400 });
}
