/* WorthMyTime: coloca a etiqueta de tempo de trabalho ao lado de cada preço.
   - A etiqueta é um <wmt-time> com shadow root: o CSS da loja não a alcança, e uma única folha de estilo
     é compartilhada por todas (adoptedStyleSheets).
   - A cor segue o peso do preço no salário (até 5%, de 5% a 25%, daí para cima); na faixa alta o texto diz a %.
   - Lê só as partes da página que mudaram (MutationObserver), inclusive dentro de shadow roots da loja.
   - Em páginas de busca de lojas conhecidas, anota quantos preços achou, para avisar se a leitura quebrar. */
(function () {
  'use strict';
  // o menu de contexto e o botão do popup podem injetar este arquivo numa aba que já o tem
  if (globalThis.__wmtContent) return;
  // count(): quantas etiquetas estão na página, inclusive em shadow roots da loja (o service worker pergunta)
  globalThis.__wmtContent = { count: () => { prune(); return badges.size; } };

  const WMT = globalThis.WMT;
  const known = WMT.siteFor(location.hostname);
  const site = known || WMT.anySite;

  const DEBOUNCE_MS = 300;
  const HEALTH_DELAY_MS = 8000;
  const OBSERVE = { childList: true, subtree: true, characterData: true };
  const badges = new Map(); // anchor → <wmt-time>
  let profile = null;

  // lojas brasileiras só com o perfil em reais: não há conversão de moeda (nada sai do navegador)
  const active = () => profile && profile.enabled && WMT.hourly(profile) > 0 && (!known || profile.currency === 'BRL');

  /* ---------------------------------------------------------------- etiqueta */
  const CSS = `
    :host { all: initial !important; display: inline-flex !important; vertical-align: middle !important;
      margin: 2px 0 2px 6px !important; flex: none !important; width: auto !important; max-width: none !important;
      position: static !important; visibility: visible !important; opacity: 1 !important; }
    .b { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px 2px 6px; border-radius: 999px;
      background: #e3eeec; color: #06525c; font: 600 12px/16px system-ui, -apple-system, "Segoe UI", sans-serif;
      font-variant-numeric: tabular-nums; white-space: nowrap; cursor: help; }
    :host([data-tier="mid"]) .b { background: #fbefd9; color: #7a4f00; }
    :host([data-tier="high"]) .b { background: #fbe6e3; color: #9e2018; }
    svg { width: 12px; height: 12px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .pct:empty { display: none; }
    .pct { font-weight: 500; }`;
  let sheet = null;
  const getSheet = () => {
    if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); }
    return sheet;
  };
  const MARKUP = '<span class="b"><svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.75"/><path d="M6 3.6V6l1.6 1.2"/></svg>' +
    '<span class="t"></span><span class="sr"> de trabalho</span><span class="pct"></span></span>';

  function createBadge() {
    const host = document.createElement('wmt-time');
    const root = host.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [getSheet()];
    root.innerHTML = MARKUP; // texto fixo; os valores entram por textContent
    return host;
  }

  function render(badge, price) {
    const hours = WMT.workHours(price, profile);
    const tier = WMT.tier(price, profile);
    const root = badge.shadowRoot;
    badge.dataset.price = String(price);
    badge.dataset.tier = tier;
    root.querySelector('.t').textContent = WMT.formatShort(hours, profile);
    root.querySelector('.pct').textContent = tier === 'high'
      ? ` · ${Math.round(WMT.salaryShare(price, profile) * 100)}% do mês` : '';
    badge.title = `${WMT.formatLong(hours, profile)} de trabalho para pagar ${WMT.money(price, profile.currency)}` +
      ` (sua hora vale ${WMT.money(WMT.hourly(profile), profile.currency)})`;
  }

  const isPlaced = (badge, anchor, place) => badge.isConnected &&
    (place === 'after' ? anchor.nextElementSibling === badge : badge.parentElement === anchor);

  function apply(found) {
    for (const { anchor, price, place } of found) {
      let badge = badges.get(anchor);
      if (badge && isPlaced(badge, anchor, place)) {
        if (Number(badge.dataset.price) !== price) render(badge, price);
        continue;
      }
      badge?.remove();
      // a loja pode ter copiado um card que já tinha etiqueta: reaproveita em vez de duplicar
      const existing = place === 'after' ? anchor.nextElementSibling : anchor.querySelector(':scope > wmt-time');
      if (existing?.localName === 'wmt-time' && existing.shadowRoot) {
        badge = existing;
      } else {
        badge = createBadge();
        if (place === 'after') anchor.insertAdjacentElement('afterend', badge);
        else anchor.appendChild(badge);
      }
      render(badge, price);
      badges.set(anchor, badge);
    }
  }

  function prune() {
    for (const [anchor, badge] of badges) {
      if (!anchor.isConnected) { badge.remove(); badges.delete(anchor); }
    }
  }

  function clearAll() {
    badges.forEach((badge) => badge.remove());
    document.querySelectorAll('wmt-time, .wmt-float').forEach((el) => el.remove());
    badges.clear();
  }

  /* ---------------------------------------------------------------- leitura incremental */
  const pending = new Set();
  let full = true, timer = 0;

  function flush() {
    if (!active() || !document.body) { pending.clear(); return; }
    WMT.currency = profile.currency;
    prune();
    // fora das lojas conhecidas o leitor olha a página inteira (JSON-LD): uma leitura por rodada basta
    if (full || !known) {
      full = false;
      pending.clear();
      apply(site.find(document.body));
      return;
    }
    const roots = WMT.topRoots([...pending]);
    pending.clear();
    for (const r of roots) apply(site.find(r));
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if ('requestIdleCallback' in window) requestIdleCallback(flush, { timeout: 500 });
      else flush();
    }, DEBOUNCE_MS);
  }
  const fullScan = () => { full = true; schedule(); };

  /** Sobe alguns níveis: o preço costuma ser quebrado em vários elementos, e o leitor precisa do conjunto. */
  function scopeOf(node) {
    if (node.nodeType === 11) return node; // mudança direto num shadow root: lê o shadow root inteiro
    let el = node.nodeType === 1 ? node : node.parentElement;
    for (let i = 0; i < 3 && el?.parentElement; i++) el = el.parentElement;
    return el || null;
  }

  const OURS = 'wmt-time, wmt-panel, .wmt-float';
  const isOurs = (node) => {
    if (!node) return false;
    if (node.nodeType === 11) return node.host?.localName?.startsWith('wmt-');
    const el = node.nodeType === 1 ? node : node.parentElement;
    return !!el?.closest?.(OURS) || (el?.getRootNode?.().host?.localName || '').startsWith('wmt-');
  };

  const observer = new MutationObserver((mutations) => {
    if (!active()) return;
    let any = false;
    for (const m of mutations) {
      if (isOurs(m.target)) continue;
      if (m.type === 'childList' && ![...m.addedNodes, ...m.removedNodes].some((n) => !isOurs(n))) continue;
      const scope = scopeOf(m.target);
      if (scope) { pending.add(scope); any = true; }
    }
    if (any) schedule();
  });

  // o leitor genérico avisa quando entra num shadow root da loja: observamos também lá dentro
  const watchedRoots = new WeakSet();
  WMT.onShadowRoot = (root) => {
    if (watchedRoots.has(root)) return;
    watchedRoots.add(root);
    observer.observe(root, OBSERVE);
  };

  /* ---------------------------------------------------------------- saúde da leitura */
  let healthTimer = 0;
  function armHealth() {
    clearTimeout(healthTimer);
    if (!known || !WMT.isListingPage(location.hostname, location.pathname, location.search)) return;
    healthTimer = setTimeout(async () => {
      if (!active()) return;
      // busca sem nenhum resultado não é loja quebrada: só conta o zero se a página mostra algum preço em reais
      if (!badges.size && !/R\$\s*\d/.test(document.body?.innerText || '')) return;
      const { health } = await chrome.storage.local.get('health');
      const next = WMT.recordScan(health || {}, location.hostname, badges.size, Date.now());
      await chrome.storage.local.set({ health: next });
    }, HEALTH_DELAY_MS);
  }
  if (globalThis.navigation) navigation.addEventListener('currententrychange', armHealth);
  window.addEventListener('popstate', armHealth);

  /* ---------------------------------------------------------------- início */
  WMT.onProfileChange((next) => {
    const currencyChanged = profile && profile.currency !== next.currency;
    profile = next;
    if (!active()) { clearAll(); return; }
    // outra moeda muda quais preços valem: recomeça do zero em vez de reaproveitar etiquetas
    if (currencyChanged) clearAll();
    badges.forEach((badge) => render(badge, Number(badge.dataset.price)));
    fullScan();
  });

  WMT.loadProfile().then((p) => {
    profile = p;
    full = true;
    flush();
    observer.observe(document.documentElement, OBSERVE);
    armHealth();
  });
})();
