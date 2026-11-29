/* WorthMyTime: lê e grava o perfil no chrome.storage.sync, compartilhado pelo popup e pelas lojas.
   O perfil fica numa única chave ("profile"). Na primeira leitura, migra as chaves soltas da versão 1.1. */
(function (root) {
  'use strict';
  const WMT = root.WMT;
  const KEY = 'profile';
  const LEGACY_KEYS = ['currency', 'timeFormat', 'salary', 'salaryType', 'workScale', 'timeInput'];

  async function loadProfile() {
    const data = await chrome.storage.sync.get([KEY, ...LEGACY_KEYS]);
    if (data[KEY]) return WMT.normalize(data[KEY]);

    const migrated = WMT.migrateLegacy(data);
    const profile = migrated || WMT.normalize(null);
    if (migrated) {
      await chrome.storage.sync.set({ [KEY]: profile });
      await chrome.storage.sync.remove(LEGACY_KEYS);
    }
    return profile;
  }

  const saveProfile = (profile) => chrome.storage.sync.set({ [KEY]: WMT.normalize(profile) });

  /** Chama fn(perfil) sempre que o perfil mudar, em qualquer aba ou no popup. */
  function onProfileChange(fn) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes[KEY]) fn(WMT.normalize(changes[KEY].newValue));
    });
  }

  root.WMT = Object.assign(WMT, { loadProfile, saveProfile, onProfileChange });
})(globalThis);
