// Issue #10 (1.54.5), parte do MANUAL: (c) um Alvo de compra de stone só compra pelo caminho do próprio Alvo (preço <= teto):
// com a oferta acima do teto, não cai no fluxo de revenda/compra automática; (e) o Anunciar à mão da aba Revenda só
// oferece e envia as livres.
//   node item-preso-alvo.mjs [pasta-da-extensao]
import { ok, fim, cenario, sleep } from './_preso.mjs';

const CFG = (teto) => ({ radarLigado: true, compraAutomatica: true, alvos: [{ id: 'a300', itemId: 300, teto, max: 0, ligado: true }] });

const acima = await cenario({
  nome: 'c1. Alvo de Fire Stone com teto 1000, oferta a 2000 (acima do teto)',
  itens: { 310: 4 }, presos: {}, oferta: [300], modulo: 'padrao', modo: 'manual', config: CFG(1000), extraMs: 90000, maxMs: 90000,
});
console.log(JSON.stringify({ comprouStone: acima.comprou(950), tipos: [...new Set(acima.rec.map((m) => m.t))] }));
ok(acima.rec.some((m) => m.t === 'market.itens'), 'controle: o radar do Manual está lendo o Mercado');
ok(!acima.comprou(950), 'o Alvo de stone com a oferta acima do teto NÃO compra (não cai no fluxo de revenda)');

const dentro = await cenario({
  nome: 'c2. Alvo de Fire Stone com teto 5000, oferta a 2000 (dentro do teto)',
  itens: { 310: 4 }, presos: {}, oferta: [300], modulo: 'padrao', modo: 'manual', config: CFG(5000), aguardar: (r) => r.some((m) => m.t === 'market.comprar' && m.id === 950), maxMs: 200000,
});
console.log(JSON.stringify({ comprouStone: dentro.comprou(950) }));
ok(dentro.comprou(950), 'controle: o Alvo continua comprando a stone quando o preço está dentro do teto (compra sua, para usar)');

// (e) Manual: 5 Fire Stone, 3 presas → o cartão mostra 2 e o Anunciar manda 2
const clicarRevenda = (page) => page.evaluate(() => {
  const raizes = [document, ...[...document.querySelectorAll('*')].filter((e) => e.shadowRoot).map((e) => e.shadowRoot)];
  for (const r of raizes) { const b = r.querySelector('button[data-aba="revenda"]'); if (b) { b.click(); return true; } }
  return false;
});
const lerCartao = (page) => page.evaluate(() => {
  const raizes = [document, ...[...document.querySelectorAll('*')].filter((e) => e.shadowRoot).map((e) => e.shadowRoot)];
  for (const r of raizes) {
    const c = r.querySelector('.cartao[data-item="300"]');
    if (c) return { tem: [...c.querySelectorAll('dd')].map((d) => d.textContent).join(' | '), qtdCampo: (c.querySelector('input.qtd-rv') || {}).value, preco: (c.querySelector('input:not(.qtd-rv)') || {}).value, botao: Boolean(c.querySelector('button.vender:not([disabled])')) };
  }
  return null;
});
const manual = await cenario({
  nome: 'e. Manual: anunciar à mão 5 Fire Stone com 3 presas',
  itens: { 300: 5 }, presos: { 300: 3 }, oferta: [], modulo: 'padrao', modo: 'manual', config: { radarLigado: true }, maxMs: 1000,
  extra: async (page, rec) => {
    await clicarRevenda(page);
    let cartao = null;
    for (let i = 0; i < 40 && !cartao; i++) { await sleep(1000); cartao = await lerCartao(page); }
    let clicou = false;
    if (cartao) {
      // com o jogo falso o preço sugerido vem do livro do item; espera o botão liberar
      for (let i = 0; i < 40 && !(cartao && cartao.botao && Number(cartao.preco) > 0); i++) { await sleep(1000); cartao = await lerCartao(page); }
      clicou = await page.evaluate(() => {
        const raizes = [document, ...[...document.querySelectorAll('*')].filter((e) => e.shadowRoot).map((e) => e.shadowRoot)];
        for (const r of raizes) { const b = r.querySelector('.cartao[data-item="300"] button.vender'); if (b && !b.disabled) { b.click(); return true; } }
        return false;
      });
      if (clicou) {
        // a primeira vez pode pedir confirmação (preço longe do sugerido): clica de novo
        for (let i = 0; i < 6 && !rec.some((m) => m.t === 'market.criar'); i++) {
          await sleep(1500);
          await page.evaluate(() => { const raizes = [document, ...[...document.querySelectorAll('*')].filter((e) => e.shadowRoot).map((e) => e.shadowRoot)]; for (const r of raizes) { const b = r.querySelector('.cartao[data-item="300"] button.vender'); if (b && !b.disabled) b.click(); } });
        }
      }
    }
    return { cartao, clicou, leuLivro: rec.filter((m) => m.t === 'market.item' && m.itemId === 300).length };
  },
});
console.log(JSON.stringify({ extra: manual.extra, criar300: manual.criar(300) }));
ok(manual.extra && manual.extra.cartao, 'o cartão da Fire Stone aparece na aba Revenda do Manual');
ok(manual.extra && manual.extra.cartao && /^2\b/.test(manual.extra.cartao.tem) && manual.extra.cartao.qtdCampo === '2', `o cartão mostra 2 livres, não 5 (${manual.extra && manual.extra.cartao && manual.extra.cartao.tem})`);
ok(manual.criar(300).length > 0 && manual.criar(300).every((q) => q === 2), `o Anunciar à mão manda 2 (mandou ${JSON.stringify(manual.criar(300))})`);

fim();
