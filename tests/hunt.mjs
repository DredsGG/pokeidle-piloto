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
const SAIDA = path.resolve(AQUI, 'telas-hunt');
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
      { id: 3, slot: 0, level: 20, xp: 9000, nome: 'Charmander', speciesId: 4, tipos: ['FIRE'], quality: 1.2, potencia: 1, ivs: { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }, stats: { hp: 60, atk: 30, def: 25, spAtk: 35, spDef: 30, speed: 35 }, maxHp: 720, hp: 720 },
      { id: 4, slot: 1, level: 12, xp: 2000, nome: 'Squirtle', speciesId: 7, tipos: ['WATER'], quality: 1.0, potencia: 1, ivs: { hp: 10, atk: 10, def: 10, spAtk: 10, spDef: 10, speed: 10 }, stats: { hp: 30, atk: 12, def: 15, spAtk: 13, spDef: 15, speed: 10 }, maxHp: 360, hp: 360 },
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
globalThis.__aoMsg = (o) => {
  if (o.t === 'hunt.select') setTimeout(() => srv({ t: 'estado', estado: { noCentro: false, huntSlug: o.slug, servidorAgora: Date.now() } }), 200);
  if (o.t === 'centro.ir') setTimeout(() => srv({ t: 'estado', estado: { noCentro: true, servidorAgora: Date.now() } }), 200);
};
await sleep(1500);
srv({ t: 'estado', estado: { centroLivreEm: 0, servidorAgora: Date.now() } });
await page.locator('button.plt-barra').click(); await sleep(1000);
await page.locator('.plt-janela .plt-modo-bt[data-modo="manual"]').click(); await sleep(600);
await page.locator('.plt-cats [data-aba="hunts"]').click(); await sleep(3000);
r.retratos = await page.locator('.plt-janela .pih-retrato').count();
r.comImagem = await page.locator('.plt-janela .pih-retrato .plt-retrato-img').count();
await page.locator('.plt-janela').screenshot({ path: `${SAIDA}/1-ranking.png` });
// clicar no retrato da 2ª hunt (Squirtle), com a Troca de hunt desligada
const antes = recebidos.length;
await page.locator('.plt-janela [data-ir-hunt="squirtle_1"]').click();
await sleep(4000);
r.clique = recebidos.slice(antes).filter((m) => m.t === 'hunt.select').map((m) => m.slug);
r.agora = await page.evaluate(() => { let e; window.__pokeidleHunt.on('estado', (x) => { e = x; }); return e.huntSlug; });
await page.locator('.plt-janela').screenshot({ path: `${SAIDA}/2-depois-do-clique.png` });
// liga a Troca de hunt: a análise contínua leva de volta para a melhor
const antes2 = recebidos.length;
await page.locator('.plt-janela [data-alternar="auto:hunt.ligado"]').click();
await sleep(12000);
r.voltou = recebidos.slice(antes2).filter((m) => ['hunt.select', 'centro.ir'].includes(m.t)).map((m) => m.t + ':' + (m.slug || ''));
// trocou para a pior pelo jogo (mapa): em ~3 s + análise, volta
const antes3 = recebidos.length;
srv({ t: 'estado', estado: { huntSlug: 'squirtle_1', servidorAgora: Date.now() } });
await sleep(14000);
r.continuo = recebidos.slice(antes3).filter((m) => ['hunt.select', 'centro.ir'].includes(m.t)).map((m) => m.t + ':' + (m.slug || ''));
r.diario = await page.evaluate(() => window.__pokeidleHunt.auto.diario().slice(0, 6).map((d) => d.txt));
await page.locator('.plt-janela').screenshot({ path: `${SAIDA}/3-continuo.png` });
r.retornoFinal = await page.evaluate(() => { let e; window.__pokeidleHunt.on('estado', (x) => { e = x; }); return e.huntSlug; });
// Time: botão novo e Analisar automático
await page.keyboard.press('Escape'); await sleep(400);
await page.locator('#p-equipe .plt-time-bt').screenshot({ path: `${SAIDA}/4-botao-time.png` }).catch(() => {});
await page.locator('#p-equipe .plt-time-bt').click(); await sleep(1200);
// 1.26: sem a aba Analisar (a análise roda por dentro)
r.abaAnalisar = await page.locator('.plt-janela-time .cfg-cat[data-aba="analisar"]').count();
await page.keyboard.press('Escape'); await sleep(400);
// 1.26.3: rodízio e Outland na aba Caçar; retratos com sprite quando o atlas não tem
await page.evaluate(() => { if (!document.querySelector('.plt-janela:not(.plt-janela-time)')) document.querySelector('button.plt-barra').click(); }); await sleep(1200);
await page.evaluate(() => { const b = document.querySelector('.plt-cats [data-aba="hunts"]'); b && b.click(); }); await sleep(2500);
await page.locator('.plt-janela:not(.plt-janela-time)').screenshot({ path: `${SAIDA}/5-cacar-rodizio.png` });
r.cacarLinhas = await page.evaluate(() => [...document.querySelectorAll('.plt-janela:not(.plt-janela-time) .cfg-linha b')].map((x) => x.textContent.trim()).filter(Boolean).slice(0, 12));
r.rotinaTemRodizio = await page.evaluate(async () => { const b = document.querySelector('.plt-cats [data-aba="rotina"]'); b && b.click(); await new Promise((ok) => setTimeout(ok, 1500)); return /Rodízio/.test(document.querySelector('.plt-janela:not(.plt-janela-time)').textContent); });
r.erros = erros.filter((e) => /error|Error/.test(e) && !/404/.test(e));
console.log(JSON.stringify(r));
setTimeout(() => process.exit(0), 500); await ctx.close();
