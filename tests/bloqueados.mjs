// A trava BLOQUEADOS do hook.js é a segunda camada: mesmo que um comando entre por engano na lista fechada
// (PIH_PERMITIDOS), PIH.pedir tem que recusar com "bloqueado". Aqui injetamos cada comando sensível na lista
// fechada, só em memória, e conferimos a recusa. Sem tocar na extensão.
//   node bloqueados.mjs [pasta-da-extensao]
import path from 'node:path';
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { resolverExt } from './_ext.mjs';

const RAIZ = path.join(resolverExt(), 'src');
const SENSIVEIS = ['chat.send', 'chat.comando', 'amigo.dm.enviar', 'comercio.enviar', 'orbs.sacar', 'loja.comprar', 'passe.comprarVip'];

const armazenado = new Map();
globalThis.localStorage = { getItem: (k) => armazenado.get(k) ?? null, setItem: (k, v) => armazenado.set(k, String(v)), removeItem: (k) => armazenado.delete(k) };
globalThis.location = { origin: 'file://', href: 'https://pokeidle.io/app', host: 'pokeidle.io' };
globalThis.addEventListener = () => {};
const doc = new EventTarget(); doc.readyState = 'complete'; globalThis.document = doc;
class WSFalso extends EventTarget { constructor(url) { super(); this.url = url; this.readyState = 1; } send() {} }
globalThis.WebSocket = WSFalso;

let src = fs.readFileSync(path.join(RAIZ, 'hook.js'), 'utf8');
const marca = 'const PIH_PERMITIDOS = {';
assert.ok(src.includes(marca), 'hook.js mudou: não achei PIH_PERMITIDOS para injetar');
src = src.replace(marca, marca + SENSIVEIS.map((t) => `'${t}': (o) => ({ t: '${t}', msg: String(o.msg) }),`).join(''));
vm.runInThisContext(src, { filename: 'hook.js', importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
const PIH = globalThis.__pokeidleHunt;

let falhas = 0;
for (const t of SENSIVEIS) {
  const r = PIH.pedir({ t, msg: 'oi' }, 'teste');
  const bom = r.ok === false && /bloqueado/.test(r.motivo || '');
  console.log(`${bom ? '✅' : '❌'} ${t}: ${JSON.stringify(r)}`);
  if (!bom) falhas++;
}
// controle: sem a injeção, um comando fora das duas listas continua sendo recusado pela lista fechada
const c = PIH.pedir({ t: 'comando.que.nao.existe' }, 'teste');
console.log(`${c.ok === false ? '✅' : '❌'} controle: ${JSON.stringify(c)}`);
if (c.ok !== false) falhas++;
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO PASSOU');
process.exit(falhas ? 1 : 0);
