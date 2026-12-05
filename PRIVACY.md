# Política de privacidade do WorthMyTime para Chrome

Última atualização: 4 de dezembro de 2026 (versão 4.0).

**Resumo:** tudo o que a extensão sabe sobre você fica no seu navegador. Ela não tem servidor, não faz requisições de rede, não usa analytics nem rastreadores, e não vende nem compartilha dados com ninguém.

## O que é guardado, e onde

| Dado | Onde fica | Para quê |
| --- | --- | --- |
| Perfil: salário, se é bruto ou líquido, moeda, escala, horas por dia, trajeto, unidade e opções | `chrome.storage.sync` | Calcular o valor da sua hora. Se a sincronização do Chrome estiver ligada, o Google leva o perfil para os seus outros navegadores, como faz com qualquer extensão. |
| Lista de espera de 72 horas e horas resgatadas (nome, preço e endereço do produto) | `chrome.storage.local`, só neste navegador | Lembrar a compra e avisar quando os três dias passam. |
| Vistos recentemente (desligado por padrão): nome, preço e endereço dos últimos 20 produtos abertos | `chrome.storage.local`, só neste navegador | Mostrar a lista no popup. Só é gravado com a opção ligada. |
| Saúde da leitura: por loja, quantos preços foram lidos nas últimas visitas | `chrome.storage.local`, só neste navegador | Avisar no popup quando uma loja muda a página e as etiquetas param de aparecer. Não guarda endereços nem produtos. |
| Marca de "aviso do carrinho já mostrado" | `sessionStorage` da loja, apagada ao fechar a aba | Não repetir o aviso no mesmo carrinho. |
| Perfil copiado para o site do WorthMyTime | `localStorage` de `igorgmnzmonte.github.io` | Manter o mesmo perfil no site e na extensão. Só roda nessa página, e o site também não tem servidor. |

## O que a extensão lê nas páginas

- Nas lojas suportadas (Amazon, Mercado Livre, Shopee e AliExpress), os preços, o total do carrinho, o nome do produto e as parcelas, para mostrar o tempo de trabalho. Nada disso sai do navegador.
- Em outras lojas, só depois de você ligar "Em outras lojas" e aceitar a permissão, ou quando você toca em "Ler o preço desta página" ou usa o menu do botão direito: aí ela lê apenas a aba aberta naquele momento.
- Ela não lê formulários, senhas, dados de pagamento nem o conteúdo de outras abas.

## Permissões

| Permissão | Por quê |
| --- | --- |
| `storage` | Guardar o perfil, a lista de espera e as opções. |
| `alarms` e `notifications` | Avisar quando uma compra completa 72 horas na espera, e explicar quando o item do menu de contexto não encontra um preço. |
| `activeTab` e `scripting` | Ler o preço da aba aberta quando você pede (botão no popup ou menu do botão direito), e registrar as etiquetas em outras lojas quando você liga essa opção. |
| `contextMenus` | O item "Ver o custo desta página em tempo de trabalho" no menu do botão direito. |
| `https://*/*` (opcional) | Pedida só quando você liga "Em outras lojas". Desligar a opção ou remover a permissão no Chrome desfaz tudo. |

## Como apagar tudo

- No popup, "Apagar a lista" limpa os vistos recentemente, e desligar a opção para de gravar.
- Remover a extensão em `chrome://extensions` apaga o perfil, a lista de espera, o histórico e a saúde da leitura.
- A cópia do perfil no site do WorthMyTime some ao limpar os dados do site no navegador.

## Contato

Dúvidas ou problemas: abra uma issue em https://github.com/igorgmnzmonte/WorthMyTimeExtension/issues.
