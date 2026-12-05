/* WorthMyTime: o núcleo da extensão, usado pelo popup, pelas lojas e pelo service worker. Sem dependências.
   A matemática vem do site, copiada em scripts/shared.js (tools/sync-core.mjs): horas do mês com o trajeto,
   salário líquido CLT com as tabelas do ano, Price, SAC e taxa implícita. Aqui ficam o perfil e os formatos. */
(function (root) {
  'use strict';
  const S = root.WMTShared || (typeof require === 'function' ? require('./shared.js') : null);

  const SCALES = ['5x2', '6x1', '12x36'];
  const UNITS = ['auto', 'horas', 'dias', 'meses'];
  const SALARY_TYPES = ['net', 'gross', 'gross-vt'];
  const CURRENCIES = ['BRL', 'USD', 'EUR'];
  const DEFAULTS = Object.freeze({
    salary: 3000, salaryType: 'net', commute: 0, scale: '5x2', hours: 8, unit: 'auto',
    enabled: true, pause: true, anyStore: false, updatedAt: 0,
    currency: 'BRL', cartAlertPct: 10, history: false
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
    const alertPct = toNumber(p.cartAlertPct);
    const currency = CURRENCIES.includes(String(p.currency || '').toUpperCase()) ? String(p.currency).toUpperCase() : DEFAULTS.currency;
    return {
      salary: salary > 0 ? salary : (p.salary === undefined ? DEFAULTS.salary : 0),
      // o bruto CLT (INSS e IR) só existe em reais
      salaryType: currency === 'BRL' && SALARY_TYPES.includes(p.salaryType) ? p.salaryType : DEFAULTS.salaryType,
      commute: commute > 0 ? Math.min(600, commute) : 0,
      scale: SCALES.includes(p.scale) ? p.scale : DEFAULTS.scale,
      hours: hours > 0 ? Math.min(24, Math.max(1, hours)) : DEFAULTS.hours,
      unit: UNITS.includes(p.unit) ? p.unit : DEFAULTS.unit,
      enabled: p.enabled !== false,
      pause: p.pause !== false,
      anyStore: p.anyStore === true,
      updatedAt: toNumber(p.updatedAt) > 0 ? toNumber(p.updatedAt) : 0,
      currency,
      cartAlertPct: Number.isFinite(alertPct) ? Math.min(100, Math.max(0, alertPct)) : DEFAULTS.cartAlertPct,
      history: p.history === true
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
  const SYMBOLS = { BRL: 'R$', USD: 'US$', EUR: '€' };
  /** "R$ 1.299,90", "US$ 1.299,90", "€ 1.299,90": sempre no formato brasileiro, que é o de quem lê. */
  const money = (v, currency = 'BRL') =>
    `${SYMBOLS[currency] || 'R$'} ` + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const brl = (v) => money(v, 'BRL');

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

  /** O que copiar do site para a extensão: só quando o site é mais novo e o perfil está em reais
      (o site só conhece reais; trazer R$ 5.000 para um perfil em euros multiplicaria tudo). */
  function pullFromSite(current, raw) {
    if (current.currency !== 'BRL') return null;
    const patch = fromSite(raw);
    return patch && patch.updatedAt > current.updatedAt ? patch : null;
  }

  /** Abrir a página de boas-vindas? Na instalação e, numa atualização, se ainda não há salário
      (quem vinha da 1.1 sem preencher via a conta com R$ 3.000; agora não veria nada sem saber por quê). */
  function needsWelcome(reason, profile) {
    return reason === 'install' || (reason === 'update' && !(profile.salary > 0));
  }

  /* ---------------------------------------------------------------- preço por dados estruturados */
  /** Acha o preço em reais de um produto nos blocos JSON-LD da página (schema.org Product/Offer).
      Recebe os objetos já lidos; devolve o menor preço em BRL, ou null. */
  function priceFromLd(blocks, currency = 'BRL') {
    const prices = [];
    const visit = (node, depth = 0) => {
      if (!node || typeof node !== 'object' || depth > 6) return;
      if (Array.isArray(node)) { node.forEach((n) => visit(n, depth + 1)); return; }
      const types = [].concat(node['@type'] || []).map(String);
      if (types.some((t) => /^(Offer|AggregateOffer)$/i.test(t))) {
        const cur = String(node.priceCurrency || node.priceSpecification?.priceCurrency || '').toUpperCase();
        const raw = node.price ?? node.lowPrice ?? node.priceSpecification?.price;
        const v = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').replace(/[^\d.,]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
        if ((cur === currency || cur === '') && v > 0) prices.push({ v, ok: cur === currency });
      }
      for (const k of ['offers', '@graph', 'mainEntity', 'itemOffered']) if (node[k]) visit(node[k], depth + 1);
    };
    visit(blocks);
    const ok = prices.filter((p) => p.ok);
    return ok.length ? Math.min(...ok.map((p) => p.v)) : null;
  }

  /* ---------------------------------------------------------------- checkout */
  const CHECKOUT = [
    [/(^|\.)amazon\.com\.br$/, /\/(gp\/cart|cart|gp\/buy|checkout)(\/|$|\?)/],
    [/(^|\.)mercadolivre\.com\.br$/, /\/(checkout|carrinho|gz\/cart|cart)(\/|$|\?)/],
    [/(^|\.)shopee\.com\.br$/, /\/(cart|checkout)(\/|$|\?)/],
    [/(^|\.)aliexpress\.(com|us)$/, /\/(p\/shoppingcart|shoppingcart|checkout|p\/trade\/confirm)/]
  ];
  /** A página é um carrinho ou a finalização de compra de uma loja conhecida? */
  /** As lojas com leitor próprio (as mesmas de sites.js e do manifest). Todas cobram em reais. */
  const KNOWN_STORE = /(^|\.)(amazon\.com\.br|mercadolivre\.com\.br|shopee\.com\.br|aliexpress\.(com|us))$/;
  const isKnownStore = (host) => KNOWN_STORE.test(String(host || ''));

  /** Por que "ler esta página" não mostraria nada, antes de tentar: 'salary', 'off', 'currency' ou null. */
  function readPageBlock(profile, host) {
    if (!(hourly(profile) > 0)) return 'salary';
    if (!profile.enabled) return 'off';
    if (profile.currency !== 'BRL' && isKnownStore(host)) return 'currency';
    return null;
  }

  const READ_PAGE_TEXT = {
    salary: 'Preencha o salário no seu perfil primeiro.',
    off: 'A extensão está desligada. Ligue "Nas lojas" no popup para ver as etiquetas.',
    currency: 'Esta loja cobra em reais e o seu perfil está em outra moeda. Mude a moeda no perfil para ver as etiquetas.',
    protected: 'Esta página não pode ser lida. Páginas do navegador e da loja de extensões são protegidas.',
    notFound: 'Esta página não publica um preço que a extensão consiga ler.'
  };
  /** O que dizer depois de "ler esta página" (popup ou menu); null quando a etiqueta apareceu. */
  function readPageMessage(block, res) {
    if (block) return READ_PAGE_TEXT[block];
    if (!res?.ok) return READ_PAGE_TEXT.protected;
    return res.found ? null : READ_PAGE_TEXT.notFound;
  }

  const isCheckout = (host, path) => CHECKOUT.some(([h, p]) => h.test(host) && p.test(path));

  /* ---------------------------------------------------------------- peso do preço */
  /** Fração do salário líquido que o preço representa (0 sem salário). */
  const salaryShare = (price, profile) => {
    const net = netSalary(profile);
    return net > 0 && price > 0 ? price / net : 0;
  };
  /** Faixa da etiqueta: até 5% do salário, de 5% a 25%, e daí para cima. */
  const tier = (price, profile) => {
    const s = salaryShare(price, profile);
    return s >= 0.25 ? 'high' : s >= 0.05 ? 'mid' : 'low';
  };
  /** O aviso do carrinho: nenhum, a faixa discreta no topo, ou o diálogo (a partir do limite do perfil). */
  function cartAlertLevel(total, profile) {
    // as lojas onde a pausa roda cobram em reais: com salário em outra moeda, a conta não faria sentido
    if (!profile.enabled || !profile.pause || profile.currency !== 'BRL' || !(hourly(profile) > 0)) return 'none';
    if (!(total > 0)) return 'strip';
    return salaryShare(total, profile) >= profile.cartAlertPct / 100 ? 'modal' : 'strip';
  }

  /* ---------------------------------------------------------------- parcelas */
  const INSTALLMENT_RE = /(\d{1,2})\s*x\s*(?:de\s*)?(R\$\s*[\d.]+(?:,\d{1,2})?)/i;
  /** "em até 10x de R$ 110,00 sem juros" → { n: 10, pmt: 110 }. De 2 a 48 parcelas. */
  function parseInstallment(text) {
    const m = INSTALLMENT_RE.exec(String(text || ''));
    if (!m) return null;
    const n = parseInt(m[1], 10), pmt = parseBRL(m[2]);
    return n >= 2 && n <= 48 && pmt ? { n, pmt } : null;
  }
  /** O que a parcela esconde: taxa ao mês embutida, total, quanto passa do à vista e horas de trabalho por parcela. */
  function installmentInfo(cash, n, pmt, profile) {
    const total = Math.round(n * pmt * 100) / 100;
    const extra = Math.max(0, Math.round((total - cash) * 100) / 100);
    return {
      rate: S.impliedRate(cash, pmt, n, false),
      total,
      extra,
      // centavos de arredondamento não são juros: só a partir de R$ 1 e de 0,5% do preço
      hidden: extra >= Math.max(1, cash * 0.005),
      monthHours: workHours(pmt, profile)
    };
  }

  /* ---------------------------------------------------------------- tipos de página */
  const PRODUCT = [
    [/(^|\.)amazon\.com\.br$/, /\/(dp|gp\/product)\/[A-Z0-9]{6,}/i],
    [/(^|\.)mercadolivre\.com\.br$/, /(\/p\/MLB\d+|\/MLB-?\d+)/i],
    [/(^|\.)shopee\.com\.br$/, /-i\.\d+\.\d+/],
    [/(^|\.)aliexpress\.(com|us)$/, /\/item\/\d+/]
  ];
  const isProductPage = (host, path) => PRODUCT.some(([h, p]) => h.test(host) && p.test(path));
  function isListingPage(host, path, search = '') {
    if (/(^|\.)amazon\.com\.br$/.test(host)) return path === '/s' || /[?&]k=/.test(search);
    if (/^lista\.mercadolivre\.com\.br$/.test(host)) return true;
    if (/(^|\.)shopee\.com\.br$/.test(host)) return path.startsWith('/search');
    if (/(^|\.)aliexpress\.(com|us)$/.test(host)) return /^\/(w\/|wholesale)/.test(path);
    return false;
  }

  /** Das raízes de mutação, só as conectadas que não estão dentro de outra da lista. */
  function topRoots(nodes) {
    const live = [...new Set(nodes)].filter((n) => n && n.isConnected);
    return live.filter((n) => !live.some((o) => o !== n && o.contains(n)));
  }

  /* ---------------------------------------------------------------- horas resgatadas */
  const WEEK_DAYS = { '5x2': 5, '6x1': 6, '12x36': 3.5 };
  /** "quase 1 semana de trabalho", "2,5 semanas de trabalho", "3,0 dias de trabalho", "4,0 h de trabalho". */
  function savedText(hours, profile) {
    if (!(hours > 0)) return '';
    const day = S.dayHours(profile), weeks = hours / (day * WEEK_DAYS[profile.scale]);
    const plural = (v, one, many) => `${num1(v)} ${Math.abs(v - 1) < 0.05 ? one : many} de trabalho`;
    if (weeks >= 0.85 && weeks < 0.95) return 'quase 1 semana de trabalho';
    if (weeks >= 0.95) return plural(weeks, 'semana', 'semanas');
    if (hours >= day) return plural(hours / day, 'dia', 'dias');
    return `${num1(hours)} h de trabalho`;
  }

  /* ---------------------------------------------------------------- saúde das leituras */
  /** Registra quantos preços uma página de busca mostrou. Não altera o objeto recebido. */
  function recordScan(health, host, count, now) {
    const prev = (health && health[host]) || { best: 0, zeros: 0, at: 0 };
    const next = count > 0
      ? { best: Math.max(prev.best, count), zeros: 0, at: now }
      : { best: prev.best, zeros: prev.zeros + 1, at: now };
    return { ...health, [host]: next };
  }
  /** Lojas que já mostraram ao menos 10 preços e agora falharam 3 vezes seguidas. */
  const brokenStores = (health) => Object.keys(health || {}).filter((h) => health[h].zeros >= 3 && health[h].best >= 10);
  /** Issue pré-preenchida: só a loja e a versão, nada da navegação. */
  const issueUrl = (host, version) => 'https://github.com/igorgmnzmonte/WorthMyTimeExtension/issues/new?' + new URLSearchParams({
    title: `Leitura de preços parou em ${host}`,
    body: `A extensão deixou de achar preços nas buscas de ${host}.\n\nVersão: ${version}`
  });

  /* ---------------------------------------------------------------- vistos recentemente */
  const pushHistory = (list, item, max = 20) =>
    [item, ...(Array.isArray(list) ? list : []).filter((x) => x.url !== item.url)].slice(0, max);

  /* ---------------------------------------------------------------- perfil de volta para o site */
  /** O estado do site com o perfil da extensão, quando a extensão tem o mais novo. Mantém o resto (assinaturas, unidade). */
  function toSite(profile, siteRaw) {
    const site = siteRaw && typeof siteRaw === 'object' && !Array.isArray(siteRaw) ? siteRaw : {};
    if (profile.currency !== 'BRL' || !(profile.updatedAt > 0)) return null;
    if (profile.updatedAt <= (toNumber(site.updatedAt) || 0)) return null;
    const { salary, salaryType, commute, scale, hours, updatedAt } = profile;
    return { ...site, salary, salaryType, commute, scale, hours, updatedAt };
  }

  const WMT = {
    DEFAULTS, SCALES, UNITS, SALARY_TYPES, CURRENCIES,
    normalize, monthlyHours, hourly, netSalary, workHours, inUnit,
    formatShort, formatLong, parseBRL, migrateLegacy, num1, brl, money,
    fromSite, pullFromSite, needsWelcome, priceFromLd, isCheckout, isKnownStore, readPageBlock, readPageMessage, shared: S,
    salaryShare, tier, cartAlertLevel, parseInstallment, installmentInfo,
    isProductPage, isListingPage, topRoots, savedText,
    recordScan, brokenStores, issueUrl, pushHistory, toSite
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WMT;
  else root.WMT = Object.assign(root.WMT || {}, WMT);
})(typeof globalThis !== 'undefined' ? globalThis : this);
