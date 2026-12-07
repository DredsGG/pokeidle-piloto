// O portão da extensão (padrão 4E, D-009): `npm run portao [-- <pasta-da-extensao>] [--pedido <PEDIDO.md>]`.
// Roda na sessão, sem GitHub Actions. Cada passo imprime ok/FALHOU com o motivo; sai ≠ 0 se algum falhar.
// Onde o código atual já tem ocorrências (lint, grep proibido, onMessage) a comparação é com testes/portao-base.json,
// gerada da origin/main (`node testes/portao.mjs --gerar-base`): só ocorrência NOVA falha.
//   --pedido <caminho>   o PEDIDO.md da tarefa (ou PORTAO_PEDIDO): lê as linhas "Permissão nova: <item> — <justificativa>"
//                        e decide a pasta onde grava portao.txt
//   --passos 2,3,4,5     só estes passos (para ver um passo falhar sem esperar a suíte); o portao.txt só sai VERDE se rodar os 8
//   --gerar-base         regrava testes/portao-base.json a partir da origin/main
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');
const BASE_ARQ = path.join(AQUI, 'portao-base.json');

// ---- argumentos ------------------------------------------------------------------------------
const args = process.argv.slice(2);
const opcao = (nome) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; };
const GERAR_BASE = args.includes('--gerar-base');
const PEDIDO = opcao('--pedido') || process.env.PORTAO_PEDIDO || null;
// --passos repetido ou fora de 1..8 não vale: a lista é deduplicada e só 1..8 inteiros contam como portão completo
const PASSOS = opcao('--passos') ? [...new Set(opcao('--passos').split(',').map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 8))].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7, 8];
const pos = args.filter((a, i) => !a.startsWith('--') && !['--pedido', '--passos'].includes(args[i - 1]));
const EXT = path.resolve(pos[0] || process.env.PILOTO_EXT || path.join(RAIZ, 'piloto-instalada'));

// ---- utilidades ------------------------------------------------------------------------------
const sh = (cmd, a, o = {}) => spawnSync(cmd, a, { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 28, ...o });
const git = (...a) => sh('git', a);
const temporarios = [];
const novoTmp = (nome) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), `pokeidle-portao-${nome}-`)); temporarios.push(d); return d; };
const limpar = () => { for (const d of temporarios) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* nada */ } } };
process.on('exit', limpar);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { limpar(); process.exit(130); });

function arquivos(dir, filtro = () => true) {
  const out = [];
  const anda = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) anda(p); else if (filtro(p)) out.push(p); } };
  anda(dir);
  return out.sort();
}
const rel = (dir, p) => path.relative(dir, p).split(path.sep).join('/');
const soCodigo = (p) => /\.(js|html)$/.test(p);

// a origin/main extraída numa pasta (para a linha de base e o rollback)
function extrairMain(destino) {
  const r = git('rev-parse', '--verify', 'origin/main');
  if (r.status !== 0) { git('fetch', '--depth=50', 'origin', 'main:refs/remotes/origin/main'); }
  const ok = git('rev-parse', '--verify', 'origin/main');
  if (ok.status !== 0) throw new Error('não achei origin/main (git fetch origin main)');
  const tar = spawnSync('bash', ['-c', `git archive origin/main piloto-instalada | tar -x -C "${destino}"`], { cwd: RAIZ, encoding: 'utf8' });
  if (tar.status !== 0) throw new Error('git archive falhou: ' + tar.stderr);
  return { pasta: path.join(destino, 'piloto-instalada'), sha: ok.stdout.trim() };
}

// ---- medições (as mesmas para a extensão e para a linha de base) ----------------------------------
function medirLint(dir) {
  const bin = path.join(RAIZ, 'node_modules/.bin/eslint');
  if (!fs.existsSync(bin)) throw new Error('ESLint não instalado: rode `npm ci` na raiz do repositório');
  // cwd = a pasta medida: o ESLint só olha arquivos dentro do diretório base (senão tudo vira "ignorado")
  const r = sh(bin, ['-c', path.join(AQUI, 'eslint.config.mjs'), '--format', 'json', '--no-warn-ignored', '.'], { cwd: dir });
  let j;
  try { j = JSON.parse(r.stdout); } catch { throw new Error('saída do ESLint ilegível: ' + (r.stderr || r.stdout).slice(0, 300)); }
  const cont = {};
  for (const f of j) for (const m of f.messages) {
    const k = `${rel(dir, f.filePath)}|${m.ruleId || 'parse-error'}`;
    cont[k] = (cont[k] || 0) + 1;
  }
  return cont;
}

