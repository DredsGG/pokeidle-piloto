// Passo 6 do portão: o service worker morre no MEIO de cada fluxo de mensagem do sw.js e o estado volta.
// Para cada chave de ACOES (lida do sw.js da extensão testada): manda a mensagem, derruba o service worker na hora
// (CDP ServiceWorker.stopAllWorkers) COM O PEDIDO EM VOO (a conclusão do IndexedDB e do chrome.storage é atrasada ~1,5 s
// no worker vivo, e o worker é morto aos 0,4 s), exige que o chamador receba falha, que um worker novo responda o
// reenvio com dados e, nos fluxos que gravam, que o registro fique ausente ou exato (nunca pela metade), que o gravado
// antes continue com o conteúdo exato e que o reenvio chegue ao conteúdo do gabarito. Uma chave nova em ACOES sem linha na tabela abaixo reprova o teste: o fluxo novo tem
// que decidir o que checar.
//   node sw-morto.mjs [pasta-da-extensao]
import fs from 'node:fs';
import path from 'node:path';
import { EXT, ok, fim, cenario, sleep } from './_preso.mjs';

const AGORA = Date.now();
const BALDE = Math.floor(AGORA / 3600000);
const ANUNCIO = 424242;
// Fluxos que GRAVAM no IndexedDB: loja, duas chaves (k0 grava sem morte e vira o gabarito; k1 grava com o worker morrendo
// no meio), a mensagem, como achar o registro e quais campos são só a chave (ignorados na comparação do conteúdo exato).
const GRAVA = {
  'historico:gravar': { loja: 'amostras', k: [300, 301], msg: (k) => ({ tipo: 'historico:gravar', amostras: [{ itemId: k, balde: BALDE, minGold: 1000, anuncios: 1, unidades: 1 }] }), acha: (r, k) => r.itemId === k, ignorar: ['itemId'] },
  'alerta:registrar': { loja: 'alertas', k: [ANUNCIO, ANUNCIO + 1], msg: (k) => ({ tipo: 'alerta:registrar', alerta: { anuncioId: k, itemId: 300, nome: 'Fire Stone', preco: 1000, qtd: 1, em: AGORA, tipo: 'item' } }), acha: (r, k) => r.anuncioId === k, ignorar: ['chave', 'anuncioId'] },
  'minhasVendas:guardar': { loja: 'minhasVendas', k: ['sw-1', 'sw-2'], msg: (k) => ({ tipo: 'minhasVendas:guardar', vendas: [{ id: k, em: AGORA, tipo: 'item', nome: 'Fire Stone', qtd: 1, bruto: 10, liquido: 9, moeda: 'gold' }] }), acha: (r, k) => r.id === k, ignorar: ['id'] },
  'diarias:guardar': { loja: 'diariasPokemon', k: [3, 4], msg: (k) => ({ tipo: 'diarias:guardar', diarias: [{ pokemonId: k, dias: 1, diaria: 100 }] }), acha: (r, k) => r.pokemonId === k, ignorar: ['pokemonId'] },
  'vendasPokemon:guardar': { loja: 'vendasPokemon', k: ['sw-pk-1', 'sw-pk-2'], msg: (k) => ({ tipo: 'vendasPokemon:guardar', vendas: [{ chave: k, preco: 1000, em: AGORA }] }), acha: (r, k) => r.chave === k, ignorar: ['chave'] },
};
// Fluxos que mexem só no chrome.storage: o conteúdo exato conferido depois da morte (chave, valor esperado)
const STORAGE_EXATO = {
  'upd:dispensar': { area: 'local', chave: 'piloto:update', confere: (v) => v && v.acabouDe === null },
  'avisos:vistos': { area: 'local', chave: 'radar:naoVistos', confere: (v) => Array.isArray(v) && v.length === 0 },
};
// chave → { msg, pular?, semMeio? }. Todo fluxo do sw.js tem que estar aqui (senão o teste reprova).
const FLUXOS = {
  'historico:gravar': { msg: GRAVA['historico:gravar'].msg(300) },
  'historico:resumo': { msg: { tipo: 'historico:resumo', itemIds: [300], agora: AGORA } },
  'historico:limpar': { msg: { tipo: 'historico:limpar' } },
  'alerta:registrar': { msg: GRAVA['alerta:registrar'].msg(ANUNCIO) },
  'alerta:atualizar': { msg: { tipo: 'alerta:atualizar', chave: 1, campos: {} } },
  'alertas:listar': { msg: { tipo: 'alertas:listar', limite: 10 } },
  'alertas:recentes': { msg: { tipo: 'alertas:recentes' } },
  'alertas:csv': { msg: { tipo: 'alertas:csv' } },
  'sorteios:metricas': { msg: { tipo: 'sorteios:metricas' } },
  'minhasVendas:guardar': { msg: GRAVA['minhasVendas:guardar'].msg('sw-1') },
  'diarias:guardar': { msg: GRAVA['diarias:guardar'].msg(3) },
  'lucro:resumo': { msg: { tipo: 'lucro:resumo' } },
  'lucro:csv': { msg: { tipo: 'lucro:csv' } },
  'vendasPokemon:guardar': { msg: GRAVA['vendasPokemon:guardar'].msg('sw-pk-1') },
  'vendasPokemon:contar': { msg: { tipo: 'vendasPokemon:contar' } },
  'vendasPokemon:csv': { msg: { tipo: 'vendasPokemon:csv' } },
  'avisos:vistos': { msg: { tipo: 'avisos:vistos' } },
  'aviso:resolvido': { msg: { tipo: 'aviso:resolvido', anuncioId: ANUNCIO } },
  'notificar': { msg: { tipo: 'notificar', titulo: 'sw-morto', mensagem: 'teste', anuncioId: ANUNCIO } },
  'acordado': { msg: { tipo: 'acordado', ligar: false } },
  'voto:abrir': { msg: { tipo: 'voto:abrir', url: 'https://example.invalid/' }, semMeio: 'URL fora do topidle.com: responde null sem tocar em storage nem IndexedDB, não há "meio" para atrasar' },
  'plateia:abrir': { msg: { tipo: 'plateia:abrir', plataformas: [] }, semMeio: 'sem plataformas: responde [] sem tocar em storage nem IndexedDB, não há "meio" para atrasar' },
  'upd:checar': { msg: { tipo: 'upd:checar', minMs: 999999999 } },
  'upd:aplicar': { pular: 'aplica a atualização (pode recarregar a extensão de verdade): fora do teste de morte do worker' },
  'upd:dispensar': { msg: { tipo: 'upd:dispensar', limparAviso: true } },
  'voto:fechar': { msg: { tipo: 'voto:fechar' } },
};

