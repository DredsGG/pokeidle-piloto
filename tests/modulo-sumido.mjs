// Issue #11 (1.54.6): o jogo tirou `shared/herdar-golpes-orre.mjs` (404 na 1.528.7) e o carregarJogo()
// rejeitava inteiro (Promise.all + import sem catch): hunt, caçadas, rotina e venda por nota paravam.
// Aqui o jogo falso devolve 404 para um módulo por vez e conferimos, na extensão de verdade:
//   A) o módulo que o jogo aposentou (herdar-golpes-orre): o catálogo monta igual ao de referência;
//   B) um módulo opcional (tm-elemental): carrega, vira aviso na Saúde, Saúde sem falha dele;
//   C) um módulo essencial (cooldown-golpes): erro claro, e a Saúde acusa (falha visível).
//   D) mistico (a Guarda depende): a Saúde acusa, não vira aviso.
//   node modulo-sumido.mjs [pasta-da-extensao]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { resolverExt, perfilTemp, canal } from './_ext.mjs';
const AQUI = path.dirname(new URL(import.meta.url).pathname);
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const EXT = resolverExt();
const FAKE = path.resolve(AQUI, 'fake');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// toda espera tem prazo: a mutação precisa REPROVAR, não pendurar o teste
const prazo = (p, ms = 40000) => Promise.race([p, sleep(ms).then(() => { throw new Error(`sem resposta em ${ms / 1000} s`); })]);

let falhou = 0;
const ok = (c, msg) => { console.log(`${c ? 'ok  ' : 'FALHOU'} ${msg}`); if (!c) falhou++; };

