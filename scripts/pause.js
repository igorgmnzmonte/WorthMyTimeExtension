/* WorthMyTime: a pausa no carrinho. Quando a pessoa abre o carrinho ou a finalização de compra numa loja
   conhecida, mostra uma vez por sessão o custo do carrinho em tempo de trabalho e oferece esperar 72 horas.
   Pode ser fechada com Esc e desligada no popup ("Pausa no carrinho"). O aviso vive num Shadow DOM,
   isolado do CSS da loja. */
(function () {
  'use strict';
  const WMT = globalThis.WMT;
  const site = WMT.siteFor(location.hostname);
  if (!site) return;
  const SHOWN = 'wmt-pause-shown';
  let lastHref = '';

  const CSS = `
    :host { all: initial; }
    .back { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center; padding: 16px;
      background: rgba(6, 40, 46, .55); font: 400 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
    .box { width: min(420px, 100%); box-sizing: border-box; padding: 24px; border-radius: 14px; background: #f7f9f8; color: #06525c;
      box-shadow: 0 30px 80px -20px rgba(6, 40, 46, .6); }
    .brand { margin: 0 0 12px; font-size: 13px; font-weight: 600; letter-spacing: .02em; color: #2f737d; }
    h2 { margin: 0 0 8px; font-size: 22px; line-height: 1.2; font-weight: 600; letter-spacing: -.01em; }
    p { margin: 0; color: #10272b; }
    b { color: #b3261e; font-weight: 600; }
    .acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
    button { min-height: 44px; padding: 0 18px; border-radius: 8px; font: 600 15px/1 system-ui, sans-serif; cursor: pointer; }
    .wait { border: 0; background: #06525c; color: #f7f9f8; }
    .go { border: 1px solid #c9d6d4; background: #fff; color: #06525c; }
    button:focus-visible { outline: 3px solid rgba(6, 82, 92, .35); outline-offset: 2px; }
    .small { margin-top: 14px; font-size: 12px; color: #2f737d; }`;

  function cartTotal() {
    // o total do carrinho costuma ser o maior valor em reais da página
    const prices = site.find(document.body).map((x) => x.price);
    return prices.length ? Math.max(...prices) : 0;
  }

  async function show() {
    const profile = await WMT.loadProfile();
    if (!profile.enabled || !profile.pause || sessionStorage.getItem(SHOWN)) return;
    sessionStorage.setItem(SHOWN, '1');
    const total = cartTotal(), hw = WMT.hourly(profile);
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'closed' });
    const cost = total && hw
      ? `Este carrinho custa <b>${WMT.formatLong(WMT.workHours(total, profile), profile)}</b> de trabalho (${WMT.brl(total).replace(' ', '\u00a0')}).`
      : 'Quer esperar 72 horas antes de decidir?';
    root.innerHTML = `<style>${CSS}</style>
      <div class="back"><div class="box" role="dialog" aria-modal="true" aria-labelledby="t">
        <p class="brand">WorthMyTime</p>
        <h2 id="t">Antes de fechar a compra</h2>
        <p id="m">${cost} Se a vontade passar em três dias, essas horas continuam suas.</p>
        <div class="acts"><button class="wait" type="button">Esperar 72 horas</button><button class="go" type="button">Continuar a compra</button></div>
        <p class="small">Para não ver este aviso, desligue "Pausa no carrinho" no popup da extensão.</p>
      </div></div>`;
    document.documentElement.appendChild(host);
    const waitBtn = root.querySelector('.wait'), goBtn = root.querySelector('.go');
    const prevFocus = document.activeElement;
    const close = () => { host.remove(); document.removeEventListener('keydown', onKey, true); prevFocus?.focus?.(); };
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (e.key === 'Tab') { // o foco fica dentro do aviso
        e.preventDefault();
        (root.activeElement === waitBtn ? goBtn : waitBtn).focus();
      }
    }
    document.addEventListener('keydown', onKey, true);
    goBtn.addEventListener('click', close);
    waitBtn.addEventListener('click', async () => {
      await WMT.addWait({ name: `Carrinho em ${location.hostname.replace(/^www\./, '')}`, price: total, url: location.href });
      root.getElementById('m').textContent = 'Anotado. Em 72 horas o WorthMyTime avisa você, e a decisão fica no popup da extensão.';
      waitBtn.remove(); goBtn.textContent = 'Fechar'; goBtn.focus();
    });
    waitBtn.focus();
  }

  // as lojas trocam de página sem recarregar: confere o endereço de tempos em tempos
  function check() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    if (WMT.isCheckout(location.hostname, location.pathname)) setTimeout(show, 1200);
  }
  check();
  setInterval(check, 1500);
})();
