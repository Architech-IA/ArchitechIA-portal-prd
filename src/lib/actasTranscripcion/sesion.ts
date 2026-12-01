import { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { prisma } from '@/lib/prisma';

// Solo personas con sesión (no vale la clave interna): estas rutas muestran transcripciones y aprueban actas.
export async function persona(request: NextRequest): Promise<{ id: string; nombre: string; rol: string } | null> {
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  const email = typeof token?.email === 'string' ? token.email : '';
  if (!email) return null;
  const u = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, role: true } });
  return u ? { id: u.id, nombre: u.name, rol: String(u.role) } : null;
}
