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
const SAIDA = path.resolve(AQUI, 'telas-extras');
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
  catalogoBolas: [{ id: 1, nome: 'Poke Ball', priceGold: 10, compravel: true, catchRate: 1 }, { id: 2, nome: 'Great Ball', priceGold: 60, compravel: true, catchRate: 1.5 }, { id: 3, nome: 'Super Ball', priceGold: 150, compravel: true, catchRate: 2 }, { id: 4, nome: 'Ultra Ball', priceGold: 400, compravel: true, catchRate: 2.5 }, { id: 9, nome: 'Beast Ball', priceGold: 5, compravel: true, catchRate: 5 }],
  itensNossos: [],
  hunts: [
    { slug: 'rattata_1', nome: 'Rattata', nivel: 5, regiao: 'kanto', especies: [{ pokeId: 19, pontos: 10 }] },
    { slug: 'squirtle_1', nome: 'Squirtle', nivel: 10, regiao: 'kanto', especies: [{ pokeId: 7, pontos: 8 }] },
  ],
  mercado: { catalogo: [{ id: 300, nome: 'Fire Stone', categoria: 'stone' }, { id: 301, nome: 'Leaf Stone', categoria: 'stone' }], taxaDiaria: 100000 },
  estado: {
    id: 7, nick: 'Trainer', gold: 60000, level: 50, xp: 400000, activeId: 3, huntSlug: 'rattata_1', servidorAgora: Date.now(),
    automation: { ballIds: [4], potionIds: [201], reviveIds: [205], autoPotion: true, autoRevive: true, autoVoltarHunt: true, hpLimiar: 0.5, pokemonTravado: [100] }, balls: { 4: 1424 }, items: { 201: 1562, 205: 50 },
    casa: { lista: [] }, passe: {}, chocadeira: { total: 1, ovos: [] },
    pokemons: [
      { id: 3, slot: 0, level: 20, xp: 9000, nome: 'Charmander', speciesId: 4, tipos: ['FIRE'], quality: 1.2, potencia: 1, ivs: { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }, stats: { hp: 60, atk: 30, def: 25, spAtk: 35, spDef: 30, speed: 35 }, maxHp: 720, hp: 720 },
      { id: 4, slot: 1, level: 12, xp: 2000, nome: 'Squirtle', speciesId: 7, tipos: ['WATER'], quality: 1.0, potencia: 1, ivs: { hp: 10, atk: 10, def: 10, spAtk: 10, spDef: 10, speed: 10 }, stats: { hp: 30, atk: 12, def: 15, spAtk: 13, spDef: 15, speed: 10 }, maxHp: 360, hp: 360 },
      { id: 10, slot: null, level: 28, xp: 1, nome: 'Charmeleon', speciesId: 5, tipos: ['FIRE'], quality: 1.3, potencia: 2, poder: 3100, ivs: { hp: 20, atk: 22, def: 18, spAtk: 24, spDef: 18, speed: 20 }, stats: { hp: 95, atk: 60, def: 50, spAtk: 70, spDef: 55, speed: 66 }, maxHp: 1140, hp: 1140 },
      { id: 11, slot: null, level: 9, xp: 1, nome: 'Rattata', speciesId: 19, tipos: ['NORMAL'], quality: 0.9, potencia: 1, poder: 300, ivs: { hp: 8, atk: 8, def: 8, spAtk: 8, spDef: 8, speed: 8 }, stats: { hp: 24, atk: 14, def: 10, spAtk: 8, spDef: 10, speed: 20 }, maxHp: 288, hp: 288 },
      { id: 12, slot: null, level: 6, xp: 1, nome: 'Charmander', speciesId: 4, tipos: ['FIRE'], quality: 1.5, potencia: 4, poder: 420, shiny: true, ivs: { hp: 30, atk: 30, def: 30, spAtk: 30, spDef: 30, speed: 30 }, stats: { hp: 22, atk: 13, def: 11, spAtk: 14, spDef: 12, speed: 15 }, maxHp: 264, hp: 264 },
      { id: 100, slot: null, level: 20, xp: 1, nome: 'Squirtle', speciesId: 7, tipos: ['WATER'], quality: 1.6, potencia: 3, poder: 900, ivs: { hp: 30, atk: 30, def: 30, spAtk: 30, spDef: 30, speed: 30 }, stats: { hp: 40, atk: 20, def: 25, spAtk: 22, spDef: 25, speed: 18 }, maxHp: 480, hp: 480 },
      { id: 13, slot: null, level: 33, xp: 1, nome: 'Squirtle', speciesId: 7, tipos: ['WATER'], quality: 1.1, potencia: 1, poder: 2200, ivs: { hp: 15, atk: 15, def: 15, spAtk: 15, spDef: 15, speed: 15 }, stats: { hp: 80, atk: 40, def: 50, spAtk: 42, spDef: 50, speed: 33 }, maxHp: 960, hp: 960 },
    ],
  },
};

