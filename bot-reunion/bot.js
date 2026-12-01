// Entra a una reunión de Google Meet como invitado, graba el audio y sale.
// Corre aislado y sin claves: avisa su estado por la salida estándar (una línea JSON por aviso),
// deja audio.webm y hablantes.json en TRABAJO y sale si aparece el archivo TRABAJO/salir.
// No intenta saltarse CAPTCHAs ni inicios de sesión: si aparecen, se detiene y lo informa.
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || '/root/pw/node_modules/playwright-core');
const instalarCaptura = require('./captura');
const { enlaceMeet } = require('./nucleo');

const DIR = process.env.TRABAJO || '.';
const NOMBRE = process.env.BOT_NOMBRE || 'Notas ArchiTechIA (graba audio)';
const num = (v, d) => (Number(v) > 0 ? Number(v) : d);
const ESPERA_ADMISION = num(process.env.ESPERA_ADMISION_S, 600) * 1000;
const MAX_DURACION = num(process.env.MAX_DURACION_S, 150 * 60) * 1000;
const MAX_SILENCIO = num(process.env.MAX_SILENCIO_S, 600) * 1000;
const MAX_SOLO = num(process.env.MAX_SOLO_S, 180) * 1000;
// Solo para las pruebas: una página que imita a Meet.
const PRUEBA = process.env.PAGINA_PRUEBA || '';

const url = enlaceMeet(process.env.ENLACE);
const aviso = (estado, extra = {}) => process.stdout.write(JSON.stringify({ estado, ...extra }) + '\n');
const dormir = ms => new Promise(r => setTimeout(r, ms));
const pidenSalir = () => fs.existsSync(path.join(DIR, 'salir'));

