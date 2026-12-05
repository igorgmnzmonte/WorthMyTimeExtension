"""Teste ponta a ponta dos scripts de conteúdo com chrome.* simulado. Uso: e2e.py REPO [grupo ...]"""
import sys, pathlib, json, os, tempfile
from playwright.sync_api import sync_playwright
REPO = pathlib.Path(sys.argv[1]); GROUPS = set(sys.argv[2:])
# capturas de tela vão para WMT_SHOTS ou uma pasta temporária, nunca para o repositório
SHOTS = pathlib.Path(os.environ.get('WMT_SHOTS') or tempfile.mkdtemp(prefix='wmt-e2e-'))

STUB = r"""
(() => {
  const init = %s;
  const areas = { sync: init.sync || {}, local: init.local || {} };
  const listeners = []; window.__messages = [];
  const area = (name) => ({
    get: async (keys) => { const d = areas[name]; if (keys == null) return { ...d }; const o = {}; [].concat(keys).forEach(k => { if (k in d) o[k] = JSON.parse(JSON.stringify(d[k])); }); return o; },
    set: async (o) => { const ch = {}; for (const k in o) { ch[k] = { oldValue: areas[name][k], newValue: o[k] }; areas[name][k] = JSON.parse(JSON.stringify(o[k])); } listeners.forEach(fn => fn(ch, name)); },
    remove: async (ks) => { [].concat(ks).forEach(k => delete areas[name][k]); }
  });
  window.chrome = { storage: { sync: area('sync'), local: area('local'), onChanged: { addListener: fn => listeners.push(fn) } },
    runtime: { getManifest: () => ({ version: '9.9.9' }), sendMessage: async (m) => { window.__messages.push(m); return null; }, getURL: (p) => 'chrome-extension://x/' + p } };
  window.__areas = areas;
  window.__setProfile = (p) => chrome.storage.sync.set({ profile: p });
})();
"""
CONTENT = ['scripts/shared.js', 'scripts/core.js', 'scripts/storage.js', 'scripts/sites.js', 'scripts/content.js']
PROFILE = {'salary': 3000, 'scale': '5x2', 'hours': 8, 'unit': 'auto', 'enabled': True, 'pause': True, 'updatedAt': 1}

def html(body, scripts=CONTENT, head=''):
    js = ''.join(f'<script>{(REPO/s).read_text()}</script>' for s in scripts)
    return f'<!doctype html><meta charset=utf-8>{head}<body style="padding:20px;font-family:Arial">{body}{js}</body>'

