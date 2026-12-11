import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { aplicarEdicion, type Resultado } from '@/lib/actasTranscripcion/nucleo';
import { aprobar, iniciarProceso, SIN_AVANCE_MS } from '@/lib/actasTranscripcion/servicio';
import { persona } from '@/lib/actasTranscripcion/sesion';

type Ctx = { params: Promise<{ id: string }> };
const TIPOS = ['INTERNAL_DAILY', 'INTERNAL_WORKSHOP', 'COMMERCIAL', 'ADVISORY', 'PROVIDER', 'PROJECT'];

export async function GET(request: NextRequest, { params }: Ctx) {
  if (!(await persona(request))) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const { id } = await params;
  const b = await prisma.actaBorrador.findUnique({ where: { id } });
  if (!b) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const { partes, intento: _intento, huella: _huella, ...resto } = b;
  return NextResponse.json({
    ...resto,
    partesListas: Array.isArray(partes) ? partes.length : 0,
    detenido: b.estado === 'PROCESANDO' && Date.now() - b.updatedAt.getTime() > SIN_AVANCE_MS,
  });
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const quien = await persona(request);
  if (!quien) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (quien.rol === 'REVISOR') return NextResponse.json({ error: 'El rol Revisor es de solo lectura.' }, { status: 403 });
  const { id } = await params;
  const body = await request.json().catch(() => ({}));

  if (body.accion === 'reintentar') {
    return (await iniciarProceso(id))
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: 'Este borrador no se puede reintentar ahora.' }, { status: 409 });
  }

  if (body.accion === 'descartar') {
    // Al descartar se borra el texto y lo extraído: solo queda el registro de quién lo descartó.
    const n = await prisma.$executeRaw`update "ActaBorrador" set estado = 'DESCARTADA', texto = '', partes = null, resultado = null, "resueltoPor" = ${quien.nombre}, "resueltoAt" = timezone('utc', now()), "updatedAt" = timezone('utc', now()) where id = ${id} and estado <> 'APROBADA' and estado <> 'DESCARTADA'`;
    return n === 1 ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Ya estaba aprobado o descartado.' }, { status: 409 });
  }

  if (body.accion === 'aprobar') {
    const b = await prisma.actaBorrador.findUnique({ where: { id }, select: { estado: true, resultado: true } });
    if (!b || b.estado !== 'PENDIENTE' || !b.resultado) return NextResponse.json({ error: 'Este borrador no está pendiente.' }, { status: 409 });
    const final = aplicarEdicion(b.resultado as unknown as Resultado, body.edicion);
    const meetingId = typeof body.meetingId === 'string' ? body.meetingId : '';
    const nueva = body.nueva && typeof body.nueva.titulo === 'string' && TIPOS.includes(body.nueva.tipo) ? { titulo: body.nueva.titulo, tipo: body.nueva.tipo as string } : undefined;
    try {
      return NextResponse.json(await aprobar(id, { meetingId, nueva }, final, quien));
    } catch (e) {
      console.error('[actas] no se pudo aprobar:', e);
      return NextResponse.json({ error: e instanceof Error ? e.message.slice(0, 300) : 'No se pudo guardar' }, { status: 409 });
    }
  }

  return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
}