const PROIBIDOS = [
  ['eval(', /\beval\s*\(/g],
  ['new Function', /\bnew\s+Function\b/g],
  ['innerHTML', /\binnerHTML\b/g],
  ['outerHTML =', /\bouterHTML\s*=(?!=)/g],
  ['insertAdjacentHTML', /\binsertAdjacentHTML\b/g],
  ['document.write', /\bdocument\.write(ln)?\s*\(/g],
  ['script src remoto', /<script[^>]*\ssrc\s*=\s*["']?https?:\/\/(?!pokeidle\.io)/gi],
  ['import( remoto', /\bimport\s*\(\s*(["'`])https?:\/\/(?!pokeidle\.io)/g],
  // import( dinâmico cuja origem não é a da página (`location.origin`), a da extensão (getURL) nem relativa
  ['import( de origem não provada', /\bimport\s*\(\s*(?!["'`]\.{0,2}\/|["'`]https:\/\/pokeidle\.io|`\$\{[\w.]*location\.origin\}|[\w.]*runtime\.getURL)/g],
  ['\\x em sequência', /(\\x[0-9a-fA-F]{2}){4,}/g],
  ['segredo', /(api[_-]?key|secret|passw|bearer|sessionid|ghp_|github_pat|sk-[a-z0-9]{10}|@gmail|@outlook|andremillerfleck|Users\\Admin)/gi],
];
function medirProibidos(dir) {
  const cont = {};
  for (const f of arquivos(dir, soCodigo)) {
    const txt = fs.readFileSync(f, 'utf8');
    const nome = rel(dir, f);
    for (const [rotulo, re] of PROIBIDOS) { const m = txt.match(re); if (m) cont[`${nome}|${rotulo}`] = m.length; }
    const longas = txt.split('\n').filter((l) => l.length > 2000).length;
    if (longas) cont[`${nome}|linha > 2000 caracteres`] = longas;
  }
  return cont;
}

// todo onMessage/onMessageExternal: valida o remetente e a forma da mensagem? (checagem estática, por arquivo)
function medirOnMessage(dir) {
  const cont = {};
  const detalhes = [];
  for (const f of arquivos(dir, (p) => p.endsWith('.js'))) {
    const txt = fs.readFileSync(f, 'utf8');
    const nome = rel(dir, f);
    const re = /\bonMessage(External)?\s*\.\s*addListener\s*\(/g;
    let m;
    while ((m = re.exec(txt))) {
      const ini = m.index + m[0].length;
      // o corpo: do início da função até o fechamento do addListener (parênteses balanceados)
      let prof = 1; let i = ini;
      for (; i < txt.length && prof > 0; i++) { if (txt[i] === '(') prof++; else if (txt[i] === ')') prof--; }
      const corpo = txt.slice(ini, i);
      const params = (corpo.match(/^\s*(?:async\s*)?\(?\s*([\w$]+)\s*,\s*([\w$]+)/) || []);
      const msg = params[1]; const rem = params[2];
      const linha = txt.slice(0, m.index).split('\n').length;
      const externo = Boolean(m[1]);
      const faltas = [];
      if (!msg || !rem) faltas.push('parâmetros não identificados (mensagem, remetente)');
      else {
        // origem/url só vale se for COMPARADA (=== / !== / startsWith...), não qualquer menção
        const remRe = new RegExp(`\\b${rem}\\??\\.(origin|url)\\s*(===|!==|==|!=)|(===|!==|==|!=)\\s*${rem}\\??\\.(origin|url)\\b|\\b${rem}\\??\\.(origin|url)\\??\\.(startsWith|endsWith|includes)\\s*\\(`);
        const idOk = new RegExp(`\\b${rem}\\??\\.id\\s*(===|!==|==|!=)\\s*(chrome|browser)?\\.?runtime\\.id|(chrome|browser)?\\.?runtime\\.id\\s*(===|!==|==|!=)\\s*${rem}\\??\\.id`).test(corpo);
        if (!idOk && !remRe.test(corpo)) faltas.push('não valida o remetente (sender.id === chrome.runtime.id ou origem)');
        const olha = new RegExp(`\\b${msg}\\??\\.(tipo|t|type)\\b`).test(corpo) || new RegExp(`switch\\s*\\(\\s*${msg}`).test(corpo);
        const guarda = new RegExp(`!\\s*${msg}\\b|\\b${msg}\\s*&&|typeof\\s+${msg}\\b|${msg}\\s*\\?\\.`).test(corpo);
        if (!(olha && guarda)) faltas.push('não confere a forma da mensagem antes de usar (tipo)');
        if (externo && !/runtime\.id|\.origin|\.url/.test(corpo)) faltas.push('onMessageExternal sem origem conhecida');
      }
      if (faltas.length) { cont[nome] = (cont[nome] || 0) + 1; detalhes.push(`${nome}:${linha} ${faltas.join('; ')}`); }
    }
  }
  return { cont, detalhes };
}

function lerBase() { return fs.existsSync(BASE_ARQ) ? JSON.parse(fs.readFileSync(BASE_ARQ, 'utf8')) : null; }
function novos(atual, base) {
  const out = [];
  for (const [k, n] of Object.entries(atual)) { const b = (base && base[k]) || 0; if (n > b) out.push(`${k.replace('|', ' → ')}: ${n} (base ${b})`); }
  return out;
}

// ---- --gerar-base -------------------------------------------------------------------------------
if (GERAR_BASE) {
  const tmp = novoTmp('base');
  const { pasta, sha } = extrairMain(tmp);
  const versao = JSON.parse(fs.readFileSync(path.join(pasta, 'manifest.json'), 'utf8')).version;
  const om = medirOnMessage(pasta);
  const base = {
    origem: { ref: 'origin/main', sha, versao },
    lint: medirLint(pasta),
    proibidos: medirProibidos(pasta),
    onMessage: om.cont,
    onMessageDetalhes: om.detalhes,
  };
  fs.writeFileSync(BASE_ARQ, JSON.stringify(base, null, 2) + '\n');
  console.log(`linha de base gravada: ${path.relative(RAIZ, BASE_ARQ)} (origin/main ${sha.slice(0, 7)}, versão ${versao})`);
  console.log(`  lint: ${Object.values(base.lint).reduce((a, b) => a + b, 0)} · proibidos: ${Object.values(base.proibidos).reduce((a, b) => a + b, 0)} · onMessage sem validação: ${om.detalhes.length}`);
  process.exit(0);
}

// ---- os 8 passos ----------------------------------------------------------------------------
const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
const VERSAO = manifest.version;
const resultados = []; // { n, nome, ok, motivo, pulado }
const registrar = (n, nome, ok, motivo) => {
  resultados.push({ n, nome, ok, motivo });
  console.log(`${ok ? 'ok    ' : 'FALHOU'} passo ${n} · ${nome}: ${motivo}`);
};
const semver = (v) => String(v).split('.').map((x) => parseInt(x, 10) || 0);
const maior = (a, b) => { const x = semver(a); const y = semver(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

let zipInfo = null; // { arq, extraido, sha, n }
// O zip é REPRODUZÍVEL: mesmos arquivos => mesmo sha256, em qualquer pasta e a qualquer hora. Cópia em staging com data fixa
// (SOURCE_DATE_EPOCH ou 2026-01-01 UTC), permissões fixas (644), ordem de bytes fixa, sem diretórios nem atributos extras (-X -D),
// fuso UTC (o zip grava a hora local). Mesma regra de antes: fora `src/piloto/teste-duvidas.js` e o que começa com ponto na raiz.
const DATA_FIXA = Number(process.env.SOURCE_DATE_EPOCH) || Date.UTC(2026, 0, 1) / 1000;
function montarZip() {
  if (zipInfo) return zipInfo;
  const tmp = novoTmp('zip');
  const stage = path.join(tmp, 'stage');
  fs.mkdirSync(stage);
  const lista = arquivos(EXT)
    .map((f) => rel(EXT, f))
    .filter((r) => r !== 'src/piloto/teste-duvidas.js' && !r.split('/')[0].startsWith('.'))
    .sort((a, b) => (Buffer.compare(Buffer.from(a), Buffer.from(b))));
  const quando = new Date(DATA_FIXA * 1000);
  for (const r of lista) {
    const dest = path.join(stage, r);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(EXT, r), dest);
    fs.chmodSync(dest, 0o644);
    fs.utimesSync(dest, quando, quando);
  }
  const arq = path.join(tmp, `pokeidle-piloto-v${VERSAO}.zip`);
  const z = spawnSync('zip', ['-q', '-X', '-D', '-9', arq, '-@'], { cwd: stage, input: lista.join('\n') + '\n', encoding: 'utf8', env: { ...process.env, TZ: 'UTC' } });
  if (z.status !== 0) throw new Error('zip falhou: ' + (z.stderr || z.stdout));
  const dentro = sh('unzip', ['-Z1', arq]).stdout.split('\n').filter((l) => l && !l.endsWith('/'));
  if (!dentro.includes('manifest.json')) throw new Error('manifest.json não está na raiz do zip');
  if (dentro.some((l) => l.includes('teste-duvidas'))) throw new Error('teste-duvidas.js entrou no zip');
  const extraido = path.join(tmp, 'extraido');
  fs.mkdirSync(extraido);
  const u = sh('unzip', ['-q', arq, '-d', extraido]);
  if (u.status !== 0) throw new Error('unzip falhou: ' + u.stderr);
  const sha = crypto.createHash('sha256').update(fs.readFileSync(arq)).digest('hex');
  zipInfo = { arq, extraido, sha, n: dentro.length };
  return zipInfo;
}

function passo1() {
  const z = montarZip();
  const falhas = [];
  // lint: node --check em todo .js e ESLint sem erro novo
  const js = arquivos(z.extraido, (p) => p.endsWith('.js'));
  for (const f of js) { const r = sh('node', ['--check', f]); if (r.status !== 0) falhas.push(`sintaxe: ${rel(z.extraido, f)}: ${(r.stderr || '').split('\n')[0]}`); }
  const base = lerBase();
  if (!base) falhas.push('sem testes/portao-base.json (node testes/portao.mjs --gerar-base)');
  const lint = medirLint(z.extraido);
  const nl = novos(lint, base && base.lint);
  for (const n of nl) falhas.push('ESLint novo: ' + n);
  const total = Object.values(lint).reduce((a, b) => a + b, 0);
  console.log(`       lint: ${js.length} arquivos .js com node --check; ESLint ${total} ocorrência(s) (base ${base ? Object.values(base.lint).reduce((a, b) => a + b, 0) : '?'}), ${nl.length} nova(s)`);
  // suíte inteira na cópia extraída (a mesma do zip)
  console.log(`       suíte: bash testes/rodar-tudo.sh ${z.extraido}`);
  const s = spawnSync('bash', [path.join(AQUI, 'rodar-tudo.sh'), z.extraido], { cwd: RAIZ, stdio: 'inherit', env: { ...process.env, PILOTO_EXT: z.extraido } });
  if (s.status !== 0) falhas.push(`a suíte (rodar-tudo.sh) saiu com ${s.status}`);
  return falhas.length ? { ok: false, motivo: falhas.join(' | ') } : { ok: true, motivo: `lint sem erro novo e a suíte inteira verde na cópia extraída do zip (${z.n} arquivos)` };
}

function passo2() {
  const tmp = novoTmp('ver');
  const main = extrairMain(tmp);
  const vMain = JSON.parse(fs.readFileSync(path.join(main.pasta, 'manifest.json'), 'utf8')).version;
  const falhas = [];
  if (!maior(VERSAO, vMain)) falhas.push(`versão ${VERSAO} não é maior que a da origin/main (${vMain})`);
  const c = sh('node', [path.join(AQUI, 'changelog.mjs'), EXT, '--conferir']);
  if (c.status !== 0) falhas.push('changelog.mjs --conferir: ' + ((c.stdout + c.stderr).trim().split('\n').pop() || 'falhou'));
  let tem = false;
  try { tem = Boolean(JSON.parse(fs.readFileSync(path.join(EXT, 'changelog.json'), 'utf8')).versoes[VERSAO]); } catch { /* abaixo */ }
  if (!tem) falhas.push(`changelog.json não tem a versão ${VERSAO}`);
  return falhas.length ? { ok: false, motivo: falhas.join(' | ') } : { ok: true, motivo: `${VERSAO} > ${vMain} (origin/main) e o changelog tem a versão` };
}

function superficie(m) {
  const s = new Set();
  for (const p of m.permissions || []) s.add(`permissions:${p}`);
  for (const p of m.optional_permissions || []) s.add(`optional_permissions:${p}`);
  for (const p of m.host_permissions || []) s.add(`host_permissions:${p}`);
  for (const p of m.optional_host_permissions || []) s.add(`optional_host_permissions:${p}`);
  for (const c of m.content_scripts || []) for (const x of c.matches || []) s.add(`content_scripts.matches:${x}`);
  for (const w of m.web_accessible_resources || []) {
    if (typeof w === 'string') s.add(`web_accessible_resources:${w}`);
    else { for (const r of w.resources || []) s.add(`web_accessible_resources:${r}`); for (const x of w.matches || []) s.add(`web_accessible_resources.matches:${x}`); for (const x of w.extension_ids || []) s.add(`web_accessible_resources.extension_ids:${x}`); }
  }
  const ec = m.externally_connectable;
  if (ec) { for (const x of ec.matches || []) s.add(`externally_connectable.matches:${x}`); for (const x of ec.ids || []) s.add(`externally_connectable.ids:${x}`); if (ec.accepts_tls_channel_id) s.add('externally_connectable.accepts_tls_channel_id'); }
  return s;
}
function justificativas() {
  const out = new Map();
  if (!PEDIDO || !fs.existsSync(PEDIDO)) return out;
  for (const l of fs.readFileSync(PEDIDO, 'utf8').split('\n')) {
    const m = l.match(/^\s*[-*]?\s*Permissão nova:\s*`?([^—–`]+?)`?\s+[—–]\s+(\S.{4,})$/); // o separador é o travessão do PEDIDO (— ou –), não hífen
    if (m) out.set(m[1].trim(), m[2].trim());
  }
  return out;
}
function passo3() {
  const tmp = novoTmp('sup');
  const main = extrairMain(tmp);
  const antes = superficie(JSON.parse(fs.readFileSync(path.join(main.pasta, 'manifest.json'), 'utf8')));
  const agora = superficie(manifest);
  const novosItens = [...agora].filter((x) => !antes.has(x)).sort();
  const saiu = [...antes].filter((x) => !agora.has(x)).sort();
  const just = justificativas();
  const semJust = novosItens.filter((x) => { const valor = x.split(':').slice(1).join(':'); return !(just.has(x) || just.has(valor)); });
  if (saiu.length) console.log(`       saíram da superfície (ok): ${saiu.join(', ')}`);
  if (semJust.length) return { ok: false, motivo: `item novo sem "Permissão nova: <item> — <justificativa>" no PEDIDO${PEDIDO ? ` (${PEDIDO})` : ' (use --pedido ou PORTAO_PEDIDO)'}: ${semJust.join(', ')}` };
  return { ok: true, motivo: novosItens.length ? `${novosItens.length} item(ns) novo(s), todos justificados no PEDIDO: ${novosItens.join(', ')}` : `sem item novo contra a origin/main (${antes.size} itens na superfície)` };
}

function passo4() {
  const base = lerBase();
  if (!base) return { ok: false, motivo: 'sem testes/portao-base.json' };
  const atual = medirProibidos(EXT);
  const nv = novos(atual, base.proibidos);
  const total = Object.values(atual).reduce((a, b) => a + b, 0);
  const totalBase = Object.values(base.proibidos).reduce((a, b) => a + b, 0);
  return nv.length ? { ok: false, motivo: 'ocorrência nova: ' + nv.join(' | ') } : { ok: true, motivo: `sem ocorrência nova (${total} no total; base ${totalBase} da origin/main ${String(base.origem.sha).slice(0, 7)})` };
}

function passo5() {
  const base = lerBase();
  if (!base) return { ok: false, motivo: 'sem testes/portao-base.json' };
  const om = medirOnMessage(EXT);
  const nv = novos(om.cont, base.onMessage);
  const todos = (fs.readdirSync(EXT) && arquivos(EXT, (p) => p.endsWith('.js')).reduce((n, f) => n + (fs.readFileSync(f, 'utf8').match(/\bonMessage(External)?\s*\.\s*addListener\s*\(/g) || []).length, 0));
  if (nv.length) { const arqs = Object.keys(om.cont).filter((k) => om.cont[k] > (base.onMessage[k] || 0)); return { ok: false, motivo: 'listener novo sem validar remetente/forma: ' + om.detalhes.filter((d) => arqs.some((k) => d.startsWith(k + ':'))).join(' | ') }; }
  return { ok: true, motivo: `${todos} listener(s) de onMessage, ${om.detalhes.length} sem validação completa (todos na linha de base)` };
}

function passoTeste(arqTeste, extraEnv = {}) {
  const r = spawnSync('node', [path.join(AQUI, arqTeste), EXT], { cwd: RAIZ, encoding: 'utf8', env: { ...process.env, DREDS_TESTE: '1', ...extraEnv }, maxBuffer: 1 << 28 });
  const saida = (r.stdout || '') + (r.stderr || '');
  process.stdout.write(saida.split('\n').map((l) => '       ' + l).join('\n') + '\n');
  const falhou = saida.split('\n').filter((l) => /^FALHOU/.test(l));
  return r.status === 0 ? { ok: true, motivo: `${arqTeste} passou (${(saida.match(/^ok /gm) || []).length} verificações)` } : { ok: false, motivo: `${arqTeste} saiu com ${r.status}${falhou.length ? ': ' + falhou.slice(0, 3).join(' | ') : ''}` };
}
function passo6() { return passoTeste('sw-morto.mjs'); }
function passo7() {
  const tmp = novoTmp('ant');
  const main = extrairMain(tmp);
  return passoTeste('storage-rollback.mjs', { PILOTO_EXT_ANTERIOR: main.pasta });
}

function passo8() {
  const z = montarZip();
  const linha = `ZIP ${VERSAO} sha256=${z.sha} arquivos=${z.n}`;
  console.log('       ' + linha);
  return { ok: true, motivo: linha, zip: linha };
}

const PASSO_FN = { 1: ['lint e suíte na cópia exata', passo1], 2: ['versão e changelog', passo2], 3: ['diff de superfície', passo3], 4: ['grep proibido', passo4], 5: ['onMessage valida remetente e forma', passo5], 6: ['service worker morto no meio', passo6], 7: ['rollback seguro do storage', passo7], 8: ['sha256 do zip', passo8] };
let linhaZip = '';
console.log(`PORTÃO ${path.basename(EXT)} ${VERSAO} · pasta ${EXT}${PEDIDO ? ` · pedido ${PEDIDO}` : ''}`);
const inicio = Date.now();
for (const n of PASSOS) {
  const [nome, fn] = PASSO_FN[n];
  console.log(`\n== passo ${n}: ${nome}`);
  let r;
  try { r = fn(); } catch (e) { r = { ok: false, motivo: 'erro no passo: ' + (e && e.message ? e.message : e) }; }
  if (r.zip) linhaZip = r.zip;
  registrar(n, nome, r.ok, r.motivo);
}

// ---- resumo e portao.txt ------------------------------------------------------------------------
const completo = PASSOS.join(',') === '1,2,3,4,5,6,7,8';
const falhas = resultados.filter((r) => !r.ok);
const verde = completo && falhas.length === 0;
console.log('\n== resumo');
for (const r of resultados) console.log(`${r.ok ? 'ok    ' : 'FALHOU'} passo ${r.n} · ${r.nome}`);
const fim = `PORTAO ${completo ? (verde ? 'VERDE' : 'VERMELHO') : 'PARCIAL'}: ${resultados.length - falhas.length} de ${resultados.length} passos ok${completo ? '' : ' (execução parcial: --passos, não vale como portão)'} · ${Math.round((Date.now() - inicio) / 1000)}s`;
console.log(fim);

function pastaDoPortaoTxt() {
  if (PEDIDO) return path.dirname(path.resolve(PEDIDO));
  const dirs = fs.existsSync(path.join(RAIZ, 'propostas')) ? fs.readdirSync(path.join(RAIZ, 'propostas')).filter((d) => /-codigo-/.test(d)).sort() : [];
  return dirs.length ? path.join(RAIZ, 'propostas', dirs[dirs.length - 1]) : null;
}
if (completo && EXT === path.join(RAIZ, 'piloto-instalada')) { // só a extensão real grava portao.txt (cópias de demonstração não)
  const pasta = pastaDoPortaoTxt();
  if (pasta) {
    const head = git('rev-parse', 'HEAD').stdout.trim();
    const sujo = git('status', '--porcelain', '--', 'piloto-instalada', 'testes').stdout.trim();
    const corpo = [
      `HEAD ${head}`,
      `DATA ${new Date().toISOString()}`,
      `VERSAO ${VERSAO}`,
      `ARVORE ${sujo ? 'com mudança não commitada em piloto-instalada/ ou testes/ (o hook compara com o conteúdo testado)' : 'limpa'}`,
      ...resultados.map((r) => `${r.ok ? 'ok' : 'FALHOU'} passo ${r.n} ${r.nome}: ${r.motivo}`),
      linhaZip,
      fim,
      '',
    ].join('\n');
    fs.writeFileSync(path.join(pasta, 'portao.txt'), corpo);
    console.log(`gravado: ${path.relative(RAIZ, path.join(pasta, 'portao.txt'))}`);
  }
}
process.exit(verde ? 0 : 1);
