# ⏱️ WorthMyTime para Chrome

[![Licença: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Versão](https://img.shields.io/badge/Vers%C3%A3o-4.0-06525c.svg)](#)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-06525c.svg)](#)
![Zero dependências](https://img.shields.io/badge/depend%C3%AAncias-zero-06525c)

> **Antes de comprar, veja quantas horas da sua vida aquilo custa.**

A extensão do [WorthMyTime](https://github.com/igorgmnzmonte/WorthMyTime) coloca uma etiqueta ao lado de cada preço enquanto você navega na Amazon, no Mercado Livre, na Shopee e no AliExpress: quanto tempo de trabalho você precisa para pagar aquilo. A conta, o perfil e o visual são os mesmos do site.

![Etiquetas de tempo de trabalho ao lado dos preços de três produtos](docs/etiquetas.png)

<p align="center"><img src="docs/popup.png" width="340" alt="Popup com a calculadora rápida: R$ 1.200 custam 8,6 dias de trabalho, 40% do salário do mês; abaixo, o perfil com salário, escala, horas por dia e unidade"></p>

---

## 🆕 Novidades da 4.0

- **Juros escondidos na parcela.** Na página do produto, um painel mostra quanto cada parcela custa em horas de trabalho por mês e, quando o "sem juros" sai mais caro que o preço à vista, a taxa embutida e a diferença em reais. O popup tem a mesma conta em "À vista ou parcelado?".
- **Pausa proporcional.** O diálogo do carrinho só aparece quando o total passa de uma fatia do salário que você escolhe (10% por padrão). Abaixo disso, uma faixa discreta no topo. O total vem do subtotal do carrinho, não da soma das recomendações.
- **Ler o preço desta página.** Um botão no popup e um item no menu do botão direito colocam a etiqueta em qualquer loja, só na aba aberta, sem pedir acesso a todos os sites.
- **Boas-vindas.** A instalação abre uma página para preencher o perfil, com uma prévia da etiqueta ao vivo. Uma instalação nova não mostra nada até você informar o salário.
- **Horas resgatadas com sentido.** "Isso é quase 1 semana de trabalho que continuou sua", e as últimas desistências ficam listadas.
- **Moeda.** Real, dólar ou euro para o perfil e a calculadora. Em outra moeda, as lojas brasileiras ficam sem etiqueta, em vez de mostrar uma conta errada.
- **Vistos recentemente (opcional).** Os últimos 20 produtos abertos, só neste aparelho.
- **Aviso de loja quebrada.** Se uma loja muda a página e as etiquetas param de aparecer, o popup avisa e oferece abrir uma issue já preenchida.
- **Etiqueta blindada.** A etiqueta vive num Shadow DOM, imune ao CSS da loja, e é encontrada também dentro dos Shadow DOMs que as lojas usam.
- **O perfil volta para o site.** Quando o perfil da extensão é mais novo, ele é gravado no site, preservando as assinaturas e a lista de espera de lá.
- **Pronta para a Chrome Web Store:** nome e descrição em português e inglês, [política de privacidade](PRIVACY.md), [roteiro de publicação](docs/STORE.md) e `tools/pack.sh`.

## Novidades da 3.0

- **Lista de espera de 72 horas.** No popup, "Esperar 72 horas por isto" anota o produto da aba aberta. Quando os três dias passam, uma notificação avisa e o ícone mostra quantas compras estão prontas para decidir. Cada "Desisti" soma as horas de trabalho que a compra custaria nas **horas resgatadas**.
- **Pausa no carrinho.** Ao abrir o carrinho ou a finalização de compra numa das lojas, um aviso mostra quanto o carrinho custa em tempo de trabalho e oferece esperar 72 horas. Aparece uma vez por sessão, fecha com Esc e pode ser desligado no popup.
- **O mesmo perfil do site.** Abrir o [site do WorthMyTime](https://igorgmnzmonte.github.io/WorthMyTime/) com a extensão instalada copia o perfil de lá, se ele for mais novo que o da extensão.
- **Salário bruto ou líquido e trajeto.** O bruto CLT vira líquido pelas tabelas de INSS e IR de 2026 (com a isenção até R$ 5.000), e o trajeto de ida e volta entra no valor da hora, como no site.
- **Em outras lojas (opcional).** Com a sua permissão, a extensão lê o preço que qualquer loja publica para buscadores (schema.org em JSON-LD ou as meta tags de produto, sempre em reais) e coloca a etiqueta no preço da página, ou num canto da tela.
- **A matemática é a do site, literalmente.** `scripts/shared.js` é gerado a partir de `core/` do site, e um teste avisa quando a cópia fica desatualizada.

## Novidades da 2.0

- **As etiquetas usam o seu perfil.** Na 1.1, elas calculavam com um salário fixo de R$ 3.000, independentemente do que você preenchia no popup.
- **Mesma conta do site.** As escalas passaram a usar 30 ÷ 7 × dias trabalhados (21,4 dias na 5x2, em vez de 22).
- **Preço certo.** A Amazon deixou de calcular em cima do preço riscado, e o Mercado Livre ignora o valor das parcelas.
- **Mais leve.** Em vez de varrer a página a cada 1,5 segundo, a extensão só lê o que mudou.
- **Popup novo** com a identidade do site, unidade automática (minutos, horas, dias ou meses) e a chave "Nas lojas".
- **Suas configurações da 1.1 são mantidas** e convertidas sozinhas.

---

## ✨ O que ela faz

- **Etiqueta em cada preço:** `⏱ 9,3 dias` ao lado de um produto de R$ 1.299,90. Passe o mouse para ver a frase completa e o valor da sua hora.
- **Só o preço que você paga:** preços riscados ("de R$ …"), valores de parcela ("10x R$ …") e preço por unidade ficam de fora.
- **Atualiza na hora:** mudou o salário ou a unidade no popup? As etiquetas das abas abertas mudam junto, sem recarregar.
- **Acompanha a página:** produtos que aparecem ao rolar ou ao filtrar também ganham etiqueta.
- **Calculadora rápida no popup:** digite um preço e veja o tempo e quanto ele pesa no seu salário do mês.
- **Liga e desliga:** a chave "Nas lojas" esconde todas as etiquetas sem perder o perfil.

## 🛒 Lojas suportadas

| Loja | Onde aparece |
| :--- | :--- |
| **Amazon Brasil** | Busca, vitrines e página do produto |
| **Mercado Livre** | Home, busca, listagens e página do produto |
| **Shopee Brasil** | Grade de produtos e busca |
| **AliExpress** | Preços em reais, em qualquer página |

## 📐 A matemática

É a mesma do site. Considerando um mês de 30 dias:

| Escala | Dias trabalhados no mês |
| --- | --- |
| 5x2 | 30 ÷ 7 × 5 ≈ 21,4 |
| 6x1 | 30 ÷ 7 × 6 ≈ 25,7 |
| 12x36 | 15 plantões |

O valor da hora é `salário ÷ (dias × horas por dia)`, e o custo em tempo é `preço ÷ valor da hora`. Com R$ 3.000 na escala 5x2 e 8 horas por dia, a hora vale R$ 17,50.

No modo **Auto**, a etiqueta escolhe a unidade mais legível: minutos abaixo de 1 hora, horas abaixo de uma jornada, dias abaixo de um mês de trabalho e meses daí para cima. Você também pode fixar horas, dias ou meses.

> Informe o salário líquido ou o bruto CLT: o bruto vira líquido pelas tabelas de INSS e IR de 2026 (e pelo desconto de 6% do vale-transporte, se você escolher "Bruto CLT + VT"). O trajeto diário entra nas horas do dia.

## 🚀 Como instalar (modo desenvolvedor)

1. Clone o repositório:
   ```bash
   git clone https://github.com/igorgmnzmonte/WorthMyTimeExtension.git
   ```
2. Abra `chrome://extensions/` no Chrome (ou em outro navegador Chromium, como Edge e Brave).
3. Ative o **Modo do desenvolvedor**, no canto superior direito.
4. Clique em **Carregar sem compactação** e escolha a pasta do projeto.
5. Clique no ícone do WorthMyTime, preencha o perfil e abra uma das lojas.

Quem usava a versão 1.1 não precisa preencher de novo: o perfil antigo é convertido na primeira abertura. Salários por hora ou por dia viram mensais pela escala escolhida.

## 🗂️ Estrutura

```text
manifest.json        permissões e lojas (Manifest V3)
_locales/            nome, descrição e menu em pt_BR (padrão) e en
scripts/
  shared.js          a matemática do site (gerado por tools/sync-core.mjs; não edite)
  core.js            perfil, formatos, parcelas, juros embutidos, saúde da leitura, sincronização com o site
  storage.js         o perfil no chrome.storage.sync; espera e histórico no chrome.storage.local
  sites.js           onde está o preço, o total do carrinho e o produto em cada loja; leitor de JSON-LD
  content.js         insere e atualiza as etiquetas (Shadow DOM), observando só o que mudou
  pause.js           a pausa no carrinho: diálogo ou faixa
  product.js         o painel de parcelas e o botão de espera na página do produto
  site-sync.js       roda só no site do WorthMyTime e sincroniza o perfil nos dois sentidos
  background.js      service worker: alarmes, notificações, menu de contexto, leitura sob demanda, lojas extras
popup/               calculadora, à vista × parcelado, espera, perfil (profile-form.js) e opções
pages/welcome.*      página de boas-vindas
fonts/  icons/       fontes e ícones empacotados
tests/               testes do núcleo (node --test) e da leitura de páginas (browser.html)
tools/
  sync-core.mjs      copia core/ do site para scripts/shared.js
  test-browser.sh    roda tests/browser.html num Chrome headless
  e2e/               testes ponta a ponta com Playwright (só para desenvolvimento)
  pack.sh            gera o .zip para a Chrome Web Store
docs/                imagens do README, capturas da loja e roteiro de publicação
```

## 🧩 Como adicionar uma loja

1. Em [`scripts/sites.js`](scripts/sites.js), escreva um leitor que recebe um escopo (a página inteira ou só o trecho que mudou) e devolve `[{ anchor, price, place }]`: o elemento do preço, o valor em reais e onde a etiqueta entra (`"after"` ou `"inside"`). Se a loja não tiver classes estáveis, use o leitor `generic`, que encontra textos com "R$" e descarta os riscados.
2. Registre o domínio na lista `SITES`, no fim do mesmo arquivo.
3. Acrescente o domínio em `content_scripts.matches` no [`manifest.json`](manifest.json).
4. Se quiser o total do carrinho ou o painel de parcelas, ensine `cartTotal` e `productInfo` no mesmo arquivo, e acrescente uma página de exemplo em [`tests/fixtures/fixtures.js`](tests/fixtures/fixtures.js) com o teste correspondente em `tests/browser.js`.

## 🧪 Testes

Três níveis, do mais rápido ao mais completo:

```bash
# 1. núcleo de cálculo e leitores, com o executor nativo do Node (22+), sem instalar nada
node --test

# 2. leitura de preços, carrinho, produto e Shadow DOM em páginas de exemplo, num Chrome headless
CHROME=/caminho/para/chrome tools/test-browser.sh

# 3. ponta a ponta com Playwright (pip install playwright): scripts de conteúdo com chrome.* simulado,
#    e a extensão de verdade carregada num Chromium (instalação, popup, boas-vindas, injeção, site)
python tools/e2e/e2e.py .
python tools/e2e/ext.py . "$(mktemp -d)"
```

Com o repositório do site na pasta ao lado (`../WorthMyTime`), um dos testes confere se `scripts/shared.js` está igual à matemática do site. Depois de mudar o site, atualize a cópia:

```bash
node tools/sync-core.mjs ../WorthMyTime
```

Para gerar o pacote da loja: `tools/pack.sh` (sai em `dist/`).

## 🔒 Privacidade

O perfil fica só no armazenamento do Chrome (sincronizado entre os seus navegadores, se a sincronização estiver ligada), e a lista de espera e o histórico opcional só neste navegador. A extensão não faz requisições, não usa analytics e as fontes vêm dentro do pacote. Detalhes em [PRIVACY.md](PRIVACY.md). As permissões, e por que cada uma existe:

| Permissão | Para quê |
| --- | --- |
| `storage` | Guardar o perfil, a lista de espera e as opções |
| `alarms` e `notifications` | Avisar quando uma compra completa 72 horas, e explicar quando o menu de contexto não acha um preço |
| `activeTab` e `scripting` | Ler o preço da aba aberta quando você pede, e registrar as etiquetas em outras lojas quando você liga essa opção |
| `contextMenus` | O item "Ver o custo desta página em tempo de trabalho" no botão direito |
| `https://*/*` (opcional) | Pedida só ao ligar "Em outras lojas"; desligar no Chrome desfaz tudo |

## 🤝 Como contribuir

1. Faça um fork do projeto.
2. Crie uma branch: `git checkout -b feature/nova-loja`
3. Faça o commit: `git commit -m 'feat: adiciona suporte à NovaLoja'`
4. Envie: `git push origin feature/nova-loja`
5. Abra um Pull Request.

## 📄 Licença

MIT. Nomes e marcas das lojas citadas pertencem aos seus donos.
