# ⏱️ WorthMyTime para Chrome

[![Licença: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Versão](https://img.shields.io/badge/Vers%C3%A3o-2.0-06525c.svg)](#)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-06525c.svg)](#)
![Zero dependências](https://img.shields.io/badge/depend%C3%AAncias-zero-06525c)

> **Antes de comprar, veja quantas horas da sua vida aquilo custa.**

A extensão do [WorthMyTime](https://github.com/igorgmnzmonte/WorthMyTime) coloca uma etiqueta ao lado de cada preço enquanto você navega na Amazon, no Mercado Livre, na Shopee e no AliExpress: quanto tempo de trabalho você precisa para pagar aquilo. A conta, o perfil e o visual são os mesmos do site.

![Etiquetas de tempo de trabalho ao lado dos preços de três produtos](docs/etiquetas.png)

<p align="center"><img src="docs/popup.png" width="340" alt="Popup com a calculadora rápida: R$ 1.200 custam 8,6 dias de trabalho, 40% do salário do mês; abaixo, o perfil com salário, escala, horas por dia e unidade"></p>

---

## 🆕 Novidades da 2.0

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

> Use o salário líquido para um retrato mais fiel: INSS, imposto de renda e vale-transporte não são descontados.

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
scripts/
  core.js            a matemática: escala, valor da hora, formatos, leitura de "R$ 1.299,90"
  storage.js         o perfil no chrome.storage.sync, com a migração da versão 1.1
  sites.js           onde está o preço em cada loja
  content.js         insere e atualiza as etiquetas, observando as mudanças da página
  content.css        a etiqueta, isolada do CSS da loja
popup/               o perfil e a calculadora rápida
fonts/               Gabarito, Figtree e DM Mono, empacotadas com a extensão
icons/               o ícone, igual ao favicon do site
tests/               testes do núcleo de cálculo
docs/                imagens do README
```

## 🧩 Como adicionar uma loja

1. Em [`scripts/sites.js`](scripts/sites.js), escreva um leitor que recebe a página e devolve `[{ anchor, price, place }]`: o elemento do preço, o valor em reais e onde a etiqueta entra (`"after"` ou `"inside"`). Se a loja não tiver classes estáveis, use o leitor `generic`, que encontra textos com "R$" e descarta os riscados.
2. Registre o domínio na lista `SITES`, no fim do mesmo arquivo.
3. Acrescente o domínio em `content_scripts.matches` no [`manifest.json`](manifest.json).

## 🧪 Testes

O núcleo de cálculo tem testes com o executor nativo do Node (18 ou mais novo), sem instalar nada:

```bash
node --test tests/core.test.js
```

## 🔒 Privacidade

O perfil fica só no armazenamento do Chrome (sincronizado entre os seus navegadores, se a sincronização estiver ligada). A extensão não faz requisições, não usa analytics e só pede a permissão `storage`. As fontes vêm dentro do pacote.

## 🤝 Como contribuir

1. Faça um fork do projeto.
2. Crie uma branch: `git checkout -b feature/nova-loja`
3. Faça o commit: `git commit -m 'feat: adiciona suporte à NovaLoja'`
4. Envie: `git push origin feature/nova-loja`
5. Abra um Pull Request.

## 📄 Licença

MIT. Nomes e marcas das lojas citadas pertencem aos seus donos.
