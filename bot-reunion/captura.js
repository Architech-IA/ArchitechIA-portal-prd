// Se inyecta en la página ANTES que su código: mezcla las pistas de audio que llegan por WebRTC
// (las voces de los demás; el micrófono del bot nunca se usa) y las graba en webm/opus.
module.exports = function instalarCaptura() {
  if (window.__captura || !window.RTCPeerConnection) return;
  let ctx, destino, medidor, grabadora, cola = Promise.resolve();
  const vistas = new Set();

  function mezcla() {
    if (ctx) return;
    ctx = new AudioContext();
    destino = ctx.createMediaStreamDestination();
    medidor = ctx.createAnalyser();
    medidor.fftSize = 2048;
  }
  function agregar(pista) {
    if (pista.kind !== 'audio' || vistas.has(pista.id)) return;
    vistas.add(pista.id);
    mezcla();
    const flujo = new MediaStream([pista]);
    // Chrome solo entrega audio remoto a WebAudio si la pista también está en un elemento de audio.
    const el = new Audio();
    el.muted = true;
    el.srcObject = flujo;
    el.play().catch(() => {});
    pista.__el = el;
    const fuente = ctx.createMediaStreamSource(flujo);
    fuente.connect(destino);
    fuente.connect(medidor);
  }

  const Original = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends Original {
    constructor(...a) {
      super(...a);
      this.addEventListener('track', e => agregar(e.track));
    }
  };

  const aBase64 = blob => new Promise((ok, mal) => {
    const l = new FileReader();
    l.onload = () => ok(String(l.result).split(',')[1] || '');
    l.onerror = () => mal(l.error);
    l.readAsDataURL(blob);
  });

  window.__captura = {
    pistas: () => vistas.size,
    async iniciar() {
      mezcla();
      await ctx.resume();
      grabadora = new MediaRecorder(destino.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 32000 });
      grabadora.ondataavailable = e => {
        if (e.data.size) cola = cola.then(async () => window.__botTrozo(await aBase64(e.data))).catch(() => {});
      };
      grabadora.start(5000);
      return ctx.state;
    },
    // Volumen actual (0 a 1); sirve para saber si todavía se oye a alguien.
    nivel() {
      if (!medidor) return 0;
      const d = new Float32Array(medidor.fftSize);
      medidor.getFloatTimeDomainData(d);
      return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
    },
    async detener() {
      if (grabadora && grabadora.state !== 'inactive') {
        await new Promise(ok => { grabadora.onstop = ok; grabadora.stop(); });
      }
      await cola;
    },
  };
};
