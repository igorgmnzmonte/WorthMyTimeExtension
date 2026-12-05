"""Carrega a extensão de verdade num Chromium e confere o que só existe nela: service worker, isolated world,
instalação, injeção sob demanda, popup e boas-vindas. Uso: ext.py REPO OUTDIR [grupo ...]"""
import sys, pathlib, json, tempfile, time
from playwright.sync_api import sync_playwright
import shutil
SRC = pathlib.Path(sys.argv[1]).resolve()
# cópia de teste: a única diferença é a permissão explícita para o domínio de teste, que substitui o
# activeTab (só um clique real o concede) na injeção sob demanda
REPO = pathlib.Path(tempfile.mkdtemp()) / 'ext'
shutil.copytree(SRC, REPO, ignore=shutil.ignore_patterns('.git', '.superpowers', 'tests', 'docs', 'dist'))
_m = json.loads((REPO / 'manifest.json').read_text()); _m['host_permissions'] = ['https://www.amazon.com.br/*', 'https://loja.exemplo.com.br/*']
(REPO / 'manifest.json').write_text(json.dumps(_m))
OUT = pathlib.Path(sys.argv[2]); GROUPS = set(sys.argv[3:])
run = lambda g: not GROUPS or g in GROUPS
fails, errors = [], []
def expect(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

AMAZON = '''<!doctype html><meta charset=utf-8><body style="font-family:Arial;padding:20px">
<div class="s-result-item"><span class="a-price"><span class="a-offscreen">R$ 99,90</span></span></div>
<div class="s-result-item"><span class="a-price"><span class="a-offscreen">R$ 1.299,90</span></span></div>
<div id="sc-buy-box">Subtotal (1 item): <span id="sc-subtotal-amount-buybox">R$ 1.299,00</span></div></body>'''
PROFILE = {'salary': 3000, 'scale': '5x2', 'hours': 8, 'unit': 'auto', 'enabled': True, 'pause': True, 'updatedAt': 1}
COUNT = "document.querySelectorAll('wmt-time').length"

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(), channel='chromium', headless=True,
        args=[f'--disable-extensions-except={REPO}', f'--load-extension={REPO}'])
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=10000)
    ext_id = sw.url.split('/')[2]
    print('extension', ext_id)
    time.sleep(1.5)
    pages = [pg.url for pg in ctx.pages]
    print('pages', pages)
    if run('install'):
        tabs = sw.evaluate("chrome.tabs.query({}).then(t => t.map(x => x.url || ''))")
        expect(any(u.endswith('/pages/welcome.html') for u in tabs), 'instalação abre a página de boas-vindas')
        menus = sw.evaluate("new Promise(r => chrome.contextMenus.update('wmt-cost', {}, () => r(!chrome.runtime.lastError)))")
        expect(menus, 'item do menu de contexto criado')
        msg = sw.evaluate("[chrome.i18n.getMessage('extName'), chrome.i18n.getMessage('menuCost')]")
        print('i18n', msg)
        expect(msg[0] == 'WorthMyTime' and msg[1].startswith('Ver o custo'), 'mensagens em pt_BR carregadas')
    ctx.route('https://www.amazon.com.br/**', lambda r: r.fulfill(status=200, content_type='text/html', body=AMAZON))
    if run('store'):
        sw.evaluate("chrome.storage.sync.set({profile: %s})" % json.dumps(PROFILE))
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('https://www.amazon.com.br/s?k=fone'); pg.wait_for_timeout(1500)
        expect(pg.evaluate(COUNT) == 2, f'scripts de conteúdo no isolated world: etiquetas ({pg.evaluate(COUNT)})')
        tab = sw.evaluate("chrome.tabs.query({}).then(t => Math.max(...t.map(x => x.id)))")
        res = sw.evaluate(f"injectInto({tab})")
        pg.wait_for_timeout(800)
        expect(res.get('ok') and pg.evaluate(COUNT) == 2, f'injeção sob demanda numa loja que já tem os scripts não duplica ({res}, {pg.evaluate(COUNT)})')
        pg.evaluate("history.pushState({}, '', '/gp/cart/view.html')"); pg.wait_for_timeout(1800)
        mode = pg.evaluate("document.querySelector('wmt-panel[data-kind=pause]')?.dataset.mode")
        expect(mode == 'modal', f'Navigation API no isolated world: aviso ao chegar no carrinho sem recarregar ({mode})')
        pg.screenshot(path=str(OUT/'ext-cart.png'))
        pg.close()
        OTHER = '''<!doctype html><meta charset=utf-8><script type="application/ld+json">{"@type":"Product","name":"Cadeira","offers":{"@type":"Offer","price":"899.00","priceCurrency":"BRL"}}</script>
<body style="font-family:Arial;padding:20px"><h1>Cadeira</h1><p style="font-size:28px">R$ 899,00</p></body>'''
        EMPTY = '<!doctype html><meta charset=utf-8><body><h1>Sobre nós</h1></body>'
        ctx.route('https://loja.exemplo.com.br/**', lambda r: r.fulfill(status=200, content_type='text/html', body=EMPTY if 'vazio' in r.request.url else OTHER))
        pg = ctx.new_page(); pg.goto('https://loja.exemplo.com.br/cadeira'); pg.wait_for_timeout(500)
        expect(pg.evaluate(COUNT) == 0, 'loja fora da lista: nada sem pedir')
        tab = sw.evaluate("chrome.tabs.query({}).then(t => Math.max(...t.map(x => x.id)))")
        res = sw.evaluate(f"injectInto({tab})"); pg.wait_for_timeout(800)
        expect(res.get('ok') and res.get('found') == 1 and pg.evaluate(COUNT) == 1 and pg.evaluate("document.querySelector('wmt-time').dataset.price") == '899', f'loja fora da lista sob demanda: preço do JSON-LD ({res})')
        pg.screenshot(path=str(OUT/'ext-other.png'))
        pg.close()
        # menu de contexto numa página sem preço: avisa em vez de não fazer nada
        pg = ctx.new_page(); pg.goto('https://loja.exemplo.com.br/vazio'); pg.wait_for_timeout(300)
        tab = sw.evaluate("chrome.tabs.query({}).then(t => Math.max(...t.map(x => x.id)))")
        msg = sw.evaluate(f"readFromMenu({{id: {tab}, url: 'https://loja.exemplo.com.br/vazio'}})")
        notes = sw.evaluate("new Promise(r => chrome.notifications.getAll(r))")
        print('menu', msg, notes)
        expect(msg and 'não publica um preço' in msg and 'wmt-menu' in notes, f'menu sem preço: notificação explica ({msg})')
        sw.evaluate("chrome.storage.sync.set({profile: %s})" % json.dumps({**PROFILE, 'enabled': False, 'updatedAt': 50}))
        msg = sw.evaluate(f"readFromMenu({{id: {tab}, url: 'https://loja.exemplo.com.br/vazio'}})")
        expect(msg and 'desligada' in msg, f'menu com a extensão desligada: diz por quê ({msg})')
        sw.evaluate("chrome.storage.sync.set({profile: %s})" % json.dumps({**PROFILE, 'updatedAt': 51}))
        pg.close()
        # a notificação de 72 horas aparece de verdade (o ícone precisa de um endereço que o service worker resolva)
        sw.evaluate("chrome.storage.local.set({wait: {items: [{id: 'n1', name: 'Fone', price: 300, url: 'https://loja.exemplo.com.br/fone', at: Date.now() - 73 * 3600e3}], saved: {hours: 0, money: 0, count: 0, recent: []}}})")
        try:
            sw.evaluate("notifyReady({name: 'wait:n1'})"); err = None
        except Exception as e:
            err = str(e).splitlines()[0]
        notes = sw.evaluate("new Promise(r => chrome.notifications.getAll(r))")
        expect(err is None and 'wait:n1' in notes, f'notificação de 72 horas é criada ({err}, {notes})')
    if run('popup'):
        sw.evaluate("chrome.storage.sync.clear().then(() => chrome.storage.local.clear())")
        pg = ctx.new_page(); pg.set_viewport_size({'width': 340, 'height': 900})
        pg.on('pageerror', lambda e: errors.append('popup: ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append('popup console: ' + m.text))
        url = f'chrome-extension://{ext_id}/popup/popup.html'
        pg.goto(url); pg.wait_for_timeout(500)
        pg.fill('#price', '1200'); pg.wait_for_timeout(100)
        expect('Preencha o salário' in pg.text_content('#result-line'), 'instalação nova: pede o salário')
        pg.fill('#salary', '3000'); pg.wait_for_timeout(500)
        prof = sw.evaluate("chrome.storage.sync.get('profile').then(d => d.profile)")
        expect(prof and prof['salary'] == 3000, 'salário digitado é salvo')
        expect(pg.text_content('#result-time') == '8,6 dias', f"resultado com o salário ({pg.text_content('#result-time')})")
        pg.fill('#cart-pct', '20'); pg.wait_for_timeout(500)
        expect(sw.evaluate("chrome.storage.sync.get('profile').then(d => d.profile.cartAlertPct)") == 20, 'limite do aviso salvo')
        pg.select_option('#currency', 'USD'); pg.wait_for_timeout(500)
        expect('US$' in pg.text_content('label[for=salary]') and pg.is_disabled('#salary-type'), 'moeda USD: rótulo e bruto CLT desativado')
        expect('US$' in pg.text_content('#rate'), 'valor da hora na moeda do perfil')
        pg.select_option('#currency', 'BRL'); pg.wait_for_timeout(300)
        pg.click('#cash-vs summary'); pg.fill('#cash', '1000'); pg.fill('#inst-n', '10'); pg.fill('#inst-pmt', '110'); pg.wait_for_timeout(100)
        t = pg.text_content('#cash-result'); print(t)
        expect('1,8%' in t and 'R$ 100,00' in t and 'R$ 1.100,00' in t, 'à vista × parcelado: juros, total e diferença')
        pg.fill('#inst-pmt', '100'); pg.wait_for_timeout(100)
        expect('sem juros' in pg.text_content('#cash-result').lower(), 'parcelado igual ao à vista: sem juros')
        # loja quebrada
        sw.evaluate("chrome.storage.local.set({health: {'shopee.com.br': {best: 30, zeros: 3, at: 1}}})")
        pg.reload(); pg.wait_for_timeout(500)
        expect(pg.is_visible('#broken') and 'shopee.com.br' in pg.text_content('#broken'), 'aviso de loja quebrada')
        href = pg.get_attribute('#broken a', 'href') or ''
        expect(href.startswith('https://github.com/igorgmnzmonte/WorthMyTimeExtension/issues/new?'), 'link de issue')
        # desistência vira horas resgatadas e lista
        sw.evaluate("chrome.storage.local.set({wait: {items: [{id: 'a1', name: 'Fone caro', price: 700, url: '', at: Date.now()}], saved: {hours: 0, money: 0, count: 0}}})")
        pg.reload(); pg.wait_for_timeout(500)
        pg.click('#wait-list .wl__btn--good'); pg.wait_for_timeout(400)
        expect('40,0 h' in pg.text_content('#wait-saved'), f"horas resgatadas ({pg.text_content('#wait-saved')})")
        expect('semana' in pg.text_content('#wait-equiv'), f"equivalência ({pg.text_content('#wait-equiv')})")
        expect('Fone caro' in pg.text_content('#recent-list'), 'últimas desistências')
        # histórico
        expect(not pg.is_visible('#history-box'), 'vistos recentemente escondido com o histórico desligado')
        pg.click('label:has(#history)'); pg.wait_for_timeout(500)
        expect(sw.evaluate("chrome.storage.sync.get('profile').then(d => d.profile.history)") is True, 'histórico ligado é salvo')
        sw.evaluate("chrome.storage.local.set({history: [{name: 'Cadeira', price: 899, url: 'https://loja.exemplo.com.br/cadeira', at: 1}]})"); pg.wait_for_timeout(300)
        expect('Cadeira' in pg.text_content('#history-list'), 'lista de vistos recentemente')
        pg.click('#history-box summary'); pg.click('#history-clear'); pg.wait_for_timeout(300)
        expect(sw.evaluate("chrome.storage.local.get('history').then(d => d.history)") is None, 'apagar limpa o histórico')
        # ler a página: aqui a aba ativa é o próprio popup, que não pode ser lido
        pg.click('#read-page'); pg.wait_for_timeout(800)
        t = pg.text_content('#read-status'); print(t)
        expect(bool(t.strip()) and 'Erro' not in t, 'ler a página: mensagem clara quando não dá')
        pg.fill('#price', '1200'); pg.wait_for_timeout(100)
        h = pg.evaluate('document.documentElement.scrollHeight'); pg.set_viewport_size({'width': 340, 'height': h})
        pg.screenshot(path=str(OUT/'popup.png'))
        pg.close()
    if run('welcome'):
        sw.evaluate("chrome.storage.sync.clear()")
        pg = ctx.new_page(); pg.set_viewport_size({'width': 1280, 'height': 800})
        pg.on('pageerror', lambda e: errors.append('welcome: ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append('welcome console: ' + m.text))
        pg.goto(f'chrome-extension://{ext_id}/pages/welcome.html'); pg.wait_for_timeout(500)
        expect('Sem salário' in pg.text_content('#rate'), 'começa sem salário')
        pg.fill('#salary', '4500'); pg.select_option('#scale', '6x1'); pg.wait_for_timeout(500)
        prof = sw.evaluate("chrome.storage.sync.get('profile').then(d => d.profile)")
        expect(prof and prof['salary'] == 4500 and prof['scale'] == '6x1', 'perfil preenchido é salvo')
        ex = pg.text_content('#example'); print(ex)
        expect('R$ 199,90' in ex and 'h' in ex, 'exemplo de etiqueta com o salário digitado')
        expect(pg.get_attribute('#from-site', 'href', ) == 'https://igorgmnzmonte.github.io/WorthMyTime/', 'link para preencher no site')
        expect('Nada' in pg.text_content('#privacy'), 'resumo de privacidade')
        pg.screenshot(path=str(OUT/'welcome.png'), full_page=True)
        pg.close()
    if run('site'):
        SITE_HTML = """<!doctype html><meta charset=utf-8><body><p>site</p>
<script type="module">const s = JSON.parse(localStorage.getItem('worthmytime:v2') || 'null'); window.__seen = s && s.salary;</script></body>"""
        ctx.route('https://igorgmnzmonte.github.io/**', lambda r: r.fulfill(status=200, content_type='text/html', body=SITE_HTML))
        pg = ctx.new_page(); pg.goto('https://igorgmnzmonte.github.io/WorthMyTime/'); pg.wait_for_timeout(300)
        seen, stored = [], []
        for i in range(5):
            pg.evaluate("localStorage.setItem('worthmytime:v2', JSON.stringify({salary: 2000, scale: '5x2', hours: 8, subs: [1], updatedAt: 100}))")
            sw.evaluate("chrome.storage.sync.set({profile: %s})" % json.dumps({**PROFILE, 'salary': 4200 + i, 'updatedAt': 200 + i}))
            pg.reload(); pg.wait_for_timeout(300)
            seen.append(pg.evaluate('window.__seen'))
            stored.append(pg.evaluate("JSON.parse(localStorage.getItem('worthmytime:v2')).salary"))
        print('módulo embutido viu', seen, '(informativo: corrida com chrome.storage assíncrono)')
        expect(stored == [4200 + i for i in range(5)], f'localStorage do site sempre termina com o perfil da extensão ({stored})')
        expect(pg.evaluate("document.documentElement.dataset.wmtExtension") is not None, 'site sabe que a extensão está instalada')
        pg.close()
    ctx.close()
for e in errors: print('ERROR', e)
print('\n%d failures, %d js errors' % (len(fails), len(errors)))
sys.exit(1 if fails or errors else 0)
