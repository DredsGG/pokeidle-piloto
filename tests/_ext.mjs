// Auxiliar único dos testes: onde está a extensão, qual navegador e onde fica o perfil temporário.
// Serve igual na fonte (../piloto-instalada) e na vitrine (../extension).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

// Ordem: argumento da linha de comando (process.argv[2], se não for uma opção --x), PILOTO_EXT, ../piloto-instalada, ../extension.
export function resolverExt(arg = process.argv[2]) {
  if (arg && !String(arg).startsWith('--')) return path.resolve(arg);
  if (process.env.PILOTO_EXT) return path.resolve(process.env.PILOTO_EXT);
  for (const d of ['../piloto-instalada', '../extension']) {
    const p = path.resolve(AQUI, d);
    if (fs.existsSync(path.join(p, 'manifest.json'))) return p;
  }
  return path.resolve(AQUI, '../extension');
}

// Chromium do Playwright por padrão; PILOTO_CANAL=msedge (ou chrome) para quem quiser o navegador instalado.
export const canal = () => process.env.PILOTO_CANAL || 'chromium';

// Perfil do navegador em os.tmpdir()/pokeidle-teste-*, apagado no fim, com falha, exceção, SIGINT/SIGTERM e timeout.
const perfis = new Set();
let preso = false;
function limpar() {
  for (const d of perfis) {
    // o navegador pode ainda estar vivo (teste quebrou sem fechar): mata quem usa este perfil antes de apagar
    try { if (process.platform !== 'win32') spawnSync('pkill', ['-9', '-f', d], { stdio: 'ignore' }); } catch {}
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }
  perfis.clear();
}
export function perfilTemp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pokeidle-teste-'));
  perfis.add(d);
  if (!preso) {
    preso = true;
    process.on('exit', limpar);
    for (const [sig, cod] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { limpar(); process.exit(cod); });
  }
  return d;
}
