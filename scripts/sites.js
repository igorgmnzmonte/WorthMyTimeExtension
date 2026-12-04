/* WorthMyTime: onde está o preço em cada loja.
   Cada leitor recebe a raiz da página e devolve [{ anchor, price, place }]:
   anchor é o elemento do preço, price o valor em reais e place onde a etiqueta entra
   ("after": logo depois do anchor; "inside": no fim do anchor).
   Para uma loja nova, acrescente um leitor em SITES. O leitor genérico serve para lojas sem estrutura estável. */
(function (root) {
  'use strict';
  const WMT = root.WMT;
  const BADGE = '.wmt-badge';

  /** Texto do elemento sem contar as etiquetas que a própria extensão inseriu. */
  function textOf(el) {
    let out = '';
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest(BADGE) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
    });
    while (walker.nextNode()) out += walker.currentNode.nodeValue;
    return out;
  }

  /** Preço riscado (o "de" de um "de/por") nunca ganha etiqueta. */
  function isStruck(el, levels = 5) {
    for (let i = 0; el && i < levels; i++, el = el.parentElement) {
      if (/^(S|DEL|STRIKE)$/.test(el.tagName)) return true;
      if (getComputedStyle(el).textDecorationLine.includes('line-through')) return true;
    }
    return false;
  }

  /* ---------------------------------------------------------------- Amazon */
  function amazon(scope) {
    const out = [];
    scope.querySelectorAll('.a-price').forEach((el) => {
      // preço de lista, preço riscado e preço por unidade ficam de fora
      if (el.closest('.a-text-price, [data-a-strike="true"], [data-a-color="secondary"], .basisPrice')) return;
      const offscreen = el.querySelector('.a-offscreen')?.textContent;
      const whole = el.querySelector('.a-price-whole')?.textContent;
      const fraction = el.querySelector('.a-price-fraction')?.textContent;
      const price = WMT.parseBRL(offscreen) ??
        (whole ? WMT.parseBRL(`R$ ${whole.replace(/[^\d.]/g, '')},${(fraction || '0').replace(/\D/g, '')}`) : null);
      if (price) out.push({ anchor: el, price, place: 'after' });
    });
    return out;
  }

  /* ---------------------------------------------------------------- Mercado Livre */
  function mercadoLivre(scope) {
    const out = [];
    scope.querySelectorAll('.andes-money-amount').forEach((el) => {
      if (el.classList.contains('andes-money-amount--previous')) return;           // preço antigo
      if (el.parentElement?.closest('.andes-money-amount')) return;                // valor aninhado
      if (el.closest('s, del, [class*="installments"], .ui-pdp-price__subtitles')) return; // parcela
      const fraction = el.querySelector('.andes-money-amount__fraction')?.textContent;
      if (!fraction) return;
      const cents = el.querySelector('.andes-money-amount__cents')?.textContent || '0';
      const price = WMT.parseBRL(`R$ ${fraction.trim()},${cents.trim()}`);
      if (price) out.push({ anchor: el, price, place: 'after' });
    });
    return out;
  }

  /* ---------------------------------------------------------------- genérico (Shopee, AliExpress) */
  /* Procura textos com "R$", sobe até achar o menor elemento que tem o preço inteiro
     (essas lojas costumam separar "R$" e o número em elementos vizinhos) e descarta riscados. */
  const MAX_PRICE_TEXT = 40;

  function generic(scope) {
    const out = [];
    const seen = new Set();
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => {
        if (!n.nodeValue.includes('R$')) return NodeFilter.FILTER_SKIP;
        const p = n.parentElement;
        if (!p || p.closest(`${BADGE}, script, style, noscript, input, textarea, [contenteditable="true"]`)) return NodeFilter.FILTER_SKIP;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) {
      const start = walker.currentNode.parentElement;
      let el = start;
      for (let i = 0; el && i < 3 && WMT.parseBRL(textOf(el)) === null; i++) el = el.parentElement;
      if (!el || seen.has(el)) continue;
      seen.add(el);
      const text = textOf(el);
      if (text.trim().length > MAX_PRICE_TEXT) continue; // é um card inteiro, não um preço
      const price = WMT.parseBRL(text);
      if (!price || isStruck(start)) continue;
      out.push({ anchor: el, price, place: 'inside' });
    }
    return out;
  }

  /* ---------------------------------------------------------------- qualquer loja (com permissão) */
  /* Lê o preço que a própria loja publica para buscadores: JSON-LD do schema.org (Product/Offer em BRL),
     ou as meta tags de produto. Depois procura na página o elemento que mostra esse valor; se não achar,
     a etiqueta fica num canto da tela. Só age em páginas de produto: sem dados estruturados, nada aparece. */
  function readStructured() {
    const blocks = [];
    document.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
      try { blocks.push(JSON.parse(el.textContent)); } catch { /* bloco inválido: ignora */ }
    });
    const ld = WMT.priceFromLd(blocks);
    if (ld) return ld;
    const meta = (sel) => document.querySelector(sel)?.getAttribute('content');
    const cur = (meta('meta[property="product:price:currency"], meta[property="og:price:currency"], meta[itemprop="priceCurrency"]') || '').toUpperCase();
    const amount = meta('meta[property="product:price:amount"], meta[property="og:price:amount"], meta[itemprop="price"]');
    const v = parseFloat(String(amount || '').replace(',', '.'));
    return cur === 'BRL' && v > 0 ? v : null;
  }

  function floating() {
    let box = document.querySelector('.wmt-float');
    if (!box) {
      box = document.createElement('div');
      box.className = 'wmt-float';
      document.body.appendChild(box);
    }
    return box;
  }

  function structured(scope) {
    const price = readStructured();
    if (!price) { document.querySelector('.wmt-float')?.remove(); return []; }
    // o maior texto visível da página que mostra exatamente esse valor
    let best = null, bestSize = 0;
    for (const { anchor } of generic(scope)) {
      if (Math.abs((WMT.parseBRL(textOf(anchor)) || 0) - price) > 0.009) continue;
      const r = anchor.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const size = parseFloat(getComputedStyle(anchor).fontSize) || 0;
      if (size > bestSize) { best = anchor; bestSize = size; }
    }
    if (best) { document.querySelector('.wmt-float')?.remove(); return [{ anchor: best, price, place: 'after' }]; }
    return [{ anchor: floating(), price, place: 'inside' }];
  }

  const SITES = [
    { host: /(^|\.)amazon\.com\.br$/, find: amazon },
    { host: /(^|\.)mercadolivre\.com\.br$/, find: mercadoLivre },
    { host: /(^|\.)shopee\.com\.br$/, find: generic },
    { host: /(^|\.)aliexpress\.(com|us)$/, find: generic }
  ];

  const siteFor = (hostname) => SITES.find((s) => s.host.test(hostname)) || null;
  /** Para lojas fora da lista, quando a pessoa permite: só os dados estruturados. */
  const anySite = { host: /./, find: structured };

  root.WMT = Object.assign(WMT, { siteFor, anySite, textOf, readStructured });
})(globalThis);
