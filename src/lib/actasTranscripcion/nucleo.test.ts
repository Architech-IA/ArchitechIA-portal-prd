import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partir, buscadorDeCitas, parsearParte, parsearConsolidado, fusionar, aplicarEdicion, resultadoAMarkdown, type Parte } from './nucleo';

test('partir no pierde texto y respeta el tope', () => {
  const lineas = Array.from({ length: 900 }, (_, i) => `linea ${i} con algo de texto dicho en la reunión`);
  const texto = lineas.join('\n') + '\n' + 'palabra '.repeat(3000);
  const partes = partir(texto, 2000);
  assert.ok(partes.length > 10);
  assert.ok(partes.every(p => p.length <= 2000));
  const palabras = (s: string) => s.split(/\s+/).filter(Boolean);
  assert.deepEqual(palabras(partes.join('\n')), palabras(texto));
});

const TEXTO = `Ana Ruiz
00:00
Buenos días, vamos a revisar el alcance. La cita quedó a las 3:30 en la oficina.
Luis Mora
12:45
Entonces decidimos entregar el piloto el quince de diciembre.
[1:02:10] Ana Ruiz: Yo me encargo de enviar la propuesta al cliente.`;

test('la hora sale del texto, no del modelo; ignora horas dichas en una frase', () => {
  const b = buscadorDeCitas(TEXTO);
  assert.deepEqual(b('decidimos entregar el piloto el quince de diciembre'), { respaldada: true, hora: '12:45' });
  assert.deepEqual(b('yo me encargo de ENVIAR la propuesta al cliente'), { respaldada: true, hora: '1:02:10' });
  assert.deepEqual(b('La cita quedó a las 3:30 en la oficina'), { respaldada: true, hora: '00:00' });
});

test('una cita inventada o demasiado corta no respalda', () => {
  const b = buscadorDeCitas(TEXTO);
  assert.equal(b('el cliente aprobó el presupuesto completo').respaldada, false);
  assert.equal(b('de acuerdo').respaldada, false);
  assert.equal(b('').respaldada, false);
});

const parte = (o: Partial<Parte>): Parte => ({ resumen: '', temas: [], decisiones: [], tareas: [], dudas: [], ...o });
const tarea = (texto: string, responsable = '', fechaLimite = '') => ({ texto, responsable, fechaLimite, cita: '', hora: '', respaldada: false });

test('parsearParte exige la forma pedida y descarta fechas mal escritas', () => {
  const b = buscadorDeCitas(TEXTO);
  assert.equal(parsearParte('no soy json', b), null);
  assert.equal(parsearParte('{"resumen":"x"}', b), null);
  const p = parsearParte('```json\n{"resumen":"r","temas":[],"decisiones":[],"tareas":[{"texto":"Enviar","fechaLimite":"el viernes","cita":"Yo me encargo de enviar la propuesta"}],"dudas":[]}\n```', b)!;
  assert.equal(p.tareas[0].fechaLimite, '');
  assert.equal(p.tareas[0].respaldada, true);
});

test('fusionar une repetidos, no pierde lo demás y no elige entre contradicciones', () => {
  const r = fusionar([
    parte({ tareas: [tarea('Enviar propuesta', 'Ana', '2026-12-01'), tarea('Revisar contrato')] }),
    parte({ tareas: [tarea('Mandar la propuesta', '', '2026-12-05')] }),
  ], { resumen: 'ok', temas: [], gruposDecisiones: [], gruposTareas: [[0, 2], [2, 1], [7, 9]] });
  assert.equal(r.tareas.length, 2);
  assert.equal(r.tareas[0].responsable, 'Ana');
  assert.equal(r.tareas[0].fechaLimite, '');
  assert.match(r.dudas[0], /más de un plazo/);
});

test('parsearConsolidado y markdown', () => {
  assert.equal(parsearConsolidado('{"temas":[]}'), null);
  const c = parsearConsolidado('{"resumen":"R","temas":["a"],"gruposDecisiones":[[0]],"gruposTareas":"x"}')!;
  assert.deepEqual([c.gruposDecisiones, c.gruposTareas], [[], []]);
  assert.match(resultadoAMarkdown(fusionar([parte({ tareas: [tarea('T')] })], c), 'f'), /quién: Por confirmar.*sin cita verificada/);
});

test('la edición puede quitar y corregir, pero no inventar respaldo', () => {
  const original = fusionar([parte({ tareas: [tarea('A', 'x'), tarea('B')] })], { resumen: 'R', temas: [], gruposDecisiones: [], gruposTareas: [] });
  const e = aplicarEdicion(original, { tareas: [{ i: 1, texto: 'B corregida', responsable: 'Luis', respaldada: true, cita: 'falsa' }, { i: 1 }, { i: 99, texto: 'nueva' }] });
  assert.equal(e.tareas.length, 1);
  assert.deepEqual([e.tareas[0].texto, e.tareas[0].responsable, e.tareas[0].respaldada, e.tareas[0].cita], ['B corregida', 'Luis', false, '']);
  assert.equal(aplicarEdicion(original, {}).tareas.length, 2);
});
