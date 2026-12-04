/* WorthMyTime: o núcleo da extensão, usado pelo popup, pelas lojas e pelo service worker. Sem dependências.
   A matemática vem do site, copiada em scripts/shared.js (tools/sync-core.mjs): horas do mês com o trajeto,
   salário líquido CLT com as tabelas do ano, Price, SAC e taxa implícita. Aqui ficam o perfil e os formatos. */
(function (root) {
  'use strict';
  const S = root.WMTShared || (typeof require === 'function' ? require('./shared.js') : null);

  const SCALES = ['5x2', '6x1', '12x36'];
  const UNITS = ['auto', 'horas', 'dias', 'meses'];
  const SALARY_TYPES = ['net', 'gross', 'gross-vt'];
  const DEFAULTS = Object.freeze({
    salary: 3000, salaryType: 'net', commute: 0, scale: '5x2', hours: 8, unit: 'auto',
    enabled: true, pause: true, anyStore: false, updatedAt: 0
  });

  const toNumber = (v) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
  };

  /** Devolve um perfil sempre válido, com cada campo dentro do esperado. */
  function normalize(raw) {
    const p = raw && typeof raw === 'object' ? raw : {};
    const salary = toNumber(p.salary);
    const hours = toNumber(p.hours);
    const commute = toNumber(p.commute);
    return {
      salary: salary > 0 ? salary : (p.salary === undefined ? DEFAULTS.salary : 0),
      salaryType: SALARY_TYPES.includes(p.salaryType) ? p.salaryType : DEFAULTS.salaryType,
      commute: commute > 0 ? Math.min(600, commute) : 0,
      scale: SCALES.includes(p.scale) ? p.scale : DEFAULTS.scale,
      hours: hours > 0 ? Math.min(24, Math.max(1, hours)) : DEFAULTS.hours,
      unit: UNITS.includes(p.unit) ? p.unit : DEFAULTS.unit,
      enabled: p.enabled !== false,
      pause: p.pause !== false,
      anyStore: p.anyStore === true,
      updatedAt: toNumber(p.updatedAt) > 0 ? toNumber(p.updatedAt) : 0
    };
  }

  const workDays = (profile) => S.workDays(profile.scale);
  /** Horas do mês dadas ao trabalho: jornada mais trajeto. */
  const monthlyHours = (profile) => S.monthlyHours(profile);
  /** Salário que cai na conta (o bruto CLT vira líquido pelas tabelas do ano). */
  const netSalary = (profile) => S.netSalary(profile);
  const hourly = (profile) => S.hourly({ ...profile, salary: netSalary(profile) });
  const workHours = (price, profile) => {
    const hw = hourly(profile);
    return hw && price > 0 ? price / hw : 0;
  };

  const num1 = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const brl = (v) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /** Escolhe a unidade: a do perfil, ou, no automático, a que deixa o número mais legível. */
  function pickUnit(hours, profile) {
    if (hours < 1) return 'min';
    if (profile.unit !== 'auto') return profile.unit;
    if (hours < S.dayHours(profile)) return 'horas';
    if (hours < monthlyHours(profile)) return 'dias';
    return 'meses';
  }

  function inUnit(hours, unit, profile) {
    if (unit === 'min') return hours * 60;
    if (unit === 'dias') return hours / S.dayHours(profile);
    if (unit === 'meses') return hours / monthlyHours(profile);
    return hours;
  }

  const WORDS = {
    short: { min: ['min', 'min'], horas: ['h', 'h'], dias: ['dia', 'dias'], meses: ['mês', 'meses'] },
    long: { min: ['minuto', 'minutos'], horas: ['hora', 'horas'], dias: ['dia', 'dias'], meses: ['mês', 'meses'] }
  };

  function format(hours, profile, style) {
    const unit = pickUnit(hours, profile);
    const [one, many] = WORDS[style][unit];
    if (unit === 'min') {
      const m = Math.max(1, Math.round(hours * 60));
      return `${m} ${m === 1 ? one : many}`;
    }
    const v = inUnit(hours, unit, profile);
    return `${num1(v)} ${Math.abs(v - 1) < 0.05 ? one : many}`;
  }

  /** "3,3 h", "2,5 dias": para a etiqueta nas lojas. */
  const formatShort = (hours, profile) => format(hours, profile, 'short');
  /** "3,3 horas", "2,5 dias": para frases. */
  const formatLong = (hours, profile) => format(hours, profile, 'long');

  const PRICE_RE = /R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/;

  /** Lê o primeiro preço em reais de um texto ("R$ 1.299,90" → 1299.9). Devolve null se não houver. */
  function parseBRL(text) {
    const m = PRICE_RE.exec(String(text || ''));
    if (!m) return null;
    const value = parseFloat(m[1].replace(/\./g, '') + '.' + (m[2] || '0').padEnd(2, '0'));
    return value > 0 ? value : null;
  }

  /** Converte as configurações soltas da versão 1.1 para o perfil atual. Devolve null se não houver nada. */
  function migrateLegacy(old) {
    if (!old || old.salary === undefined || old.salary === '') return null;
    const profile = normalize({
      salary: toNumber(old.salary),
      scale: old.workScale,
      hours: toNumber(old.timeInput),
      unit: { hours: 'horas', days: 'dias' }[old.timeFormat] || 'auto'
    });
    if (old.salaryType === 'hourly') profile.salary *= monthlyHours(profile);
    else if (old.salaryType === 'daily') profile.salary *= workDays(profile);
    profile.salary = Math.round(profile.salary * 100) / 100;
    return profile;
  }

  /* ---------------------------------------------------------------- perfil vindo do site */
  /** Converte o estado salvo pelo site (localStorage "worthmytime:v2") num pedaço de perfil.
      Só os campos do perfil; a unidade fica a da extensão (o "Auto" não existe no site). */
  function fromSite(raw) {
    const s = raw && typeof raw === 'object' ? raw : null;
    if (!s || !(toNumber(s.salary) >= 0)) return null;
    return {
      salary: toNumber(s.salary), salaryType: s.salaryType || 'net', commute: toNumber(s.commute) || 0,
      scale: s.scale, hours: toNumber(s.hours), updatedAt: toNumber(s.updatedAt) || 0
    };
  }

  /* ---------------------------------------------------------------- preço por dados estruturados */
  /** Acha o preço em reais de um produto nos blocos JSON-LD da página (schema.org Product/Offer).
      Recebe os objetos já lidos; devolve o menor preço em BRL, ou null. */
  function priceFromLd(blocks) {
    const prices = [];
    const visit = (node, depth = 0) => {
      if (!node || typeof node !== 'object' || depth > 6) return;
      if (Array.isArray(node)) { node.forEach((n) => visit(n, depth + 1)); return; }
      const types = [].concat(node['@type'] || []).map(String);
      if (types.some((t) => /^(Offer|AggregateOffer)$/i.test(t))) {
        const cur = String(node.priceCurrency || node.priceSpecification?.priceCurrency || '').toUpperCase();
        const raw = node.price ?? node.lowPrice ?? node.priceSpecification?.price;
        const v = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').replace(/[^\d.,]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
        if ((cur === 'BRL' || cur === '') && v > 0) prices.push({ v, brl: cur === 'BRL' });
      }
      for (const k of ['offers', '@graph', 'mainEntity', 'itemOffered']) if (node[k]) visit(node[k], depth + 1);
    };
    visit(blocks);
    const brl = prices.filter((p) => p.brl);
    return brl.length ? Math.min(...brl.map((p) => p.v)) : null;
  }

  /* ---------------------------------------------------------------- checkout */
  const CHECKOUT = [
    [/(^|\.)amazon\.com\.br$/, /\/(gp\/cart|cart|gp\/buy|checkout)(\/|$|\?)/],
    [/(^|\.)mercadolivre\.com\.br$/, /\/(checkout|carrinho|gz\/cart|cart)(\/|$|\?)/],
    [/(^|\.)shopee\.com\.br$/, /\/(cart|checkout)(\/|$|\?)/],
    [/(^|\.)aliexpress\.(com|us)$/, /\/(p\/shoppingcart|shoppingcart|checkout|p\/trade\/confirm)/]
  ];
  /** A página é um carrinho ou a finalização de compra de uma loja conhecida? */
  const isCheckout = (host, path) => CHECKOUT.some(([h, p]) => h.test(host) && p.test(path));

  const WMT = {
    DEFAULTS, SCALES, UNITS, SALARY_TYPES,
    normalize, monthlyHours, hourly, netSalary, workHours, inUnit,
    formatShort, formatLong, parseBRL, migrateLegacy, num1, brl,
    fromSite, priceFromLd, isCheckout, shared: S
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WMT;
  else root.WMT = Object.assign(root.WMT || {}, WMT);
})(typeof globalThis !== 'undefined' ? globalThis : this);
