// Issue #10 (1.54.5): o jogo prende à conta a stone comprada no Mercado (shared/item-preso.mjs;
// estado.automation.itensPresos = { itemId: quantidade presa }). O Piloto não pode anunciar as presas nem
// comprar stone para revender. Parte 1: contas puras da Revenda. Parte 2: a extensão de verdade, no Automático,
// no jogo falso (3 cenários: módulo do jogo, módulo ausente → reserva ['stone'], módulo com outra lista).
//   node item-preso.mjs [pasta-da-extensao]
import { createRequire } from 'node:module';
import path from 'node:path';
import { EXT, ok, fim, cenario } from './_preso.mjs';
const require = createRequire(import.meta.url);

// ---- parte 1: contas puras -------------------------------------------------------------------
{
  const Rv = require(path.join(EXT, 'src/lib/revenda.js'));
  const cat = new Map([[300, { id: 300, nome: 'Fire Stone', categoria: 'stone' }]]);
  ok(typeof Rv.descontarPresos === 'function', 'Rv.descontarPresos existe');
  if (typeof Rv.descontarPresos === 'function') {
    ok(Rv.descontarPresos({ 300: 5 }, { 300: 3 })[300] === 2, 'Manual: 5 Fire Stone, 3 presas → 2 livres');
    ok(Rv.descontarPresos({ 300: 5 }, { 300: 5 })[300] === 0, 'Manual: 5 presas → 0 livres');
    ok(Rv.descontarPresos({ 300: 2 }, { 300: 9 })[300] === 0, 'presas além do que tem não dão negativo');
    ok(Rv.descontarPresos({ 300: 5 }, undefined)[300] === 5, 'sem itensPresos nada muda');
  }
  ok(Rv.inventarioRevendavel({ 300: 5 }, cat, { presos: { 300: 3 } })[300] === 2, 'Automático: 5 Fire Stone, 3 presas → 2');
  ok(Rv.inventarioRevendavel({ 300: 5 }, cat, { presos: { 300: 3 }, pedrasDoTime: { 300: 1 } })[300] === 2, 'Automático: presas e pedra do time não se somam (a pedra do time pode ser uma das presas): 5 − max(3, 1) = 2');
  ok(Rv.inventarioRevendavel({ 300: 10 }, cat, { presos: { 300: 4 }, manuais: { itens: { 'Fire Stone': 4 } } })[300] === 6, 'Automático: 10 stones, 4 compradas à mão (e presas) → 6 livres de drop, sem descontar duas vezes');
  ok(Rv.inventarioRevendavel({ 300: 10 }, cat, { presos: { 300: 4 }, manuais: { itens: { 'Fire Stone': 6 } } })[300] === 4, 'Automático: 6 à mão (anteriores à atualização, não presas) + 4 presas → vale o maior (6): 4 livres');
  ok(Rv.inventarioRevendavel({ 300: 5 }, cat, { presos: { 300: 5 } })[300] === 0, 'Automático: 5 presas → 0');
}


const c1 = await cenario({ nome: '1. módulo do jogo (stone presa), 5 Fire Stone com 3 presas', itens: { 300: 5, 310: 4 }, presos: { 300: 3 }, modulo: 'padrao', extraMs: 15000, aguardar: (r) => r.some((m) => m.t === 'market.comprar' && m.id === 970) && r.some((m) => m.t === 'market.criar' && m.itemId === 300) });
console.log(JSON.stringify({ criar300: c1.criar(300), comprouStone: c1.comprou(950), comprouFragment: c1.comprou(970), avisos: c1.avisos }));
ok(c1.comprou(970), 'controle: o Moon Fragment (categoria que o jogo não prende) continua sendo comprado para revender');
ok(!c1.comprou(950), 'a compra automática NÃO compra stone para revender');
ok(c1.criar(300).length > 0 && c1.criar(300).every((q) => q === 2), `a revenda anuncia exatamente as livres da Fire Stone: 2 de 5 (anunciou ${JSON.stringify(c1.criar(300))})`);
ok(c1.avisoVisivel(/presas à conta|bound to your account|atadas a la cuenta/), 'a aba Revenda mostra o aviso das stones presas');

const c2 = await cenario({ nome: '2. módulo ausente (reserva [stone]), 5 Fire Stone, 5 presas', itens: { 300: 5, 310: 4 }, presos: { 300: 5 }, modulo: 'ausente', extraMs: 25000, aguardar: (r) => r.some((m) => m.t === 'market.comprar' && m.id === 970) });
console.log(JSON.stringify({ criar300: c2.criar(300), comprouStone: c2.comprou(950), comprouFragment: c2.comprou(970) }));
ok(c2.comprou(970), 'controle: o Moon Fragment continua sendo comprado');
ok(!c2.comprou(950), 'sem o módulo, a reserva [stone] vale: nenhuma compra de stone');
ok(c2.criar(300).length === 0, `com as 5 presas, a revenda não anuncia nenhuma Fire Stone (anunciou ${JSON.stringify(c2.criar(300))})`);

const c3 = await cenario({ nome: '3. o módulo do jogo manda a lista (stone + fragment)', itens: { 310: 4 }, presos: {}, modulo: 'stone+fragment', extraMs: 60000 });
console.log(JSON.stringify({ comprouStone: c3.comprou(950), comprouFragment: c3.comprou(970) }));
ok(!c3.comprou(970) && !c3.comprou(950), 'a lista vem do módulo do jogo: com fragment presa, nem fragment nem stone são comprados');

fim();
