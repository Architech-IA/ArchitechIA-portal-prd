// Servicio del bot de reuniones (pm2: portal-bot-reunion). Toma las solicitudes de la tabla BotReunion:
// graba una reunión a la vez, la transcribe en segundo plano y le pide al portal que arme el borrador.
// Uso: node --env-file=.env bot-reunion/servicio.js   (desde la raíz del portal)
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { PrismaClient } = require('@prisma/client');
const { lanzarBot, transcribir } = require('./ejecutar');
const { armarTexto } = require('./nucleo');

const prisma = new PrismaClient();
const TRABAJO = process.env.BOT_TRABAJO || '/root/bot-reunion/trabajo';
const PORTAL = process.env.BOT_PORTAL_URL || 'http://127.0.0.1:3003';
const VENCE_MS = 30 * 60_000;       // una solicitud que no pudo empezar en este tiempo se descarta
const CONSERVAR_MS = 48 * 3600_000; // audio y capturas de lo que falló
const EN_SALA = ['ENTRANDO', 'ESPERANDO', 'GRABANDO'];

const carpeta = id => path.join(TRABAJO, id.replace(/[^a-zA-Z0-9_-]/g, ''));
const audioDe = id => path.join(carpeta(id), 'audio.webm');
const hayAudio = id => { try { return fs.statSync(audioDe(id)).size > 2000; } catch { return false; } };
const log = (...a) => console.log(new Date().toISOString(), ...a);
const poner = (id, data) => prisma.botReunion.update({ where: { id }, data }).catch(e => log('no pude guardar', id, e.message));

let grabando = false, transcribiendo = false;

async function recuperar() {
  // Si el servicio se reinició, los procesos anteriores ya no tienen quién los escuche.
  await new Promise(ok => execFile('systemctl', ['stop', 'bot-reunion-*'], () => ok()));
  for (const b of await prisma.botReunion.findMany({ where: { estado: { in: [...EN_SALA, 'TRANSCRIBIENDO'] } } })) {
    execFile('docker', ['rm', '-f', `bot-stt-${b.id}`], () => {});
    const audio = hayAudio(b.id);
    await poner(b.id, audio
      ? { estado: 'POR_TRANSCRIBIR', tieneAudio: true, detalle: 'El servicio se reinició; se transcribe lo que se alcanzó a grabar.' }
      : { estado: 'ERROR', detalle: 'El servicio se reinició antes de grabar.' });
  }
}

async function grabar() {
  if (grabando) return;
  const ahora = Date.now();
  await prisma.botReunion.updateMany({ where: { estado: 'PROGRAMADO', programadoPara: { lt: new Date(ahora - VENCE_MS) } },
    data: { estado: 'ERROR', detalle: 'No se pudo empezar a tiempo (el bot estaba ocupado o el servicio detenido).' } });
  const b = await prisma.botReunion.findFirst({ where: { estado: 'PROGRAMADO', programadoPara: { lte: new Date(ahora + 60_000) } }, orderBy: { programadoPara: 'asc' } });
  if (!b) return;
  const tomada = await prisma.botReunion.updateMany({ where: { id: b.id, estado: 'PROGRAMADO' }, data: { estado: 'ENTRANDO', detalle: null, pedirSalir: false } });
  if (tomada.count !== 1) return;
  grabando = true;
  let vigia;
  try {
    const dir = carpeta(b.id);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    let cola = Promise.resolve(), entro = null;
    log('entrando', b.id);
    // Solo para la prueba de punta a punta: reemplaza a Meet por la página imitada.
    const entorno = {};
    if (process.env.BOT_PAGINA_PRUEBA) {
      fs.copyFileSync(process.env.BOT_PAGINA_PRUEBA, path.join(dir, 'meet.html'));
      entorno.PAGINA_PRUEBA = '/run/bot/trabajo/meet.html';
    }
    const bot = lanzarBot({ id: b.id, dir, enlace: b.enlace, entorno, alAvisar: a => {
      cola = cola.then(async () => {
        if (a.estado === 'ESPERANDO') await poner(b.id, { estado: 'ESPERANDO', latido: new Date(), detalle: 'Admite a «Notas ArchiTechIA» en la reunión.' });
        if (a.estado === 'GRABANDO') {
          entro = entro || new Date();
          await poner(b.id, { estado: 'GRABANDO', latido: new Date(), entroAt: entro, segundosAudio: a.segundos || 0, detalle: null });
        }
      });
    } });
    vigia = setInterval(async () => {
      const f = await prisma.botReunion.findUnique({ where: { id: b.id }, select: { pedirSalir: true } }).catch(() => null);
      if (f?.pedirSalir) bot.pedirSalir();
    }, 3000);
    const r = await bot.fin;
    await cola;
    const u = r.ultimo;
    if (hayAudio(b.id) && entro) {
      await poner(b.id, { estado: 'POR_TRANSCRIBIR', tieneAudio: true, salioAt: new Date(), segundosAudio: u?.segundos || 0, detalle: u?.motivo || 'El bot se cerró de forma inesperada.' });
    } else {
      const f = await prisma.botReunion.findUnique({ where: { id: b.id }, select: { pedirSalir: true } });
      const motivo = u?.estado === 'FALLO' ? u.motivo : u?.motivo || `El bot no pudo grabar. ${r.errores.trim().split('\n').pop() || ''}`.slice(0, 300);
      await poner(b.id, { estado: f?.pedirSalir ? 'CANCELADO' : 'ERROR', salioAt: new Date(), detalle: motivo });
    }
    log('fin de grabación', b.id, u?.estado, u?.motivo || '');
  } catch (e) {
    log('error grabando', b.id, e.message);
    await poner(b.id, { estado: 'ERROR', detalle: e.message.slice(0, 300) });
  } finally {
    clearInterval(vigia);
    grabando = false;
  }
}

