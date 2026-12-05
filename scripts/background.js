/* WorthMyTime: o service worker. Não lê página nenhuma; cuida de três coisas:
   1. os alarmes da lista de espera: uma notificação quando um item completa 72 horas;
   2. o número no ícone: quantos itens já podem ser decididos;
   3. as lojas extras: com a permissão concedida no popup, registra os scripts em qualquer site https. */
importScripts('shared.js', 'core.js', 'storage.js');
const WMT = globalThis.WMT;
const ANY_ID = 'wmt-any-store';
const KNOWN = [
  '*://*.amazon.com.br/*', '*://*.mercadolivre.com.br/*', '*://*.shopee.com.br/*',
  '*://*.aliexpress.com/*', '*://*.aliexpress.us/*', '*://igorgmnzmonte.github.io/*'
];

/* ---------------------------------------------------------------- lista de espera */
async function syncWait() {
  const { items } = await WMT.loadWait();
  const now = Date.now();
  const alarms = await chrome.alarms.getAll();
  const ids = new Set(items.map((x) => `wait:${x.id}`));
  for (const a of alarms) if (a.name.startsWith('wait:') && !ids.has(a.name)) chrome.alarms.clear(a.name);
  for (const x of items) {
    const when = x.at + WMT.shared.WAIT_MS;
    if (when > now && !alarms.some((a) => a.name === `wait:${x.id}`)) chrome.alarms.create(`wait:${x.id}`, { when });
  }
  const ready = items.filter((x) => WMT.shared.waitStatus(x, now).ready).length;
  chrome.action.setBadgeBackgroundColor({ color: '#06525c' });
  chrome.action.setBadgeText({ text: ready ? String(ready) : '' });
  chrome.action.setTitle({ title: ready ? `WorthMyTime: ${ready} ${ready === 1 ? 'compra pronta' : 'compras prontas'} para decidir` : 'WorthMyTime' });
}

/** Avisa que um item da espera completou 72 horas (chamada pelo alarme). */
async function notifyReady(alarm) {
  if (!alarm.name.startsWith('wait:')) return;
  const id = alarm.name.slice(5);
  const [{ items }, profile] = await Promise.all([WMT.loadWait(), WMT.loadProfile()]);
  const item = items.find((x) => x.id === id);
  if (item) {
    const cost = item.price && WMT.hourly(profile) ? `: ${WMT.formatLong(WMT.workHours(item.price, profile), profile)} de trabalho` : '';
    await chrome.notifications.create(alarm.name, {
      type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: '72 horas depois',
      message: `Ainda quer "${item.name}"${cost}? Decida no WorthMyTime.`, priority: 1
    });
  }
  await syncWait();
}
chrome.alarms.onAlarm.addListener((alarm) => { notifyReady(alarm).catch(console.error); });

chrome.notifications.onClicked.addListener(async (nid) => {
  const { items } = await WMT.loadWait();
  const item = items.find((x) => `wait:${x.id}` === nid);
  if (item?.url && /^https?:/.test(item.url)) chrome.tabs.create({ url: item.url });
  chrome.notifications.clear(nid);
});

WMT.onWaitChange(syncWait);

/* ---------------------------------------------------------------- esta página, sob demanda */
/* O menu de contexto e o botão do popup leem o preço da aba atual sem pedir acesso a todos os sites:
   o clique da pessoa concede activeTab para aquela aba, e só nela os scripts entram. */
const CONTENT_JS = ['scripts/shared.js', 'scripts/core.js', 'scripts/storage.js', 'scripts/sites.js', 'scripts/content.js'];
const MENU_ID = 'wmt-cost';

async function injectInto(tabId) {
  try {
    // os scripts têm guarda contra dupla injeção; o estilo vive nos shadow roots, sem CSS na página
    await chrome.scripting.executeScript({ target: { tabId }, files: CONTENT_JS });
    // dá um tempo para a leitura e conta o que apareceu (inclusive dentro de shadow roots da loja)
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => new Promise((r) => setTimeout(() => r(globalThis.__wmtContent?.count?.() ?? document.querySelectorAll('wmt-time').length), 700))
    });
    return { ok: true, found: res?.result || 0 };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}

/** O menu de contexto: lê a aba e, quando nada aparece, diz por quê numa notificação. Devolve a mensagem (ou null). */
async function readFromMenu(tab) {
  let host = '';
  try { host = new URL(tab.url || '').hostname; } catch { /* sem endereço: segue */ }
  const block = WMT.readPageBlock(await WMT.loadProfile(), host);
  const msg = WMT.readPageMessage(block, block ? null : await injectInto(tab.id));
  if (msg) {
    await chrome.notifications.create('wmt-menu', { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: 'WorthMyTime', message: msg, priority: 0 });
  }
  return msg;
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID && tab?.id != null) readFromMenu(tab).catch(console.error);
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'inject' || sender.id !== chrome.runtime.id || !Number.isInteger(msg.tabId)) return false;
  injectInto(msg.tabId).then(reply);
  return true; // resposta assíncrona
});

/* ---------------------------------------------------------------- qualquer loja (opcional) */
async function syncAnyStore() {
  const profile = await WMT.loadProfile();
  const granted = await chrome.permissions.contains({ origins: ['https://*/*'] });
  const on = profile.anyStore && granted;
  const reg = await chrome.scripting.getRegisteredContentScripts({ ids: [ANY_ID] });
  if (on && !reg.length) {
    await chrome.scripting.registerContentScripts([{
      id: ANY_ID, matches: ['https://*/*'], excludeMatches: KNOWN, runAt: 'document_idle', persistAcrossSessions: true,
      js: CONTENT_JS
    }]);
  } else if (!on && reg.length) {
    await chrome.scripting.unregisterContentScripts({ ids: [ANY_ID] });
  }
  if (profile.anyStore && !granted) WMT.saveProfile({ ...profile, anyStore: false }, false);
}
WMT.onProfileChange(() => syncAnyStore().catch(console.error));
chrome.permissions.onRemoved.addListener(() => syncAnyStore().catch(console.error));

/* ---------------------------------------------------------------- início */
const boot = () => { syncWait().catch(console.error); syncAnyStore().catch(console.error); };
chrome.runtime.onInstalled.addListener((details) => {
  boot();
  chrome.contextMenus.removeAll(() => chrome.contextMenus.create({
    id: MENU_ID, contexts: ['page', 'selection'],
    title: chrome.i18n.getMessage('menuCost') || 'Ver o custo desta página em tempo de trabalho'
  }));
  // a página de boas-vindas pede o perfil: na instalação e na atualização de quem ainda não tem salário
  // (sem salário, a extensão não mostra nada)
  WMT.loadProfile().then((p) => {
    if (WMT.needsWelcome(details.reason, p)) chrome.tabs.create({ url: chrome.runtime.getURL('pages/welcome.html') });
  }).catch(console.error);
});
chrome.runtime.onStartup.addListener(boot);