const meusFake = [];
const inv = { balls: { 4: 1424 }, items: { 201: 1562 } };
const setsVistos = [];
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
    // 1.34 (amigo do André, Nv 50): o jogo NÃO deixa marcado um revive/poção/bola que a conta não tem
    // (hipótese do print: 0 revive e nenhum marcado, bola e poção com estoque marcadas)
    if (o.t === 'auto.set') {
      const { t, ...auto } = o;
      auto.ballIds = (auto.ballIds || []).filter((id) => (inv.balls[id] || 0) > 0);
      auto.potionIds = (auto.potionIds || []).filter((id) => (inv.items[id] || 0) > 0);
      auto.reviveIds = (auto.reviveIds || []).filter((id) => (inv.items[id] || 0) > 0);
      setsVistos.push(auto);
      setTimeout(() => ws.send(JSON.stringify({ t: 'estado', estado: { automation: auto } })), 300);
    }
    if (o.t === 'shop.buy') {
      const alvo = o.kind === 'ball' ? inv.balls : inv.items;
      alvo[o.id] = (alvo[o.id] || 0) + Number(o.qty || 0);
      setTimeout(() => ws.send(JSON.stringify({ t: 'estado', estado: { balls: { ...inv.balls }, items: { ...inv.items } } })), 200);
    }
    if (o.t === 'market.listar') ws.send(JSON.stringify({ t: 'market', aba: 'vitrine', ordem: o.ordem, pagina: o.pagina ?? 0, seq: o.seq, linhas: [], total: 0 }));
    if (o.t === 'market.historico') ws.send(JSON.stringify({ t: 'market', aba: 'historico', seq: o.seq, linhas: [] }));
    if (o.t === 'market.meus') ws.send(JSON.stringify({ t: 'market', aba: 'meus', linhas: meusFake }));
    if (o.t === 'market.historicoCompras') ws.send(JSON.stringify({ t: 'market', aba: 'historicoCompras', seq: o.seq, linhas: [] }));
    if (o.t === 'market.item' && Number(o.itemId) === 300) ws.send(JSON.stringify({ t: 'market', aba: 'item', itemId: 300, moeda: 'gold', linhas: [...(ofertaFake.on ? [{ id: 950, preco: 2000, qtd: 30, vendedorId: 60, estado: 'aberto', compravelEm: ofertaFake.libera }] : []), { id: 901, preco: 5000, qtd: 3, vendedorId: 55, estado: 'aberto' }, { id: 902, preco: 5200, qtd: 2, vendedorId: 56, estado: 'aberto' }, ...meusFake] }));
    if (o.t === 'market.item' && Number(o.itemId) === 301) ws.send(JSON.stringify({ t: 'market', aba: 'item', itemId: 301, moeda: 'gold', linhas: [...(ofertaFake.on ? [{ id: 960, preco: 2000, qtd: 30, vendedorId: 61, estado: 'aberto', compravelEm: ofertaFake.libera }] : []), { id: 911, preco: 5000, qtd: 3, vendedorId: 57, estado: 'aberto' }, { id: 912, preco: 5300, qtd: 2, vendedorId: 58, estado: 'aberto' }] }));
    if (o.t === 'market.comprar') {
      const id = o.id;
      ws.send(JSON.stringify({ t: 'batalha', ev: [{ k: 'mktSorteio', id, fase: 'entrou', total: id === 950 ? 3 : 9, quem: ['Trainer', 'Rival'] }] }));
      setTimeout(() => ws.send(JSON.stringify({ t: 'batalha', ev: id === 950
        ? [{ k: 'mktSorteio', id, fase: 'fim', ok: true, descricao: '30× Fire Stone', total: 3, levaram: [{ nick: 'Trainer', sobra: 0 }] }, { k: 'marketComprado', descricao: '30× Fire Stone', valor: 60000, moeda: 'gold' }]
        : [{ k: 'mktSorteio', id, fase: 'fim', perdeu: true, total: 9, levaram: [{ nick: 'Rival', sobra: 0 }] }] })), 3500);
    }
    if (o.t === 'market.criar') meusFake.push({ id: 777, tipo: 'item', itemId: o.itemId, nome: 'Fire Stone', qtd: o.qtd, preco: o.preco, moeda: 'gold', estado: 'aberto', vendedorId: 7, compravelEm: Date.now() + 120000, editavelEm: Date.now() + 1800000 });
  });
  setTimeout(() => ws.send(JSON.stringify(welcome)), 300);
  setInterval(() => ws.send(JSON.stringify({ t: 'estado', estado: { servidorAgora: Date.now() } })), 1000);
});

