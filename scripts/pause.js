/* WorthMyTime: a pausa no carrinho. Quando a pessoa abre o carrinho ou a finalização de compra numa loja
   conhecida, mostra o custo do carrinho em tempo de trabalho e oferece esperar 72 horas.
   - O total vem de WMT.cartTotal (o elemento da loja ou o rótulo "Total"), nunca do maior preço da página.
   - A partir do limite do perfil (padrão: 10% do salário) aparece um diálogo; abaixo dele, ou sem um total
     confiável, uma faixa discreta no topo, que não tira o foco de nada.
   - Cada carrinho (loja + valor) avisa uma vez por sessão. Tudo vive num shadow root, longe do CSS da loja. */
(function () {
  'use strict';
  if (globalThis.__wmtPause) return;
  globalThis.__wmtPause = true;
  const WMT = globalThis.WMT;
  if (!WMT.siteFor(location.hostname)) return;

  const SETTLE_MS = 1200; // o carrinho costuma montar o total depois do carregamento
  let lastHref = '';
  let panel = null;

  const CSS = `
    :host { all: initial !important; }
    * { box-sizing: border-box; }
    .back { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center; padding: 16px;
      background: rgba(6, 40, 46, .55); font: 400 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
    .box { width: min(420px, 100%); padding: 24px; border-radius: 14px; background: #f7f9f8; color: #06525c;
      box-shadow: 0 30px 80px -20px rgba(6, 40, 46, .6); }
    .brand { margin: 0 0 12px; font-size: 13px; font-weight: 600; color: #2f737d; }
    h2 { margin: 0 0 8px; font-size: 22px; line-height: 1.2; font-weight: 600; }
    p { margin: 0; color: #10272b; }
    b { color: #9e2018; font-weight: 600; }
    .acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
    button { min-height: 44px; padding: 0 18px; border-radius: 8px; font: 600 15px/1 system-ui, sans-serif; cursor: pointer; }
    .wait { border: 0; background: #06525c; color: #f7f9f8; }
    .go { border: 1px solid #c9d6d4; background: #fff; color: #06525c; }
    button:focus-visible { outline: 3px solid rgba(6, 82, 92, .35); outline-offset: 2px; }
    .small { margin-top: 14px; font-size: 12px; color: #2f737d; }
    .strip { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 2147483647;
      width: min(640px, calc(100% - 24px)); display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 16px;
      border-radius: 12px; background: #06525c; color: #f7f9f8; box-shadow: 0 12px 32px -8px rgba(6, 40, 46, .5);
      font: 400 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
    .strip p { flex: 1; color: inherit; }
    .strip b { color: inherit; }
    .strip button { min-height: 36px; padding: 0 12px; font-size: 14px; }
    .strip .wait { background: #f7f9f8; color: #06525c; }
    .strip .close { min-width: 36px; padding: 0; border: 0; background: transparent; color: #f7f9f8; font-size: 20px; }
    @media (prefers-reduced-motion: no-preference) { .strip, .box { animation: in .18s ease-out; } }
    @keyframes in { from { opacity: 0; transform: translate(var(--tx, 0), -6px); } }
    .strip { --tx: -50%; }`;

  function build(mode) {
    const host = document.createElement('wmt-panel');
    host.dataset.kind = 'pause';
    host.dataset.mode = mode;
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    root.append(style);
    return { host, root };
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  function costLine(total, profile) {
    const p = el('p');
    if (total > 0) {
      p.append('Este carrinho custa ', el('b', null, WMT.formatLong(WMT.workHours(total, profile), profile)),
        ` de trabalho (${WMT.brl(total).replace(' ', ' ')}).`);
    } else {
      p.append('Antes de fechar a compra: quer esperar 72 horas?');
    }
    return p;
  }

  async function saveWait(total, msg, waitBtn, closeBtn) {
    await WMT.addWait({ name: `Carrinho em ${location.hostname.replace(/^www\./, '')}`, price: total || 0, url: location.href });
    msg.textContent = 'Anotado. Em 72 horas o WorthMyTime avisa você, e a decisão fica no popup da extensão.';
    waitBtn.remove();
    if (closeBtn) { closeBtn.textContent = 'Fechar'; closeBtn.focus(); }
  }

  function close() {
    panel?.cleanup?.();
    panel?.host.remove();
    panel = null;
  }

  function showModal(total, profile) {
    const { host, root } = build('modal');
    const back = el('div', 'back'), box = el('div', 'box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 't');
    box.setAttribute('aria-describedby', 'm');
    const title = el('h2', null, 'Antes de fechar a compra'); title.id = 't';
    const msg = costLine(total, profile); msg.id = 'm';
    msg.append(' Se a vontade passar em três dias, essas horas continuam suas.');
    const acts = el('div', 'acts');
    const waitBtn = el('button', 'wait', 'Esperar 72 horas'), goBtn = el('button', 'go', 'Continuar a compra');
    waitBtn.type = goBtn.type = 'button';
    acts.append(waitBtn, goBtn);
    box.append(el('p', 'brand', 'WorthMyTime'), title, msg, acts,
      el('p', 'small', 'Para mudar quando este aviso aparece, abra o popup da extensão.'));
    back.append(box);
    root.append(back);
    document.documentElement.appendChild(host);

    const prevFocus = document.activeElement;
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (e.key === 'Tab') { // o foco fica dentro do aviso
        const list = [...root.querySelectorAll('button')];
        const i = list.indexOf(root.activeElement);
        e.preventDefault();
        list[(i + (e.shiftKey ? list.length - 1 : 1)) % list.length].focus();
      }
    }
    document.addEventListener('keydown', onKey, true);
    panel = { host, cleanup: () => { document.removeEventListener('keydown', onKey, true); prevFocus?.focus?.(); } };
    goBtn.addEventListener('click', close);
    waitBtn.addEventListener('click', () => saveWait(total, msg, waitBtn, goBtn));
    waitBtn.focus();
  }

  function showStrip(total, profile) {
    const { host, root } = build('strip');
    const bar = el('div', 'strip');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'WorthMyTime');
    // a faixa não pega o foco: o texto é anunciado por leitores de tela como status
    const msg = costLine(total, profile);
    msg.setAttribute('role', 'status');
    const waitBtn = el('button', 'wait', 'Esperar 72 horas'), closeBtn = el('button', 'close', '×');
    waitBtn.type = closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Fechar o aviso');
    bar.append(msg, waitBtn, closeBtn);
    root.append(bar);
    document.documentElement.appendChild(host);
    panel = { host };
    closeBtn.addEventListener('click', close);
    waitBtn.addEventListener('click', () => saveWait(total, msg, waitBtn, null));
  }

  async function show() {
    if (!WMT.isCheckout(location.hostname, location.pathname)) return;
    const profile = await WMT.loadProfile();
    const total = WMT.cartTotal(document, location.hostname);
    const level = WMT.cartAlertLevel(total, profile);
    if (level === 'none') return;
    const key = `wmt-pause:${location.hostname}:${Math.round(total || 0)}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    close();
    if (level === 'modal') showModal(total, profile);
    else showStrip(total, profile);
  }

  // as lojas trocam de página sem recarregar: a Navigation API avisa (e o popstate, como reserva)
  function check() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    if (!WMT.isCheckout(location.hostname, location.pathname)) { close(); return; }
    setTimeout(show, SETTLE_MS);
  }
  // desligar a extensão ou a pausa (ou trocar a moeda) com o aviso aberto fecha o aviso
  WMT.onProfileChange((p) => { if (panel && WMT.cartAlertLevel(1, p) === 'none') close(); });
  if (globalThis.navigation) navigation.addEventListener('currententrychange', check);
  window.addEventListener('popstate', check);
  check();
})();
