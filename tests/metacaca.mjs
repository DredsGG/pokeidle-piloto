// Prova de fogo: a extensão de verdade num Chromium, numa imitação do pokeidle.io com WebSocket simulado.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { resolverExt, perfilTemp, canal } from './_ext.mjs';
const AQUI = path.dirname(new URL(import.meta.url).pathname);
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const EXT = resolverExt();
const FAKE = path.resolve(AQUI, 'fake');
const SAIDA = path.resolve(AQUI, 'telas-metacaca');
fs.mkdirSync(SAIDA, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ctx = await chromium.launchPersistentContext(perfilTemp(), {
  channel: canal(), headless: true, viewport: { width: 1280, height: 860 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
const erros = [];
const recebidos = [];

await ctx.route('https://pokeidle.io/**', async (route) => {
  const u = new URL(route.request().url());
  let arq = u.pathname === '/app' ? 'app.html' : u.pathname.slice(1);
  const p = path.join(FAKE, arq);
  if (fs.existsSync(p)) {
    const tipo = p.endsWith('.svg') ? 'image/svg+xml' : p.endsWith('.webp') ? 'image/webp' : p.endsWith('.gif') ? 'image/gif' : p.endsWith('.png') ? 'image/png' : p.endsWith('.mjs') || p.endsWith('.js') ? 'text/javascript' : p.endsWith('.json') ? 'application/json' : p.endsWith('.css') ? 'text/css' : 'text/html';
    return route.fulfill({ status: 200, contentType: tipo, body: fs.readFileSync(p) });
  }
  return route.fulfill({ status: 404, body: 'nao tem' });
});

const welcome = {
  t: 'welcome',
  tabelaTipos: { FIRE: { WATER: 0.5, FIRE: 0.5, GRASS: 2 }, WATER: { FIRE: 2, WATER: 0.5 }, NORMAL: {} },
  ampliacaoHunt: 1.5, multHpSelvagem: 5, multDanoSelvagem: 1.8, tiposBoost: [],
  catalogoBolas: [{ id: 1, nome: 'Poke Ball', priceGold: 10, compravel: true }],
  itensNossos: [],
  hunts: [
    { slug: 'rattata_1', nome: 'Rattata', nivel: 5, regiao: 'kanto', especies: [{ pokeId: 19, pontos: 10 }] },
    { slug: 'squirtle_1', nome: 'Squirtle', nivel: 10, regiao: 'kanto', especies: [{ pokeId: 7, pontos: 8 }] },
  ],
  mercado: { catalogo: [{ id: 300, nome: 'Fire Stone', categoria: 'stone' }, { id: 301, nome: 'Leaf Stone', categoria: 'stone' }], taxaDiaria: 100000 },
  estado: {
    id: 7, nick: 'andre', gold: 80_000_000, level: 30, xp: 400000, activeId: 3, huntSlug: 'rattata_1', servidorAgora: Date.now(),
    automation: { ballIds: [1], potionIds: [200], reviveIds: [205] }, balls: { 1: 50 }, items: { 200: 10, 205: 2, 300: 1 },
    casa: { lista: [] }, passe: {}, chocadeira: { total: 1, ovos: [] },
    pokemons: [
      { id: 3, slot: 0, level: 30, xp: 9000, nome: 'Charmander', speciesId: 4, tipos: ['FIRE'], quality: 1.2, potencia: 1, poder: 3000, ivs: { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }, stats: { hp: 160, atk: 90, def: 75, spAtk: 95, spDef: 80, speed: 85 }, maxHp: 1720, hp: 1720 },
    ],
  },
};

const meusFake = [];
const ofertaFake = { on: false };
await ctx.routeWebSocket('wss://pokeidle.io/ws', (ws) => {
  globalThis.__ws = ws;
  ws.onMessage((m) => {
    const o = JSON.parse(m);
    o._em = Date.now();
    recebidos.push(o);
    globalThis.__aoMsg?.(o);
    if (o.t === 'market.itens') ws.send(JSON.stringify({ t: 'market', aba: 'itens', resumo: { 300: { minGold: ofertaFake.on ? 2000 : 4000, anuncios: 3, unidades: 9 }, 301: { minGold: ofertaFake.on ? 2000 : 5000, anuncios: 2, unidades: 4 } }, medias: { 300: { gold: { media: 6000, unidades: 900 } }, 301: { gold: { media: 6000, unidades: 900 } } } }));
    if (o.t === 'ping') ws.send(JSON.stringify({ t: 'pong' }));
    if (o.t === 'market.listar') ws.send(JSON.stringify({ t: 'market', aba: 'vitrine', ordem: o.ordem, pagina: o.pagina ?? 0, seq: o.seq, linhas: [], total: 0 }));
    if (o.t === 'market.historico') ws.send(JSON.stringify({ t: 'market', aba: 'historico', seq: o.seq, linhas: [] }));
    if (o.t === 'market.meus') ws.send(JSON.stringify({ t: 'market', aba: 'meus', linhas: meusFake }));
    if (o.t === 'market.historicoCompras') ws.send(JSON.stringify({ t: 'market', aba: 'historicoCompras', seq: o.seq, linhas: [] }));
    if (o.t === 'market.item' && Number(o.itemId) === 300) ws.send(JSON.stringify({ t: 'market', aba: 'item', itemId: 300, moeda: 'gold', linhas: [...(ofertaFake.on ? [{ id: 950, preco: 2000, qtd: 30, vendedorId: 60, estado: 'aberto', compravelEm: ofertaFake.libera }] : []), { id: 901, preco: 5000, qtd: 3, vendedorId: 55, estado: 'aberto' }, { id: 902, preco: 5200, qtd: 2, vendedorId: 56, estado: 'aberto' }, ...meusFake] }));
    if (o.t === 'market.item' && Number(o.itemId) === 301) ws.send(JSON.stringify({ t: 'market', aba: 'item', itemId: 301, moeda: 'gold', linhas: [...(ofertaFake.on ? [{ id: 960, preco: 2000, qtd: 30, vendedorId: 61, estado: 'aberto', compravelEm: ofertaFake.libera }] : []), { id: 911, preco: 5000, qtd: 3, vendedorId: 57, estado: 'aberto' }, { id: 912, preco: 5300, qtd: 2, vendedorId: 58, estado: 'aberto' }] }));
    if (o.t === 'market.comprar') {
      const id = o.id;
      ws.send(JSON.stringify({ t: 'batalha', ev: [{ k: 'mktSorteio', id, fase: 'entrou', total: id === 950 ? 3 : 9, quem: ['andre', 'zeca'] }] }));
      setTimeout(() => ws.send(JSON.stringify({ t: 'batalha', ev: id === 950
        ? [{ k: 'mktSorteio', id, fase: 'fim', ok: true, descricao: '30× Fire Stone', total: 3, levaram: [{ nick: 'andre', sobra: 0 }] }, { k: 'marketComprado', descricao: '30× Fire Stone', valor: 60000, moeda: 'gold' }]
        : [{ k: 'mktSorteio', id, fase: 'fim', perdeu: true, total: 9, levaram: [{ nick: 'zeca', sobra: 0 }] }] })), 3500);
    }
    if (o.t === 'market.criar') meusFake.push({ id: 777, tipo: 'item', itemId: o.itemId, nome: 'Fire Stone', qtd: o.qtd, preco: o.preco, moeda: 'gold', estado: 'aberto', vendedorId: 7, compravelEm: Date.now() + 120000, editavelEm: Date.now() + 1800000 });
  });
  setTimeout(() => ws.send(JSON.stringify(welcome)), 300);
  setInterval(() => ws.send(JSON.stringify({ t: 'estado', estado: { servidorAgora: Date.now() } })), 1000);
});

await ctx.addInitScript(() => { try { localStorage.setItem('piloto:dev:manual', '1'); localStorage.setItem('piloto:dev:semGuia', '1'); } catch {} });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' || /radar|piloto/i.test(m.text())) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
page.on('pageerror', (e) => erros.push(String(e)));
await page.goto('https://pokeidle.io/app');
await sleep(4000);


const r = {};
const srv = (o) => globalThis.__ws.send(JSON.stringify(o));
const pk = (speciesId, nome, level, poder, tipos) => ({ id: speciesId * 100 + level, speciesId, nome, level, poder, nota: 4.2, tipos, potencia: 2, quality: 1.3, tmElemental: null, shiny: false });
const TIMES = {
  befoin: [pk(5, 'Charmeleon', 3000, 30000, ['FIRE']), pk(7, 'Squirtle', 2800, 22000, ['WATER']), pk(19, 'Rattata', 2500, 15000, ['NORMAL']), pk(4, 'Charmander', 2000, 12000, ['FIRE']), pk(3005, 'Mega Charmeleon', 3200, 36000, ['FIRE', 'DRAGON'])],
  Sekhmarra: [pk(5, 'Charmeleon', 2900, 29000, ['FIRE']), pk(7, 'Squirtle', 2700, 21000, ['WATER']), pk(3005, 'Mega Charmeleon', 3000, 34000, ['FIRE', 'DRAGON'])],
  Zaxa: [pk(7, 'Squirtle', 2600, 20000, ['WATER']), pk(19, 'Rattata', 2000, 9000, ['NORMAL']), pk(5, 'Charmeleon', 2500, 25000, ['FIRE'])],
  badboy: [pk(4, 'Charmander', 900, 2500, ['FIRE']), pk(19, 'Rattata', 950, 1800, ['NORMAL'])],
};
globalThis.__aoMsg = (o) => {
  if (o.t === 'pvp.info') srv({ t: 'pvp', rank: { posicao: 1452, pontos: 1334 }, ladder: ['befoin', 'Sekhmarra', 'Zaxa'].map((nick, i) => ({ pos: i + 1, posicao: i + 1, pontos: 5900 - i * 50, tierId: 'challenger', nick })), historico: [{ id: 1, oponente: 'badboy', oponentePontos: 1315, criadoEm: new Date().toISOString() }], time: [3] });
  if (o.t === 'ranking.perfil') { const t = TIMES[o.nick]; if (t) setTimeout(() => srv({ t: 'perfil', perfil: { nick: o.nick, level: 3000, pvpTime: t, vitrine: [] } }), 200); }
};
await sleep(1500);
// Auto, para o Piloto ler (cofre ligado)
await page.locator('button.plt-barra').click(); await sleep(800);
await page.locator('.plt-janela .plt-modo-bt[data-modo="automatico"]').click(); await sleep(800);
await page.locator('.plt-janela [data-acao="fechar"]').click().catch(() => {}); await sleep(500);
// o ritmo real é 1 perfil a cada 2 min: no teste, força as leituras
const M = () => page.evaluate(() => window.__pokeidleHunt.meta._interno);
await page.evaluate(() => { const m = window.__pokeidleHunt.meta._interno; m.st.ultimoPlacar = 0; m.tique(); });
await sleep(1500);
for (let i = 0; i < 7; i++) { await page.evaluate(() => { const m = window.__pokeidleHunt.meta._interno; m.st.ultimoPerfil = 0; m.tique(); }); await sleep(2500); }
r.enviados = recebidos.filter((m) => /pvp.info|ranking.perfil/.test(m.t)).map((m) => m.t + (m.nick ? ':' + m.nick : ''));
r.topo = await page.evaluate(() => { const a = window.__pokeidleHunt.meta.agregar('topo'); return { n: a.n, comp: a.comp.map((x) => `${x.nome}:${Math.round(x.uso * 100)}%`) }; });
r.faixa = await page.evaluate(() => { const a = window.__pokeidleHunt.meta.agregar('faixa'); return { n: a.n, comp: a.comp.map((x) => `${x.nome}:${Math.round(x.uso * 100)}%`) }; });
// liga o Caçar o meta (topo)
await page.evaluate(() => window.__pokeidleHunt.rotina.definir('rodizio.ligado', true));
const n0 = recebidos.length;
r.ligar = await page.evaluate(async () => { const r = await window.__pokeidleHunt.metaCaca.definir('ligado', true); return r; });
r.rodizioAoLigar = await page.evaluate(() => window.__pokeidleHunt.rotina._interno.cfg().rodizio.ligado);
r.alvos = await page.evaluate(() => window.__pokeidleHunt.metaCaca._interno.cfg().alvos.map((a) => `${a.meta}:${a.membros.map((m) => m.id).join('>')}:${a.capturadoId || '-'}`));
for (let i = 0; i < 4; i++) { await page.evaluate(() => window.__pokeidleHunt.metaCaca._interno.tique()); await sleep(2500); }
r.st1 = await page.evaluate(() => window.__pokeidleHunt.metaCaca._interno.st.motivo);
r.cmds1 = recebidos.slice(n0).filter((m) => /hunt|team|colecao|centro/.test(m.t)).map((m) => `${m.t}:${m.slug || m.pokemonId || ''}`);
// o servidor diz que estamos na hunt da escolha e manda uma captura de Rattata
const esc = await page.evaluate(() => window.__pokeidleHunt.metaCaca._interno.st.escolha);
r.escolha = esc && `${esc.slug}:${esc.especie.nome}`;
const n1 = recebidos.length;
srv({ t: 'estado', estado: { huntSlug: esc ? esc.slug : 'rattata_1', pokemons: [{ id: 3, slot: 0, level: 30, nome: 'Charmander', speciesId: 4, tipos: ['FIRE'], poder: 3000, stats: { hp: 160, atk: 90, def: 75, spAtk: 95, spDef: 80, speed: 85 }, ivs: { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }, quality: 1.2, potencia: 1, maxHp: 1720, hp: 1720 }, { id: 99, slot: null, level: 5, nome: esc && esc.especie.nome === 'Squirtle' ? 'Squirtle' : 'Rattata', speciesId: esc && esc.especie.nome === 'Squirtle' ? 7 : 19, tipos: ['NORMAL'], poder: 120, stats: { hp: 20, atk: 10, def: 10, spAtk: 8, spDef: 10, speed: 15 }, ivs: { hp: 8, atk: 8, def: 8, spAtk: 8, spDef: 8, speed: 8 }, quality: 1, potencia: 1 }] } });
await sleep(1500);
for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__pokeidleHunt.metaCaca._interno.tique()); await sleep(2500); }
r.cmds2 = recebidos.slice(n1).filter((m) => /hunt|team|colecao|centro/.test(m.t)).map((m) => `${m.t}:${m.slug || m.pokemonId || ''}`);
r.alvos2 = await page.evaluate(() => window.__pokeidleHunt.metaCaca._interno.cfg().alvos.map((a) => `${a.meta}:${a.capturadoId || (a.espera ? 'espera' : '-')}`));
r.st2 = await page.evaluate(() => window.__pokeidleHunt.metaCaca._interno.st.motivo);
r.guarda = await page.evaluate(() => window.__pokeidleHunt.metaCaca.protegidos());
r.trocaHunt = await page.evaluate(() => window.__pokeidleHunt.auto._interno.cfg().hunt.ligado);
// 1.33 (o André: "pular por falta de hunt segura é impossível"): quem caça é testado um por um, e
// sem hunt segura o alvo espera (não é pulado nem conta como completo)
{
  const time2 = [{ id: 3, slot: 0, level: 30, nome: 'Charmander', speciesId: 4, tipos: ['FIRE'], poder: 3000, stats: { hp: 160, atk: 90, def: 75, spAtk: 95, spDef: 80, speed: 85 }, ivs: { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }, quality: 1.2, potencia: 1, maxHp: 1720, hp: 1720 },
    { id: 4, slot: 1, level: 12, nome: 'Squirtle', speciesId: 7, tipos: ['WATER'], poder: 1000, stats: { hp: 30, atk: 12, def: 15, spAtk: 13, spDef: 15, speed: 10 }, ivs: { hp: 10, atk: 10, def: 10, spAtk: 10, spDef: 10, speed: 10 }, quality: 1, potencia: 1, maxHp: 360, hp: 360 }];
  srv({ t: 'estado', estado: { activeId: 3, huntSlug: 'squirtle_1', level: 30, pokemons: time2 } });
  await sleep(1200);
  const n2 = recebidos.length;
  const v = await page.evaluate(async () => {
    const P = window.__pokeidleHunt; const I = P.metaCaca._interno; const c = I.cfg();
    const orig = P.engine.analisar;
    c.alvos = [{ meta: 'Raticate', metaId: 20, raiz: 19, membros: [{ id: 19, nome: 'Rattata', estagio: 0 }], capturadoId: null, tinhaId: null, tinha: false, espera: null }];
    c.ligado = true; I.st.escolha = null;
    // o mais forte (3) leva 1 hit na hunt do Rattata; o Squirtle (4) mata com segurança
    P.engine.analisar = (pk, ctx) => ({ linhas: (ctx.hunts || []).map((h) => ({ slug: h.slug, nome: h.nome, kph: 100, inviavel: false, umHit: pk.id === 3, mortesH: 0, hitPct: pk.id === 3 ? 2 : 0.1, liberada: true })) });
    await I.tique();
    const e1 = I.st.escolha && { pk: I.st.escolha.pkId, slug: I.st.escolha.slug };
    // ninguém mata com segurança: espera, sem concluir e sem desligar
    P.engine.analisar = (pk, ctx) => ({ linhas: (ctx.hunts || []).map((h) => ({ slug: h.slug, nome: h.nome, kph: 100, inviavel: false, umHit: true, mortesH: 0, hitPct: 2, liberada: true })) });
    I.st.escolha = null;
    await I.tique();
    const a = c.alvos[0];
    const r2 = { espera: !!a.espera, ligado: c.ligado, fim: c.fim, podeAgora: I.podeTentar(a) };
    await I.tique();
    const r3 = { motivo: I.st.motivo, ligado: c.ligado };
    P.engine.analisar = orig;
    return { e1, r2, r3 };
  });
  const okM = (c, m) => { console.log(`${c ? 'ok  ' : 'FALHOU'} ${m}`); if (!c) process.exitCode = 1; };
  okM(v.e1 && v.e1.pk === 4, `o mais forte leva 1 hit: o Squirtle caça (${JSON.stringify(v.e1)})`);
  await sleep(500);
  okM(recebidos.slice(n2).some((m) => m.t === 'team.active' && m.pokemonId === 4), 'o Squirtle entra para caçar');
  okM(v.r2.espera && v.r2.ligado && !v.r2.podeAgora, `sem hunt segura: espera, o modo continua ligado (${JSON.stringify(v.r2)})`);
  okM(/^esperando hunt segura/.test(v.r3.motivo) && v.r3.ligado, `enquanto espera: farma XP (${v.r3.motivo.slice(0, 60)})`);
  srv({ t: 'estado', estado: { level: 31 } }); await sleep(800);
  const pode = await page.evaluate(() => { const I = window.__pokeidleHunt.metaCaca._interno; return I.podeTentar(I.cfg().alvos[0]); });
  okM(pode, 'o treinador subiu de nível: tenta de novo');
}
// o André religa a Troca de hunt (ou ela volta no fim da troca no Centro): o rodízio volta junto
await page.evaluate(() => window.__pokeidleHunt.auto.definir('hunt.ligado', true)); await sleep(300);
r.rodizioDepois = await page.evaluate(() => window.__pokeidleHunt.rotina._interno.cfg().rodizio.ligado);
if (r.rodizioAoLigar !== false || r.rodizioDepois !== true) { console.log('FALHOU rodízio com o Caçar o meta', r.rodizioAoLigar, r.rodizioDepois); process.exitCode = 1; } else console.log('ok   rodízio desliga com o Caçar o meta e volta com a Troca de hunt');
await page.locator('#p-equipe .plt-time-bt').click(); await sleep(1500);
await page.locator('.plt-janela-time .cfg-cat[data-aba="meta"]').click(); await sleep(2500);
await page.locator('.plt-janela-time').screenshot({ path: `${SAIDA}/1-meta-topo.png` });
await page.locator('.plt-janela-time [data-escolha="meta:recorte"][data-valor="faixa"]').click(); await sleep(1500);
await page.locator('.plt-janela-time').screenshot({ path: `${SAIDA}/2-meta-faixa.png` });
r.erros = erros.filter((e) => /error|Error/.test(e) && !/404/.test(e));
console.log(JSON.stringify(r, null, 1));
setTimeout(() => process.exit(process.exitCode || 0), 500); await ctx.close();
