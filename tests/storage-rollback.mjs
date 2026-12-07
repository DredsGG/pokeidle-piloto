// Passo 7 do portão: rollback seguro do storage. A versão NOVA roda e grava (chrome.storage.local, IndexedDB e o
// localStorage do jogo); depois a versão da origin/main carrega no MESMO perfil e na MESMA pasta (mesmo id de extensão)
// e tem que ler tudo sem erro e sem perder a configuração.
//   node storage-rollback.mjs [pasta-da-extensao-nova]      PILOTO_EXT_ANTERIOR=<pasta da origin/main extraída>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { perfilTemp } from './_ext.mjs';
import { EXT, ok, fim, cenario, mundoDaExtensao, sleep } from './_preso.mjs';

const ANT = process.env.PILOTO_EXT_ANTERIOR;
if (!ANT || !fs.existsSync(path.join(ANT, 'manifest.json'))) { console.log('FALHOU sem PILOTO_EXT_ANTERIOR (a pasta da versão da origin/main extraída)'); process.exit(1); }
const versao = (d) => JSON.parse(fs.readFileSync(path.join(d, 'manifest.json'), 'utf8')).version;

const ativa = fs.mkdtempSync(path.join(os.tmpdir(), 'pokeidle-teste-rollback-'));
const trocar = (de) => { for (const e of fs.readdirSync(ativa)) fs.rmSync(path.join(ativa, e), { recursive: true, force: true }); fs.cpSync(de, ativa, { recursive: true }); };
process.on('exit', () => { try { fs.rmSync(ativa, { recursive: true, force: true }); } catch { /* nada */ } });
const perfil = perfilTemp();
const CONFIG = { radarLigado: true, lucroMinimoRevenda: 33333, alvos: [{ id: 'a300', itemId: 300, teto: 4321, max: 7, ligado: true }], categorias: ['stone', 'fragment'] };
const ANUNCIO = 515151;

// o conteúdo exato das lojas do IndexedDB, lido pelo próprio worker em execução
async function dumpLojas(lojas) {
  const dbs = await indexedDB.databases();
  const db = await new Promise((res, rej) => { const q = indexedDB.open(dbs[0].name); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const out = {};
  for (const l of lojas) out[l] = await new Promise((res, rej) => { const t = db.transaction(l); const g = t.objectStore(l).getAll(); g.onsuccess = () => res(g.result); g.onerror = () => rej(g.error); });
  db.close();
  return out;
}
const LOJAS = ['alertas', 'minhasVendas', 'vendasPokemon', 'diariasPokemon', 'amostras'];
const tirarFoto = async (page, ctx) => {
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const storage = await sw.evaluate(() => chrome.storage.local.get(null));
  const local = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(piloto|pokeidle-hunt|radar)/.test(k)) o[k] = localStorage.getItem(k); } return o; });
  return { storage, local };
};

// ---- fase 1: a versão nova grava ----------------------------------------------------------------
trocar(EXT);
console.log(`fase 1: versão nova ${versao(EXT)} (${EXT}) na pasta ${ativa}`);
const f1 = await cenario({
  nome: `1. a versão nova (${versao(EXT)}) grava`, itens: { 300: 5 }, presos: {}, oferta: [], modo: 'manual', extDir: ativa, perfil, maxMs: 1000,
  extra: async (page, rec, ctx) => {
    const enviar = await mundoDaExtensao(page, ctx);
    if (!enviar) return { semMundo: true };
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    await sw.evaluate(async (c) => { await chrome.storage.local.set({ 'radar:config': c }); }, CONFIG);
    await sleep(2500);
    const g1 = await enviar({ tipo: 'alerta:registrar', alerta: { anuncioId: ANUNCIO, itemId: 300, nome: 'Fire Stone', preco: 1000, qtd: 1, em: Date.now(), tipo: 'item' } });
    const g2 = await enviar({ tipo: 'minhasVendas:guardar', vendas: [{ id: 'rb-1', em: Date.now(), tipo: 'item', nome: 'Fire Stone', qtd: 1, bruto: 10, liquido: 9, moeda: 'gold' }] });
    const g3 = await enviar({ tipo: 'vendasPokemon:guardar', vendas: [{ chave: 'rb-pk', preco: 1000, em: Date.now() }] });
    await sleep(6000);
    const sw2 = ctx.serviceWorkers()[0];
    const bancos = await sw2.evaluate(dumpLojas, LOJAS);
    return { bancos, gravou: [g1, g2, g3].map((g) => JSON.stringify(g && g.r)), foto: await tirarFoto(page, ctx) };
  },
});
const foto1 = f1.extra && f1.extra.foto;
ok(f1.extra && !f1.extra.semMundo, 'achei o mundo isolado da extensão (versão nova)');
ok(foto1 && foto1.storage['radar:config'] && foto1.storage['radar:config'].lucroMinimoRevenda === 33333, 'a versão nova guardou a configuração no chrome.storage.local');
ok(f1.extra && f1.extra.gravou.every((g) => /"dados"/.test(g)), `e gravou no IndexedDB (alerta, vendas de item, vendas de pokémon): ${f1.extra && f1.extra.gravou.join(' ')}`);
console.log(`chaves do chrome.storage.local da versão nova: ${Object.keys((foto1 && foto1.storage) || {}).join(', ')}`);
console.log(`chaves do localStorage do jogo: ${Object.keys((foto1 && foto1.local) || {}).join(', ')}`);

