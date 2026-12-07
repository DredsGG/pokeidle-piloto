// Issue #10 (1.54.5), parte do ESTADO: (a) o jogo muda automation.itensPresos DEPOIS do welcome (comprou e ficou presa /
// liberou) e a revenda acompanha; (b) antes de saber o que está preso (o estado remontado nunca chega), a stone não é
// anunciada, e o aviso "esperando o jogo" aparece.
// (c) quantidade presa fracionária; (d) troca de conta.
//   node item-preso-estado.mjs [pasta-da-extensao]
import { ok, fim, cenario } from './_preso.mjs';

const AUTO = { ballIds: [1], potionIds: [200], reviveIds: [205] };

// (a) começa com as 5 presas; só depois do primeiro ciclo da revenda (Moon Fragment anunciado) o jogo libera 3 delas
let criar300AntesDoDelta = null;
const a = await cenario({
  nome: 'a. delta do jogo muda itensPresos depois do welcome (5 presas → 2 presas)',
  itens: { 300: 5, 310: 4 }, presos: { 300: 5 }, oferta: [], modulo: 'padrao',
  deltas: [{
    quando: (r) => {
      if (!r.some((m) => m.t === 'market.criar' && m.itemId === 310)) return false;
      criar300AntesDoDelta = r.filter((m) => m.t === 'market.criar' && m.itemId === 300).length;
      return true;
    },
    estado: { automation: { ...AUTO, itensPresos: { 300: 2 } } },
  }],
  aguardar: (r) => r.some((m) => m.t === 'market.criar' && m.itemId === 300),
  maxMs: 260000,
});
console.log(JSON.stringify({ criar300AntesDoDelta, criar300: a.criar(300), criar310: a.criar(310) }));
ok(a.criar(310).length > 0, 'controle: a revenda automática rodou (Moon Fragment anunciado)');
ok(criar300AntesDoDelta === 0, 'com as 5 presas, nenhuma Fire Stone foi anunciada antes do delta');
ok(a.criar(300).length > 0 && a.criar(300).every((q) => q === 3), `depois do delta (2 presas), a revenda anuncia as 3 livres (anunciou ${JSON.stringify(a.criar(300))})`);

// (b) o estado remontado nunca chega (estado-delta.mjs fora do ar): o Piloto não sabe o que está preso
const b = await cenario({
  nome: 'b. sem saber o que está preso (estado remontado não chega)',
  itens: { 300: 5, 310: 4 }, presos: {}, oferta: [], modulo: 'padrao', semDelta: true,
  aguardar: (r) => r.some((m) => m.t === 'market.criar' && m.itemId === 310), extraMs: 20000, maxMs: 260000,
});
console.log(JSON.stringify({ criar300: b.criar(300), criar310: b.criar(310), avisos: b.avisos }));
ok(b.criar(310).length > 0, 'controle: o item de categoria não presa é anunciado normalmente');
ok(b.criar(300).length === 0, `sem saber o que está preso, nenhuma Fire Stone é anunciada (anunciou ${JSON.stringify(b.criar(300))})`);
ok(b.avisoVisivel(/Esperando o jogo|Waiting for the game|Esperando que el juego/), 'a aba Revenda diz que está esperando o jogo dizer o que está preso');

// (c) quantidade presa fracionária: o jogo faz Math.max(0, Math.floor(Number(x) || 0)); o Piloto faz a mesma conta
const c = await cenario({
  nome: 'c. quantidade presa fracionária (2.5 conta como 2)',
  itens: { 300: 5, 310: 4 }, presos: { 300: 2.5 }, oferta: [], modulo: 'padrao',
  aguardar: (r) => r.some((m) => m.t === 'market.criar' && m.itemId === 300), maxMs: 260000,
});
console.log(JSON.stringify({ criar300: c.criar(300) }));
ok(c.criar(300).length > 0 && c.criar(300).every((q) => q === 3), `5 stones com 2.5 presas (= 2): a revenda anuncia 3 (anunciou ${JSON.stringify(c.criar(300))})`);

// (d) troca de conta: o estado cheio novo vem sem `automation`; o que estava preso era da conta anterior
const d = await cenario({
  nome: 'd. troca de conta, estado novo sem automation',
  itens: { 300: 5, 310: 4 }, presos: { 300: 5 }, oferta: [], modulo: 'padrao',
  deltas: [{
    quando: (r) => r.some((m) => m.t === 'market.criar' && m.itemId === 310),
    estado: { cheio: true, id: 8, nick: 'outro', gold: 80_000_000, level: 30, activeId: 3, balls: { 1: 50 }, items: { 200: 10, 205: 2, 300: 5, 310: 4 }, pokemons: [{ id: 3, slot: 0, level: 20, xp: 9000, nome: 'Charmander', speciesId: 4, tipos: ['FIRE'], quality: 1.2, potencia: 1, ivs: { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }, stats: { hp: 60, atk: 30, def: 25, spAtk: 35, spDef: 30, speed: 35 }, maxHp: 720, hp: 720 }] },
  }],
  aguardar: (r) => r.some((m) => m.t === 'market.criar' && m.itemId === 310), extraMs: 20000, maxMs: 260000,
});
console.log(JSON.stringify({ criar300: d.criar(300), avisos: d.avisos.map((a) => a.texto.slice(0, 40) + (a.oculto ? ' (oculto)' : '')) }));
ok(d.avisoVisivel(/Esperando o jogo|Waiting for the game|Esperando que el juego/), 'com a conta nova sem automation, o Piloto volta a "esperando o jogo" (não herda as presas da conta anterior)');
ok(d.criar(300).length === 0, `e não anuncia stone da conta nova até saber o que está preso (anunciou ${JSON.stringify(d.criar(300))})`);

fim();
