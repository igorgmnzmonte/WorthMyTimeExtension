// Copia a matemática do site (WorthMyTime/core/calc.js, core/tax.js e core/wait.js) para scripts/shared.js.
// Os scripts de conteúdo do Chrome não carregam módulos ES, então o código é embrulhado num script comum
// que expõe tudo em globalThis.WMTShared (e em module.exports, para os testes).
// Uso:  node tools/sync-core.mjs [pasta do site]          grava scripts/shared.js
//       node tools/sync-core.mjs [pasta do site] --check  falha se a cópia estiver desatualizada
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const check = args.includes('--check');
const site = resolve(args.find((a) => !a.startsWith('--')) || resolve(here, '../../WorthMyTime'));
const out = resolve(here, '../scripts/shared.js');
const FILES = ['core/calc.js', 'core/tax.js', 'core/wait.js'];

export function build(siteDir) {
  const names = [];
  const bodies = FILES.map((f) => {
    const src = readFileSync(resolve(siteDir, f), 'utf8');
    if (/^\s*import\s/m.test(src)) throw new Error(`${f} importa outro arquivo; a cópia só aceita arquivos sem import`);
    for (const m of src.matchAll(/^export\s+(?:const|function)\s+(\w+)/gm)) names.push(m[1]);
    return `  /* ---- ${f} ---- */\n` + src.replace(/^export\s+/gm, '').trim().split('\n').map((l) => (l ? '  ' + l : l)).join('\n');
  });
  return `/* WorthMyTime: a matemática do site, copiada de ${FILES.join(' e ')} (github.com/igorgmnzmonte/WorthMyTime).
   Arquivo gerado por tools/sync-core.mjs: não edite aqui; mude no site e rode o script de novo. */
(function (root) {
  'use strict';
${bodies.join('\n\n')}

  const WMTShared = { ${names.join(', ')} };
  if (typeof module !== 'undefined' && module.exports) module.exports = WMTShared;
  else root.WMTShared = WMTShared;
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(resolve(site, FILES[0]))) { console.error(`não achei ${FILES[0]} em ${site}`); process.exit(2); }
  const next = build(site);
  if (check) {
    const cur = existsSync(out) ? readFileSync(out, 'utf8') : '';
    if (cur !== next) { console.error('scripts/shared.js está desatualizado: rode node tools/sync-core.mjs'); process.exit(1); }
    console.log('scripts/shared.js em dia com o site');
  } else {
    writeFileSync(out, next);
    console.log(`scripts/shared.js gerado a partir de ${site}`);
  }
}
