// Lanza el bot aislado y la transcripción. Lo usan el servicio y las pruebas.
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const AQUI = __dirname;
const PW = process.env.BOT_PW || '/root/pw';
const NAVEGADORES = process.env.BOT_NAVEGADORES || '/root/.cache/ms-playwright';
const MODELO = process.env.BOT_MODELO || '/root/bot-reunion/modelo';
const IMAGEN = process.env.BOT_IMAGEN_STT || 'fedirz/faster-whisper-server:latest-cpu';

function chromeEn(base) {
  const v = fs.readdirSync(NAVEGADORES).filter(d => /^chromium-\d+$/.test(d)).sort().pop();
  return `${base}/${v}/chrome-linux64/chrome`;
}

// El navegador corre como usuario temporal sin privilegios (DynamicUser), sin ver /root ni las claves del portal.
function lanzarBot({ id, dir, enlace, entorno = {}, alAvisar }) {
  fs.chmodSync(dir, 0o777); // la carpeta madre es solo de root
  const unidad = `bot-reunion-${id}`;
  const env = { TRABAJO: '/run/bot/trabajo', ENLACE: enlace, PLAYWRIGHT: '/run/bot/pw/node_modules/playwright-core',
    CHROME: chromeEn('/run/bot/navegadores'), HOME: '/tmp', ...entorno };
  const args = ['--pipe', '--wait', '--collect', '--quiet', `--unit=${unidad}`,
    '-p', 'DynamicUser=yes', '-p', 'ProtectHome=tmpfs', '-p', 'ProtectSystem=strict', '-p', 'PrivateTmp=yes',
    '-p', 'NoNewPrivileges=yes', '-p', 'MemoryMax=2500M', '-p', 'CPUQuota=200%', '-p', 'RuntimeMaxSec=11000',
    '-p', 'InaccessiblePaths=-/opt -/srv -/var/www -/var/backups',
    '-p', 'TemporaryFileSystem=/run/bot',
    '-p', `BindReadOnlyPaths=${AQUI}:/run/bot/codigo ${PW}:/run/bot/pw ${NAVEGADORES}:/run/bot/navegadores ${process.execPath}:/run/bot/node`,
    '-p', `BindPaths=${dir}:/run/bot/trabajo`,
    ...Object.entries(env).map(([k, v]) => `--setenv=${k}=${v}`),
    '--', '/usr/bin/xvfb-run', '-a', '-s', '-screen 0 1280x800x24', '/run/bot/node', '/run/bot/codigo/bot.js'];
  const p = spawn('systemd-run', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let ultimo = null, errores = '';
  readline.createInterface({ input: p.stdout }).on('line', l => {
    let a;
    try { a = JSON.parse(l); } catch { return; }
    ultimo = a;
    alAvisar?.(a);
  });
  p.stderr.on('data', d => { errores = (errores + d).slice(-1500); });
  const fin = new Promise(ok => {
    p.on('error', e => ok({ codigo: -1, ultimo, errores: String(e) }));
    p.on('close', codigo => ok({ codigo, ultimo, errores }));
  });
  return { unidad, fin, pedirSalir: () => fs.writeFileSync(path.join(dir, 'salir'), '1') };
}

function transcribir({ id, dir, maxSegundos }) {
  const nombre = `bot-stt-${id}`;
  const args = ['run', '--rm', '--name', nombre, '--network', 'none', '--cpus=3', '--cpu-shares=256', '--memory=6g',
    '-e', 'HF_HUB_OFFLINE=1', '-v', `${MODELO}:/modelo:ro`, '-v', `${dir}:/trabajo`, '-v', `${AQUI}/transcribir.py:/app/transcribir.py:ro`,
    '--entrypoint', '/root/faster-whisper-server/.venv/bin/python', IMAGEN, '/app/transcribir.py', '3'];
  return new Promise((ok, mal) => {
    execFile('docker', args, { timeout: maxSegundos * 1000, maxBuffer: 5e6 }, (e, _o, err) => {
      if (e) {
        execFile('docker', ['rm', '-f', nombre], () => mal(new Error(e.killed ? 'La transcripción tardó demasiado.' : String(err || e.message).trim().split('\n').pop().slice(0, 250))));
        return;
      }
      try { ok(JSON.parse(fs.readFileSync(path.join(dir, 'tramos.json'), 'utf8'))); } catch (x) { mal(x); }
    });
  });
}

module.exports = { lanzarBot, transcribir };
