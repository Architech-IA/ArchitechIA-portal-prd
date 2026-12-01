import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { parseUTC5 } from '@/lib/timezone';
import { MAX_TEXTO } from '@/lib/actasTranscripcion/nucleo';
import { huellaDe, iniciarProceso, SIN_AVANCE_MS } from '@/lib/actasTranscripcion/servicio';
import { persona } from '@/lib/actasTranscripcion/sesion';

export async function GET(request: NextRequest) {
  if (!(await persona(request))) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const filas = await prisma.actaBorrador.findMany({
    orderBy: { createdAt: 'desc' }, take: 50,
    select: { id: true, titulo: true, fecha: true, estado: true, totalPartes: true, error: true, meetingId: true, creadoPor: true, resueltoPor: true, createdAt: true, updatedAt: true },
  });
  return NextResponse.json(filas.map(f => ({ ...f, detenido: f.estado === 'PROCESANDO' && Date.now() - f.updatedAt.getTime() > SIN_AVANCE_MS })));
}

export async function POST(request: NextRequest) {
  const quien = await persona(request);
  if (!quien) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (quien.rol === 'REVISOR') return NextResponse.json({ error: 'El rol Revisor es de solo lectura.' }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const titulo = typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 200) : '';
  const texto = typeof body.texto === 'string' ? body.texto.split('\u0000').join('').trim() : '';
  const fecha = typeof body.fecha === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.fecha) ? parseUTC5(body.fecha) : null;
  if (!titulo || !fecha || Number.isNaN(fecha.getTime())) return NextResponse.json({ error: 'Escribe el título y la fecha de la reunión.' }, { status: 400 });
  if (texto.length < 200) return NextResponse.json({ error: 'La transcripción es demasiado corta (mínimo 200 caracteres).' }, { status: 400 });
  if (texto.length > MAX_TEXTO) return NextResponse.json({ error: `La transcripción supera los ${MAX_TEXTO.toLocaleString('es-CO')} caracteres. No se cargó nada.` }, { status: 413 });

  const huella = huellaDe(texto);
  const igual = await prisma.actaBorrador.findFirst({ where: { huella, estado: { not: 'DESCARTADA' } }, select: { id: true } });
  if (igual) return NextResponse.json({ error: 'Esa transcripción ya está cargada.', id: igual.id }, { status: 409 });

  const b = await prisma.actaBorrador.create({ data: { titulo, fecha, texto, huella, origen: 'MANUAL', creadoPor: quien.nombre }, select: { id: true } });
  await iniciarProceso(b.id);
  return NextResponse.json({ id: b.id }, { status: 201 });
}
