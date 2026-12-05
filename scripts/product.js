/* WorthMyTime: na página do produto de uma loja conhecida, um painel logo abaixo da etiqueta do preço:
   - a parcela anunciada em tempo de trabalho por mês, e os juros embutidos quando a soma das parcelas
     passa do preço à vista;
   - "Esperar 72 h", que põe o produto na lista de espera com nome, preço e endereço.
   Não mexe no botão de compra da loja: a decisão continua da pessoa.
   Com "Vistos recentemente" ligado no popup, anota o produto no aparelho (storage.local). */
(function () {
  'use strict';
  if (globalThis.__wmtProduct) return;
  globalThis.__wmtProduct = true;
  const WMT = globalThis.WMT;
  if (!WMT.siteFor(location.hostname)) return;

  const SETTLE_MS = 1200;
  const RETRY_MS = 3000;
  let profile = null, panel = null, info = null, waited = false, noted = '', lastHref = '', timer = 0;

  const active = () => profile && profile.enabled && WMT.hourly(profile) > 0 && profile.currency === 'BRL';
  const isProduct = () => WMT.isProductPage(location.hostname, location.pathname);

  const CSS = `
    :host { all: initial !important; display: block !important; margin: 8px 0 !important; max-width: 520px !important; }
    .p { display: grid; gap: 8px; padding: 10px 12px; border-radius: 10px; background: #f2f6f5; color: #10272b;
      border: 1px solid #d3dedc; font: 400 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
    p { margin: 0; }
    b { font-weight: 600; color: #06525c; }
    .warn b { color: #9e2018; }
    button { justify-self: start; min-height: 32px; padding: 0 12px; border: 0; border-radius: 8px; background: #06525c;
      color: #f7f9f8; font: 600 13px/1 system-ui, sans-serif; cursor: pointer; }
    button:disabled { background: #e1f3ec; color: #0b5e45; cursor: default; }
    button:focus-visible { outline: 3px solid rgba(6, 82, 92, .35); outline-offset: 2px; }`;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const pct = (rate) => (rate * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function build() {
    const host = document.createElement('wmt-panel');
    host.dataset.kind = 'product';
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    const box = el('div', 'p');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'WorthMyTime');
    root.append(style, box);
    return host;
  }

  function fill(host) {
    const box = host.shadowRoot.querySelector('.p');
    const parts = [];
    const inst = WMT.installmentNear(document, location.hostname);
    if (inst) {
      const x = WMT.installmentInfo(info.price, inst.n, inst.pmt, profile);
      parts.push(el('p', null, null));
      parts[0].append(`${inst.n}x de ${WMT.brl(inst.pmt)}: `, el('b', null, WMT.formatLong(x.monthHours, profile)),
        ` de trabalho por mês, durante ${inst.n} meses.`);
      if (x.hidden) {
        const w = el('p', 'warn');
        w.append('Juros embutidos de ', el('b', null, `${pct(x.rate)}% ao mês`), `: ${WMT.brl(x.extra)} a mais que à vista.`);
        parts.push(w);
      }
    }
    const btn = el('button', null, waited ? 'Na espera: decida em 72 horas' : 'Esperar 72 h antes de comprar');
    btn.type = 'button';
    btn.disabled = waited;
    btn.addEventListener('click', async () => {
      await WMT.addWait({ name: info.name, price: info.price, url: location.href });
      waited = true;
      btn.textContent = 'Na espera: decida em 72 horas';
      btn.disabled = true;
    });
    box.replaceChildren(...parts, btn);
  }

  function place(host) {
    const a = info.anchor;
    if (a?.isConnected) {
      const after = a.nextElementSibling?.localName === 'wmt-time' ? a.nextElementSibling : a;
      // dentro de um texto em linha, o painel vai depois do bloco que contém o preço
      const block = getComputedStyle(after.parentElement || after).display.startsWith('inline') ? after.parentElement : null;
      (block || after).insertAdjacentElement('afterend', host);
    } else {
      host.style.setProperty('position', 'fixed', 'important');
      host.style.setProperty('right', '16px', 'important');
      host.style.setProperty('bottom', '16px', 'important');
      host.style.setProperty('z-index', '2147483646', 'important');
      document.body.appendChild(host);
    }
  }

  function remove() {
    panel?.remove();
    panel = null;
  }

  function update() {
    clearTimeout(timer);
    if (!active() || !isProduct()) { remove(); return; }
    info = WMT.productInfo(document, location.hostname);
    if (!info) { timer = setTimeout(update, RETRY_MS); return; } // a página ainda está montando o preço
    if (!panel) panel = build();
    fill(panel);
    if (!panel.isConnected) place(panel);
    if (profile.history && noted !== location.href) {
      noted = location.href;
      WMT.addHistory({ name: info.name, price: info.price, url: location.href });
    }
  }

  function onNavigate() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    waited = false;
    remove();
    timer = setTimeout(update, SETTLE_MS);
  }

  // a loja pode redesenhar a área do preço e levar o painel junto: põe de volta
  let pending = 0;
  new MutationObserver(() => {
    if (!panel || panel.isConnected || pending) return;
    pending = setTimeout(() => { pending = 0; if (panel && !panel.isConnected) update(); }, 500);
  }).observe(document.documentElement, { childList: true, subtree: true });

  if (globalThis.navigation) navigation.addEventListener('currententrychange', onNavigate);
  window.addEventListener('popstate', onNavigate);
  WMT.onProfileChange((p) => { profile = p; update(); });
  WMT.loadProfile().then((p) => { profile = p; onNavigate(); });
})();
