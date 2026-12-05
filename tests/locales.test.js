// Idiomas: pt_BR é o padrão; en traduz o que aparece fora da extensão (nome, descrição, menu de contexto).
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const read = (p) => JSON.parse(readFileSync(resolve(__dirname, '..', p), 'utf8'));

test('manifest usa mensagens que existem nos dois idiomas', () => {
  const manifest = read('manifest.json');
  const pt = read('_locales/pt_BR/messages.json');
  const en = read('_locales/en/messages.json');
  assert.equal(manifest.default_locale, 'pt_BR');
  assert.deepEqual(Object.keys(pt).sort(), Object.keys(en).sort());
  const used = JSON.stringify(manifest).match(/__MSG_(\w+)__/g).map((m) => m.slice(6, -2));
  assert.ok(used.includes('extName') && used.includes('extDescription'));
  for (const k of used) assert.ok(pt[k]?.message, `falta ${k}`);
  assert.ok(pt.menuCost?.message, 'menu de contexto traduzível');
  // a loja limita a descrição a 132 caracteres
  for (const loc of [pt, en]) assert.ok(loc.extDescription.message.length <= 132);
});
