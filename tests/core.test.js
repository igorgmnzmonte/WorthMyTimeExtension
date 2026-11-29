// Testes do núcleo de cálculo. Rodam com: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const WMT = require('../scripts/core.js');

const base = { salary: 3000, scale: '5x2', hours: 8, unit: 'auto', enabled: true };

test('horas por mês seguem a mesma conta do site', () => {
  assert.equal(WMT.monthlyHours({ ...base, scale: '5x2' }), (30 / 7) * 5 * 8);
  assert.equal(WMT.monthlyHours({ ...base, scale: '6x1' }), (30 / 7) * 6 * 8);
  assert.equal(WMT.monthlyHours({ ...base, scale: '12x36', hours: 12 }), 15 * 12);
});

test('valor da hora: R$ 3.000 em 5x2 com 8 h/dia vale R$ 17,50', () => {
  assert.equal(WMT.hourly(base).toFixed(2), '17.50');
  assert.equal(WMT.hourly({ ...base, salary: 0 }), 0);
});

test('horas de trabalho de um preço', () => {
  assert.equal(WMT.workHours(35, base), 2);
  assert.equal(WMT.workHours(100, { ...base, salary: 0 }), 0);
});

test('formato automático escolhe a unidade pelo tamanho', () => {
  assert.equal(WMT.formatShort(0.5, base), '30 min');
  assert.equal(WMT.formatShort(3.25, base), '3,3 h');
  assert.equal(WMT.formatShort(20, base), '2,5 dias');
  assert.equal(WMT.formatShort(WMT.monthlyHours(base) * 2, base), '2,0 meses');
});

test('formato fixo respeita a unidade do perfil', () => {
  assert.equal(WMT.formatShort(4, { ...base, unit: 'horas' }), '4,0 h');
  assert.equal(WMT.formatShort(8, { ...base, unit: 'dias' }), '1,0 dia');
  assert.equal(WMT.formatShort(0.2, { ...base, unit: 'horas' }), '12 min');
});

test('formato por extenso usa singular e plural', () => {
  assert.equal(WMT.formatLong(1, { ...base, unit: 'horas' }), '1,0 hora');
  assert.equal(WMT.formatLong(16, { ...base, unit: 'dias' }), '2,0 dias');
  assert.equal(WMT.formatLong(0.5, base), '30 minutos');
});

test('lê preços no formato brasileiro', () => {
  assert.equal(WMT.parseBRL('R$ 1.299,90'), 1299.9);
  assert.equal(WMT.parseBRL('R$1.299'), 1299);
  assert.equal(WMT.parseBRL('R$ 49,90 - R$ 99,90'), 49.9);
  assert.equal(WMT.parseBRL('R$ 7,50'), 7.5);
  assert.equal(WMT.parseBRL('R$ 12.345.678,00'), 12345678);
  assert.equal(WMT.parseBRL('Frete grátis'), null);
  assert.equal(WMT.parseBRL('US$ 10,00'), null);
  assert.equal(WMT.parseBRL('R$ 0,00'), null);
});

test('normaliza perfis inválidos para o padrão', () => {
  const p = WMT.normalize({ salary: '-5', scale: 'x', hours: 99, unit: 'semanas' });
  assert.equal(p.salary, 0);
  assert.equal(p.scale, '5x2');
  assert.equal(p.hours, 24);
  assert.equal(p.unit, 'auto');
  assert.equal(p.enabled, true);
});

test('migra as configurações da versão 1.1', () => {
  assert.deepEqual(
    WMT.migrateLegacy({ salary: '3500', salaryType: 'monthly', workScale: '6x1', timeInput: '9', timeFormat: 'days' }),
    { salary: 3500, scale: '6x1', hours: 9, unit: 'dias', enabled: true }
  );
  // salário por hora vira mensal pela escala
  const m = WMT.migrateLegacy({ salary: '20', salaryType: 'hourly', workScale: '5x2', timeInput: '8' });
  assert.equal(m.salary, 3428.57); // 20 × 171,43 horas, arredondado em centavos
  // escala "Outra" cai para 5x2; formato "minutos" vira automático
  const c = WMT.migrateLegacy({ salary: '100', salaryType: 'daily', workScale: 'custom', timeFormat: 'minutes' });
  assert.equal(c.scale, '5x2');
  assert.equal(c.unit, 'auto');
  assert.equal(Math.round(c.salary), Math.round(100 * (30 / 7) * 5));
  assert.equal(WMT.migrateLegacy({}), null);
});
