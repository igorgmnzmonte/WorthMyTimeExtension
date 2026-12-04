/* WorthMyTime: coloca a etiqueta de tempo de trabalho ao lado de cada preço.
   Lê o perfil salvo pelo popup e reage na hora quando ele muda. Em vez de varrer a página a cada
   intervalo, observa as mudanças do DOM e faz uma leitura agrupada logo depois delas. */
(function () {
  'use strict';
  const WMT = globalThis.WMT;
  // lojas conhecidas pelo manifest; as outras só chegam aqui quando a pessoa permite "Em outras lojas"
  const site = WMT.siteFor(location.hostname) || WMT.anySite;

  const DEBOUNCE_MS = 300;
  const badges = new Map(); // anchor → etiqueta
  let profile = null;

  const active = () => profile && profile.enabled && WMT.hourly(profile) > 0;

  /* ---------------------------------------------------------------- etiqueta */
  const SVG = 'http://www.w3.org/2000/svg';
  function clockIcon() {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'wmt-badge__icon');
    const circle = document.createElementNS(SVG, 'circle');
    circle.setAttribute('cx', '6'); circle.setAttribute('cy', '6'); circle.setAttribute('r', '4.75');
    const hand = document.createElementNS(SVG, 'path');
    hand.setAttribute('d', 'M6 3.6V6l1.6 1.2');
    svg.append(circle, hand);
    return svg;
  }

  function createBadge() {
    const badge = document.createElement('span');
    badge.className = 'wmt-badge';
    const text = document.createElement('span');
    text.className = 'wmt-badge__text';
    badge.append(clockIcon(), text);
    return badge;
  }

  function render(badge, price) {
    const hours = WMT.workHours(price, profile);
    badge.dataset.price = String(price);
    badge.lastChild.textContent = WMT.formatShort(hours, profile);
    const sentence = `${WMT.formatLong(hours, profile)} de trabalho para pagar ${WMT.brl(price)}`;
    badge.title = `${sentence} (sua hora vale ${WMT.brl(WMT.hourly(profile))})`;
    badge.setAttribute('aria-label', `WorthMyTime: ${sentence}`);
  }

  const isPlaced = (badge, anchor, place) => badge.isConnected &&
    (place === 'after' ? anchor.nextElementSibling === badge : badge.parentElement === anchor);

  /* ---------------------------------------------------------------- leitura */
  function scan() {
    if (!active() || !document.body) return;
    for (const [anchor, badge] of badges) {
      if (!anchor.isConnected) { badge.remove(); badges.delete(anchor); }
    }
    for (const { anchor, price, place } of site.find(document.body)) {
      let badge = badges.get(anchor);
      if (badge && isPlaced(badge, anchor, place)) {
        if (Number(badge.dataset.price) !== price) render(badge, price);
        continue;
      }
      badge?.remove();
      // a loja pode ter copiado um card que já tinha etiqueta: reaproveita em vez de duplicar
      const existing = place === 'after' ? anchor.nextElementSibling : anchor.querySelector(':scope > .wmt-badge');
      if (existing?.classList.contains('wmt-badge')) {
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

  function clearAll() {
    document.querySelectorAll('.wmt-badge, .wmt-float').forEach((el) => el.remove());
    badges.clear();
  }

  let timer = 0;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if ('requestIdleCallback' in window) requestIdleCallback(scan, { timeout: 500 });
      else scan();
    }, DEBOUNCE_MS);
  }

  /* As mudanças causadas pelas próprias etiquetas não disparam outra leitura. */
  const OURS = '.wmt-badge, .wmt-float';
  const isOurs = (node) => node.nodeType === 1 ? node.matches?.(OURS) || !!node.closest?.(OURS)
    : !!node.parentElement?.closest(OURS);
  const relevant = (m) => {
    if (isOurs(m.target)) return false;
    if (m.type !== 'childList') return true;
    return [...m.addedNodes, ...m.removedNodes].some((n) => !isOurs(n));
  };

  const observer = new MutationObserver((mutations) => {
    if (active() && mutations.some(relevant)) schedule();
  });

  /* ---------------------------------------------------------------- início */
  WMT.onProfileChange((next) => {
    profile = next;
    if (!active()) { clearAll(); return; }
    badges.forEach((badge) => render(badge, Number(badge.dataset.price)));
    scan();
  });

  WMT.loadProfile().then((p) => {
    profile = p;
    scan();
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  });
})();
