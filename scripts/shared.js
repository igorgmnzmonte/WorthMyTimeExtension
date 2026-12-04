/* WorthMyTime: a matemática do site, copiada de core/calc.js e core/tax.js e core/wait.js (github.com/igorgmnzmonte/WorthMyTime).
   Arquivo gerado por tools/sync-core.mjs: não edite aqui; mude no site e rode o script de novo. */
(function (root) {
  'use strict';
  /* ---- core/calc.js ---- */
  /* WorthMyTime: a matemática, em funções puras (sem DOM). Usada pela página e testada com `node --test`.
     Valores em reais, taxas em fração ao mês (1,5% = 0.015), tempo em horas. */

  /** Dias de trabalho num mês de 30 dias, por escala. */
  const workDays = (scale) => {
    if (scale === '12x36') return 15;
    if (scale === '6x1') return (30 / 7) * 6;
    return (30 / 7) * 5;
  };

  /** Horas de um dia de trabalho, contando o trajeto de ida e volta (em minutos). */
  const dayHours = ({ hours, commute = 0 }) => (hours > 0 ? hours : 8) + Math.max(0, commute) / 60;

  /** Horas do mês dadas ao trabalho: jornada mais trajeto. */
  const monthlyHours = (p) => workDays(p.scale) * dayHours(p);

  /** Quanto vale uma hora da sua vida dada ao trabalho. */
  const hourly = (p) => (p.salary > 0 ? p.salary / monthlyHours(p) : 0);

  /** Tabela Price: parcelas iguais. Devolve a primeira e a última parcela, os juros totais e a tabela inteira. */
  function price(principal, rate, n) {
    const pmt = principal <= 0 ? 0
      : rate > 0 ? principal * (rate * (1 + rate) ** n) / ((1 + rate) ** n - 1) : principal / n;
    const rows = [];
    let balance = principal;
    for (let k = 1; k <= n && pmt; k++) {
      const interest = balance * rate, amort = pmt - interest;
      balance = Math.max(0, balance - amort);
      rows.push({ k, pmt, interest, amort, balance });
    }
    return { first: pmt, last: pmt, total: pmt * n, interest: Math.max(0, pmt * n - principal), rows };
  }

  /** SAC: amortização constante, juros sobre o saldo. A parcela começa maior e cai todo mês. */
  function sac(principal, rate, n) {
    const amort = principal > 0 ? principal / n : 0;
    const rows = [];
    let balance = principal, total = 0;
    for (let k = 1; k <= n && amort; k++) {
      const interest = balance * rate, pmt = amort + interest;
      balance = Math.max(0, balance - amort);
      total += pmt;
      rows.push({ k, pmt, interest, amort, balance });
    }
    return { first: rows[0]?.pmt || 0, last: rows.at(-1)?.pmt || 0, total, interest: Math.max(0, total - principal), rows };
  }

  /** Valor presente de n parcelas iguais à taxa i; `upfront`: a primeira é paga no ato da compra. */
  const presentValue = (pmt, i, n, upfront = false) => {
    const a = i > 0 ? (1 - (1 + i) ** -n) / i : n;
    return pmt * a * (upfront ? 1 + i : 1);
  };

  /** A taxa ao mês escondida num "parcelado sem juros" quando a loja dá desconto à vista. Zero se não há desconto. */
  function impliedRate(cash, pmt, n, upfront = false) {
    if (!(cash > 0 && pmt > 0 && n >= 1) || pmt * n <= cash) return 0;
    if (upfront && n === 1) return 0;
    let lo = 0, hi = 1;
    for (let k = 0; k < 100; k++) {
      const mid = (lo + hi) / 2;
      if (presentValue(pmt, mid, n, upfront) > cash) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** Taxa ao mês para taxa ao ano. */
  const yearly = (monthly) => (1 + monthly) ** 12 - 1;

  /** Custo anual de um carro: combustível, depreciação, custos fixos do ano (IPVA, seguro) e mensais (manutenção, estacionamento). */
  function carCost({ value = 0, kmMonth = 0, kmPerL = 0, fuel = 0, fixedYear = 0, monthly = 0, depreciation = 0 }) {
    const fuelYear = kmPerL > 0 ? ((kmMonth * 12) / kmPerL) * fuel : 0;
    const deprYear = value * depreciation;
    const parts = { fuel: fuelYear, depreciation: deprYear, fixed: fixedYear, monthly: monthly * 12 };
    return { ...parts, total: parts.fuel + parts.depreciation + parts.fixed + parts.monthly };
  }

  /** A velocidade real (Ivan Illich): km rodados ÷ (horas dirigindo + horas trabalhando para pagar o carro). */
  const realSpeed = (kmYear, driveHours, workHours) => {
    const t = driveHours + workHours;
    return t > 0 ? kmYear / t : 0;
  };

  /* ---- core/tax.js ---- */
  /* WorthMyTime: do salário bruto CLT ao líquido, com as tabelas de 2026. Funções puras.
     Fontes: INSS pela Portaria Interministerial MPS/MF nº 13/2026 (teto R$ 8.475,55);
     IRRF pela tabela progressiva mensal com a redução da Lei 15.270/2025 (isenção até R$ 5.000).
     As tabelas mudam todo ano: troque YEAR e os números abaixo, e rode `node --test`. */

  const YEAR = 2026;

  /** INSS do empregado: alíquota progressiva por faixa, até o teto. [limite superior da faixa, alíquota] */
  const INSS = [[1621.00, 0.075], [2902.84, 0.09], [4354.27, 0.12], [8475.55, 0.14]];

  /** IRRF mensal: [limite superior da base, alíquota, parcela a deduzir] */
  const IRRF = [[2428.80, 0, 0], [2826.65, 0.075, 182.16], [3751.05, 0.15, 394.16], [4664.68, 0.225, 675.49], [Infinity, 0.275, 908.73]];
  const SIMPLIFIED = 607.20;              // desconto simplificado mensal
  const RELIEF = { full: 5000, max: 312.89, end: 7350, a: 978.62, b: 0.133145 }; // Lei 15.270/2025

  const round2 = (v) => Math.round(v * 100 + 1e-6) / 100; // centavos, meio para cima

  function inss(gross) {
    let tax = 0, floor = 0;
    for (const [top, rate] of INSS) {
      if (gross <= floor) break;
      tax += (Math.min(gross, top) - floor) * rate;
      floor = top;
    }
    return round2(tax);
  }

  function irrf(gross, inssValue = inss(gross)) {
    const base = Math.max(0, gross - Math.max(inssValue, SIMPLIFIED));
    const [, rate, deduct] = IRRF.find(([top]) => base <= top);
    const tax = Math.max(0, base * rate - deduct);
    let relief = 0;
    if (gross <= RELIEF.full) relief = RELIEF.max;
    else if (gross <= RELIEF.end) relief = RELIEF.a - RELIEF.b * gross;
    return round2(Math.max(0, tax - Math.max(0, relief)));
  }

  /** Líquido de um salário bruto CLT. `vt`: desconta 6% de vale-transporte. */
  function takeHome(gross, vt = false) {
    if (!(gross > 0)) return { gross: 0, inss: 0, irrf: 0, vt: 0, net: 0 };
    const i = inss(gross), r = irrf(gross, i), v = vt ? round2(gross * 0.06) : 0;
    return { gross, inss: i, irrf: r, vt: v, net: round2(gross - i - r - v) };
  }

  /** O salário que paga as contas, segundo o tipo informado no perfil ('net', 'gross' ou 'gross-vt'). */
  const netSalary = ({ salary, salaryType = 'net' }) =>
    salaryType === 'net' ? salary : takeHome(salary, salaryType === 'gross-vt').net;

  /* ---- core/wait.js ---- */
  /* WorthMyTime: a lista de espera de 72 horas. Funções puras; o tempo entra como parâmetro. */
  const WAIT_MS = 72 * 60 * 60 * 1000;

  /** Quanto falta para decidir. `ready`: as 72 horas passaram. */
  function waitStatus(item, now = Date.now()) {
    const left = Math.max(0, item.at + WAIT_MS - now);
    return { left, ready: left === 0, progress: Math.min(1, (now - item.at) / WAIT_MS) };
  }

  /** "2 dias e 5 h", "5 h", "40 min" */
  function leftText(ms) {
    const min = Math.ceil(ms / 60000);
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60), d = Math.floor(h / 24), rh = h % 24;
    if (!d) return `${h} h`;
    return rh ? `${d} ${d === 1 ? 'dia' : 'dias'} e ${rh} h` : `${d} ${d === 1 ? 'dia' : 'dias'}`;
  }

  const WMTShared = { workDays, dayHours, monthlyHours, hourly, price, sac, presentValue, impliedRate, yearly, carCost, realSpeed, YEAR, inss, irrf, takeHome, netSalary, WAIT_MS, waitStatus, leftText };
  if (typeof module !== 'undefined' && module.exports) module.exports = WMTShared;
  else root.WMTShared = WMTShared;
})(typeof globalThis !== 'undefined' ? globalThis : this);
