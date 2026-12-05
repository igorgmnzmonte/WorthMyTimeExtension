// Testes do roadmap 3.1 → 4.0: regras puras do núcleo.
const test = require('node:test');
const assert = require('node:assert/strict');
const WMT = require('../scripts/core.js');

const base = WMT.normalize({ salary: 3000, scale: '5x2', hours: 8, unit: 'auto' }); // R$ 17,50 por hora

test('normaliza moeda, limite do aviso e histórico', () => {
  const d = WMT.normalize({});
  assert.equal(d.currency, 'BRL');
  assert.equal(d.cartAlertPct, 10);
  assert.equal(d.history, false);
  assert.equal(WMT.normalize({ currency: 'usd' }).currency, 'USD');
  assert.equal(WMT.normalize({ currency: 'JPY' }).currency, 'BRL');
  assert.equal(WMT.normalize({ cartAlertPct: '15' }).cartAlertPct, 15);
  assert.equal(WMT.normalize({ cartAlertPct: 150 }).cartAlertPct, 100);
  assert.equal(WMT.normalize({ cartAlertPct: -3 }).cartAlertPct, 0);
  assert.equal(WMT.normalize({ cartAlertPct: 'x' }).cartAlertPct, 10);
  assert.equal(WMT.normalize({ history: 'sim' }).history, false);
  assert.equal(WMT.normalize({ history: true }).history, true);
  // bruto CLT só existe em reais
  assert.equal(WMT.normalize({ currency: 'EUR', salaryType: 'gross' }).salaryType, 'net');
});

test('peso do preço no salário define a faixa da etiqueta', () => {
  assert.equal(WMT.salaryShare(150, base), 0.05);
  assert.equal(WMT.salaryShare(150, { ...base, salary: 0 }), 0);
  assert.equal(WMT.tier(149, base), 'low');
  assert.equal(WMT.tier(150, base), 'mid');
  assert.equal(WMT.tier(749, base), 'mid');
  assert.equal(WMT.tier(750, base), 'high');
});

test('aviso do carrinho é proporcional ao valor', () => {
  assert.equal(WMT.cartAlertLevel(300, base), 'modal');   // 10% do salário
  assert.equal(WMT.cartAlertLevel(250, base), 'strip');
  assert.equal(WMT.cartAlertLevel(0, base), 'strip');     // sem total confiável: faixa sem número
  assert.equal(WMT.cartAlertLevel(null, base), 'strip');
  assert.equal(WMT.cartAlertLevel(300, { ...base, pause: false }), 'none');
  assert.equal(WMT.cartAlertLevel(300, { ...base, enabled: false }), 'none');
  assert.equal(WMT.cartAlertLevel(300, { ...base, salary: 0 }), 'none');
  assert.equal(WMT.cartAlertLevel(50, { ...base, cartAlertPct: 0 }), 'modal');
});

test('lê a parcela anunciada', () => {
  assert.deepEqual(WMT.parseInstallment('em até 10x de R$ 110,00 sem juros'), { n: 10, pmt: 110 });
  assert.deepEqual(WMT.parseInstallment('12x R$ 99,90'), { n: 12, pmt: 99.9 });
  assert.deepEqual(WMT.parseInstallment('ou 3 x de R$ 1.033,30'), { n: 3, pmt: 1033.3 });
  assert.equal(WMT.parseInstallment('1x R$ 50,00'), null);
  assert.equal(WMT.parseInstallment('60x R$ 10,00'), null);
  assert.equal(WMT.parseInstallment('R$ 100,00'), null);
  assert.equal(WMT.parseInstallment(''), null);
});

test('parcela: juros embutidos e horas por mês', () => {
  const info = WMT.installmentInfo(1000, 10, 110, base);
  assert.equal(info.rate.toFixed(4), '0.0177');
  assert.equal(info.total, 1100);
  assert.equal(info.extra, 100);
  assert.equal(info.monthHours.toFixed(2), '6.29');
  const free = WMT.installmentInfo(1000, 10, 100, base);
  assert.equal(free.rate, 0);
  assert.equal(free.extra, 0);
  assert.equal(info.hidden, true);
  assert.equal(free.hidden, false);
  // arredondamento de centavos não é juros
  assert.equal(WMT.installmentInfo(2499.9, 12, 208.33, base).hidden, false);
});

test('reconhece páginas de produto', () => {
  assert.equal(WMT.isProductPage('www.amazon.com.br', '/Echo-Dot/dp/B09B8V1LZ3'), true);
  assert.equal(WMT.isProductPage('www.amazon.com.br', '/gp/product/B09B8V1LZ3'), true);
  assert.equal(WMT.isProductPage('www.amazon.com.br', '/s'), false);
  assert.equal(WMT.isProductPage('produto.mercadolivre.com.br', '/MLB-1234567-fone-_JM'), true);
  assert.equal(WMT.isProductPage('www.mercadolivre.com.br', '/fone-bluetooth/p/MLB123456'), true);
  assert.equal(WMT.isProductPage('lista.mercadolivre.com.br', '/fone'), false);
  assert.equal(WMT.isProductPage('shopee.com.br', '/Fone-Bluetooth-i.123.456'), true);
  assert.equal(WMT.isProductPage('pt.aliexpress.com', '/item/1005001234.html'), true);
  assert.equal(WMT.isProductPage('www.exemplo.com.br', '/dp/x'), false);
});

