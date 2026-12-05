/* Trechos de HTML no formato das lojas, usados por tests/browser.js.
   Copiam a estrutura (classes, ids, como o preço é quebrado), não o conteúdo real das páginas. */
window.FIXTURES = {
  amazonListing: `
    <div class="s-result-item">
      <span class="a-price"><span class="a-offscreen">R$ 1.299,90</span><span aria-hidden="true">R$ 1.299,90</span></span>
      <span class="a-price a-text-price" data-a-strike="true"><span class="a-offscreen">R$ 1.599,00</span></span>
    </div>`,
  mlListing: `
    <div class="poly-price__current"><span class="andes-money-amount"><span class="andes-money-amount__fraction">2.499</span><span class="andes-money-amount__cents">90</span></span></div>
    <s class="andes-money-amount andes-money-amount--previous"><span class="andes-money-amount__fraction">3.000</span></s>
    <span class="poly-price__installments">em 10x <span class="andes-money-amount"><span class="andes-money-amount__fraction">249</span></span></span>`,
  amazonCart: `
    <div id="sc-active-cart"><div class="sc-list-item"><span class="a-price"><span class="a-offscreen">R$ 1.299,00</span></span></div></div>
    <div id="sc-buy-box"><span id="sc-subtotal-label-buybox">Subtotal (1 item):</span>
      <span id="sc-subtotal-amount-buybox"><span class="a-size-medium">R$ 1.299,00</span></span></div>
    <div class="recs"><h2>Compre também</h2><span class="a-price"><span class="a-offscreen">R$ 4.000,00</span></span></div>`,
  labelCart: `
    <div class="item">Recomendado: R$ 4.000,00</div>
    <div class="sub"><span>Subtotal</span> <span>R$ 240,00</span></div>
    <div class="summary"><span>Total (2 itens):</span> <span>R$ 250,00</span></div>`,
  noTotalCart: `<div class="item"><span>R$</span><span>99,00</span></div>`,
  amazonProduct: `
    <span id="productTitle">  Echo Dot 5ª geração  </span>
    <div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">R$ 1.000,00</span></span></div>
    <span class="a-price a-text-price" data-a-strike="true"><span class="a-offscreen">R$ 1.500,00</span></span>
    <div id="installmentCalculator_feature_div">Em até 10x de R$ 110,00 sem juros</div>`,
  mlProduct: `
    <h1 class="ui-pdp-title">Fone XYZ</h1>
    <div class="ui-pdp-price__second-line"><span class="andes-money-amount"><span class="andes-money-amount__fraction">2.499</span><span class="andes-money-amount__cents">90</span></span></div>
    <div class="ui-pdp-price__subtitles">em 12x R$ 208,33 sem juros</div>`,
  ldProduct: `
    <script type="application/ld+json">{"@type":"Product","name":"Fone Shopee","offers":{"@type":"Offer","price":"89.90","priceCurrency":"BRL"}}</script>
    <div class="title">Fone Shopee - frete grátis</div>
    <div class="p"><span>R$</span><span>89,90</span></div>
    <div class="inst">3x de R$ 29,97</div>`,
  shadowPrice: `
    <shop-card><template shadowrootmode="open"><div class="price"><span>R$</span><span>59,90</span></div></template></shop-card>`
};
