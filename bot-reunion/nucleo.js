// Lógica sin efectos del bot de reuniones (se prueba con `node --test bot-reunion/`).

// Solo reuniones de Google Meet: el bot no abre ninguna otra dirección.
const ENLACE = /^(?:https:\/\/)?meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})\/?(?:\?[^#\s]*)?$/i;

function enlaceMeet(valor) {
  const m = typeof valor === 'string' ? ENLACE.exec(valor.trim()) : null;
  return m ? `https://meet.google.com/${m[1].toLowerCase()}` : null;
}

const marca = s => {
  const t = Math.max(0, Math.floor(s));
  const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  return t >= 3600 ? `${Math.floor(t / 3600)}:${mm}:${ss}` : `${mm}:${ss}`;
};

// A cada tramo de Whisper se le asigna quien más apareció en los subtítulos de Meet durante ese tiempo.
// Los subtítulos salen con atraso, por eso la ventana se corre unos segundos hacia adelante.
function hablanteDe(tramo, muestras, atraso = 3) {
  const votos = new Map();
  for (const m of muestras) {
    if (m.t < tramo.ini + 0.5 || m.t > tramo.fin + atraso) continue;
    votos.set(m.nombre, (votos.get(m.nombre) || 0) + 1);
  }
  const orden = [...votos].sort((a, b) => b[1] - a[1]);
  if (!orden.length || (orden[1] && orden[1][1] === orden[0][1])) return ''; // empate: mejor sin nombre
  return orden[0][0];
}

// Mismo formato que las transcripciones pegadas a mano: nombre, hora y texto.
function armarTexto(tramos, muestras = []) {
  const bloques = [];
  for (const t of tramos) {
    const texto = String(t.texto || '').trim();
    if (!texto) continue;
    const quien = hablanteDe(t, muestras) || 'Persona sin identificar';
    const u = bloques[bloques.length - 1];
    if (u && u.quien === quien && t.fin - u.ini <= 40) u.texto += ` ${texto}`;
    else bloques.push({ quien, ini: t.ini, texto });
  }
  return bloques.map(b => `${b.quien}\n${marca(b.ini)}\n${b.texto}\n`).join('\n').trim();
}

module.exports = { enlaceMeet, marca, hablanteDe, armarTexto };
