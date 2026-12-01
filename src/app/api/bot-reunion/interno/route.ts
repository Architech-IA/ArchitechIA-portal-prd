import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { MAX_TEXTO } from '@/lib/actasTranscripcion/nucleo';
import { huellaDe, iniciarProceso } from '@/lib/actasTranscripcion/servicio';

// Solo para el servicio del bot (clave interna): entrega la transcripción y crea el borrador.
function esElServicio(request: NextRequest): boolean {
  const dada = Buffer.from(request.headers.get('x-api-key') || '');
  const real = Buffer.from(process.env.INTERNAL_API_KEY || '');
  return real.length > 0 && dada.length === real.length && timingSafeEqual(dada, real);
}

export async function POST(request: NextRequest) {
  if (!esElServicio(request)) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const texto = typeof body.texto === 'string' ? body.texto.split('\u0000').join('').trim() : '';
  const b = typeof body.botId === 'string' ? await prisma.botReunion.findUnique({ where: { id: body.botId } }) : null;
  if (!b) return NextResponse.json({ error: 'No existe esa solicitud.' }, { status: 404 });
  if (b.borradorId) return NextResponse.json({ borradorId: b.borradorId });
  if (texto.length < 200 || texto.length > MAX_TEXTO) return NextResponse.json({ error: 'Texto fuera de los límites.' }, { status: 400 });

  const borradorId = await prisma.$transaction(async tx => {
    const nuevo = await tx.actaBorrador.create({
      data: { titulo: b.titulo, fecha: b.entroAt ?? b.programadoPara, texto, huella: huellaDe(texto), origen: 'BOT', meetingId: b.meetingId, creadoPor: b.creadoPor },
      select: { id: true },
    });
    await tx.botReunion.update({ where: { id: b.id }, data: { borradorId: nuevo.id, estado: 'LISTO' } });
    return nuevo.id;
  });
  await iniciarProceso(borradorId);
  return NextResponse.json({ borradorId }, { status: 201 });
}