await ctx.addInitScript(() => { try { localStorage.setItem('piloto:idioma', 'en'); localStorage.removeItem('piloto:dev:manual'); localStorage.setItem('piloto:dev:semGuia', '1'); } catch {} if (location.hostname === 'pokeidle.io') window.__plateiaPonte = true; });
await ctx.route(/https:\/\/(www\.twitch\.tv|kick\.com|github\.com)\/.*/, (rota) => rota.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' || /radar|piloto/i.test(m.text())) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
page.on('pageerror', (e) => erros.push(String(e)));
await page.goto('https://pokeidle.io/app');
await sleep(4000);




// 1.34.1 (pedidos do André, 28/10): botão Time avisa meta novo; resultado da última ranqueada ao lado
// do rank; o Piloto fecha o "Incrível!" e a janela do Passe depois do resgate dele.
let falhas = 0;
const ok = (c, msg) => { console.log(`${c ? 'ok  ' : 'FALHOU'} ${msg}`); if (!c) falhas++; };
const srv = (o) => globalThis.__ws.send(JSON.stringify(o));
await page.evaluate(() => { try { localStorage.removeItem('piloto:meta:naoVisto'); localStorage.removeItem('piloto:pvp:ultima'); } catch {} });
// o cabeçalho da Equipe e o rank do treinador, como no jogo
await page.evaluate(() => {
  if (!document.querySelector('#p-equipe .painel-cab-equipe')) { const p = document.createElement('div'); p.id = 'p-equipe'; p.innerHTML = '<div class="painel-cab-equipe"><b>Equipe</b><button id="btn-equipe-toggle">v</button></div>'; document.body.prepend(p); }
  if (!document.getElementById('tr-rank-box')) { const b = document.createElement('div'); b.id = 'tr-rank-box'; b.style.cssText = 'background:#1b1420;padding:6px 10px;width:180px'; b.innerHTML = '<div id="tr-rank-nome" style="color:#fff;font:700 12px Tahoma">DIAMANTE II</div><span id="tr-rank-pr" style="color:#f5a623;font:700 11px Tahoma">1.375 PR</span>'; document.body.prepend(b); }
});
await sleep(3000);
// B: meta mudou
await page.evaluate(() => window.__pokeidleHunt.emit('piloto.meta-mudou', { speciesId: 248, nome: 'Tyranitar', titulo: 'O meta mudou', linha: 'entrou Tyranitar, Metagross · saiu Gyarados', recorte: 'Topo 20' }));
await sleep(600);
const bt = await page.evaluate(() => { const b = document.querySelector('.plt-time-bt'); return b && { novo: b.classList.contains('plt-time-novo'), title: b.title }; });
ok(bt && bt.novo && /Tyranitar/.test(bt.title), `botão Time dourado com o meta novo (${JSON.stringify(bt)})`);
await page.locator('#p-equipe').screenshot({ path: `${SAIDA}/1-time-meta-novo.png` }).catch(() => {});
await page.locator('.plt-time-bt').click(); await sleep(1500);
const aba = await page.evaluate(() => window.__pokeidleHunt.time._interno.cfg().aba);
const depois = await page.evaluate(() => document.querySelector('.plt-time-bt').classList.contains('plt-time-novo'));
ok(aba === 'meta' && !depois, `abrir o Time cai na aba Meta e apaga o aviso (aba ${aba}, ainda novo ${depois})`);
await page.keyboard.press('Escape'); await sleep(500);
// C: última ranqueada
// a partida ao vivo: a janelinha do jogo está tocando a fita — nada de spoiler antes do fim
await page.evaluate(() => { const m = document.createElement('div'); m.id = 'pvp-mini'; m.innerHTML = '<div id="pvp-mini-res" class="hidden"></div>'; document.body.append(m); });
srv({ t: 'pvp', partida: { id: 77, venci: false, delta: -12, pontos: 1363, posicao: 40, oponente: { nick: 'Rival' } } });
await sleep(3500);
const antesFim = await page.evaluate(() => !!document.querySelector('#tr-rank-box .plt-pvp-ult'));
ok(!antesFim, 'durante a fita o resultado não aparece (sem spoiler)');
await page.evaluate(() => document.getElementById('pvp-mini-res').classList.remove('hidden'));
await sleep(3500);
const ult = await page.evaluate(() => { const e = document.querySelector('#tr-rank-box .plt-pvp-ult'); return e && { t: e.textContent, r: e.dataset.res, title: e.title }; });
ok(ult && ult.t === '▼ −12' && ult.r === 'd', `derrota ao lado do rank (${JSON.stringify(ult)})`);
srv({ t: 'pvp', naoVistas: [{ id: 78, venci: true, delta: 18, oponente: 'Outro' }, { id: 79, venci: true, delta: 21, oponente: 'Mais um' }] });
await sleep(3500);
const ult2 = await page.evaluate(() => { const e = document.querySelector('#tr-rank-box .plt-pvp-ult'); return e && { t: e.textContent, r: e.dataset.res }; });
ok(ult2 && ult2.t === '▲ +21' && ult2.r === 'v', `vitória mais recente (${JSON.stringify(ult2)})`);
await page.locator('#tr-rank-box').screenshot({ path: `${SAIDA}/2-rank.png` }).catch(() => {});
// D: o Passe abre sozinho depois do resgate do Piloto
await page.evaluate(() => {
  const m = document.createElement('div'); m.id = 'modal'; m.className = 'modal hidden';
  m.innerHTML = '<div class="modal-caixa"><div class="modal-topo"><h2 id="modal-titulo">Passe</h2><button id="modal-fechar">x</button></div><div id="modal-corpo"><div class="ps-trilha">trilha</div><div id="ps-abrir" class="hidden"></div></div></div>';
  document.body.append(m);
  m.querySelector('#modal-fechar').onclick = () => m.classList.add('hidden');
  window.__pokeidleHunt.rotina._interno.armarPasse();
  setTimeout(() => { m.classList.remove('hidden'); const h = m.querySelector('#ps-abrir'); h.innerHTML = '<div class="ps-abrir-caixa"><b>Dia 5</b><button id="ps-abrir-ok">Incrível!</button></div>'; h.classList.remove('hidden'); h.querySelector('#ps-abrir-ok').onclick = () => h.classList.add('hidden'); }, 800);
});
await sleep(1600);
const meio = await page.evaluate(() => !document.getElementById('ps-abrir').classList.contains('hidden'));
await sleep(5000);
const fim = await page.evaluate(() => ({ abertura: !document.getElementById('ps-abrir').classList.contains('hidden'), modal: !document.getElementById('modal').classList.contains('hidden') }));
ok(meio && !fim.abertura && !fim.modal, `Passe: o prêmio aparece, o Piloto clica em "Incrível!" e fecha a janela (${JSON.stringify({ meio, fim })})`);
const errosReais = erros.filter((x) => !/Failed to load resource/.test(x) && /error|Error/.test(x));
ok(!errosReais.length, `sem erro de página (${errosReais.join(' | ').slice(0, 200)})`);
console.log(falhas ? `${falhas} FALHA(S)` : 'TUDO PASSOU');
setTimeout(() => process.exit(falhas ? 1 : 0), 300); await ctx.close();
