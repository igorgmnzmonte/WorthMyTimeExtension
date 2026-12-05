/* WorthMyTime: lê e grava os dados da extensão.
   - O perfil fica no chrome.storage.sync, numa única chave ("profile"), e segue a conta do Chrome.
     Na primeira leitura, migra as chaves soltas da versão 1.1.
   - A lista de espera de 72 horas fica no chrome.storage.local ("wait"): { items, saved }. */
(function (root) {
  'use strict';
  const WMT = root.WMT;
  const KEY = 'profile';
  const WAIT = 'wait';
  const LEGACY_KEYS = ['currency', 'timeFormat', 'salary', 'salaryType', 'workScale', 'timeInput'];

  async function loadProfile() {
    const data = await chrome.storage.sync.get([KEY, ...LEGACY_KEYS]);
    if (data[KEY]) return WMT.normalize(data[KEY]);

    const migrated = WMT.migrateLegacy(data);
    // instalação nova: sem salário até a pessoa preencher (nada de números de um salário de exemplo)
    const profile = migrated || WMT.normalize({ salary: 0 });
    if (migrated) {
      await chrome.storage.sync.set({ [KEY]: profile });
      await chrome.storage.sync.remove(LEGACY_KEYS);
    }
    return profile;
  }

  /** Grava o perfil. `stamp`: foi a pessoa que mudou (a sincronização com o site compara esse carimbo). */
  const saveProfile = (profile, stamp = true) =>
    chrome.storage.sync.set({ [KEY]: WMT.normalize(stamp ? { ...profile, updatedAt: Date.now() } : profile) });

  /** Chama fn(perfil) sempre que o perfil mudar, em qualquer aba ou no popup. */
  function onProfileChange(fn) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes[KEY]) fn(WMT.normalize(changes[KEY].newValue));
    });
  }

  /* ---------------------------------------------------------------- lista de espera */
  const EMPTY = () => ({ items: [], saved: { hours: 0, money: 0, count: 0, recent: [] } });
  async function loadWait() {
    const data = await chrome.storage.local.get(WAIT);
    const w = data[WAIT];
    return w && Array.isArray(w.items) ? { items: w.items, saved: { ...EMPTY().saved, ...w.saved } } : EMPTY();
  }
  const saveWait = (w) => chrome.storage.local.set({ [WAIT]: w });

  /** Põe um item na espera: { name, price, url }. */
  async function addWait({ name, price, url }) {
    const w = await loadWait();
    const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(name || 'Compra').slice(0, 80), price: Number(price) || 0, url: url || '', at: Date.now() };
    w.items.push(item);
    await saveWait(w);
    return item;
  }

  /** Decide um item: 'bought' tira da lista; 'give-up' tira e soma as horas resgatadas. */
  async function decideWait(id, act, profile) {
    const w = await loadWait();
    const item = w.items.find((x) => x.id === id);
    if (!item) return w;
    w.items = w.items.filter((x) => x.id !== id);
    if (act === 'give-up') {
      const hours = WMT.workHours(item.price, profile);
      w.saved.hours += hours;
      w.saved.money += item.price;
      w.saved.count += 1;
      // as últimas 5 desistências, para o popup mostrar o que virou tempo livre
      w.saved.recent = [{ name: item.name, price: item.price, hours, at: Date.now() }, ...(w.saved.recent || [])].slice(0, 5);
    }
    await saveWait(w);
    return w;
  }

  function onWaitChange(fn) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[WAIT]) fn(changes[WAIT].newValue || EMPTY());
    });
  }

  /* ---------------------------------------------------------------- vistos recentemente (opcional) */
  const HISTORY = 'history';
  async function loadHistory() {
    const data = await chrome.storage.local.get(HISTORY);
    return Array.isArray(data[HISTORY]) ? data[HISTORY] : [];
  }
  /** Só é chamado com o histórico ligado no perfil. Fica no aparelho (storage.local), nunca no sync. */
  async function addHistory(item) {
    const list = WMT.pushHistory(await loadHistory(), { name: String(item.name || '').slice(0, 80), price: Number(item.price) || 0, url: item.url || '', at: Date.now() });
    await chrome.storage.local.set({ [HISTORY]: list });
    return list;
  }
  const clearHistory = () => chrome.storage.local.remove(HISTORY);

  root.WMT = Object.assign(WMT, { loadHistory, addHistory, clearHistory, loadProfile, saveProfile, onProfileChange, loadWait, saveWait, addWait, decideWait, onWaitChange });
})(globalThis);
