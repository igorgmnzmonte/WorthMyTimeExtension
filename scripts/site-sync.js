/* WorthMyTime: roda só na página do WorthMyTime. Lê o perfil que o site salvou no localStorage
   ("worthmytime:v2") e o copia para a extensão quando ele é mais novo que o da extensão.
   Assim a pessoa preenche o perfil uma vez, no site. Nada sai do navegador. */
(function () {
  'use strict';
  const WMT = globalThis.WMT;
  const KEY = 'worthmytime:v2';

  async function pull() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return; }
    const patch = WMT.fromSite(raw);
    if (!patch || !patch.updatedAt) return;          // o site ainda não tem um perfil editado
    const current = await WMT.loadProfile();
    if (patch.updatedAt <= current.updatedAt) return; // a extensão já tem o mais novo
    await WMT.saveProfile({ ...current, ...patch }, false);
  }

  pull();
  // o site avisa quando o perfil muda (app.js dispara "worthmytime:profile")
  window.addEventListener('worthmytime:profile', () => setTimeout(pull, 50));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pull(); });
  // e a página sabe que a extensão está instalada
  document.documentElement.dataset.wmtExtension = chrome.runtime.getManifest().version;
})();
