/* WorthMyTime: o popup. Edita o perfil (salvo no chrome.storage.sync, que as lojas leem na hora)
   e faz a conta rápida de um preço. */
(() => {
  'use strict';
  const WMT = globalThis.WMT;
  const $ = (id) => document.getElementById(id);
  const els = {
    enabled: $('enabled'), price: $('price'), salary: $('salary'), scale: $('scale'), hours: $('hours'),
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
    els.note.textContent = `${Math.round(WMT.monthlyHours(profile))} horas de trabalho por mês na escala ${profile.scale}.`;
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

    const pct = (price / profile.salary) * 100;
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
    saveTimer = setTimeout(() => WMT.saveProfile(profile), 250);
  }
  window.addEventListener('pagehide', () => { clearTimeout(saveTimer); WMT.saveProfile(profile); });

  /* ---------------------------------------------------------------- eventos */
  els.price.addEventListener('input', renderResult);
  els.salary.addEventListener('input', () => update({ salary: els.salary.value === '' ? 0 : els.salary.value }));
  els.hours.addEventListener('input', () => { if (els.hours.value !== '') update({ hours: els.hours.value }); });
  els.hours.addEventListener('change', () => { els.hours.value = profile.hours; });
  els.scale.addEventListener('change', () => update({ scale: els.scale.value }));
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
  WMT.loadProfile().then((p) => {
    profile = p;
    fillInputs();
    renderAll();
    els.price.focus();
  });
})();
