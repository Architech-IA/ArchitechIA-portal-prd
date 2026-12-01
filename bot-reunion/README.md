# Bot de reuniones (Google Meet) — en pruebas

Entra como invitado, graba el audio, lo transcribe al terminar y deja un **borrador de acta** que una persona aprueba
en Calendar › Transcripciones.

## Piezas
| Archivo | Qué hace |
|---|---|
| `bot.js` | Entra a Meet, espera admisión, graba, anota quién habla (subtítulos) y sale |
| `captura.js` | Graba el audio que llega por WebRTC (sin PulseAudio) |
| `ejecutar.js` | Corre el bot aislado (`systemd-run`, `DynamicUser`) y Whisper en Docker sin red |
| `transcribir.py` | faster-whisper de la imagen `fedirz/faster-whisper-server:latest-cpu`, turbo int8, beam 5, 3 núcleos |
| `servicio.js` | Cola (tabla `BotReunion`): una grabación y una transcripción a la vez |
| `migracion.sql` | Tabla. Aplicar con `psql`; **nunca** `prisma db push` |

## En el servidor
- Modelo: `/root/bot-reunion/modelo`. Trabajos: `/root/bot-reunion/trabajo/<id>`.
- Requiere: Xvfb, Docker, Chromium de Playwright y `/root/pw`.
- Arranque: `pm2 start bot-reunion/servicio.js --name portal-bot-reunion --cwd /root/portal-architechia --node-args="--env-file=.env"`
- Registro: `pm2 logs portal-bot-reunion`.
- El audio se borra al crear el borrador. Si algo falla, audio y capturas (`pantalla-*.png`) duran 48 horas.

## Límites
Espera de admisión 10 min · duración máxima 150 min · sale tras 10 min sin audio o 3 min solo.
No resuelve CAPTCHAs ni inicia sesión: si Meet lo pide, se detiene.

## Pruebas
- `node --test bot-reunion/nucleo.test.js`
- `node bot-reunion/prueba/probar.js voz.wav guion.json`: reunión **imitada** con voz sintética.

## Sin probar con un Meet real
Los textos de botones y avisos de Meet, la admisión, la captura del audio real, la lectura de nombres desde los subtítulos
y los motivos de salida. Meet puede cambiar su página o bloquear invitados automatizados.

El navegador corre sin las claves del portal, pero tiene red; su `--no-sandbox` depende del aislamiento del usuario temporal.