const sumidos = new Set();
const ctx = await chromium.launchPersistentContext(perfilTemp(), {
  channel: canal(), headless: true, viewport: { width: 1000, height: 700 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
await ctx.route('https://pokeidle.io/**', async (route) => {
  const u = new URL(route.request().url());
  const arq = u.pathname === '/app' ? 'app.html' : u.pathname.slice(1);
  const p = path.join(FAKE, arq);
  if (!sumidos.has(arq) && fs.existsSync(p)) {
    const tipo = p.endsWith('.mjs') || p.endsWith('.js') ? 'text/javascript' : p.endsWith('.json') ? 'application/json' : p.endsWith('.css') ? 'text/css' : p.endsWith('.png') ? 'image/png' : 'text/html';
    return route.fulfill({ status: 200, contentType: tipo, body: fs.readFileSync(p) });
  }
  return route.fulfill({ status: 404, body: 'nao tem' });
});
await ctx.routeWebSocket('wss://pokeidle.io/ws', () => {});
await ctx.addInitScript(() => { try { localStorage.setItem('piloto:dev:semGuia', '1'); } catch {} });

/** Abre o jogo falso com os módulos de `fora` dando 404 e roda carregarJogo + a Saúde. */
async function cenario(fora) {
  sumidos.clear(); for (const f of fora) sumidos.add(f);
  const page = await ctx.newPage();
  await page.goto('https://pokeidle.io/app');
  await prazo(page.waitForFunction(() => window.__pokeidleHunt && window.__pokeidleHunt.carregarJogo && window.__pokeidleHunt.saude, null, { timeout: 30000 }));
  const r = await prazo(page.evaluate(async () => {
    const PIH = window.__pokeidleHunt;
    const out = {};
    try {
      const j = await PIH.carregarJogo();
      const esp = [...j.especies.values()];
      // impressão digital do catálogo: espécies, golpes (nome/cooldown), megas e Outland
      const dig = esp.map((e) => `${e.pokeId}:${e.name}:${(e.attacks || []).map((a) => `${a.name}/${a.cooldown ?? a.cd ?? ''}`).join(',')}`).sort().join('|');
      let h = 0; for (let i = 0; i < dig.length; i++) h = (h * 31 + dig.charCodeAt(i)) | 0;
      out.catalogo = { n: esp.length, megas: esp.filter((e) => /mega/i.test(e.name || '') || e.mega).length, hash: h };
    } catch (e) { out.erro = String((e && e.message) || e); }
    out.avisosDoJogo = [...(PIH.avisosDoJogo || [])];
    const s = await PIH.saude.rodar();
    out.saude = { ok: s.ok, avisos: s.avisos, falhas: s.falhas };
    return out;
  }, null), 90000);
  await page.close();
  return r;
}

const base = await cenario([]);
ok(!base.erro && base.catalogo?.n > 0, `referência (nada some): catálogo monta (${JSON.stringify(base.catalogo)})`);
ok(!base.saude.falhas.some((f) => /^módulo |^catálogo do jogo: módulo essencial/.test(f)), `referência: a Saúde não acusa módulo nem catálogo (${JSON.stringify(base.saude.falhas.filter((f) => /^módulo |^catálogo do jogo: módulo essencial/.test(f)))})`);

// A) o módulo que o jogo aposentou: 404 e nada muda
const a = await cenario(['shared/herdar-golpes-orre.mjs']);
ok(!a.erro, `A) 404 em herdar-golpes-orre: carregarJogo resolve (${a.erro || 'sem erro'})`);
ok(JSON.stringify(a.catalogo) === JSON.stringify(base.catalogo), `A) catálogo igual ao de referência (Outland, megas, golpes): ${JSON.stringify(a.catalogo)} vs ${JSON.stringify(base.catalogo)}`);
ok(!(a.saude.falhas || []).some((f) => /orre/i.test(f)), `A) a Saúde não acusa o módulo que o jogo tirou (${JSON.stringify((a.saude.falhas || []).filter((f) => /orre/i.test(f)))})`);
ok(!(a.saude.falhas || []).some((f) => /^módulo |^catálogo do jogo: módulo essencial/.test(f)), 'A) a Saúde sem falha de módulo nem de catálogo');

// B) opcional: o passo é pulado, vira aviso, não é falha
const b = await cenario(['shared/tm-elemental.mjs']);
ok(!b.erro && b.catalogo?.n === base.catalogo?.n, `B) 404 em tm-elemental (opcional): carregarJogo resolve, catálogo com ${b.catalogo?.n} espécies (${b.erro || 'sem erro'})`);
ok(b.avisosDoJogo.some((x) => /tm-elemental/.test(x)), `B) aviso da carga: ${JSON.stringify(b.avisosDoJogo)}`);
ok((b.saude.avisos || []).some((x) => /tm-elemental/.test(x)), `B) aviso na Saúde: ${JSON.stringify(b.saude.avisos)}`);
ok(!b.saude.falhas.some((f) => /tm-elemental/.test(f)), 'B) a Saúde não trata o opcional como falha');

// C) essencial: erro claro, falha visível, nunca catálogo errado em silêncio
const c = await cenario(['shared/cooldown-golpes.mjs']);
ok(/essencial.*cooldown-golpes/.test(c.erro || ''), `C) 404 em cooldown-golpes (essencial): erro claro (${c.erro})`);
ok(!c.catalogo, 'C) nenhum catálogo montado em silêncio');
ok((c.saude.falhas || []).some((f) => /cooldown-golpes/.test(f)), `C) a Saúde acusa o módulo essencial: ${JSON.stringify(c.saude.falhas.filter((f) => /cooldown/.test(f)))}`);
ok(c.saude.ok === false, 'C) relatório da Saúde com ok: false');

// D) mistico: a Guarda depende dele (guarda.js: sem ele pronto:false), então é essencial na Saúde
const d = await cenario(['shared/mistico.mjs']);
ok((d.saude.falhas || []).some((f) => /mistico/.test(f)), `D) a Saúde acusa mistico (essencial para a Guarda): ${JSON.stringify((d.saude.falhas || []).filter((f) => /mistico/.test(f)))}`);
ok(!(d.saude.avisos || []).some((x) => /mistico/.test(x)), 'D) mistico não é rebaixado a aviso');

await ctx.close();
console.log(falhou ? `\nmodulo-sumido: ${falhou} FALHA(S)` : '\nmodulo-sumido: tudo ok');
process.exit(falhou ? 1 : 0);
