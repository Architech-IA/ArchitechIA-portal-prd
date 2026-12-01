// Prueba la captura y la transcripción con una reunión imitada y voz sintética. No toca la base de datos.
// Uso: node bot-reunion/prueba/probar.js voz.wav guion.json
const fs = require('fs');
const path = require('path');
const { lanzarBot, transcribir } = require('../ejecutar');
const { armarTexto } = require('../nucleo');

(async () => {
  const [wav, guion] = process.argv.slice(2);
  const dir = fs.mkdtempSync('/root/bot-reunion/trabajo/prueba-');
  try {
    const pagina = path.join(dir, 'meet.html');
    fs.writeFileSync(pagina, fs.readFileSync(path.join(__dirname, 'meet-falso.html'), 'utf8')
      .replace('__AUDIO__', () => fs.readFileSync(wav).toString('base64')).replace('__GUION__', () => fs.readFileSync(guion, 'utf8')));
    const bot = lanzarBot({ id: `prueba-${process.pid}`, dir, enlace: 'https://meet.google.com/abc-defg-hij',
      entorno: { PAGINA_PRUEBA: '/run/bot/trabajo/meet.html' }, alAvisar: a => console.log('aviso', JSON.stringify(a)) });
    const r = await bot.fin;
    console.log('salida del bot', r.codigo, r.codigo ? r.errores : '');
    const audio = path.join(dir, 'audio.webm');
    if (!fs.existsSync(audio)) throw new Error('No hay audio');
    console.log('audio bytes', fs.statSync(audio).size);
    const t0 = Date.now();
    const res = await transcribir({ id: `prueba-${process.pid}`, dir, maxSegundos: 900 });
    console.log('audio s', res.duracion, '| transcripción s', Math.round((Date.now() - t0) / 1000));
    console.log(armarTexto(res.tramos, JSON.parse(fs.readFileSync(path.join(dir, 'hablantes.json'), 'utf8'))));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(e => { console.error('FALLO', e.message); process.exit(1); });
