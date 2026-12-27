// Propuesta comercial de la fase 5: un administrador aprueba una versión concreta del documento con su valor, y solo esa versión se puede registrar
// como enviada. Si el texto cambia después, la versión nueva se aprueba otra vez. Tabla PropuestaAprobacion (SQL 034 del motor).
import { prisma } from '@/lib/prisma';
import type { Res, Usuario } from './servicio';
import type { EstadoAprobacion } from './tipos';

export const FASE = 'propuesta';
export const CLAVE = 'propuesta_comercial';
export const requiereAprobacion = (fase: string, clave: string) => fase === FASE && clave === CLAVE;

export type Tx = Pick<typeof prisma, '$queryRaw' | '$executeRaw'>;
export interface Aprobacion { id: string; version: number; valor: number; nota: string | null; por: string; en: Date }

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`;

async function puedeAprobar(usuarioId: string): Promise<boolean> {
  const r = await prisma.$queryRaw<{ role: string }[]>`select role::text as role from "User" where id = ${usuarioId}`;
  return r[0]?.role === 'ADMIN' || r[0]?.role === 'SUPERADMIN';
}

// La última aprobación manda (sirve para corregir el valor antes de enviar).
export async function ultimaAprobacion(tx: Tx, solucionId: string): Promise<Aprobacion | null> {
  const r = await tx.$queryRaw<Aprobacion[]>`select id, version, valor::float8 as valor, nota, "aprobadoPorNombre" as por, "createdAt" as en from "PropuestaAprobacion"
    where "solucionId" = ${solucionId} and "faseClave" = ${FASE} and "entregableClave" = ${CLAVE} order by "createdAt" desc limit 1`;
  return r[0] ?? null;
}

export async function estado(solucionId: string, usuarioId: string): Promise<EstadoAprobacion> {
  const [a, envios, puede] = await Promise.all([
    ultimaAprobacion(prisma, solucionId),
    prisma.$queryRaw<{ id: string; version: number; valor: number; canal: string | null; en: Date; por: string | null }[]>`select id, "versionOrigen" as version, "valorPropuesta"::float8 as valor, canal, "enviadoEn" as en, "creadoPorNombre" as por
      from "Documento" where "solucionId" = ${solucionId} and "aprobacionId" is not null order by "createdAt" desc limit 1`,
    puedeAprobar(usuarioId),
  ]);
  return {
    puedeAprobar: puede,
    aprobacion: a ? { version: a.version, valor: a.valor, nota: a.nota, por: a.por, en: a.en.toISOString() } : null,
    envio: envios[0] ? { ...envios[0], en: envios[0].en.toISOString() } : null,
  };
}

export async function aprobar(p: { solucionId: string; version: number; valor: number; nota?: string; usuario: Usuario }): Promise<Res<true>> {
  if (!(await puedeAprobar(p.usuario.id))) return { ok: false, error: 'Solo un administrador puede aprobar la propuesta y su valor.' };
  if (!Number.isFinite(p.valor) || p.valor <= 0 || p.valor >= 1e13) return { ok: false, error: 'Escribe el valor de la propuesta en pesos, mayor que cero.' };
  return prisma.$transaction(async (tx): Promise<Res<true>> => {
    const d = (await tx.$queryRaw<{ version: number; contenido: string }[]>`select version, contenido from "ProyectoDocumento" where "solucionId" = ${p.solucionId} and "faseClave" = ${FASE} and "entregableClave" = ${CLAVE} for update`)[0];
    if (!d || !d.contenido.replace(/<[^>]+>|&nbsp;/g, '').trim()) return { ok: false, error: 'La propuesta está vacía: escríbela o impórtala antes de aprobarla.' };
    if (d.version !== p.version) return { ok: false, error: `La propuesta cambió y ya va en la versión ${d.version}. Recárgala y revísala antes de aprobar.` };
    await tx.$executeRaw`insert into "PropuestaAprobacion" ("solucionId", "faseClave", "entregableClave", version, valor, nota, "aprobadoPorId", "aprobadoPorNombre")
      values (${p.solucionId}, ${FASE}, ${CLAVE}, ${p.version}, ${p.valor}::numeric, ${p.nota?.trim().slice(0, 300) || null}, ${p.usuario.id}, ${p.usuario.nombre})`;
    return { ok: true, dato: true };
  });
}

// La aprobación que respalda el envío del texto actual, o por qué todavía no se puede enviar.
export async function aprobacionVigente(tx: Tx, solucionId: string, version: number): Promise<Res<Aprobacion>> {
  const a = await ultimaAprobacion(tx, solucionId);
  if (!a) return { ok: false, error: 'Un administrador debe aprobar esta versión y su valor antes de registrarla como enviada.' };
  if (a.version !== version) return { ok: false, error: `Se aprobó la versión ${a.version}, pero el texto ya va en la ${version}: hay que aprobar la versión actual antes de enviarla.` };
  return { ok: true, dato: a };
}

// El envío también queda en la propuesta del lead (la que ven Ventas y los tableros).
export async function propagarEnvio(tx: Tx, solucionId: string, titulo: string, a: Aprobacion, fecha: Date, usuario: Usuario) {
  const lead = (await tx.$queryRaw<{ leadId: string | null }[]>`select "leadId" from "Solucion" where id = ${solucionId}`)[0]?.leadId;
  if (lead) {
    const p = (await tx.$queryRaw<{ id: string; status: string }[]>`select id, status::text as status from "Proposal" where "leadId" = ${lead} order by "updatedAt" desc limit 1`)[0];
    if (!p || p.status === 'REJECTED') {
      await tx.$executeRaw`insert into "Proposal" (id, title, description, status, amount, "leadId", "userId", "sentDate", "createdAt", "updatedAt")
        values (${crypto.randomUUID()}, ${titulo}, ${`Versión ${a.version} aprobada por ${a.por} por ${pesos(a.valor)}`}, 'SENT'::"ProposalStatus", ${a.valor}::float8, ${lead}, ${usuario.id}, ${fecha}, now(), now())`;
    } else if (p.status !== 'ACCEPTED') {
      await tx.$executeRaw`update "Proposal" set status = 'SENT'::"ProposalStatus", amount = ${a.valor}::float8, "sentDate" = ${fecha}, "updatedAt" = now() where id = ${p.id}`;
    }
  }
}

export const detalleEnvio = (a: Aprobacion) => `Versión ${a.version} del texto · valor ${pesos(a.valor)}${a.nota ? ` (${a.nota})` : ''} · aprobada por ${a.por}`;
