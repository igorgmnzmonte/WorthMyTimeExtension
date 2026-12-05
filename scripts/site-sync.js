/* WorthMyTime: roda só na página do WorthMyTime e mantém o perfil igual nos dois lados, sem servidor.
   - Site mais novo: copia o perfil do localStorage do site ("worthmytime:v2") para a extensão.
   - Extensão mais nova: grava os campos do perfil no localStorage do site, preservando o resto
     (assinaturas, lista de espera do site, unidade). Roda em document_start, antes do app do site ler o estado.
   Quem decide é o carimbo `updatedAt` de cada lado. Nada sai do navegador. */
(function () {
  'use strict';
  const WMT = globalThis.WMT;
  const KEY = 'worthmytime:v2';

  /** O estado do site; undefined se o JSON estiver quebrado (aí não mexemos em nada). */
  function readSite() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return undefined; }
  }

  async function sync() {
    const raw = readSite();
    if (raw === undefined) return;
    const current = await WMT.loadProfile();
    const patch = WMT.fromSite(raw);
    if (patch && patch.updatedAt > current.updatedAt) {
      await WMT.saveProfile({ ...current, ...patch }, false);
      return;
    }
    const merged = WMT.toSite(current, raw);
    if (merged) {
      try { localStorage.setItem(KEY, JSON.stringify(merged)); } catch { /* armazenamento cheio ou bloqueado */ }
      // o site pode ouvir este evento para redesenhar sem recarregar
      window.dispatchEvent(new Event('worthmytime:external'));
    }
  }

  sync();
  // o site avisa quando o perfil muda (app.js dispara "worthmytime:profile")
  window.addEventListener('worthmytime:profile', () => setTimeout(sync, 50));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sync(); });
  // e a página sabe que a extensão está instalada (em document_start o <html> pode ainda não existir)
  const mark = () => { if (document.documentElement) document.documentElement.dataset.wmtExtension = chrome.runtime.getManifest().version; };
  if (document.documentElement) mark(); else document.addEventListener('DOMContentLoaded', mark, { once: true });
})();
