import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { persona } from '@/lib/actasTranscripcion/sesion';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const quien = await persona(request);
  if (!quien) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (quien.rol === 'REVISOR') return NextResponse.json({ error: 'El rol Revisor es de solo lectura.' }, { status: 403 });
  const { id } = await params;
  const { accion } = await request.json().catch(() => ({ accion: '' }));
  const b = await prisma.botReunion.findUnique({ where: { id } });
  if (!b) return NextResponse.json({ error: 'No existe esa solicitud.' }, { status: 404 });

  // Cada cambio exige el estado esperado: el servicio puede haberlo movido entre tanto.
  let r = { count: 0 };
  if (accion === 'detener') {
    r = await prisma.botReunion.updateMany({ where: { id, estado: 'PROGRAMADO' }, data: { estado: 'CANCELADO', detalle: `Cancelado por ${quien.nombre}.` } });
    if (!r.count) r = await prisma.botReunion.updateMany({ where: { id, estado: { in: ['ENTRANDO', 'ESPERANDO', 'GRABANDO'] } }, data: { pedirSalir: true } });
  } else if (accion === 'reintentar') {
    r = await prisma.botReunion.updateMany({
      where: { id, estado: { in: ['ERROR', 'CANCELADO'] }, borradorId: null },
      data: b.tieneAudio
        ? { estado: 'POR_TRANSCRIBIR', detalle: null }
        : { estado: 'PROGRAMADO', programadoPara: new Date(), detalle: null, pedirSalir: false, entroAt: null, salioAt: null, segundosAudio: 0 },
    });
  } else return NextResponse.json({ error: 'Acción desconocida.' }, { status: 400 });

  if (!r.count) return NextResponse.json({ error: 'La solicitud ya cambió de estado; actualiza la pantalla.' }, { status: 409 });
  return NextResponse.json({ ok: true });
}