fails, errors = [], []
def expect(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

def open_page(b, url, body, sync=None, local=None, scripts=CONTENT, head='', viewport=(900, 500)):
    pg = b.new_page(viewport={'width': viewport[0], 'height': viewport[1]})
    pg.on('pageerror', lambda e: errors.append(f'{url}: {e}'))
    pg.add_init_script(STUB % json.dumps({'sync': sync if sync is not None else {'profile': PROFILE}, 'local': local or {}}))
    page = html(body, scripts, head)
    pg.route('**/*', lambda r: r.fulfill(status=200, content_type='text/html', body=page))
    pg.goto(url); pg.wait_for_timeout(400)
    return pg

BADGES = "[...document.querySelectorAll('wmt-time'), ...[...document.querySelectorAll('shop-card')].flatMap(c => [...c.shadowRoot.querySelectorAll('wmt-time')])].map(e => ({price: e.dataset.price, tier: e.dataset.tier, text: e.shadowRoot.textContent.trim(), title: e.title}))"
def badges(pg): return pg.evaluate(BADGES)

AMAZON = '''<div class="s-result-item" id="r1"><span class="a-price"><span class="a-offscreen">R$ 99,90</span><span aria-hidden="true">R$ 99,90</span></span></div>
<div class="s-result-item"><span class="a-price"><span class="a-offscreen">R$ 300,00</span><span aria-hidden="true">R$ 300,00</span></span></div>
<div class="s-result-item"><span class="a-price"><span class="a-offscreen">R$ 1.299,90</span><span aria-hidden="true">R$ 1.299,90</span></span></div>
<span class="a-price a-text-price" data-a-strike="true"><span class="a-offscreen">R$ 1.599,00</span></span>'''
SHOPEE = '''<div class="card"><div>Fone de ouvido Bluetooth sem fio</div><div class="price"><span>R$</span><span>89,90</span></div>
<div style="text-decoration:line-through"><span>R$</span><span>150,00</span></div></div>'''

def run(name): return not GROUPS or name in GROUPS

with sync_playwright() as p:
    b = p.chromium.launch()
    if run('badges'):
        pg = open_page(b, 'https://www.amazon.com.br/s?k=fone', AMAZON)
        bs = badges(pg); print(bs)
        expect(len(bs) == 3, 'Amazon: 3 etiquetas, riscado de fora')
        expect([x['tier'] for x in bs] == ['low', 'mid', 'high'], 'faixas low/mid/high pelo peso no salário')
        expect('43% do mês' in bs[2]['text'], 'faixa alta mostra a % do mês no texto')
        expect('de trabalho' in bs[0]['text'] and 'R$' not in bs[0]['text'], 'texto acessível curto, sem a frase inteira')
        expect('R$ 99,90' in bs[0]['title'], 'frase completa no title')
        # link do produto: nome acessível não inclui "WorthMyTime"
        expect(pg.evaluate("[...document.querySelectorAll('wmt-time')].every(e => !e.hasAttribute('aria-label'))"), 'sem aria-label longo')
        # loja muda o preço dentro do mesmo elemento
        pg.evaluate("document.querySelector('#r1 .a-offscreen').textContent = 'R$ 200,00'")
        pg.wait_for_timeout(800)
        expect(badges(pg)[0]['price'] == '200', f"preço trocado na mesma âncora atualiza a etiqueta ({badges(pg)[0]['price']})")
        # rolagem infinita
        pg.evaluate("""document.body.insertAdjacentHTML('beforeend', '<div class="s-result-item"><span class="a-price"><span class="a-offscreen">R$ 10,00</span></span></div>')""")
        pg.wait_for_timeout(800)
        expect(len(badges(pg)) == 4, 'produto novo ganha etiqueta')
        # injeção dupla (menu de contexto numa loja conhecida)
        pg.add_script_tag(content=(REPO/'scripts/content.js').read_text()); pg.wait_for_timeout(600)
        expect(len(badges(pg)) == 4, 'injetar de novo não duplica')
        pg.evaluate("__setProfile({...%s, currency: 'USD'})" % json.dumps(PROFILE)); pg.wait_for_timeout(300)
        expect(len(badges(pg)) == 0, 'moeda USD: loja brasileira fica sem etiqueta')
        pg.evaluate("__setProfile(%s)" % json.dumps(PROFILE)); pg.wait_for_timeout(300)
        expect(len(badges(pg)) == 4, 'volta para BRL: etiquetas voltam')
        pg.evaluate("__setProfile({...%s, enabled: false})" % json.dumps(PROFILE)); pg.wait_for_timeout(300)
        expect(len(badges(pg)) == 0, 'desligada: nenhuma etiqueta')
        pg.screenshot(path=str(SHOTS/'amazon.png'))
        pg.close()
        pg = open_page(b, 'https://www.amazon.com.br/s?k=fone', AMAZON, sync={'profile': {**PROFILE, 'salary': 0}})
        expect(len(badges(pg)) == 0, 'sem salário: nenhuma etiqueta'); pg.close()
        pg = open_page(b, 'https://www.amazon.com.br/s?k=fone', AMAZON, sync={})
        expect(len(badges(pg)) == 0, 'instalação nova sem perfil: nada de salário de exemplo'); pg.close()
        pg = open_page(b, 'https://shopee.com.br/search?keyword=fone', SHOPEE + '<shop-card><template shadowrootmode="open"><div class="p"><span>R$</span><span>59,90</span></div></template></shop-card>')
        bs = badges(pg); print(bs)
        expect(sorted(x['price'] for x in bs) == ['59.9', '89.9'], 'Shopee: preço normal e dentro de shadow root')
        # mudança dentro do shadow root da loja
        pg.evaluate("""document.querySelector('shop-card').shadowRoot.append(Object.assign(document.createElement('div'), {innerHTML: '<span>R$</span><span>19,90</span>'}))""")
        pg.wait_for_timeout(800)
        expect(len(badges(pg)) == 3, 'mudança dentro de shadow root é lida')
        expect(pg.evaluate("globalThis.__wmtContent?.count?.()") == 3, 'contagem de etiquetas inclui as que estão em shadow roots')
        pg.screenshot(path=str(SHOTS/'shopee.png')); pg.close()
    if run('other'):
        LD = '<script type="application/ld+json">{"@type":"Product","name":"Relógio","offers":{"@type":"Offer","price":"899.00","priceCurrency":"BRL"}}</script>'
        OTHER = LD + '<h1>Relógio</h1><div id="price">R$ 899,00</div>' + ''.join(f'<section><div><div><div><div class="area" id="a{i}"><span>texto {i}</span></div></div></div></div></section>' for i in range(5))
        pg = open_page(b, 'https://loja.exemplo.com.br/produto/1', OTHER)
        expect(len(badges(pg)) == 1, 'outra loja: etiqueta no preço do JSON-LD')
        # vários trechos mudando ao mesmo tempo (carrossel, cronômetro): uma leitura da página por rodada, não uma por trecho
        pg.close()
        pg = open_page(b, 'https://loja.exemplo.com.br/produto/2', LD + '<h1>Relógio</h1><p>Preço na sacola</p>')
        fl = pg.evaluate("(() => { const f = document.querySelector('.wmt-float'); return f && { pos: getComputedStyle(f).position, n: f.querySelectorAll('wmt-time').length }; })()")
        expect(fl and fl['pos'] == 'fixed' and fl['n'] == 1, f'preço sem elemento na página: etiqueta no canto da tela, sem CSS externo ({fl})')
        expect(not (REPO/'scripts/content.css').exists(), 'sem content.css: nada de CSS injetado na página da loja')
        pg.close()
        pg = open_page(b, 'https://loja.exemplo.com.br/produto/1', OTHER)
        pg.wait_for_timeout(1000)  # deixa terminar a leitura inicial
        pg.evaluate("window.__parses = 0; const jp = JSON.parse; JSON.parse = function (...a) { if (String(a[0]).includes('@type')) window.__parses++; return jp.apply(this, a); }")
        pg.wait_for_timeout(900)
        expect(pg.evaluate('window.__parses') == 0, 'outra loja: página parada não é relida (sem laço com a própria etiqueta)')
        pg.evaluate("document.querySelectorAll('.area').forEach((el, i) => { const d = document.createElement('p'); d.textContent = 'novo ' + i; el.firstElementChild.append(d); })")
        pg.wait_for_timeout(900)
        n = pg.evaluate('window.__parses')
        expect(n <= 1, f'outra loja: mudanças em 5 trechos leem a página uma vez ({n} leituras do JSON-LD)')
        pg.evaluate("__setProfile({...%s, currency: 'USD'})" % json.dumps(PROFILE)); pg.wait_for_timeout(900)
        bs = badges(pg); print(bs)
        expect(len(bs) == 0, 'outra loja: trocar para USD com preço em reais tira a etiqueta')
        pg.close()
    if run('pause'):
        PAUSE = CONTENT + ['scripts/pause.js']
        AMZ_CART = """<div id="sc-active-cart"><span class="a-price"><span class="a-offscreen">R$ 1.299,00</span></span></div>
<div id="sc-buy-box">Subtotal (1 item): <span id="sc-subtotal-amount-buybox">R$ 1.299,00</span></div>
<div class="recs">Compre também <span class="a-price"><span class="a-offscreen">R$ 4.000,00</span></span></div>"""
        PANEL = "(() => { const p = document.querySelector('wmt-panel[data-kind=pause]'); return p ? { mode: p.dataset.mode, text: p.shadowRoot.textContent.replace(/\\s+/g, ' ') } : null; })()"
        pg = open_page(b, 'https://www.amazon.com.br/gp/cart/view.html', AMZ_CART, scripts=PAUSE); pg.wait_for_timeout(1700)
        pn = pg.evaluate(PANEL); print(pn)
        expect(pn and pn['mode'] == 'modal', 'carrinho acima do limite: diálogo')
        expect(pn and 'R$ 1.299,00' in pn['text'] and '4.000' not in pn['text'], 'total certo, não a recomendação')
        pg.screenshot(path=str(SHOTS/'pause-modal.png'))
        pg.close()
        pg = open_page(b, 'https://www.amazon.com.br/gp/cart/view.html', AMZ_CART, scripts=PAUSE, sync={'profile': {**PROFILE, 'currency': 'USD'}}); pg.wait_for_timeout(1700)
        expect(pg.evaluate(PANEL) is None, 'moeda USD: carrinho em reais não mostra a pausa')
        pg.close()
        pg = open_page(b, 'https://www.amazon.com.br/gp/cart/view.html', AMZ_CART, scripts=PAUSE); pg.wait_for_timeout(1700)
        pg.evaluate("document.querySelector('wmt-panel[data-kind=pause]').shadowRoot.querySelector('.wait').click()"); pg.wait_for_timeout(300)
        w = pg.evaluate("__areas.local.wait"); print(w)
        expect(w and w['items'][0]['price'] == 1299, 'esperar 72 h grava o total')
        pg.close()
        LABEL = '<div class="item">Recomendado: R$ 4.000,00</div><div class="summary"><span>Total (2 itens):</span> <span>R$ 250,00</span></div>'
        pg = open_page(b, 'https://shopee.com.br/cart', LABEL, scripts=PAUSE); pg.wait_for_timeout(1700)
        pn = pg.evaluate(PANEL); print(pn)
        expect(pn and pn['mode'] == 'strip' and 'R$ 250,00' in pn['text'], 'abaixo do limite: faixa com o total')
        pg.screenshot(path=str(SHOTS/'pause-strip.png'))
        expect(pg.evaluate("!!document.querySelector('wmt-panel[data-kind=pause]').shadowRoot.querySelector('[role=status]')?.textContent.replace(/\\s+/g, ' ').includes('R$ 250,00')"), 'faixa anunciada a leitores de tela (role=status)')
        pg.evaluate("document.querySelector('wmt-panel[data-kind=pause]').shadowRoot.querySelector('.close').click()"); pg.wait_for_timeout(100)
        expect(pg.evaluate(PANEL) is None, 'faixa pode ser fechada')
        pg.close()
        pg = open_page(b, 'https://shopee.com.br/cart', LABEL, scripts=PAUSE); pg.wait_for_timeout(1700)
        expect(pg.evaluate(PANEL) is not None, 'faixa aberta antes de desligar')
        pg.evaluate("__setProfile({...%s, pause: false})" % json.dumps(PROFILE)); pg.wait_for_timeout(300)
        expect(pg.evaluate(PANEL) is None, 'desligar a pausa com a faixa aberta fecha a faixa')
        pg.close()
        pg = open_page(b, 'https://shopee.com.br/cart', '<div class="item"><span>R$</span><span>99,00</span></div>', scripts=PAUSE); pg.wait_for_timeout(1700)
        pn = pg.evaluate(PANEL); print(pn)
        expect(pn and pn['mode'] == 'strip' and 'R$' not in pn['text'], 'sem total: faixa sem número')
        pg.close()
        pg = open_page(b, 'https://www.amazon.com.br/gp/cart/view.html', AMZ_CART, scripts=PAUSE, sync={'profile': {**PROFILE, 'pause': False}}); pg.wait_for_timeout(1700)
        expect(pg.evaluate(PANEL) is None, 'pausa desligada: nada'); pg.close()
        # loja que troca de página sem recarregar
        pg = open_page(b, 'https://www.amazon.com.br/s?k=fone', AMZ_CART, scripts=PAUSE); pg.wait_for_timeout(300)
        expect(pg.evaluate(PANEL) is None, 'busca: sem aviso')
        pg.evaluate("history.pushState({}, '', '/gp/cart/view.html')"); pg.wait_for_timeout(1700)
        expect(pg.evaluate(PANEL) is not None, 'navegação sem recarregar até o carrinho abre o aviso')
        expect('setInterval' not in (REPO/'scripts/pause.js').read_text(), 'pause.js não usa setInterval')
        pg.close()
    if run('product'):
        PROD = CONTENT + ['scripts/product.js']
        AMZ_P = """<span id="productTitle">  Echo Dot 5ª geração  </span>
<div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">R$ 1.000,00</span><span aria-hidden="true" style="font-size:28px">R$ 1.000,00</span></span></div>
<div id="installmentCalculator_feature_div">Em até 10x de R$ 110,00 sem juros</div><button id="buy">Comprar agora</button>"""
        PP = "(() => { const p = document.querySelector('wmt-panel[data-kind=product]'); return p ? p.shadowRoot.textContent.replace(/\\s+/g, ' ') : null; })()"
        pg = open_page(b, 'https://www.amazon.com.br/Echo-Dot/dp/B09B8V1LZ3', AMZ_P, scripts=PROD); pg.wait_for_timeout(1800)
        t = pg.evaluate(PP); print(t)
        expect(t is not None and pg.evaluate("document.querySelectorAll('wmt-panel[data-kind=product]').length") == 1, 'painel aparece uma vez')
        expect(t and '6,3 horas' in t and '1,8% ao mês' in t and 'R$ 100,00' in t, 'parcela: horas por mês e juros embutidos')
        expect(pg.evaluate("document.querySelector('wmt-panel[data-kind=product]').previousElementSibling?.localName") == 'wmt-time', 'painel logo depois da etiqueta do preço')
        pg.screenshot(path=str(SHOTS/'product.png'))
        pg.evaluate("document.querySelector('wmt-panel[data-kind=product]').shadowRoot.querySelector('button').click()"); pg.wait_for_timeout(300)
        w = pg.evaluate('__areas.local.wait'); print(w)
        expect(w and w['items'][0]['name'] == 'Echo Dot 5ª geração' and w['items'][0]['price'] == 1000, 'espera grava nome e preço do produto')
        expect(pg.evaluate("document.querySelector('wmt-panel[data-kind=product]').shadowRoot.querySelector('button').disabled"), 'botão confirma e trava')
        expect(not pg.evaluate('__areas.local.history'), 'histórico desligado: nada gravado')
        # a loja redesenha e tira o painel
        pg.evaluate("document.querySelector('wmt-panel[data-kind=product]').remove()"); pg.wait_for_timeout(1500)
        expect(pg.evaluate("document.querySelectorAll('wmt-panel[data-kind=product]').length") == 1, 'painel volta se a loja o remover')
        pg.close()
        pg = open_page(b, 'https://www.amazon.com.br/Echo-Dot/dp/B09B8V1LZ3', AMZ_P, scripts=PROD, sync={'profile': {**PROFILE, 'history': True}}); pg.wait_for_timeout(1800)
        h = pg.evaluate('__areas.local.history'); print(h)
        expect(h and h[0]['name'] == 'Echo Dot 5ª geração' and h[0]['price'] == 1000, 'histórico ligado: produto anotado')
        pg.close()
        ML_P = """<h1 class="ui-pdp-title">Fone XYZ</h1><div class="ui-pdp-price__second-line"><span class="andes-money-amount"><span class="andes-money-amount__fraction">2.499</span><span class="andes-money-amount__cents">90</span></span></div>
<div class="ui-pdp-price__subtitles">em 12x R$ 208,33 sem juros</div>"""
        pg = open_page(b, 'https://www.mercadolivre.com.br/fone/p/MLB123456', ML_P, scripts=PROD); pg.wait_for_timeout(1800)
        t = pg.evaluate(PP); print(t)
        expect(t and '12x' in t and 'juros' not in t.replace('sem juros', ''), 'sem juros de verdade: não acusa juros')
        pg.close()
        pg = open_page(b, 'https://www.amazon.com.br/s?k=fone', AMZ_P, scripts=PROD); pg.wait_for_timeout(1800)
        expect(pg.evaluate(PP) is None, 'busca: sem painel'); pg.close()
    if run('site'):
        SYNC = ['scripts/shared.js', 'scripts/core.js', 'scripts/storage.js', 'scripts/site-sync.js']
        SITE = 'https://igorgmnzmonte.github.io/WorthMyTime/'
        def site_page(site_state, profile, raw=None):
            pg = b.new_page(); pg.on('pageerror', lambda e: errors.append(f'site: {e}'))
            pre = raw if raw is not None else json.dumps(site_state)
            pg.add_init_script("localStorage.setItem('worthmytime:v2', %s);" % json.dumps(pre))
            pg.add_init_script(STUB % json.dumps({'sync': {'profile': profile}}))
            body = html('<p>site</p>', SYNC)
            pg.route('**/*', lambda r: r.fulfill(status=200, content_type='text/html', body=body))
            pg.goto(SITE); pg.wait_for_timeout(400)
            return pg
        ls = "JSON.parse(localStorage.getItem('worthmytime:v2'))"
        site = {'salary': 2000, 'salaryType': 'net', 'commute': 0, 'scale': '5x2', 'hours': 8, 'unit': 'dias', 'subs': [{'name': 'Netflix'}], 'updatedAt': 100}
        pg = site_page(site, {**PROFILE, 'salary': 4200, 'scale': '6x1', 'updatedAt': 200})
        st = pg.evaluate(ls); print(st)
        expect(st['salary'] == 4200 and st['scale'] == '6x1' and st['updatedAt'] == 200, 'extensão mais nova: perfil vai para o site')
        expect(st['subs'] == [{'name': 'Netflix'}] and st['unit'] == 'dias', 'assinaturas e unidade do site ficam')
        pg.close()
        pg = site_page({**site, 'salary': 5100, 'updatedAt': 300}, {**PROFILE, 'salary': 4200, 'updatedAt': 200})
        expect(pg.evaluate('__areas.sync.profile.salary') == 5100, 'site mais novo: perfil vem para a extensão')
        expect(pg.evaluate(ls)['salary'] == 5100, 'e o site não é sobrescrito')
        pg.close()
        pg = site_page(None, {**PROFILE, 'updatedAt': 200}, raw='{quebrado')
        expect(pg.evaluate("localStorage.getItem('worthmytime:v2')") == '{quebrado', 'estado inválido do site: não mexe')
        pg.close()
        pg = site_page(site, {**PROFILE, 'currency': 'USD', 'updatedAt': 200})
        expect(pg.evaluate(ls)['salary'] == 2000, 'perfil em US$: não vai para o site em reais')
        pg.close()
        man = json.loads((REPO/'manifest.json').read_text())
        entry = [c for c in man['content_scripts'] if any('github.io' in m for m in c['matches'])][0]
        expect(entry.get('run_at') == 'document_start', 'sincronização roda antes do app do site')
    if run('health'):
        HL = {'health': {'www.amazon.com.br': {'best': 30, 'zeros': 2, 'at': 1}}}
        pg = open_page(b, 'https://www.amazon.com.br/s?k=fone', '<div class="novo-card"><span class="preco-novo">R$ 99,90</span></div>', local=HL)
        pg.wait_for_timeout(8800)
        h = pg.evaluate("__areas.local.health"); print(h)
        expect(h['www.amazon.com.br']['zeros'] == 3, 'busca com preços que a extensão não lê conta uma falha')
        pg.close()
        pg = open_page(b, 'https://www.amazon.com.br/s?k=xyzzy', '<p>Nenhum resultado para xyzzy.</p>', local=HL)
        pg.wait_for_timeout(8800)
        h = pg.evaluate("__areas.local.health"); print(h)
        expect(h['www.amazon.com.br']['zeros'] == 2, 'busca sem nenhum resultado não conta como loja quebrada')
        pg.close()
        # etiquetas da página anterior (SPA) não escondem uma quebra
        pg = open_page(b, 'https://www.amazon.com.br/s?k=fone', AMAZON, local=HL)
        pg.wait_for_timeout(300)
        pg.evaluate("document.querySelectorAll('.s-result-item').forEach(e => e.remove()); document.body.insertAdjacentHTML('beforeend', '<span class=preco-novo>R$ 5,00</span>'); history.pushState({}, '', '/s?k=outra')")
        pg.wait_for_timeout(8800)
        h = pg.evaluate("__areas.local.health"); print(h)
        expect(h['www.amazon.com.br']['zeros'] == 3, 'etiquetas que saíram da página não contam na saúde')
        pg.close()
        pg = open_page(b, 'https://www.amazon.com.br/dp/B0C1234567', '<p>nada</p>')
        pg.wait_for_timeout(8800)
        expect(not pg.evaluate("__areas.local.health"), 'página que não é busca não conta'); pg.close()
    b.close()
for e in errors: print('ERROR', e)
print('\n%d failures, %d js errors' % (len(fails), len(errors)))
sys.exit(1 if fails or errors else 0)