async function procesarAudio() {
  if (transcribiendo) return;
  const b = await prisma.botReunion.findFirst({ where: { estado: 'POR_TRANSCRIBIR' }, orderBy: { updatedAt: 'asc' } });
  if (!b) return;
  transcribiendo = true;
  try {
    await poner(b.id, { estado: 'TRANSCRIBIENDO', latido: new Date() });
    const dir = carpeta(b.id);
    if (!hayAudio(b.id)) throw new Error('Ya no está el audio de esta reunión.');
    // Si ya se transcribió y falló solo el envío al portal, no se repite el trabajo.
    let res;
    try { res = JSON.parse(fs.readFileSync(path.join(dir, 'tramos.json'), 'utf8')); } catch {
      res = await transcribir({ id: b.id, dir, maxSegundos: Math.max(1200, (b.segundosAudio || 3600) * 3) });
    }
    let muestras = [];
    try { muestras = JSON.parse(fs.readFileSync(path.join(dir, 'hablantes.json'), 'utf8')); } catch { /* sin nombres */ }
    const texto = armarTexto(res.tramos, Array.isArray(muestras) ? muestras : []);
    if (texto.length < 200) throw new Error('Casi no se oyó conversación; no se creó borrador.');
    const r = await fetch(`${PORTAL}/api/bot-reunion/interno`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.INTERNAL_API_KEY }, body: JSON.stringify({ botId: b.id, texto }) });
    if (!r.ok) throw new Error(`El portal no recibió la transcripción (${r.status}).`);
    fs.rmSync(dir, { recursive: true, force: true }); // con el borrador creado ya no se guarda el audio
    await poner(b.id, { tieneAudio: false });
    log('borrador creado', b.id);
  } catch (e) {
    log('error transcribiendo', b.id, e.message);
    await poner(b.id, { estado: 'ERROR', tieneAudio: hayAudio(b.id), detalle: e.message.slice(0, 300) });
  } finally {
    transcribiendo = false;
  }
}

async function limpiar() {
  if (!fs.existsSync(TRABAJO)) return;
  for (const nombre of fs.readdirSync(TRABAJO)) {
    const dir = path.join(TRABAJO, nombre);
    if (Date.now() - fs.statSync(dir).mtimeMs < CONSERVAR_MS) continue;
    const f = await prisma.botReunion.findUnique({ where: { id: nombre }, select: { estado: true } });
    if (f && [...EN_SALA, 'POR_TRANSCRIBIR', 'TRANSCRIBIENDO'].includes(f.estado)) continue;
    fs.rmSync(dir, { recursive: true, force: true });
    if (f) await poner(nombre, { tieneAudio: false });
  }
}

async function main() {
  if (!process.env.INTERNAL_API_KEY) throw new Error('Falta INTERNAL_API_KEY');
  fs.mkdirSync(TRABAJO, { recursive: true, mode: 0o700 });
  await recuperar();
  log('servicio del bot de reuniones listo');
  const cada = (ms, f) => { const una = () => f().catch(e => log(f.name, e.message)); una(); setInterval(una, ms); };
  cada(10_000, grabar);
  cada(15_000, procesarAudio);
  cada(3600_000, limpiar);
}

main().catch(e => { console.error(e); process.exit(1); });