test('reconhece páginas de busca', () => {
  assert.equal(WMT.isListingPage('www.amazon.com.br', '/s', '?k=fone'), true);
  assert.equal(WMT.isListingPage('www.amazon.com.br', '/dp/B0', ''), false);
  assert.equal(WMT.isListingPage('lista.mercadolivre.com.br', '/fone', ''), true);
  assert.equal(WMT.isListingPage('shopee.com.br', '/search', '?keyword=fone'), true);
  assert.equal(WMT.isListingPage('pt.aliexpress.com', '/w/wholesale-fone.html', ''), true);
  assert.equal(WMT.isListingPage('www.exemplo.com.br', '/s', '?k=fone'), false);
});

test('raízes de mutação: tira as contidas em outra e as desconectadas', () => {
  class N {
    constructor(parent = null, connected = true) { this.parent = parent; this.isConnected = connected; }
    contains(o) { for (let x = o; x; x = x.parent) if (x === this) return true; return false; }
  }
  const a = new N(), b = new N(a), c = new N(), d = new N(null, false);
  assert.deepEqual(WMT.topRoots([b, a, c, null, d, a]), [a, c]);
  assert.deepEqual(WMT.topRoots([]), []);
});

test('horas resgatadas viram algo concreto', () => {
  assert.equal(WMT.savedText(36, base), 'quase 1 semana de trabalho');
  assert.equal(WMT.savedText(40, base), '1,0 semana de trabalho');
  assert.equal(WMT.savedText(100, base), '2,5 semanas de trabalho');
  assert.equal(WMT.savedText(24, base), '3,0 dias de trabalho');
  assert.equal(WMT.savedText(4, base), '4,0 h de trabalho');
  assert.equal(WMT.savedText(0, base), '');
  // 6x1: semana de seis dias
  assert.equal(WMT.savedText(96, { ...base, scale: '6x1' }), '2,0 semanas de trabalho');
});

test('formata dinheiro na moeda do perfil', () => {
  assert.equal(WMT.money(1299.9), 'R$ 1.299,90');
  assert.equal(WMT.money(1299.9, 'USD'), 'US$ 1.299,90');
  assert.equal(WMT.money(1299.9, 'EUR'), '€ 1.299,90');
});

test('verificador de lojas quebradas', () => {
  let h = {};
  h = WMT.recordScan(h, 'shopee.com.br', 12, 1);
  h = WMT.recordScan(h, 'shopee.com.br', 0, 2);
  h = WMT.recordScan(h, 'shopee.com.br', 0, 3);
  assert.deepEqual(WMT.brokenStores(h), []);
  const before = h;
  h = WMT.recordScan(h, 'shopee.com.br', 0, 4);
  assert.deepEqual(WMT.brokenStores(h), ['shopee.com.br']);
  assert.notEqual(h, before, 'não altera o objeto recebido');
  h = WMT.recordScan(h, 'shopee.com.br', 5, 5);
  assert.deepEqual(WMT.brokenStores(h), []);
  // nunca viu preço suficiente: não acusa
  let n = {};
  for (let i = 0; i < 5; i++) n = WMT.recordScan(n, 'x.com', 0, i);
  assert.deepEqual(WMT.brokenStores(n), []);
});

test('link de issue leva só a loja e a versão', () => {
  const url = new URL(WMT.issueUrl('shopee.com.br', '4.0.0'));
  assert.equal(url.origin + url.pathname, 'https://github.com/igorgmnzmonte/WorthMyTimeExtension/issues/new');
  assert.match(url.searchParams.get('title'), /shopee\.com\.br/);
  assert.match(url.searchParams.get('body'), /4\.0\.0/);
  assert.deepEqual([...url.searchParams.keys()].sort(), ['body', 'title']);
});

test('vistos recentemente: mais novo primeiro, sem repetir, até 20', () => {
  let list = [];
  for (let i = 0; i < 25; i++) list = WMT.pushHistory(list, { name: `P${i}`, price: i + 1, url: `https://a/${i}`, at: i });
  assert.equal(list.length, 20);
  assert.equal(list[0].name, 'P24');
  list = WMT.pushHistory(list, { name: 'P10 de novo', price: 11, url: 'https://a/10', at: 99 });
  assert.equal(list[0].name, 'P10 de novo');
  assert.equal(list.filter((x) => x.url === 'https://a/10').length, 1);
  assert.equal(WMT.pushHistory([], { name: 'x', price: 1, url: 'u' }, 5).length, 1);
});