const TXT = {
  sinMedios: /continuar sin (usar )?(el )?(micr[oó]fono|c[aá]mara|audio)|continue without (microphone|mic|camera)/i,
  unirse: /pedir unirse|solicitar unirse|pedir que me admitan|unirse ahora|unirme ahora|participar ahora|ask to join|join now/i,
  nombre: /tu nombre|su nombre|your name/i,
  salir: /salir de la llamada|abandonar la llamada|leave call/i,
  apagar: /(desactivar|apagar) (el )?(micr[oó]fono|c[aá]mara)|turn off (microphone|camera)/i,
  subtitulos: /(activar|mostrar) (los )?subt[ií]tulos|turn on captions/i,
  antesala: /pidiendo unirte|est[aá]s pidiendo|esperando a que|alguien te (permita|deje) (entrar|unirte)|espera a que|asking to (be let in|join)|wait(ing)? until|someone lets you in/i,
  bloqueado: /no puedes unirte a esta (video)?llamada|you can['’]t join this (video )?call|comprueba el c[oó]digo|check your meeting code|reuni[oó]n no v[aá]lida|invalid video call/i,
  rechazado: /(han|se ha) (rechazado|denegado) (tu|la) solicitud|denegaron tu solicitud|no te han admitido|denied your request|nadie respondi[oó]|no one responded|you weren['’]t admitted/i,
  fin: /has (abandonado|salido de) la reuni[oó]n|abandonaste la reuni[oó]n|te han (sacado|expulsado|eliminado)|se ha (finalizado|terminado) la (reuni[oó]n|llamada)|la reuni[oó]n ha (finalizado|terminado)|you left the meeting|you['’]ve been removed|(meeting|call) has ended/i,
  solo: /eres el [uú]nico participante|no hay nadie m[aá]s|you['’]re the only one here|no one else is here/i,
  captcha: /no soy un robot|i['’]m not a robot|tr[aá]fico inusual|unusual traffic/i,
};

class Parar extends Error {}

async function main() {
  if (!url) throw new Parar('El enlace no es una reunión de Google Meet.');
  const navegador = await chromium.launch({
    headless: false, // necesita la pantalla virtual (xvfb-run)
    executablePath: process.env.CHROME || undefined,
    ignoreDefaultArgs: ['--mute-audio', '--enable-automation'],
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--autoplay-policy=no-user-gesture-required',
      '--window-size=1280,800', '--lang=es-419', ...(PRUEBA ? ['--disable-features=WebRtcHideLocalIpsWithMdns'] : [])],
  });
  let page, destino = null, grabando = false, inicio = 0, bytes = 0, motivo = '';
  const muestras = [];
  const captura = async n => { try { await page.screenshot({ path: path.join(DIR, `pantalla-${n}.png`) }); } catch { /* sin captura */ } };
  const texto = () => page.evaluate(() => (document.body ? document.body.innerText : '')).catch(() => '');
  const boton = re => page.getByRole('button', { name: re }).first();
  const visible = loc => loc.isVisible().catch(() => false);
  const pulsarSiEsta = async re => { const b = boton(re); if (await visible(b)) { await b.click({ timeout: 3000 }).catch(() => {}); return true; } return false; };

  try {
    // Sin permisos de micrófono ni cámara: el bot no puede emitir nada.
    const ctx = await navegador.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-419', serviceWorkers: 'block' });
    page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    await page.exposeFunction('__botTrozo', b64 => {
      if (!destino) destino = fs.openSync(path.join(DIR, 'audio.webm'), 'a');
      const buf = Buffer.from(b64, 'base64');
      bytes += buf.length;
      fs.writeSync(destino, buf);
    });
    await page.addInitScript(instalarCaptura);
    if (PRUEBA) await page.route('**/*', r => (r.request().url().startsWith(url) ? r.fulfill({ contentType: 'text/html', body: fs.readFileSync(PRUEBA, 'utf8') }) : r.abort()));

    aviso('ENTRANDO');
    await page.goto(`${url}?hl=es-419`, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // 1) Pantalla previa: nombre, micrófono y cámara apagados, pedir entrar.
    const limitePrevia = Date.now() + 60000;
    let pedido = false;
    while (!pedido) {
      if (pidenSalir()) throw new Parar('Se canceló antes de entrar.');
      if (new URL(page.url()).hostname === 'accounts.google.com') throw new Parar('Google exige iniciar sesión: esta reunión no admite invitados.');
      const t = await texto();
      if (TXT.captcha.test(t)) throw new Parar('Google mostró una verificación contra robots. El bot no la resuelve.');
      if (TXT.bloqueado.test(t)) throw new Parar('Meet no dejó entrar: revisa el enlace o la configuración de invitados de la reunión.');
      await pulsarSiEsta(TXT.sinMedios);
      const campo = page.getByRole('textbox', { name: TXT.nombre }).first();
      if (await visible(campo)) await campo.fill(NOMBRE);
      const unirse = boton(TXT.unirse);
      if (await visible(unirse) && await unirse.isEnabled().catch(() => false)) {
        for (const b of await page.getByRole('button', { name: TXT.apagar }).all()) await b.click({ timeout: 2000 }).catch(() => {});
        await unirse.click();
        pedido = true;
      } else if (Date.now() > limitePrevia) throw new Parar('No encontré el botón para unirse. Meet pudo haber cambiado su pantalla.');
      else await dormir(1000);
    }

    // 2) Antesala: esperar a que una persona admita al bot.
    aviso('ESPERANDO');
    await captura('antesala');
    const limite = Date.now() + ESPERA_ADMISION;
    for (;;) {
      if (pidenSalir()) throw new Parar('Se canceló mientras esperaba que lo admitieran.');
      const t = await texto();
      if (TXT.rechazado.test(t)) throw new Parar('No admitieron al bot en la reunión.');
      if (TXT.bloqueado.test(t)) throw new Parar('Meet no dejó entrar al bot.');
      if (TXT.captcha.test(t)) throw new Parar('Google mostró una verificación contra robots. El bot no la resuelve.');
      if (!TXT.antesala.test(t) && await visible(boton(TXT.salir))) break;
      if (Date.now() > limite) throw new Parar('Nadie admitió al bot a tiempo.');
      await dormir(2000);
    }

    // 3) Dentro: grabar.
    const estadoAudio = await page.evaluate(() => window.__captura.iniciar());
    inicio = Date.now();
    grabando = true;
    aviso('GRABANDO', { audio: estadoAudio });
    await dormir(2000);
    await pulsarSiEsta(TXT.subtitulos); // los subtítulos de Meet dicen quién habla
    await captura('dentro');

    let ultimoSonido = Date.now(), soloDesde = 0, sinBoton = 0, ultimoSubtitulo = '', ultimoLatido = 0;
    while (!motivo) {
      await dormir(1000);
      const ahora = Date.now();
      const d = await page.evaluate(() => {
        const zona = document.querySelector('[role="region"][aria-label*="ubtítulos" i], [role="region"][aria-label*="aptions" i]');
        // Cada intervención es un bloque cuya primera línea es el nombre.
        let ultimo = null;
        if (zona) {
          const bloques = [...zona.querySelectorAll('div')]
            .map(e => (e.innerText || '').split('\n').map(s => s.trim()).filter(Boolean))
            .filter(l => l.length === 2 && l[0].length <= 60);
          if (bloques.length) ultimo = { nombre: bloques[bloques.length - 1][0], texto: bloques[bloques.length - 1][1] };
        }
        return { nivel: window.__captura.nivel(), pistas: window.__captura.pistas(), ultimo };
      }).catch(() => null);
      if (d) {
        if (d.nivel > 0.004) ultimoSonido = ahora;
        // Solo se guarda el nombre y el momento, no el texto de los subtítulos.
        if (d.ultimo && d.ultimo.texto !== ultimoSubtitulo) {
          ultimoSubtitulo = d.ultimo.texto;
          muestras.push({ t: (ahora - inicio) / 1000, nombre: d.ultimo.nombre });
        }
        if (ahora - ultimoLatido > 15000) {
          ultimoLatido = ahora;
          aviso('GRABANDO', { segundos: Math.round((ahora - inicio) / 1000), bytes, pistas: d.pistas });
        }
      }
      const t = await texto();
      sinBoton = (await visible(boton(TXT.salir))) ? 0 : sinBoton + 1;
      soloDesde = TXT.solo.test(t) ? soloDesde || ahora : 0;
      if (pidenSalir()) motivo = 'Salió porque se lo pidieron.';
      else if (TXT.fin.test(t)) motivo = 'La reunión terminó o sacaron al bot.';
      else if (sinBoton >= 20) motivo = 'Dejó de verse la llamada.';
      else if (soloDesde && ahora - soloDesde > MAX_SOLO) motivo = 'Se quedó solo en la reunión.';
      else if (ahora - ultimoSonido > MAX_SILENCIO) motivo = 'No se oyó a nadie por mucho tiempo.';
      else if (ahora - inicio > MAX_DURACION) motivo = 'Llegó a la duración máxima.';
    }
  } catch (e) {
    if (page) await captura('fallo');
    if (!grabando) throw e;
    motivo = `La grabación se interrumpió: ${String(e.message || e).split('\n')[0].slice(0, 200)}`;
  } finally {
    if (grabando && page) {
      let tope; // se limpia para que el proceso no quede esperando el temporizador
      await Promise.race([page.evaluate(() => window.__captura.detener()), new Promise(r => { tope = setTimeout(r, 15000); })]).catch(() => {});
      clearTimeout(tope);
      await pulsarSiEsta(TXT.salir);
      await dormir(1500);
    }
    if (destino) fs.closeSync(destino);
    fs.writeFileSync(path.join(DIR, 'hablantes.json'), JSON.stringify(muestras));
    await navegador.close().catch(() => {});
  }
  aviso('FIN', { motivo, segundos: Math.round((Date.now() - inicio) / 1000), bytes, nombres: new Set(muestras.map(m => m.nombre)).size });
}

main().catch(e => {
  aviso('FALLO', { motivo: e instanceof Parar ? e.message : `Error del bot: ${String(e.message || e).split('\n')[0].slice(0, 250)}` });
  process.exit(1);
});
