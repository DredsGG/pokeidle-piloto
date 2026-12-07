// Jogo falso das stones presas (issue #10, 1.54.5): um cenário = um Chromium com a extensão, o jogo falso com Mercado
// (Fire Stone 300 = categoria stone; Moon Fragment 310 = fragment), uma oferta barata em cada (950 e 970) e as variações
// que cada teste pede (presos, módulo do jogo, delta depois do welcome, modo, config do radar, ação extra na página).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolverExt, perfilTemp, canal } from './_ext.mjs';
const require = createRequire(import.meta.url);
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = require('playwright');
export const EXT = resolverExt(process.argv[2]);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const PRESO_PADRAO = "export const CATEGORIAS_ITEM_PRESO = ['stone'];\nexport function categoriaPrendeItem(c) { return CATEGORIAS_ITEM_PRESO.includes(c); }\n";
export const PRESO_STONE_E_FRAGMENT = "export const CATEGORIAS_ITEM_PRESO = ['stone', 'fragment'];\nexport function categoriaPrendeItem(c) { return CATEGORIAS_ITEM_PRESO.includes(c); }\n";

let falhas = 0;
export const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FALHOU'} ${m}`); if (!c) falhas++; };
export const fim = () => { console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO PASSOU'); process.exit(falhas ? 1 : 0); };

const FAKE = path.resolve(AQUI, 'fake');
const tipoDe = (p) => (p.endsWith('.mjs') || p.endsWith('.js') ? 'text/javascript' : p.endsWith('.json') ? 'application/json' : p.endsWith('.css') ? 'text/css' : p.endsWith('.svg') ? 'image/svg+xml' : p.endsWith('.png') ? 'image/png' : p.endsWith('.webp') ? 'image/webp' : 'text/html');

// opções: nome, itens, presos (undefined = automation sem itensPresos), semAutomation, modulo ('padrao'|'ausente'|'stone+fragment'),
// semDelta (estado-delta.mjs 404: o estado remontado nunca chega), modo ('automatico'|'manual'), config (radar:config extra),
// deltas [{ aposMs, estado }], oferta (ids de item com anúncio barato), aguardar (rec => bool), maxMs, extraMs, extra (page, rec)
export async function cenario(o) {
  console.log(`\n== ${o.nome}`);
  // o.extDir / o.perfil: o teste de rollback carrega duas versões na MESMA pasta (mesmo id de extensão) e no MESMO perfil
  const extDir = o.extDir || EXT;
  const ctx = await chromium.launchPersistentContext(o.perfil || perfilTemp(), {
    channel: canal(), headless: true, viewport: { width: 1280, height: 860 },
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
  });
  const rec = [];
  const erros = [];
  const filtro = (t) => !/Failed to load resource|net::ERR|404/.test(t);
  ctx.on('serviceworker', (w) => w.on('console', (m) => { if (m.type() === 'error' && filtro(m.text())) erros.push('sw: ' + m.text().slice(0, 200)); }));
  try {
    await ctx.route('https://pokeidle.io/**', async (route) => {
      const u = new URL(route.request().url());
      if (u.pathname === '/shared/item-preso.mjs') {
        if (o.modulo === 'ausente') return route.fulfill({ status: 404, body: 'nao tem' });
        return route.fulfill({ status: 200, contentType: 'text/javascript', body: o.modulo === 'stone+fragment' ? PRESO_STONE_E_FRAGMENT : PRESO_PADRAO });
      }
      if (o.semDelta && u.pathname === '/shared/estado-delta.mjs') return route.fulfill({ status: 404, body: 'nao tem' });
      const arq = u.pathname === '/app' ? 'app.html' : u.pathname.slice(1);
      const p = path.join(FAKE, arq);
      if (fs.existsSync(p)) return route.fulfill({ status: 200, contentType: tipoDe(p), body: fs.readFileSync(p) });
      return route.fulfill({ status: 404, body: 'nao tem' });
    });
    const automation = { ballIds: [1], potionIds: [200], reviveIds: [205] };
    if (o.presos) automation.itensPresos = o.presos;
    const estado = {
      id: 7, nick: 'andre', gold: 80_000_000, level: 30, xp: 400000, activeId: 3, huntSlug: 'rattata_1', servidorAgora: Date.now(),
      balls: { 1: 50 }, items: { 200: 10, 205: 2, ...o.itens },
      casa: { lista: [] }, passe: {}, chocadeira: { total: 1, ovos: [] },
      pokemons: [{ id: 3, slot: 0, level: 20, xp: 9000, nome: 'Charmander', speciesId: 4, tipos: ['FIRE'], quality: 1.2, potencia: 1, ivs: { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }, stats: { hp: 60, atk: 30, def: 25, spAtk: 35, spDef: 30, speed: 35 }, maxHp: 720, hp: 720 }],
    };
    if (!o.semAutomation) estado.automation = automation;
    const welcome = {
      t: 'welcome',
      tabelaTipos: { FIRE: { WATER: 0.5, FIRE: 0.5, GRASS: 2 }, WATER: { FIRE: 2, WATER: 0.5 }, NORMAL: {} },
      ampliacaoHunt: 1.5, multHpSelvagem: 5, multDanoSelvagem: 1.8, tiposBoost: [],
      catalogoBolas: [{ id: 1, nome: 'Poke Ball', priceGold: 10, compravel: true }], itensNossos: [],
      hunts: [{ slug: 'rattata_1', nome: 'Rattata', nivel: 5, regiao: 'kanto', especies: [{ pokeId: 19, pontos: 10 }] }],
      mercado: { catalogo: [{ id: 300, nome: 'Fire Stone', categoria: 'stone' }, { id: 310, nome: 'Moon Fragment', categoria: 'fragment' }], taxaDiaria: 100000 },
      estado,
    };
    const OFERTA = { 300: 950, 310: 970 };
    const comOferta = new Set(o.oferta || [300, 310]);
    const meus = [];
    const conexoes = [];
    await ctx.routeWebSocket('wss://pokeidle.io/ws', (ws) => {
      conexoes.push(ws);
      ws.onMessage((m) => {
        const x = JSON.parse(m); rec.push(x);
        if (x.t === 'ping') ws.send(JSON.stringify({ t: 'pong' }));
        const ofertaDe = (id) => (comOferta.has(id) ? 2000 : 4000);
        if (x.t === 'market.itens') ws.send(JSON.stringify({ t: 'market', aba: 'itens', resumo: { 300: { minGold: ofertaDe(300), anuncios: 3, unidades: 9 }, 310: { minGold: ofertaDe(310), anuncios: 3, unidades: 9 } }, medias: { 300: { gold: { media: 6000, unidades: 900 } }, 310: { gold: { media: 6000, unidades: 900 } } } }));
        if (x.t === 'market.listar') ws.send(JSON.stringify({ t: 'market', aba: 'vitrine', ordem: x.ordem, pagina: x.pagina ?? 0, seq: x.seq, linhas: [], total: 0 }));
        if (x.t === 'market.historico') ws.send(JSON.stringify({ t: 'market', aba: 'historico', seq: x.seq, linhas: [] }));
        if (x.t === 'market.meus') ws.send(JSON.stringify({ t: 'market', aba: 'meus', linhas: meus }));
        if (x.t === 'market.historicoCompras') ws.send(JSON.stringify({ t: 'market', aba: 'historicoCompras', seq: x.seq, linhas: [] }));
        const id = Number(x.itemId);
        if (x.t === 'market.item' && OFERTA[id]) ws.send(JSON.stringify({ t: 'market', aba: 'item', itemId: id, moeda: 'gold', linhas: [...(comOferta.has(id) ? [{ id: OFERTA[id], preco: 2000, qtd: 30, vendedorId: 60, estado: 'aberto', compravelEm: Date.now() + 4000 }] : []), { id: 901, preco: 5000, qtd: 3, vendedorId: 55, estado: 'aberto' }, ...meus.filter((l) => l.itemId === id)] }));
        if (x.t === 'market.comprar') {
          const a = x.id;
          ws.send(JSON.stringify({ t: 'batalha', ev: [{ k: 'mktSorteio', id: a, fase: 'entrou', total: 1, quem: ['andre'] }] }));
          setTimeout(() => ws.send(JSON.stringify({ t: 'batalha', ev: [{ k: 'mktSorteio', id: a, fase: 'fim', ok: true, descricao: '30× item', total: 1, levaram: [{ nick: 'andre', sobra: 0 }] }, { k: 'marketComprado', descricao: '30× item', valor: 60000, moeda: 'gold' }] })), 3500);
        }
        if (x.t === 'market.criar') meus.push({ id: 777 + meus.length, tipo: 'item', itemId: x.itemId, nome: x.itemId === 300 ? 'Fire Stone' : 'Moon Fragment', qtd: x.qtd, preco: x.preco, moeda: 'gold', estado: 'aberto', vendedorId: 7, compravelEm: Date.now() + 120000, editavelEm: Date.now() + 180000 });
      });
      setTimeout(() => ws.send(JSON.stringify(welcome)), 300);
      setInterval(() => ws.send(JSON.stringify({ t: 'estado', estado: { servidorAgora: Date.now() } })), 1000);
    });
    await ctx.addInitScript(() => { try { localStorage.setItem('piloto:dev:manual', '1'); localStorage.setItem('piloto:dev:semGuia', '1'); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => erros.push('pagina: ' + String(e).slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error' && filtro(m.text())) erros.push('console: ' + m.text().slice(0, 200)); });
    await page.goto('https://pokeidle.io/app');
    await sleep(4000);
    await page.locator('button.plt-barra').click();
    await sleep(1200);
    await page.locator(`.plt-janela .plt-modo-bt[data-modo="${o.modo || 'automatico'}"]`).click();
    await sleep(1500);
    if (o.config) {
      const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
      await sw.evaluate(async (extra) => { const c = (await chrome.storage.local.get('radar:config'))['radar:config'] || {}; await chrome.storage.local.set({ 'radar:config': { ...c, ...extra } }); }, o.config);
      await sleep(1500);
    }
    await page.locator('.plt-cats [data-aba="mercado"]').click();
    await sleep(1800);
    const lerAvisos = () => page.evaluate(() => {
      const raizes = [document, ...[...document.querySelectorAll('*')].filter((e) => e.shadowRoot).map((e) => e.shadowRoot)];
      const out = [];
      for (const r of raizes) for (const a of r.querySelectorAll('.rv-aviso')) out.push({ texto: a.textContent, oculto: a.hidden });
      return out;
    });
    let avisos = await lerAvisos();
    const t0 = Date.now();
    const pend = [...(o.deltas || [])];
    const maxMs = o.maxMs ?? 200000;
    while (Date.now() - t0 < maxMs) {
      for (const d of [...pend]) {
        if (d.quando ? d.quando(rec) : Date.now() - t0 >= d.aposMs) {
          for (const ws of conexoes) ws.send(JSON.stringify({ t: 'estado', estado: d.estado }));
          pend.splice(pend.indexOf(d), 1);
        }
      }
      if (!pend.length && (!o.aguardar || o.aguardar(rec))) break;
      await sleep(1000);
    }
    if (o.extraMs) await sleep(o.extraMs);
    avisos = await lerAvisos();
    const extra = o.extra ? await o.extra(page, rec, ctx) : null;
    return {
      rec, avisos, extra, erros,
      criar: (itemId) => rec.filter((m) => m.t === 'market.criar' && m.itemId === itemId).map((m) => m.qtd),
      comprou: (anuncioId) => rec.some((m) => m.t === 'market.comprar' && m.id === anuncioId),
      avisoVisivel: (re) => avisos.some((a) => !a.oculto && re.test(a.texto)),
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

// manda mensagens ao service worker pelo mundo isolado do content script (o caminho real da ponte)
export async function mundoDaExtensao(page, ctx) {
  const cdp = await ctx.newCDPSession(page);
  const contextos = [];
  cdp.on('Runtime.executionContextCreated', (e) => contextos.push(e.context));
  await cdp.send('Runtime.enable');
  await sleep(800);
  const ext = contextos.find((c) => /^chrome-extension:/.test(c.origin || ''));
  if (!ext) return null;
  return async (msg) => {
    const x = await cdp.send('Runtime.evaluate', {
      contextId: ext.id, awaitPromise: true, returnByValue: true,
      expression: `chrome.runtime.sendMessage(${JSON.stringify(msg)}).then((r) => ({ r }), (e) => ({ rejeitou: String(e && e.message || e) }))`,
    });
    return x.exceptionDetails ? { rejeitou: x.exceptionDetails.text } : x.result.value;
  };
}
