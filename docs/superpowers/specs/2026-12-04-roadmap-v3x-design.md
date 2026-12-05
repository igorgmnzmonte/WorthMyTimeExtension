# WorthMyTime para Chrome: roadmap 3.1 → 4.0 (design)

Origem: análise da v3.0 feita em 2026-12-04 a pedido do autor ("pode seguir com o plano até o final").
Restrições inegociáveis: Vanilla JS, sem build, sem dependências em tempo de execução, sem requisições
externas, sem analytics; testes com `node --test`.

## Correções (3.1)
- **A. Total do carrinho:** nunca "o maior preço da página". Leitor por loja (seletor conhecido) e, como reserva,
  o valor ao lado de um rótulo "Total"/"Subtotal". Sem total confiável, o aviso aparece sem número.
- **B. Navegação SPA:** `navigation` API (`navigatesuccess`) no lugar do `setInterval` do pause.js; `popstate` como reserva.
- **C/1.2. Aviso proporcional:** campo "Avisar a partir de __% do salário" (padrão 10). Abaixo do limite ou sem total:
  faixa discreta e dispensável no topo. Acima: o diálogo atual.
- **1.1. Faixas de peso:** etiqueta neutra (< 5% do salário líquido), âmbar (5–25%), vermelha (≥ 25%); na faixa alta,
  o texto ganha "· N% do mês" (a cor nunca é a única pista).
- **4.4. Acessibilidade:** a etiqueta não alonga o nome acessível do link: texto curto ("13,6 dias de trabalho");
  a frase completa fica no `title`.
- **2.6. Ler esta página:** botão no popup e item no menu de contexto que injetam o leitor estruturado na aba atual
  via `activeTab` + `scripting`, sem pedir `https://*/*`. O modo permanente continua opcional.

## Publicação (3.2)
- **4.1.** PRIVACY.md, docs/STORE.md (texto da loja, justificativa de cada permissão, práticas de dados, propósito único),
  `tools/pack.sh` (zip sem tests/tools/docs), `minimum_chrome_version: "102"`.
- **4.2.** Página de boas-vindas na instalação, com o perfil e "Já preenchi no site".
- **2.5.** Verificador local: em páginas de busca de loja conhecida, 3 leituras seguidas sem preço depois de já ter
  visto ≥ 10 marcam a loja como "talvez quebrada"; o popup mostra o aviso e um link de issue pré-preenchido
  (só loja e versão). Fixtures HTML em tests/fixtures e tests/browser.html que roda no próprio Chrome.
- **3.1.** À vista × parcelado no popup (taxa implícita, total, horas a mais).

## Funil (3.5)
- **1.3.** Na página do produto, botão "Esperar 72 h" junto da etiqueta do preço principal (nome, preço e URL
  capturados). Não intercepta "Comprar agora".
- **1.4.** Na página do produto, a parcela anunciada vira nota: "10x = 6,3 h por mês por 10 meses", mais
  "juros embutidos de 1,8% a.m." quando a parcela × n passa do preço à vista.
- **2.1.** Leitura incremental: só as subárvores que mudaram; leitura completa no início e ao mudar o perfil.
- **2.2.** Etiqueta como `<wmt-time>` com shadow root e uma folha de estilo compartilhada (`adoptedStyleSheets`).
- **3.2.** Horas resgatadas com equivalência ("quase 1 semana de trabalho") e as últimas desistências.

## Expansão (4.0)
- **4.3.** `_locales` (pt_BR padrão, en) para nome, descrição e menu. Moeda do perfil (BRL, USD, EUR) sem conversão:
  o salário fica na moeda da loja; lojas brasileiras só com BRL; outras lojas pelo JSON-LD na moeda do perfil.
  Bruto CLT só em BRL.
- **2.3.** O leitor genérico entra em shadow roots (abertos e, em content scripts, fechados via `chrome.dom`).
- **3.3.** "Vistos recentemente": desligado por padrão, só `storage.local`, até 20 itens, botão de apagar.
- **4.5.** Sincronização de volta: quando o perfil da extensão é mais novo, grava os campos do perfil no
  localStorage do site, preservando o resto (assinaturas, unidade).