test('perfil da extensão volta para o site sem apagar o resto', () => {
  const site = { salary: 2000, scale: '5x2', hours: 8, unit: 'dias', subs: [{ name: 'Netflix' }], updatedAt: 100 };
  const p = { ...base, salary: 4200, scale: '6x1', updatedAt: 200 };
  assert.deepEqual(WMT.toSite(p, site), {
    salary: 4200, salaryType: 'net', commute: 0, scale: '6x1', hours: 8, unit: 'dias', subs: [{ name: 'Netflix' }], updatedAt: 200
  });
  assert.equal(WMT.toSite({ ...p, updatedAt: 100 }, site), null); // site igual ou mais novo
  assert.equal(WMT.toSite({ ...p, updatedAt: 0 }, null), null);   // perfil nunca editado
  assert.equal(WMT.toSite({ ...p, currency: 'USD' }, site), null); // o site é só em reais
  assert.equal(WMT.toSite(p, null).salary, 4200);                  // site sem estado
});

test('preço estruturado na moeda pedida', () => {
  const ld = [{ '@type': 'Product', offers: { '@type': 'Offer', price: 99, priceCurrency: 'USD' } }];
  assert.equal(WMT.priceFromLd(ld, 'USD'), 99);
  assert.equal(WMT.priceFromLd(ld), null);
});

// ---------------------------------------------------------------- revisão final
test('revisão: a pausa no carrinho respeita a moeda (lojas brasileiras cobram em reais)', () => {
  assert.equal(WMT.cartAlertLevel(300, { ...base, currency: 'USD' }), 'none');
  assert.equal(WMT.cartAlertLevel(300, { ...base, currency: 'EUR' }), 'none');
});

test('revisão: o salário do site (sempre em reais) só entra num perfil em reais', () => {
  const site = { salary: 5000, salaryType: 'net', scale: '5x2', hours: 8, commute: 0, updatedAt: 500 };
  const eur = WMT.normalize({ salary: 2500, currency: 'EUR', updatedAt: 100 });
  assert.equal(WMT.pullFromSite(eur, site), null);
  const brl = WMT.normalize({ salary: 2500, updatedAt: 100 });
  assert.equal(WMT.pullFromSite(brl, site).salary, 5000);
  assert.equal(WMT.pullFromSite({ ...brl, updatedAt: 600 }, site), null); // extensão mais nova
  assert.equal(WMT.pullFromSite(brl, null), null);
});

test('revisão: boas-vindas na instalação e na atualização de quem ainda não tem salário', () => {
  assert.equal(WMT.needsWelcome('install', base), true);
  assert.equal(WMT.needsWelcome('update', WMT.normalize({ salary: 0 })), true);
  assert.equal(WMT.needsWelcome('update', base), false);
  assert.equal(WMT.needsWelcome('chrome_update', WMT.normalize({ salary: 0 })), false);
});

// ---------------------------------------------------------------- pequenos acertos da revisão
test('lojas conhecidas pelo endereço', () => {
  assert.equal(WMT.isKnownStore('www.amazon.com.br'), true);
  assert.equal(WMT.isKnownStore('produto.mercadolivre.com.br'), true);
  assert.equal(WMT.isKnownStore('shopee.com.br'), true);
  assert.equal(WMT.isKnownStore('pt.aliexpress.com'), true);
  assert.equal(WMT.isKnownStore('loja.exemplo.com.br'), false);
  assert.equal(WMT.isKnownStore('amazon.com.br.golpe.com'), false);
  assert.equal(WMT.isKnownStore(''), false);
});

test('ler a página: diz por que nada aparece antes de tentar', () => {
  assert.equal(WMT.readPageBlock(WMT.normalize({ salary: 0 }), 'loja.exemplo.com.br'), 'salary');
  assert.equal(WMT.readPageBlock({ ...base, enabled: false }, 'loja.exemplo.com.br'), 'off');
  assert.equal(WMT.readPageBlock({ ...base, currency: 'USD' }, 'www.amazon.com.br'), 'currency');
  assert.equal(WMT.readPageBlock({ ...base, currency: 'USD' }, 'shop.example.com'), null);
  assert.equal(WMT.readPageBlock(base, 'www.amazon.com.br'), null);
});

test('ler a página: mensagem para cada resultado', () => {
  assert.match(WMT.readPageMessage('off', null), /desligada/);
  assert.match(WMT.readPageMessage('currency', null), /reais/);
  assert.match(WMT.readPageMessage('salary', null), /salário/);
  assert.match(WMT.readPageMessage(null, { ok: false }), /não pode ser lida/);
  assert.match(WMT.readPageMessage(null, { ok: true, found: 0 }), /não publica um preço/);
  assert.equal(WMT.readPageMessage(null, { ok: true, found: 2 }), null);
});
