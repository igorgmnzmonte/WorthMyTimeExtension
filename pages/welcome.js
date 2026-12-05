/* WorthMyTime: boas-vindas. Mesmo formulário do popup (profile-form.js) e uma prévia da etiqueta. */
(() => {
  'use strict';
  const WMT = globalThis.WMT;
  const $ = (id) => document.getElementById(id);
  const EXAMPLE = 199.9;

  function preview(p) {
    const hw = WMT.hourly(p);
    const tag = $('tag');
    if (!hw || p.currency !== 'BRL') {
      $('tag-text').textContent = '—';
      tag.dataset.tier = 'low';
      $('example').textContent = hw
        ? 'Em outra moeda, as lojas brasileiras ficam sem etiqueta; em lojas na sua moeda, ela aparece do mesmo jeito.'
        : 'Preencha o salário para ver o exemplo.';
      return;
    }
    const hours = WMT.workHours(EXAMPLE, p);
    $('tag-text').textContent = WMT.formatShort(hours, p);
    tag.dataset.tier = WMT.tier(EXAMPLE, p);
    $('example').textContent = `Com o seu perfil, ${WMT.brl(EXAMPLE)} custam ${WMT.formatLong(hours, p)} de trabalho.`;
  }

  const form = WMTProfileForm.bind(document, preview);
  WMT.loadProfile().then((p) => { form.set(p); preview(p); });

  $('done').addEventListener('click', async () => {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.id != null) chrome.tabs.remove(tab.id);
    else window.close();
  });
})();
