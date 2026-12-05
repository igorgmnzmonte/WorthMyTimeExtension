# Publicação na Chrome Web Store

Roteiro para preencher o painel de desenvolvedor. O pacote sai de `tools/pack.sh` (gera `dist/worthmytime-<versão>.zip`).

## Ficha

- **Nome:** WorthMyTime (vem de `_locales/*/messages.json`, chave `extName`)
- **Resumo (até 132 caracteres):** vem de `extDescription`. Em português: "Veja quanto tempo de trabalho custa cada preço, espere 72 horas antes de comprar e use o mesmo perfil do site WorthMyTime."
- **Categoria:** Compras (Shopping)
- **Idioma principal:** Português (Brasil); a ficha também tem inglês
- **Site:** https://igorgmnzmonte.github.io/WorthMyTime/
- **Política de privacidade:** link para o [PRIVACY.md](../PRIVACY.md) no GitHub

### Descrição longa

> Antes de comprar, veja quantas horas da sua vida aquilo custa.
>
> O WorthMyTime coloca uma etiqueta ao lado de cada preço na Amazon, no Mercado Livre, na Shopee e no AliExpress: quanto tempo de trabalho você precisa para pagar aquilo, calculado com o seu salário, a sua escala e o seu trajeto.
>
> • Etiqueta em cada preço, em minutos, horas, dias ou meses. Produtos caros mostram também a fatia do salário do mês.
> • Na página do produto: quanto cada parcela custa em horas por mês e quanto de juros está escondido no "sem juros".
> • Pausa no carrinho: antes de fechar uma compra grande, um aviso mostra o custo em tempo e sugere esperar 72 horas. O limite é seu.
> • Lista de espera de 72 horas com notificação, e as horas que você resgatou ao desistir.
> • Salário bruto CLT ou líquido, em reais, dólares ou euros.
> • O mesmo perfil do site WorthMyTime, sincronizado sem servidor.
> • Em qualquer outra loja, com a sua permissão, ou com um clique no botão direito.
>
> Sem conta, sem servidor, sem anúncios, sem analytics. Tudo fica no seu navegador. Código aberto (MIT).

## Propósito único

> Mostrar o preço de produtos em lojas on-line como tempo de trabalho do usuário, para ajudar a decidir compras.

## Justificativa das permissões

| Permissão | Justificativa para o painel |
| --- | --- |
| `storage` | Guarda o perfil do usuário (salário, escala, horas) e a lista de espera de 72 horas. Sem isso, não há como calcular o tempo de trabalho. |
| `alarms` | Agenda o aviso de 72 horas de cada compra na lista de espera. |
| `notifications` | Avisa que uma compra completou 72 horas e está pronta para decidir, e explica quando o item do menu de contexto não encontra um preço na página. |
| `activeTab` | Lê o preço da aba aberta só quando o usuário clica em "Ler o preço desta página" ou no item do menu de contexto. |
| `scripting` | Injeta o leitor de preços na aba aberta a pedido do usuário (com `activeTab`) e registra as etiquetas em outras lojas quando ele liga essa opção. |
| `contextMenus` | Item "Ver o custo desta página em tempo de trabalho" no menu do botão direito. |
| Hosts das lojas (content scripts) | Amazon, Mercado Livre, Shopee e AliExpress: colocar a etiqueta ao lado dos preços. `igorgmnzmonte.github.io/WorthMyTime`: sincronizar o perfil com o site do projeto. |
| `https://*/*` (opcional) | Pedida em tempo de execução só quando o usuário liga "Em outras lojas", para ler o preço que lojas publicam para buscadores (JSON-LD). |

**Código remoto:** não. Todo o JavaScript está no pacote.

## Uso de dados (formulário de privacidade)

- **Informações financeiras e de pagamento:** sim. O salário mensal informado pelo usuário, usado só para calcular o valor da hora e guardado no `chrome.storage`.
- **Histórico de navegação:** só se o usuário ligar "Vistos recentemente" (nome, preço e endereço dos últimos 20 produtos, no próprio navegador).
- **Nenhum dado é vendido, transferido a terceiros, usado para crédito ou para fins alheios ao propósito único.**
- Marque as três declarações de conformidade.

## Imagens

Capturas de 1280 × 800 em [`docs/store/`](store/):

1. `1-busca.png`: etiquetas numa página de resultados
2. `2-produto.png`: página do produto com parcelas e juros escondidos
3. `3-carrinho.png`: a pausa no carrinho

Ícone de 128 × 128: `icons/icon128.png`.

## Antes de enviar

```bash
node --test
CHROME=/caminho/para/chrome-headless-shell tools/test-browser.sh
tools/pack.sh
```
