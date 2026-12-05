/* Testes dos leitores de página (scripts/sites.js) no próprio Chrome. Rode: tools/test-browser.sh */
(function () {
  'use strict';
  const WMT = window.WMT, F = window.FIXTURES, out = [];
  const ok = (cond, msg) => out.push(`${cond ? 'PASS' : 'FAIL'} ${msg}`);
  const mount = (html) => { const d = document.createElement('div'); d.setHTMLUnsafe(html); document.body.append(d); return d; };
  const run = (name, fn) => { try { fn(); } catch (e) { out.push(`FAIL ${name}: ${e.message}`); } };
  const amazon = WMT.siteFor('www.amazon.com.br'), ml = WMT.siteFor('www.mercadolivre.com.br'), shopee = WMT.siteFor('shopee.com.br');

  run('listagens', () => {
    const a = amazon.find(mount(F.amazonListing));
    ok(a.length === 1 && a[0].price === 1299.9, `Amazon ignora o preço riscado (${a.map((x) => x.price)})`);
    const m = ml.find(mount(F.mlListing));
    ok(m.length === 1 && m[0].price === 2499.9, `Mercado Livre ignora preço antigo e parcela (${m.map((x) => x.price)})`);
  });

  run('carrinho', () => {
    ok(WMT.cartTotal(mount(F.amazonCart), 'www.amazon.com.br') === 1299, 'Amazon: subtotal, não a recomendação mais cara');
    ok(WMT.cartTotal(mount(F.labelCart), 'shopee.com.br') === 250, 'rótulo "Total" vence "Subtotal" e a recomendação');
    ok(WMT.cartTotal(mount(F.noTotalCart), 'shopee.com.br') === null, 'sem rótulo de total: null');
  });

  run('produto', () => {
    const s = mount(F.amazonProduct);
    const p = WMT.productInfo(s, 'www.amazon.com.br');
    ok(p && p.name === 'Echo Dot 5ª geração' && p.price === 1000 && p.anchor?.classList.contains('a-price'), `Amazon: nome, preço e âncora (${JSON.stringify(p && { n: p.name, p: p.price })})`);
    const i = WMT.installmentNear(s, 'www.amazon.com.br');
    ok(i && i.n === 10 && i.pmt === 110, 'Amazon: parcela');
    const m = mount(F.mlProduct);
    const q = WMT.productInfo(m, 'www.mercadolivre.com.br');
    ok(q && q.name === 'Fone XYZ' && q.price === 2499.9, 'Mercado Livre: nome e preço');
    const j = WMT.installmentNear(m, 'www.mercadolivre.com.br');
    ok(j && j.n === 12 && j.pmt === 208.33, 'Mercado Livre: parcela');
    const g = mount(F.ldProduct);
    const r = WMT.productInfo(g, 'shopee.com.br');
    ok(r && r.name === 'Fone Shopee' && r.price === 89.9 && r.anchor && /89,90/.test(r.anchor.textContent), 'outras lojas: JSON-LD e elemento do preço');
    const k = WMT.installmentNear(g, 'shopee.com.br');
    ok(k && k.n === 3 && k.pmt === 29.97, 'outras lojas: parcela pelo texto');
  });

  run('shadow', () => {
    const found = shopee.find(mount(F.shadowPrice));
    ok(found.length === 1 && found[0].price === 59.9, `leitor genérico entra em shadow root aberto (${found.length})`);
  });

  document.getElementById('out').textContent = out.join('\n') + '\nDONE';
})();
