// Equivalente CommonJS de _ext.mjs, para os testes .cjs (que recebem o caminho de um módulo da extensão).
const fs = require('fs');
const path = require('path');

function resolverExt(arg) {
  if (arg) return path.resolve(arg);
  if (process.env.PILOTO_EXT) return path.resolve(process.env.PILOTO_EXT);
  for (const d of ['../piloto-instalada', '../extension']) {
    const p = path.resolve(__dirname, d);
    if (fs.existsSync(path.join(p, 'manifest.json'))) return p;
  }
  return path.resolve(__dirname, '../extension');
}

// arg = caminho dado na linha de comando (arquivo/pasta); senão, sub = caminho dentro da extensão.
function resolverModulo(arg, sub) {
  return arg ? path.resolve(arg) : path.join(resolverExt(), sub);
}

module.exports = { resolverExt, resolverModulo };
