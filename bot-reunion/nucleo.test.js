const test = require('node:test');
const assert = require('node:assert');
const { enlaceMeet, marca, hablanteDe, armarTexto } = require('./nucleo');

test('solo acepta enlaces de Google Meet', () => {
  assert.equal(enlaceMeet(' meet.google.com/ABC-defg-hij?authuser=1 '), 'https://meet.google.com/abc-defg-hij');
  for (const malo of ['https://meet.google.com.evil.com/abc-defg-hij', 'https://evil.com/?u=https://meet.google.com/abc-defg-hij',
    'http://meet.google.com/abc-defg-hij', 'https://meet.google.com/new', 'file:///etc/passwd', '', null]) {
    assert.equal(enlaceMeet(malo), null, String(malo));
  }
});

test('marca de tiempo', () => {
  assert.equal(marca(65.9), '01:05');
  assert.equal(marca(3725), '1:02:05');
});

test('nombre por mayoría; sin datos o con empate queda sin nombre', () => {
  const m = [{ t: 2, nombre: 'Ana' }, { t: 3, nombre: 'Ana' }, { t: 4, nombre: 'Luis' }];
  assert.equal(hablanteDe({ ini: 0, fin: 5 }, m), 'Ana');
  assert.equal(hablanteDe({ ini: 20, fin: 25 }, m), '');
  assert.equal(hablanteDe({ ini: 0, fin: 5 }, [{ t: 2, nombre: 'Ana' }, { t: 3, nombre: 'Luis' }]), '');
});

test('une tramos seguidos de la misma persona y separa al cambiar', () => {
  const texto = armarTexto(
    [{ ini: 0, fin: 4, texto: 'Hola.' }, { ini: 4, fin: 8, texto: 'Empecemos.' }, { ini: 15, fin: 19, texto: 'De acuerdo.' }, { ini: 19, fin: 20, texto: '  ' }],
    [{ t: 2, nombre: 'Ana' }, { t: 6, nombre: 'Ana' }, { t: 17, nombre: 'Luis' }],
  );
  assert.equal(texto, 'Ana\n00:00\nHola. Empecemos.\n\nLuis\n00:15\nDe acuerdo.');
  assert.match(armarTexto([{ ini: 0, fin: 3, texto: 'Sin subtítulos.' }]), /^Persona sin identificar\n00:00/);
});
