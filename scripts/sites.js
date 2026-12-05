/* WorthMyTime: onde está o preço em cada loja.
   Cada leitor recebe a raiz da página e devolve [{ anchor, price, place }]:
   anchor é o elemento do preço, price o valor em reais e place onde a etiqueta entra
   ("after": logo depois do anchor; "inside": no fim do anchor).
   Para uma loja nova, acrescente um leitor em SITES. O leitor genérico serve para lojas sem estrutura estável. */
(function (root) {
  'use strict';
  const WMT = root.WMT;
  const BADGE = 'wmt-time, wmt-panel, .wmt-float'; // o que a própria extensão põe na página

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
     (essas lojas costumam separar "R$" e o número em elementos vizinhos) e descarta riscados.
     Entra nos shadow roots: abertos sempre; fechados, em content scripts, por chrome.dom (só em elementos
     com hífen no nome, os únicos que costumam ter um). */
  const MAX_PRICE_TEXT = 40;
  const SKIP = `${BADGE}, script, style, noscript, input, textarea, [contenteditable="true"]`;

  function shadowOf(el) {
    if (el.shadowRoot) return el.shadowRoot;
    if (!el.localName.includes('-') || el.localName.startsWith('wmt-')) return null;
    try { return root.chrome?.dom?.openOrClosedShadowRoot?.(el) || null; } catch { return null; }
  }

  /** Percorre os textos de scope e dos shadow roots dentro dele; chama fn(nó) nos que passam em test. */
  function eachText(scope, test, fn) {
    const roots = [scope];
    while (roots.length) {
      const r = roots.shift();
      const walker = document.createTreeWalker(r, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => {
          if (n.nodeType === 1) {
            if (n.localName.startsWith('wmt-')) return NodeFilter.FILTER_REJECT;
            const sr = shadowOf(n);
            if (sr) { roots.push(sr); WMT.onShadowRoot?.(sr); }
            return NodeFilter.FILTER_SKIP;
          }
          if (!test(n.nodeValue)) return NodeFilter.FILTER_SKIP;
          const p = n.parentElement;
          return !p || p.closest(SKIP) ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_ACCEPT;
        }
      });
      while (walker.nextNode()) fn(walker.currentNode);
    }
  }

  function generic(scope) {
    const out = [];
    const seen = new Set();
    eachText(scope, (t) => t.includes('R$'), (node) => {
      const start = node.parentElement;
      let el = start;
      for (let i = 0; el && i < 3 && WMT.parseBRL(textOf(el)) === null; i++) el = el.parentElement;
      if (!el || seen.has(el)) return;
      seen.add(el);
      const text = textOf(el);
      if (text.trim().length > MAX_PRICE_TEXT) return; // é um card inteiro, não um preço
      const price = WMT.parseBRL(text);
      if (!price || isStruck(start)) return;
      out.push({ anchor: el, price, place: 'inside' });
    });
    return out;
  }

  /* ---------------------------------------------------------------- qualquer loja (com permissão) */
  /* Lê o preço que a própria loja publica para buscadores: JSON-LD do schema.org (Product/Offer),
     ou as meta tags de produto, na moeda pedida. Só age em páginas de produto: sem dados estruturados, nada aparece. */
  function ldBlocks(scope) {
    const blocks = [];
    scope.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
      try { blocks.push(JSON.parse(el.textContent)); } catch { /* bloco inválido: ignora */ }
    });
    return blocks;
  }

  function readStructured(scope = document, currency = 'BRL') {
    const ld = WMT.priceFromLd(ldBlocks(scope), currency);
    if (ld) return ld;
    const meta = (sel) => scope.querySelector(sel)?.getAttribute('content');
    const cur = (meta('meta[property="product:price:currency"], meta[property="og:price:currency"], meta[itemprop="priceCurrency"]') || '').toUpperCase();
    const amount = meta('meta[property="product:price:amount"], meta[property="og:price:amount"], meta[itemprop="price"]');
    const v = parseFloat(String(amount || '').replace(',', '.'));
    return cur === currency && v > 0 ? v : null;
  }

  function floating() {
    let box = document.querySelector('.wmt-float');
    if (!box) {
      box = document.createElement('div');
      box.className = 'wmt-float';
      // estilo inline com !important: não depende de CSS injetado e a loja não o sobrescreve
      const css = { all: 'initial', position: 'fixed', right: '16px', bottom: '16px', 'z-index': '2147483646',
        display: 'block', filter: 'drop-shadow(0 6px 16px rgba(6, 40, 46, .25))' };
      for (const [k, v] of Object.entries(css)) box.style.setProperty(k, v, 'important');
      document.body.appendChild(box);
    }
    return box;
  }

  /** O maior texto visível que mostra exatamente esse valor em reais (ou null). */
  function anchorFor(scope, price) {
    let best = null, bestSize = -1;
    for (const { anchor } of generic(scope)) {
      if (Math.abs((WMT.parseBRL(textOf(anchor)) || 0) - price) > 0.009) continue;
      const r = anchor.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const size = parseFloat(getComputedStyle(anchor).fontSize) || 0;
      if (size > bestSize) { best = anchor; bestSize = size; }
    }
    return best;
  }

  /* Lojas fora da lista. Lê sempre a página inteira (o preço estruturado é um só) na moeda do perfil,
     que content.js põe em WMT.currency. Em reais, a etiqueta vai ao lado do preço visível; senão, num canto. */
  function structured() {
    const currency = WMT.currency || 'BRL';
    const price = readStructured(document, currency);
    if (!price) { document.querySelector('.wmt-float')?.remove(); return []; }
    const best = currency === 'BRL' ? anchorFor(document.body, price) : null;
    if (best) { document.querySelector('.wmt-float')?.remove(); return [{ anchor: best, price, place: 'after' }]; }
    return [{ anchor: floating(), price, place: 'inside' }];
  }

  /* ---------------------------------------------------------------- total do carrinho */
  /* Nunca "o maior preço da página": carrinhos mostram recomendações mais caras que o total.
     Primeiro o elemento conhecido da loja; depois o valor ao lado de um rótulo "Total" (preferido) ou "Subtotal". */
  const storeOf = (host) => (/(^|\.)amazon\.com\.br$/.test(host) ? 'amazon'
    : /(^|\.)mercadolivre\.com\.br$/.test(host) ? 'ml' : 'other');
  const CART_TOTAL = { amazon: '#sc-subtotal-amount-activecart, #sc-subtotal-amount-buybox, .grand-total-price' };

  function totalByLabel(scope) {
    const found = { total: [], subtotal: [] };
    eachText(scope, (t) => t.length <= 60 && /^\s*(sub)?total\b/i.test(t), (node) => {
      const kind = /^\s*subtotal/i.test(node.nodeValue) ? 'subtotal' : 'total';
      for (let el = node.parentElement, i = 0; el && i < 4; i++, el = el.parentElement) {
        const text = textOf(el);
        if (text.length > 160) break;
        const v = WMT.parseBRL(text);
        if (v) { if (!isStruck(el, 1)) found[kind].push(v); break; }
      }
    });
    const list = found.total.length ? found.total : found.subtotal;
    return list.length ? Math.max(...list) : null;
  }

  /** Total do carrinho ou da finalização, ou null quando não há um total confiável. */
  function cartTotal(scope, host) {
    const sel = CART_TOTAL[storeOf(host)];
    const el = sel && scope.querySelector(sel);
    return (el && WMT.parseBRL(textOf(el))) || totalByLabel(scope);
  }

  /* ---------------------------------------------------------------- página do produto */
  function productName(scope) {
    const stack = ldBlocks(scope);
    while (stack.length) {
      const n = stack.pop();
      if (!n || typeof n !== 'object') continue;
      if (Array.isArray(n)) { stack.push(...n); continue; }
      if ([].concat(n['@type'] || []).some((t) => /^Product$/i.test(t)) && n.name) return String(n.name);
      if (n['@graph']) stack.push(n['@graph']);
    }
    return scope.querySelector('meta[property="og:title"]')?.getAttribute('content') || document.title || '';
  }

  /** { name, price, anchor } do produto da página; anchor é o elemento do preço principal (ou null). */
  function productInfo(scope, host) {
    const store = storeOf(host);
    let name = '', hit = null;
    if (store === 'amazon') {
      name = scope.querySelector('#productTitle')?.textContent || '';
      const main = scope.querySelector('#corePrice_feature_div, #corePriceDisplay_desktop_feature_div, #apex_desktop');
      hit = (main && amazon(main)[0]) || amazon(scope).find((x) => x.anchor.closest('.priceToPay')) || null;
    } else if (store === 'ml') {
      name = scope.querySelector('.ui-pdp-title')?.textContent || '';
      const main = scope.querySelector('.ui-pdp-price__second-line');
      hit = (main && mercadoLivre(main)[0]) || null;
    }
    if (!hit) {
      const price = readStructured(scope, 'BRL');
      if (!price) return null;
      hit = { price, anchor: anchorFor(scope, price) };
      name = name || productName(scope);
    }
    return { name: name.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Produto', price: hit.price, anchor: hit.anchor };
  }

  /** A parcela anunciada na página: { n, pmt } ou null. */
  function installmentNear(scope, host) {
    const sel = {
      amazon: '#installmentCalculator_feature_div, #best-offer-string-cc, [id*="installment" i]',
      ml: '.ui-pdp-price__subtitles, [class*="installments"]'
    }[storeOf(host)];
    for (const el of sel ? scope.querySelectorAll(sel) : []) {
      const hit = WMT.parseInstallment(textOf(el));
      if (hit) return hit;
    }
    let hit = null;
    eachText(scope, (t) => /\d\s*x/i.test(t), (node) => {
      for (let el = node.parentElement, i = 0; el && i < 2 && !hit; i++, el = el.parentElement) {
        const text = textOf(el);
        if (text.length <= 120) hit = WMT.parseInstallment(text);
      }
    });
    return hit;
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

  root.WMT = Object.assign(WMT, { siteFor, anySite, textOf, readStructured, cartTotal, productInfo, installmentNear });
})(globalThis);
