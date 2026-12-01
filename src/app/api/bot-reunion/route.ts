import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { parseUTC5 } from '@/lib/timezone';
import { persona } from '@/lib/actasTranscripcion/sesion';
import { enlaceMeet } from '../../../../bot-reunion/nucleo';

export async function GET(request: NextRequest) {
  if (!(await persona(request))) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  return NextResponse.json(await prisma.botReunion.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }));
}

export async function POST(request: NextRequest) {
  const quien = await persona(request);
  if (!quien) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (quien.rol === 'REVISOR') return NextResponse.json({ error: 'El rol Revisor es de solo lectura.' }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const enlace = enlaceMeet(body.enlace) as string | null;
  const titulo = typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 200) : '';
  if (!enlace) return NextResponse.json({ error: 'Pega un enlace de Google Meet (https://meet.google.com/abc-defg-hij).' }, { status: 400 });
  if (!titulo) return NextResponse.json({ error: 'Escribe el título de la reunión.' }, { status: 400 });
  if (body.consentimiento !== true) return NextResponse.json({ error: 'Confirma que los participantes sabrán que se graba.' }, { status: 400 });

  let cuando = new Date();
  if (body.cuando) {
    if (typeof body.cuando !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.cuando)) return NextResponse.json({ error: 'La fecha no es válida.' }, { status: 400 });
    cuando = parseUTC5(body.cuando);
    if (!(cuando.getTime() > Date.now() - 10 * 60_000) || cuando.getTime() > Date.now() + 90 * 86_400_000) {
      return NextResponse.json({ error: 'La hora debe ser de ahora a 90 días.' }, { status: 400 });
    }
  }
  let meetingId: string | null = null;
  if (typeof body.meetingId === 'string' && body.meetingId) {
    meetingId = (await prisma.meeting.findUnique({ where: { id: body.meetingId }, select: { id: true } }))?.id ?? null;
  }
  const igual = await prisma.botReunion.findFirst({
    where: { enlace, estado: { in: ['PROGRAMADO', 'ENTRANDO', 'ESPERANDO', 'GRABANDO'] }, programadoPara: { gt: new Date(cuando.getTime() - 3600_000), lt: new Date(cuando.getTime() + 3600_000) } },
    select: { id: true },
  });
  if (igual) return NextResponse.json({ error: 'Ya hay una solicitud activa para esa reunión.' }, { status: 409 });

  const b = await prisma.botReunion.create({ data: { enlace, titulo, programadoPara: cuando, meetingId, creadoPor: quien.nombre }, select: { id: true } });
  return NextResponse.json(b, { status: 201 });
}
