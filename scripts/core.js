/* WorthMyTime: o núcleo de cálculo, compartilhado pelo popup e pelas lojas. Sem dependências.
   A matemática é a mesma do site (github.com/igorgmnzmonte/WorthMyTime):
   horas por mês = dias trabalhados num mês de 30 dias × horas por dia; valor da hora = salário ÷ horas por mês. */
(function (root) {
  'use strict';

  const SCALES = ['5x2', '6x1', '12x36'];
  const UNITS = ['auto', 'horas', 'dias', 'meses'];
  const DEFAULTS = Object.freeze({ salary: 3000, scale: '5x2', hours: 8, unit: 'auto', enabled: true });

  const toNumber = (v) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
  };

  /** Devolve um perfil sempre válido, com cada campo dentro do esperado. */
  function normalize(raw) {
    const p = raw && typeof raw === 'object' ? raw : {};
    const salary = toNumber(p.salary);
    const hours = toNumber(p.hours);
    return {
      salary: salary > 0 ? salary : (p.salary === undefined ? DEFAULTS.salary : 0),
      scale: SCALES.includes(p.scale) ? p.scale : DEFAULTS.scale,
      hours: hours > 0 ? Math.min(24, Math.max(1, hours)) : DEFAULTS.hours,
      unit: UNITS.includes(p.unit) ? p.unit : DEFAULTS.unit,
      enabled: p.enabled !== false
    };
  }

  function workDays(profile) {
    if (profile.scale === '12x36') return 15;
    if (profile.scale === '6x1') return (30 / 7) * 6;
    return (30 / 7) * 5;
  }

  const monthlyHours = (profile) => workDays(profile) * profile.hours;
  const hourly = (profile) => (profile.salary > 0 ? profile.salary / monthlyHours(profile) : 0);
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
    if (hours < profile.hours) return 'horas';
    if (hours < monthlyHours(profile)) return 'dias';
    return 'meses';
  }

  function inUnit(hours, unit, profile) {
    if (unit === 'min') return hours * 60;
    if (unit === 'dias') return hours / profile.hours;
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

  const WMT = {
    DEFAULTS, SCALES, UNITS,
    normalize, monthlyHours, hourly, workHours, inUnit,
    formatShort, formatLong, parseBRL, migrateLegacy, num1, brl
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WMT;
  else root.WMT = Object.assign(root.WMT || {}, WMT);
})(typeof globalThis !== 'undefined' ? globalThis : this);
