/* WorthMyTime: o formulário do perfil, usado pelo popup e pela página de boas-vindas.
   Liga os campos (por id) ao perfil, mostra o valor da hora e grava no chrome.storage.sync com um pequeno
   atraso, porque o sync limita as gravações por minuto.
   Campos reconhecidos (todos opcionais na página): salary, salary-type, currency, scale, hours, commute,
   cart-pct, os botões [data-unit], o chip #rate, a nota #note e o rótulo label[for=salary]. */
(function (root) {
  'use strict';
  const WMT = root.WMT;
  const SYM = { BRL: 'R$', USD: 'US$', EUR: '€' };

  function bind(doc, onChange) {
    const $ = (id) => doc.getElementById(id);
    const f = {
      salary: $('salary'), salaryType: $('salary-type'), currency: $('currency'), scale: $('scale'),
      hours: $('hours'), commute: $('commute'), cartPct: $('cart-pct'), rate: $('rate'), note: $('note'),
      salaryLabel: doc.querySelector('label[for=salary]')
    };
    const unitBtns = [...doc.querySelectorAll('[data-unit]')];
    let profile = WMT.normalize({ salary: 0 });
    let timer = 0, dirty = false;

    function fill() {
      if (f.salary) f.salary.value = profile.salary || '';
      if (f.salaryType) { f.salaryType.value = profile.salaryType; f.salaryType.disabled = profile.currency !== 'BRL'; }
      if (f.currency) f.currency.value = profile.currency;
      if (f.scale) f.scale.value = profile.scale;
      if (f.hours) f.hours.value = profile.hours;
      if (f.commute) f.commute.value = profile.commute || '';
      if (f.cartPct) f.cartPct.value = profile.cartAlertPct;
      unitBtns.forEach((b) => {
        const on = b.dataset.unit === profile.unit;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      render();
    }

    function render() {
      const hw = WMT.hourly(profile);
      if (f.salaryLabel) f.salaryLabel.textContent = `Salário mensal (${SYM[profile.currency]})`;
      if (f.rate) {
        f.rate.textContent = hw ? `${WMT.money(hw, profile.currency)} / hora` : 'Sem salário';
        f.rate.classList.toggle('is-off', !hw);
      }
      if (f.note) {
        const parts = [];
        if (profile.salaryType !== 'net' && profile.salary > 0) parts.push(`Líquido estimado: ${WMT.brl(WMT.netSalary(profile))}.`);
        parts.push(`${Math.round(WMT.monthlyHours(profile))} horas por mês na escala ${profile.scale}${profile.commute ? ', com o trajeto' : ''}.`);
        if (profile.currency !== 'BRL') parts.push('Em outra moeda, as lojas brasileiras ficam sem etiqueta.');
        f.note.textContent = parts.join(' ');
      }
    }

    function update(patch) {
      profile = WMT.normalize({ ...profile, ...patch });
      if ('currency' in patch && f.salaryType) { f.salaryType.value = profile.salaryType; f.salaryType.disabled = profile.currency !== 'BRL'; }
      render();
      onChange?.(profile);
      dirty = true;
      clearTimeout(timer);
      timer = setTimeout(() => { dirty = false; WMT.saveProfile(profile); }, 250);
    }
    // ao fechar, grava o que ainda estava esperando (o carimbo de data decide a sincronização com o site)
    root.addEventListener('pagehide', () => { clearTimeout(timer); if (dirty) WMT.saveProfile(profile); });

    const num = (el) => (el.value === '' ? 0 : el.value);
    f.salary?.addEventListener('input', () => update({ salary: num(f.salary) }));
    f.salaryType?.addEventListener('change', () => update({ salaryType: f.salaryType.value }));
    f.currency?.addEventListener('change', () => update({ currency: f.currency.value }));
    f.scale?.addEventListener('change', () => update({ scale: f.scale.value }));
    f.hours?.addEventListener('input', () => { if (f.hours.value !== '') update({ hours: f.hours.value }); });
    f.hours?.addEventListener('change', () => { f.hours.value = profile.hours; });
    f.commute?.addEventListener('input', () => update({ commute: num(f.commute) }));
    f.cartPct?.addEventListener('input', () => { if (f.cartPct.value !== '') update({ cartAlertPct: f.cartPct.value }); });
    f.cartPct?.addEventListener('change', () => { f.cartPct.value = profile.cartAlertPct; });

    function selectUnit(unit, focus) {
      update({ unit });
      fill();
      if (focus) unitBtns.find((b) => b.dataset.unit === unit)?.focus();
    }
    unitBtns.forEach((b) => b.addEventListener('click', () => selectUnit(b.dataset.unit, false)));
    doc.querySelector('.seg')?.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const i = unitBtns.findIndex((b) => b.dataset.unit === profile.unit);
      selectUnit(unitBtns[(i + step + unitBtns.length) % unitBtns.length].dataset.unit, true);
    });

    return {
      get profile() { return profile; },
      /** Troca o perfil inteiro (vindo do armazenamento) e redesenha os campos, sem gravar. */
      set(p) { profile = WMT.normalize(p); fill(); },
      /** Muda campos que não estão no formulário (chaves do popup) e grava. */
      update
    };
  }

  root.WMTProfileForm = { bind };
})(globalThis);
