/* WorthMyTime: o popup. Edita o perfil (salvo no chrome.storage.sync, que as lojas leem na hora),
   faz a conta rápida de um preço e cuida da lista de espera de 72 horas. */
(() => {
  'use strict';
  const WMT = globalThis.WMT;
  const $ = (id) => document.getElementById(id);
  const els = {
    enabled: $('enabled'), price: $('price'), salary: $('salary'), salaryType: $('salary-type'), commute: $('commute'),
    scale: $('scale'), hours: $('hours'), pause: $('pause'), anyStore: $('any-store'), waitAdd: $('wait-add'),
    waitList: $('wait-list'), waitEmpty: $('wait-empty'), waitSaved: $('wait-saved'),
    time: $('result-time'), line: $('result-line'), share: $('share'), fill: $('share-fill'),
    shareText: $('share-text'), rate: $('rate'), note: $('note')
  };
  const unitBtns = [...document.querySelectorAll('[data-unit]')];

  let profile = WMT.normalize(null);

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

  /* ---------------------------------------------------------------- desenho */
  function fillInputs() {
    els.enabled.checked = profile.enabled;
    els.salary.value = profile.salary || '';
    els.salaryType.value = profile.salaryType;
    els.commute.value = profile.commute || '';
    els.pause.checked = profile.pause;
    els.anyStore.checked = profile.anyStore;
    els.scale.value = profile.scale;
    els.hours.value = profile.hours;
    unitBtns.forEach((b) => {
      const on = b.dataset.unit === profile.unit;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  }

  function renderProfile() {
    const hw = WMT.hourly(profile);
    els.rate.textContent = hw ? `${WMT.brl(hw)} / hora` : 'Sem salário';
    els.rate.classList.toggle('is-off', !hw);
    const parts = [];
    if (profile.salaryType !== 'net' && profile.salary > 0) parts.push(`Líquido estimado: ${WMT.brl(WMT.netSalary(profile))}.`);
    parts.push(`${Math.round(WMT.monthlyHours(profile))} horas por mês na escala ${profile.scale}${profile.commute ? ', com o trajeto' : ''}.`);
    els.note.textContent = parts.join(' ');
  }

  function strong(text) {
    const b = document.createElement('strong');
    b.textContent = text;
    return b;
  }

  function renderResult() {
    const price = parseAmount(els.price.value);
    const hw = WMT.hourly(profile);
    const empty = !price || !hw;
    els.time.classList.toggle('is-empty', empty);
    els.share.hidden = empty;
    els.waitAdd.hidden = empty;
    if (empty) {
      els.time.textContent = '—';
      els.line.textContent = hw
        ? 'Digite um preço para ver quanto trabalho ele custa.'
        : 'Preencha o salário no seu perfil, logo abaixo.';
      return;
    }
    const hours = WMT.workHours(price, profile);
    els.time.textContent = WMT.formatLong(hours, profile);
    els.line.replaceChildren('da sua vida trabalhando para pagar ', strong(WMT.brl(price)), '.');

    const pct = (price / WMT.netSalary(profile)) * 100;
    els.fill.style.width = `${Math.min(100, pct)}%`;
    const pctText = pct >= 1000
      ? `${WMT.num1(pct / 100)}×`
      : `${pct < 1 ? pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : Math.round(pct)}%`;
    els.shareText.replaceChildren(strong(pctText), pct >= 1000 ? ' o seu salário do mês.' : ' do seu salário do mês.');
  }

  const renderAll = () => { renderProfile(); renderResult(); };

  /* ---------------------------------------------------------------- gravação */
  // o chrome.storage.sync limita as gravações por minuto: agrupa as digitações
  let saveTimer = 0;
  function update(patch) {
    profile = WMT.normalize({ ...profile, ...patch });
    renderAll();
    clearTimeout(saveTimer);
    dirty = true;
    saveTimer = setTimeout(() => { dirty = false; WMT.saveProfile(profile); }, 250);
  }
  // só grava ao fechar se houver mudança pendente: o carimbo de data decide a sincronização com o site
  let dirty = false;
  window.addEventListener('pagehide', () => { clearTimeout(saveTimer); if (dirty) WMT.saveProfile(profile); });

  /* ---------------------------------------------------------------- lista de espera */
  let wait = { items: [], saved: { hours: 0, money: 0, count: 0 } };

  function renderWait() {
    const now = Date.now();
    els.waitSaved.textContent = `${WMT.num1(wait.saved.hours)} h resgatadas`;
    els.waitEmpty.hidden = wait.items.length > 0;
    els.waitList.replaceChildren(...wait.items.map((x) => {
      const st = WMT.shared.waitStatus(x, now);
      const li = document.createElement('li'); li.className = 'wl';
      const main = document.createElement('div');
      const name = document.createElement('p'); name.className = 'wl__name'; name.textContent = x.name; name.title = x.name;
      const meta = document.createElement('p'); meta.className = 'wl__meta';
      const cost = x.price && WMT.hourly(profile) ? `${WMT.formatShort(WMT.workHours(x.price, profile), profile)} · ` : '';
      if (st.ready) meta.replaceChildren(cost, strong('pronta para decidir'));
      else meta.textContent = `${cost}faltam ${WMT.shared.leftText(st.left)}`;
      main.append(name, meta);
      const acts = document.createElement('div'); acts.className = 'wl__acts';
      const btn = (label, act, cls) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = `wl__btn ${cls || ''}`;
        b.textContent = label; b.addEventListener('click', async () => { wait = await WMT.decideWait(x.id, act, profile); renderWait(); });
        return b;
      };
      if (st.ready) acts.append(btn('Comprei', 'bought'));
      acts.append(btn('Desisti', 'give-up', 'wl__btn--good'));
      li.append(main, acts);
      return li;
    }));
  }

  els.waitAdd.addEventListener('click', async () => {
    const price = parseAmount(els.price.value);
    if (!price) return;
    let name = 'Compra de ' + WMT.brl(price), url = '';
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

  /* ---------------------------------------------------------------- eventos */
  els.price.addEventListener('input', renderResult);
  els.salary.addEventListener('input', () => update({ salary: els.salary.value === '' ? 0 : els.salary.value }));
  els.hours.addEventListener('input', () => { if (els.hours.value !== '') update({ hours: els.hours.value }); });
  els.hours.addEventListener('change', () => { els.hours.value = profile.hours; });
  els.scale.addEventListener('change', () => update({ scale: els.scale.value }));
  els.salaryType.addEventListener('change', () => update({ salaryType: els.salaryType.value }));
  els.commute.addEventListener('input', () => update({ commute: els.commute.value === '' ? 0 : els.commute.value }));
  els.pause.addEventListener('change', () => update({ pause: els.pause.checked }));
  // a permissão precisa ser pedida dentro do clique; o service worker registra os scripts quando o perfil muda
  els.anyStore.addEventListener('change', async () => {
    if (els.anyStore.checked) {
      const ok = await chrome.permissions.request({ origins: ['https://*/*'] }).catch(() => false);
      if (!ok) { els.anyStore.checked = false; return; }
    }
    update({ anyStore: els.anyStore.checked });
  });
  els.enabled.addEventListener('change', () => update({ enabled: els.enabled.checked }));

  function selectUnit(unit, focus) {
    update({ unit });
    fillInputs();
    if (focus) unitBtns.find((b) => b.dataset.unit === unit)?.focus();
  }
  unitBtns.forEach((b) => b.addEventListener('click', () => selectUnit(b.dataset.unit, false)));
  document.querySelector('.seg').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = unitBtns.findIndex((b) => b.dataset.unit === profile.unit);
    selectUnit(unitBtns[(i + step + unitBtns.length) % unitBtns.length].dataset.unit, true);
  });

  /* ---------------------------------------------------------------- início */
  Promise.all([WMT.loadProfile(), WMT.loadWait()]).then(([p, w]) => {
    profile = p;
    wait = w;
    fillInputs();
    renderAll();
    renderWait();
    els.price.focus();
  });
})();