// as chaves de ACOES do sw.js testado
const sw = fs.readFileSync(path.join(EXT, 'src/sw.js'), 'utf8');
const ini = sw.indexOf('const ACOES = {');
const fimBloco = sw.indexOf('\n};', ini);
const chaves = [...sw.slice(ini, fimBloco).matchAll(/^ {2}(?:'([A-Za-z0-9:._-]+)'|([A-Za-z0-9_]+)):\s*(?:async\b|\(|[A-Za-z_])/gm)].map((m) => m[1] || m[2]);
console.log(`ACOES do sw.js: ${chaves.length} fluxos`);
const semLinha = chaves.filter((k) => !FLUXOS[k]);
const sobra = Object.keys(FLUXOS).filter((k) => !chaves.includes(k));
ok(chaves.length >= 20, `achei os fluxos de mensagem do sw.js (${chaves.length})`);
ok(semLinha.length === 0, `todo fluxo do sw.js tem linha neste teste${semLinha.length ? ' (faltam: ' + semLinha.join(', ') + ')' : ''}`);
if (sobra.length) console.log(`nota: linhas sem fluxo no sw.js (removido?): ${sobra.join(', ')}`);

// atrasa a conclusão do IndexedDB e do chrome.storage no worker VIVO: a resposta do fluxo só sai ~1,5 s depois do envio,
// e o teste mata o worker nessa janela. O worker novo (depois da morte) vem sem o atraso.
function instalarAtraso(ms) {
  const atrasaEvento = (proto, nome) => {
    Object.defineProperty(proto, nome, { configurable: true, get() { return this['__f_' + nome]; }, set(fn) { this['__f_' + nome] = fn; if (typeof fn === 'function') this.addEventListener(nome.slice(2), (e) => setTimeout(() => fn.call(this, e), ms)); } });
  };
  atrasaEvento(IDBRequest.prototype, 'onsuccess');
  atrasaEvento(IDBTransaction.prototype, 'oncomplete');
  const atrasaPromessa = (obj, nomes) => {
    for (const n of nomes) {
      const f = obj && obj[n];
      if (typeof f !== 'function') continue;
      obj[n] = function (...a) { return new Promise((res, rej) => setTimeout(() => { try { Promise.resolve(f.apply(this, a)).then(res, rej); } catch (e) { rej(e); } }, ms)); };
    }
  };
  atrasaPromessa(chrome.storage.local, ['get', 'set', 'remove']);
  atrasaPromessa(chrome.storage.session, ['get', 'set', 'remove']);
  atrasaPromessa(chrome.notifications, ['create']);
}
async function lerLoja(loja) {
  const dbs = await indexedDB.databases();
  if (!dbs.length) throw new Error('o banco do worker não existe mais');
  const db = await new Promise((res, rej) => { const q = indexedDB.open(dbs[0].name); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const todos = await new Promise((res, rej) => { const t = db.transaction(loja); const g = t.objectStore(loja).getAll(); g.onsuccess = () => res(g.result); g.onerror = () => rej(g.error); });
  db.close();
  return todos;
}
// toda espera tem prazo: um worker que perde o estado não pode pendurar o teste (a mutação precisa REPROVAR, não travar)
const prazo = (p, ms = 20000) => Promise.race([p, sleep(ms).then(() => { throw new Error(`sem resposta em ${ms / 1000} s`); })]);
const sem = (reg, campos) => { const c = { ...reg }; for (const k of campos) delete c[k]; return c; };

const r = await cenario({
  nome: 'service worker morto no meio de cada fluxo', itens: {}, presos: {}, oferta: [], modo: 'manual', maxMs: 1000,
  extra: async (page, rec, ctx) => {
    const cdp = await ctx.newCDPSession(page);
    const contextos = [];
    cdp.on('Runtime.executionContextCreated', (e) => contextos.push(e.context));
    await cdp.send('Runtime.enable');
    await cdp.send('ServiceWorker.enable');
    await sleep(800);
    const ext = contextos.find((c) => /^chrome-extension:/.test(c.origin || ''));
    if (!ext) return { semMundoDaExtensao: true };
    // manda do mundo isolado do content script (o mesmo caminho da ponte); { r } com a resposta, ou { rejeitou }
    const enviar = async (msg) => {
      const x = await prazo(cdp.send('Runtime.evaluate', {
        contextId: ext.id, awaitPromise: true, returnByValue: true,
        expression: `chrome.runtime.sendMessage(${JSON.stringify(msg)}).then((r) => ({ r }), (e) => ({ rejeitou: String(e && e.message || e) }))`,
      }), 30000).catch((e) => ({ exceptionDetails: { text: String(e.message) } }));
      return x.exceptionDetails ? { rejeitou: x.exceptionDetails.text } : x.result.value;
    };
    const workerVivo = async () => { for (const w of ctx.serviceWorkers()) { try { await prazo(w.evaluate(() => 1), 5000); return w; } catch { /* worker morto */ } } return null; };
    const acordar = async () => { for (let i = 0; i < 5; i++) { const x = await enviar({ tipo: 'alertas:recentes' }); if (x && x.r && 'dados' in x.r) break; await sleep(500); } return workerVivo(); };
    const resultados = {};
    for (const [chave, f] of Object.entries(FLUXOS)) {
      if (f.pular) { resultados[chave] = { pulado: f.pular }; continue; }
      const v = { problemas: [] };
      resultados[chave] = v;
      try { await testarFluxo(chave, f, v); } catch (e) { v.problemas.push(`erro no teste do fluxo: ${e && e.message ? e.message : e}`); v.duranteMorte = v.duranteMorte || 'erro'; v.trocou = v.trocou ?? false; v.reenvioComDados = v.reenvioComDados ?? false; }
    }
    return resultados;

    async function testarFluxo(chave, f, v) {
      const g = GRAVA[chave];
      // gabarito do conteúdo exato: grava k0 sem morte e lê a loja pelo próprio IndexedDB do worker
      let gabarito = null;
      if (g) {
        const w = await acordar();
        const x = await enviar(g.msg(g.k[0]));
        if (!(x && x.r && 'dados' in x.r)) v.problemas.push(`gabarito: a gravação normal não respondeu com dados (${JSON.stringify(x)})`);
        gabarito = (await prazo(w.evaluate(lerLoja, g.loja))).filter((reg) => g.acha(reg, g.k[0])).map((reg) => sem(reg, g.ignorar));
        if (gabarito.length !== 1) v.problemas.push(`gabarito: esperava 1 registro de ${g.k[0]} em ${g.loja}, vieram ${gabarito.length}`);
      }
      // 1) worker vivo, marcado e com atraso; manda o fluxo (k1 nos que gravam) e NÃO espera a resposta
      const w0 = await acordar();
      const marca = `m${Math.random().toString(36).slice(2, 8)}`;
      await prazo(w0.evaluate((m) => { globalThis.__vivo = m; }, marca), 8000);
      if (!f.semMeio) await prazo(w0.evaluate(instalarAtraso, 1500), 8000);
      const msg = g ? g.msg(g.k[1]) : f.msg;
      const emVoo = enviar(msg);
      await sleep(f.semMeio ? 0 : 400);
      // 2) mata o worker com o pedido em voo
      await cdp.send('ServiceWorker.stopAllWorkers').catch(() => {});
      const durante = await Promise.race([emVoo, sleep(10000).then(() => ({ travou: true }))]);
      v.duranteMorte = durante.travou ? 'travou' : durante.rejeitou ? 'rejeitou' : 'respondeu';
      v.detalheMorte = durante.travou ? '' : durante.rejeitou ? durante.rejeitou.slice(0, 70) : JSON.stringify(durante.r).slice(0, 70);
      // 3) o próximo pedido acorda um worker NOVO
      const w1 = await acordar();
      v.trocou = Boolean(w1) && (await prazo(w1.evaluate(() => globalThis.__vivo ?? null), 8000)) !== marca;
      // 4) conteúdo exato depois da morte e depois do reenvio
      if (g) {
        const depois = (await prazo(w1.evaluate(lerLoja, g.loja))).filter((reg) => g.acha(reg, g.k[1])).map((reg) => sem(reg, g.ignorar));
        v.aposMorte = depois.length === 0 ? 'ausente' : (depois.every((d) => JSON.stringify(d) === JSON.stringify(gabarito[0])) ? 'exato' : 'MEIA-GRAVAÇÃO');
        const antigo = (await prazo(w1.evaluate(lerLoja, g.loja))).filter((reg) => g.acha(reg, g.k[0])).map((reg) => sem(reg, g.ignorar));
        v.gabaritoIntacto = antigo.length === 1 && JSON.stringify(antigo[0]) === JSON.stringify(gabarito[0]);
      }
      const reenvio = await enviar(msg);
      v.reenvioComDados = Boolean(reenvio && reenvio.r && 'dados' in reenvio.r && !('erro' in reenvio.r));
      v.resposta = JSON.stringify(reenvio && (reenvio.r || reenvio)).slice(0, 80);
      if (g) {
        const w2 = await workerVivo();
        const final = (await prazo(w2.evaluate(lerLoja, g.loja))).filter((reg) => g.acha(reg, g.k[1])).map((reg) => sem(reg, g.ignorar));
        v.reenvioExato = final.length >= 1 && final.every((d) => JSON.stringify(d) === JSON.stringify(gabarito[0]));
        v.copias = final.length;
      }
      if (chave === 'historico:limpar') { const w2 = await workerVivo(); v.limpou = (await prazo(w2.evaluate(lerLoja, 'amostras'))).length === 0; }
      if (STORAGE_EXATO[chave]) { const se = STORAGE_EXATO[chave]; const w2 = await workerVivo(); const val = (await w2.evaluate(({ a, c }) => chrome.storage[a].get(c), { a: se.area, c: se.chave }))[se.chave]; v.storageExato = Boolean(se.confere(val)); }
    }
  },
});

const res = r.extra || {};
ok(!res.semMundoDaExtensao, 'achei o mundo isolado da extensão na aba do jogo falso');
for (const [chave, v] of Object.entries(res)) {
  if (chave === 'semMundoDaExtensao') continue;
  if (v.pulado) { console.log(`pulo ${chave}: ${v.pulado}`); continue; }
  const f = FLUXOS[chave];
  for (const p of v.problemas) ok(false, `${chave}: ${p}`);
  if (f.semMeio) console.log(`nota ${chave}: ${f.semMeio}`);
  else ok(v.duranteMorte === 'rejeitou', `${chave}: o worker morreu com o pedido EM VOO e o chamador recebeu falha (${v.duranteMorte}: ${v.detalheMorte})`);
  ok(v.trocou, `${chave}: quem responde depois é um worker novo (o marcador em memória sumiu)`);
  ok(v.reenvioComDados, `${chave}: o reenvio é respondido com dados, não com erro (${v.resposta})`);
  if (v.aposMorte !== undefined) {
    ok(v.aposMorte !== 'MEIA-GRAVAÇÃO', `${chave}: depois da morte o registro está ${v.aposMorte} (nunca pela metade)`);
    ok(v.gabaritoIntacto, `${chave}: o que foi gravado antes da morte continua com o conteúdo exato`);
    ok(v.reenvioExato, `${chave}: depois do reenvio o registro tem o conteúdo exato do gabarito${v.copias > 1 ? ` (⚠️ ${v.copias} cópias: o reenvio duplica)` : ''}`);
  }
  if (v.limpou !== undefined) ok(v.limpou, `${chave}: depois do reenvio a loja de amostras está vazia`);
  if (v.storageExato !== undefined) ok(v.storageExato, `${chave}: o chrome.storage tem o valor esperado depois da morte e do reenvio`);
}
fim();
