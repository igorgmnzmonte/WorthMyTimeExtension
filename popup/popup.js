/* WorthMyTime: o popup. O perfil fica com profile-form.js; aqui ficam a conta rápida, à vista × parcelado,
   a leitura da aba atual, a lista de espera, as opções, os vistos recentemente e o aviso de loja quebrada. */
(() => {
  'use strict';
  const WMT = globalThis.WMT;
  const $ = (id) => document.getElementById(id);
  const els = {
    enabled: $('enabled'), price: $('price'), priceSym: $('price-sym'), pause: $('pause'), anyStore: $('any-store'),
    history: $('history'), historyBox: $('history-box'), historyList: $('history-list'), historyClear: $('history-clear'),
    waitAdd: $('wait-add'), waitList: $('wait-list'), waitEmpty: $('wait-empty'), waitSaved: $('wait-saved'),
    waitEquiv: $('wait-equiv'), recentBox: $('recent-box'), recentList: $('recent-list'),
    time: $('result-time'), line: $('result-line'), share: $('share'), fill: $('share-fill'), shareText: $('share-text'),
    readPage: $('read-page'), readStatus: $('read-status'), broken: $('broken'),
    cash: $('cash'), instN: $('inst-n'), instPmt: $('inst-pmt'), cashResult: $('cash-result')
  };
  const SYM = { BRL: 'R$', USD: 'US$', EUR: '€' };

  const form = WMTProfileForm.bind(document, () => { renderResult(); renderCash(); renderWait(); });
  const profile = () => form.profile;

  /** Aceita "1.299,90", "1299,90", "1299.90" e "1.299". */
  function parseAmount(raw) {
    const s = String(raw).replace(/[^\d.,]/g, '');
    if (!s) return 0;
    let n;
    if (s.includes(',')) n = parseFloat(s.replace(/\./g, '').replace(',', '.'));
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) n = parseFloat(s.replace(/\./g, ''));
    else n = parseFloat(s);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const strong = (text) => el('strong', null, text);
  const money = (v) => WMT.money(v, profile().currency);

  /* ---------------------------------------------------------------- opções fora do formulário */
  function fillOptions() {
    const p = profile();
    els.enabled.checked = p.enabled;
    els.pause.checked = p.pause;
    els.anyStore.checked = p.anyStore;
    els.history.checked = p.history;
    els.historyBox.hidden = !p.history;
    els.priceSym.textContent = SYM[p.currency];
  }

  /* ---------------------------------------------------------------- conta rápida */
  function renderResult() {
    const p = profile();
    els.priceSym.textContent = SYM[p.currency];
    const price = parseAmount(els.price.value);
    const hw = WMT.hourly(p);
    const empty = !price || !hw;
    els.time.classList.toggle('is-empty', empty);
    els.share.hidden = empty;
    els.waitAdd.hidden = empty;
    if (empty) {
      els.time.textContent = '—';
      els.line.textContent = hw ? 'Digite um preço para ver quanto trabalho ele custa.' : 'Preencha o salário no seu perfil, logo abaixo.';
      return;
    }
    els.time.textContent = WMT.formatLong(WMT.workHours(price, p), p);
    els.line.replaceChildren('da sua vida trabalhando para pagar ', strong(money(price)), '.');
    const pct = WMT.salaryShare(price, p) * 100;
    els.fill.style.width = `${Math.min(100, pct)}%`;
    const pctText = pct >= 1000
      ? `${WMT.num1(pct / 100)}×`
      : `${pct < 1 ? pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : Math.round(pct)}%`;
    els.shareText.replaceChildren(strong(pctText), pct >= 1000 ? ' o seu salário do mês.' : ' do seu salário do mês.');
  }

  /* ---------------------------------------------------------------- à vista × parcelado */
  function renderCash() {
    const p = profile();
    const cash = parseAmount(els.cash.value), n = parseInt(els.instN.value, 10), pmt = parseAmount(els.instPmt.value);
    if (!cash || !(n >= 2 && n <= 48) || !pmt) {
      els.cashResult.textContent = 'Preencha os três campos para ver os juros escondidos na parcela.';
      return;
    }
    const x = WMT.installmentInfo(cash, n, pmt, p);
    if (!x.hidden) {
      els.cashResult.replaceChildren(`Sem juros de verdade: ${n}x de ${money(pmt)} somam `, strong(money(x.total)), ', o mesmo que à vista.');
      return;
    }
    const pctRate = (x.rate * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const extraTime = WMT.hourly(p) ? ` São ${WMT.formatLong(WMT.workHours(x.extra, p), p)} de trabalho só para os juros.` : '';
    els.cashResult.replaceChildren('Parcelado sai por ', strong(money(x.total)), ', ', strong(money(x.extra)),
      ` a mais que à vista: juros de ${pctRate}% ao mês.${extraTime}`);
  }

  /* ---------------------------------------------------------------- ler esta página */
  els.readPage.addEventListener('click', async () => {
    let tab = null, host = '';
    try {
      [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      host = new URL(tab?.url || '').hostname;
    } catch { /* sem aba ou sem endereço: a injeção decide */ }
    // desligada, sem salário ou com a moeda errada para a loja: diz por quê, sem injetar nada
    const block = WMT.readPageBlock(profile(), host);
    if (block) { els.readStatus.textContent = WMT.readPageMessage(block, null); return; }
    els.readStatus.textContent = 'Lendo…';
    let res = null;
    try {
      if (!tab?.id) throw new Error('sem aba');
      res = await chrome.runtime.sendMessage({ type: 'inject', tabId: tab.id });
    } catch { res = { ok: false }; }
    els.readStatus.textContent = WMT.readPageMessage(null, res) || 'Pronto: a etiqueta está na página.';
  });

  /* ---------------------------------------------------------------- lista de espera */
  let wait = { items: [], saved: { hours: 0, money: 0, count: 0, recent: [] } };

  function renderWait() {
    const p = profile(), now = Date.now();
    els.waitSaved.textContent = `${WMT.num1(wait.saved.hours)} h resgatadas`;
    const equiv = WMT.savedText(wait.saved.hours, p);
    els.waitEquiv.hidden = !equiv;
    els.waitEquiv.textContent = equiv ? `Isso é ${equiv} que continuou sua.` : '';
    els.waitEmpty.hidden = wait.items.length > 0;
    els.waitList.replaceChildren(...wait.items.map((x) => {
      const st = WMT.shared.waitStatus(x, now);
      const li = el('li', 'wl');
      const main = el('div');
      const name = el('p', 'wl__name', x.name); name.title = x.name;
      const meta = el('p', 'wl__meta');
      const cost = x.price && WMT.hourly(p) ? `${WMT.formatShort(WMT.workHours(x.price, p), p)} · ` : '';
      if (st.ready) meta.replaceChildren(cost, strong('pronta para decidir'));
      else meta.textContent = `${cost}faltam ${WMT.shared.leftText(st.left)}`;
      main.append(name, meta);
      const acts = el('div', 'wl__acts');
      const btn = (label, act, cls) => {
        const b = el('button', `wl__btn ${cls || ''}`, label);
        b.type = 'button';
        b.addEventListener('click', async () => { wait = await WMT.decideWait(x.id, act, profile()); renderWait(); });
        return b;
      };
      if (st.ready) acts.append(btn('Comprei', 'bought'));
      acts.append(btn('Desisti', 'give-up', 'wl__btn--good'));
      li.append(main, acts);
      return li;
    }));
    const recent = wait.saved.recent || [];
    els.recentBox.hidden = !recent.length;
    els.recentList.replaceChildren(...recent.map((r) => el('li', null, `${r.name} · ${WMT.num1(r.hours)} h`)));
  }

  els.waitAdd.addEventListener('click', async () => {
    const price = parseAmount(els.price.value);
    if (!price) return;
    let name = 'Compra de ' + money(price), url = '';
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.title) name = tab.title.replace(/\s*[|\-–:]\s*[^|\-–:]*$/, '').trim().slice(0, 80) || name;
      if (tab?.url && /^https?:/.test(tab.url)) url = tab.url;
    } catch { /* sem aba: segue com o nome padrão */ }
    await WMT.addWait({ name, price, url });
    wait = await WMT.loadWait();
    renderWait();
    els.waitAdd.textContent = 'Anotado: decida em 72 horas';
    setTimeout(() => { els.waitAdd.textContent = 'Esperar 72 horas por isto'; }, 2500);
  });
  WMT.onWaitChange((w) => { wait = { items: w.items || [], saved: { ...wait.saved, ...w.saved } }; renderWait(); });

  /* ---------------------------------------------------------------- vistos recentemente */
  async function renderHistory() {
    const list = profile().history ? await WMT.loadHistory() : [];
    els.historyList.replaceChildren(...(list.length ? list.map((x) => {
      const li = el('li');
      const label = `${x.name} · ${WMT.formatShort(WMT.workHours(x.price, profile()), profile())}`;
      if (/^https?:/.test(x.url)) {
        const a = el('a', null, label);
        a.href = x.url; a.target = '_blank'; a.rel = 'noopener';
        li.append(a);
      } else li.textContent = label;
      return li;
    }) : [el('li', 'note', 'Nenhum produto ainda.')]));
    els.historyClear.hidden = !list.length;
  }
  els.historyClear.addEventListener('click', async () => { await WMT.clearHistory(); renderHistory(); });
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.history) renderHistory(); });

  /* ---------------------------------------------------------------- loja quebrada */
  async function renderBroken() {
    const { health } = await chrome.storage.local.get('health');
    const host = WMT.brokenStores(health)[0];
    els.broken.hidden = !host;
    if (!host) return;
    const a = el('a', null, 'Avisar no GitHub');
    a.href = WMT.issueUrl(host, chrome.runtime.getManifest().version);
    a.target = '_blank'; a.rel = 'noopener';
    els.broken.replaceChildren(`A leitura de preços em ${host} parece ter parado: a loja pode ter mudado a página. `, a);
  }

  /* ---------------------------------------------------------------- eventos */
  els.price.addEventListener('input', renderResult);
  [els.cash, els.instN, els.instPmt].forEach((e) => e.addEventListener('input', renderCash));
  els.pause.addEventListener('change', () => form.update({ pause: els.pause.checked }));
  els.enabled.addEventListener('change', () => form.update({ enabled: els.enabled.checked }));
  els.history.addEventListener('change', () => {
    form.update({ history: els.history.checked });
    els.historyBox.hidden = !els.history.checked;
    renderHistory();
  });
  // a permissão precisa ser pedida dentro do clique; o service worker registra os scripts quando o perfil muda
  els.anyStore.addEventListener('change', async () => {
    if (els.anyStore.checked) {
      const ok = await chrome.permissions.request({ origins: ['https://*/*'] }).catch(() => false);
      if (!ok) { els.anyStore.checked = false; return; }
    }
    form.update({ anyStore: els.anyStore.checked });
  });

  /* ---------------------------------------------------------------- início */
  Promise.all([WMT.loadProfile(), WMT.loadWait()]).then(([p, w]) => {
    form.set(p);
    wait = w;
    fillOptions();
    renderResult();
    renderCash();
    renderWait();
    renderHistory();
    renderBroken();
    els.price.focus();
  });
})();