// ---- fase 2: a versão da origin/main lê o mesmo perfil -----------------------------------------------
trocar(ANT);
console.log(`\nfase 2: versão anterior ${versao(ANT)} na MESMA pasta e no MESMO perfil`);
const f2 = await cenario({
  nome: `2. a versão da origin/main (${versao(ANT)}) abre o perfil da nova`, itens: { 300: 5 }, presos: {}, oferta: [], modo: 'manual', extDir: ativa, perfil, maxMs: 1000,
  extra: async (page, rec, ctx) => {
    const enviar = await mundoDaExtensao(page, ctx);
    if (!enviar) return { semMundo: true };
    await sleep(4000);
    const listar = await enviar({ tipo: 'alertas:listar', limite: 50 });
    const lucro = await enviar({ tipo: 'lucro:resumo' });
    const bancos = await (ctx.serviceWorkers()[0]).evaluate(dumpLojas, LOJAS);
    const pk = await enviar({ tipo: 'vendasPokemon:contar' });
    return { bancos, listar: listar && listar.r, lucro: lucro && lucro.r, pk: pk && pk.r, foto: await tirarFoto(page, ctx) };
  },
});
const foto2 = f2.extra && f2.extra.foto;
ok(f2.extra && !f2.extra.semMundo, 'a versão anterior carregou (service worker e content script no ar)');
ok(f2.erros.length === 0, `sem erro de página nem do service worker na versão anterior${f2.erros.length ? ': ' + f2.erros.slice(0, 3).join(' | ') : ''}`);
const cfg2 = foto2 && foto2.storage['radar:config'];
ok(cfg2 && cfg2.lucroMinimoRevenda === 33333 && Array.isArray(cfg2.alvos) && cfg2.alvos.length === 1 && cfg2.alvos[0].teto === 4321, 'a configuração (lucro mínimo, alvo e teto) continua igual depois que a anterior leu e rodou');
const perdidas = Object.keys((foto1 && foto1.storage) || {}).filter((k) => !(foto2 && k in foto2.storage));
ok(perdidas.length === 0, `nenhuma chave do chrome.storage.local sumiu${perdidas.length ? ': ' + perdidas.join(', ') : ''}`);
const perdidasLs = Object.keys((foto1 && foto1.local) || {}).filter((k) => !(foto2 && k in foto2.local));
ok(perdidasLs.length === 0, `nenhuma chave do localStorage do jogo sumiu${perdidasLs.length ? ': ' + perdidasLs.join(', ') : ''}`);
ok(f2.extra && f2.extra.listar && Array.isArray(f2.extra.listar.dados) && f2.extra.listar.dados.some((a) => a.anuncioId === ANUNCIO), 'a versão anterior lê o alerta gravado pela nova no IndexedDB');
const nRegs = (b) => LOJAS.map((l) => `${l}=${((b && b[l]) || []).length}`).join(' ');
ok(f1.extra && f2.extra && f1.extra.bancos && f2.extra.bancos && JSON.stringify(f1.extra.bancos) === JSON.stringify(f2.extra.bancos) && ((f1.extra.bancos.alertas || []).length + (f1.extra.bancos.minhasVendas || []).length + (f1.extra.bancos.vendasPokemon || []).length) >= 3, `o IndexedDB inteiro (${nRegs(f1.extra && f1.extra.bancos)}) está idêntico, registro por registro, quando a versão anterior o lê`);
ok(f2.extra && f2.extra.lucro && f2.extra.lucro.dados && typeof f2.extra.lucro.dados === 'object' && !f2.extra.lucro.erro, 'e a versão anterior calcula o lucro sobre esse banco sem erro');
const modo = (f) => { try { return JSON.parse(f.local['piloto:modo:v1']); } catch { return f && f.local && f.local['piloto:modo:v1']; } };
ok(foto1 && foto2 && modo(foto1) === 'manual' && modo(foto2) === 'manual', `o modo escolhido pela própria versão nova (Manual, pelo painel) continua o mesmo na anterior (${modo(foto1)} → ${modo(foto2)})`);
ok(f2.extra && f2.extra.pk && Number(f2.extra.pk.dados) >= 1, 'e conta as vendas de pokémon gravadas pela nova');
fim();
