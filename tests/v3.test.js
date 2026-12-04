// Testes da 3.0: núcleo compartilhado com o site, perfil vindo do site, preço estruturado e checkout.
const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { execFileSync } = require('node:child_process');
const WMT = require('../scripts/core.js');

const base = WMT.normalize({ salary: 3000, scale: '5x2', hours: 8, unit: 'auto' });

test('a cópia da matemática está igual à do site (quando o site está ao lado)', { skip: !existsSync(resolve(__dirname, '../../WorthMyTime/core/calc.js')) }, () => {
  execFileSync(process.execPath, [resolve(__dirname, '../tools/sync-core.mjs'), '--check'], { stdio: 'pipe' });
});

test('trajeto e salário bruto mudam o valor da hora, como no site', () => {
  assert.equal(WMT.hourly(base).toFixed(2), '17.50');
  assert.equal(WMT.hourly({ ...base, commute: 80 }).toFixed(2), '15.00');
  assert.equal(WMT.netSalary({ ...base, salaryType: 'gross' }), 2751.4);
  assert.equal(WMT.hourly({ ...base, salaryType: 'gross' }).toFixed(2), '16.05');
  // um dia de jornada passa a contar o trajeto
  assert.equal(WMT.formatShort(9, { ...base, commute: 60, unit: 'dias' }), '1,0 dia');
});

test('normaliza os campos novos', () => {
  const p = WMT.normalize({ salaryType: 'x', commute: -5, pause: 'sim', anyStore: 'sim' });
  assert.equal(p.salaryType, 'net');
  assert.equal(p.commute, 0);
  assert.equal(p.pause, true);
  assert.equal(p.anyStore, false);
  assert.equal(WMT.normalize({ commute: 9999 }).commute, 600);
});

test('perfil vindo do site', () => {
  const site = { salary: 4200, salaryType: 'gross', commute: 50, scale: '6x1', hours: 8, unit: 'dias', subs: [], updatedAt: 1700000000000 };
  assert.deepEqual(WMT.fromSite(site), { salary: 4200, salaryType: 'gross', commute: 50, scale: '6x1', hours: 8, updatedAt: 1700000000000 });
  assert.equal(WMT.fromSite(null), null);
  assert.equal(WMT.fromSite('x'), null);
});

test('preço pelos dados estruturados do schema.org', () => {
  const ld = (offers) => [{ '@context': 'https://schema.org', '@type': 'Product', name: 'Fone', offers }];
  assert.equal(WMT.priceFromLd(ld({ '@type': 'Offer', price: '249.90', priceCurrency: 'BRL' })), 249.9);
  assert.equal(WMT.priceFromLd(ld({ '@type': 'Offer', price: 'R$ 1.299,90', priceCurrency: 'BRL' })), 1299.9);
  assert.equal(WMT.priceFromLd(ld({ '@type': 'AggregateOffer', lowPrice: 89.9, highPrice: 120, priceCurrency: 'BRL' })), 89.9);
  assert.equal(WMT.priceFromLd(ld([{ '@type': 'Offer', price: 300, priceCurrency: 'BRL' }, { '@type': 'Offer', price: 280, priceCurrency: 'BRL' }])), 280);
  assert.equal(WMT.priceFromLd({ '@graph': [{ '@type': 'WebPage' }, ld({ '@type': 'Offer', price: 59, priceCurrency: 'BRL' })[0]] }), 59);
  // outra moeda ou sem moeda: não arrisca
  assert.equal(WMT.priceFromLd(ld({ '@type': 'Offer', price: 99, priceCurrency: 'USD' })), null);
  assert.equal(WMT.priceFromLd(ld({ '@type': 'Offer', price: 99 })), null);
  assert.equal(WMT.priceFromLd([]), null);
});

test('reconhece carrinhos e finalização de compra', () => {
  assert.equal(WMT.isCheckout('www.amazon.com.br', '/gp/cart/view.html'), true);
  assert.equal(WMT.isCheckout('www.amazon.com.br', '/dp/B0C1234'), false);
  assert.equal(WMT.isCheckout('www.mercadolivre.com.br', '/checkout/v1/'), true);
  assert.equal(WMT.isCheckout('lista.mercadolivre.com.br', '/fone'), false);
  assert.equal(WMT.isCheckout('shopee.com.br', '/cart'), true);
  assert.equal(WMT.isCheckout('pt.aliexpress.com', '/p/shoppingcart/index.html'), true);
  assert.equal(WMT.isCheckout('www.exemplo.com.br', '/cart'), false);
});

test('lista de espera usa as mesmas regras do site', () => {
  assert.equal(WMT.shared.WAIT_MS, 72 * 3600 * 1000);
  assert.equal(WMT.shared.waitStatus({ at: 0 }, 72 * 3600 * 1000).ready, true);
  assert.equal(WMT.shared.leftText(53 * 3600000), '2 dias e 5 h');
});
