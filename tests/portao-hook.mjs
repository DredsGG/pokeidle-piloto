// Hook Stop do projeto (D-009): bloqueia o fim do turno ("pronto") enquanto houver mudança em piloto-instalada/ ou
// testes/ em relação à origin/main sem um propostas/*/portao.txt VERDE para o conteúdo atual. Turno sem mudança de
// código não é bloqueado. O portao.txt guarda o HEAD em que o portão rodou: vale se desde esse HEAD (e no working
// tree) nada mudou em piloto-instalada/ ou testes/ (o próprio portao.txt é commitado depois, e isso muda o HEAD
// sem mudar o código testado).
//   saída: JSON {"decision":"block","reason":"..."} quando bloqueia; vazio e exit 0 quando libera.
//   PORTAO_LIBERAR=1 libera à força (emergência; não use para dizer "pronto").
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...a) => { const r = spawnSync('git', a, { cwd: RAIZ, encoding: 'utf8' }); return { status: r.status === null ? 1 : r.status, stdout: r.stdout || '', stderr: r.stderr || '' }; };
const CODIGO = ['piloto-instalada', 'testes'];

function decidir() {
  if (process.env.PORTAO_LIBERAR === '1') return { libera: true, motivo: 'PORTAO_LIBERAR=1' };
  const base = git('rev-parse', '--verify', 'origin/main');
  if (base.status !== 0) return { libera: false, motivo: 'sem origin/main para comparar: faça git fetch origin main' };
  const diff = git('diff', '--name-only', 'origin/main', '--', ...CODIGO);
  const novos = git('ls-files', '--others', '--exclude-standard', '--', ...CODIGO);
  const sujo = git('status', '--porcelain', '--', ...CODIGO);
  for (const [nome, r] of [['git diff origin/main', diff], ['git ls-files', novos], ['git status', sujo]]) {
    if (r.status !== 0) return { libera: false, motivo: `${nome} falhou (${(r.stderr || '').trim().split('\n')[0]}): não dá para saber se o código mudou` };
  }
  if (!diff.stdout.trim() && !novos.stdout.trim() && !sujo.stdout.trim()) return { libera: true, motivo: 'sem mudança de código desde a origin/main' };
  const recusas = [];
  const pastas = fs.existsSync(path.join(RAIZ, 'propostas')) ? fs.readdirSync(path.join(RAIZ, 'propostas')) : [];
  for (const d of pastas) {
    const f = path.join(RAIZ, 'propostas', d, 'portao.txt');
    if (!fs.existsSync(f)) continue;
    const onde = path.join('propostas', d, 'portao.txt');
    const txt = fs.readFileSync(f, 'utf8');
    const head = (txt.match(/^HEAD ([0-9a-f]{40})/m) || [])[1];
    if (!head) { recusas.push(`${onde}: sem linha HEAD`); continue; }
    if (!/^PORTAO VERDE/m.test(txt) || /^FALHOU /m.test(txt)) { recusas.push(`${onde}: não está verde`); continue; }
    // o portão tem que ter rodado os 8 passos, cada um uma vez, todos ok
    const faltam = [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => (txt.match(new RegExp(`^ok passo ${n} `, 'gm')) || []).length !== 1);
    if (faltam.length) { recusas.push(`${onde}: passos ${faltam.join(', ')} ausentes ou repetidos (precisa 1 a 8, uma vez cada)`); continue; }
    // o HEAD testado tem que existir neste clone e o código não pode ter mudado desde ele
    if (git('cat-file', '-e', `${head}^{commit}`).status !== 0) { recusas.push(`${onde}: o HEAD ${head.slice(0, 7)} não existe neste clone`); continue; }
    const mudou = git('diff', '--name-only', head, '--', ...CODIGO);
    if (mudou.status !== 0) { recusas.push(`${onde}: git diff ${head.slice(0, 7)} falhou`); continue; }
    if (mudou.stdout.trim() || novos.stdout.trim()) { recusas.push(`${onde}: o código mudou depois do portão (${head.slice(0, 7)})`); continue; }
    return { libera: true, motivo: `portão verde para ${head.slice(0, 7)} (${onde})` };
  }
  return { libera: false, motivo: `há mudança em piloto-instalada/ ou testes/ e nenhum propostas/*/portao.txt verde para o conteúdo atual${recusas.length ? ' [' + recusas.join('; ') + ']' : ''}` };
}

const r = decidir();
if (r.libera) { console.error(`portão: libera (${r.motivo})`); process.exit(0); }
process.stdout.write(JSON.stringify({ decision: 'block', reason: `rode npm run portao antes de dizer pronto (${r.motivo})` }) + '\n');
process.exit(0);
