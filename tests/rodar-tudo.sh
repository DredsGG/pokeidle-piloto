#!/usr/bin/env bash
# Regressão completa do PokeIdle Piloto (fonte e vitrine).
#   bash testes/rodar-tudo.sh [pasta-da-extensao]
# Variáveis: PILOTO_EXT (pasta da extensão), PILOTO_CANAL (ex.: msedge), PARALELO (padrão 4),
#            TEMPO (segundos por teste, padrão 300; idioma-scan: 900), LOGS (pasta dos logs).
# Sai com código != 0 se algum teste que conta falhar. Invisível e mudo (headless); apaga os perfis do TEMP no fim.
set -u
# caminhos relativos dados de fora são resolvidos ANTES do cd
if [ $# -ge 1 ]; then PILOTO_EXT="$(cd "$1" 2>/dev/null && pwd)" || { echo "ERRO: pasta da extensão não existe: $1"; exit 2; }; export PILOTO_EXT; fi
[ -n "${PILOTO_EXT:-}" ] && PILOTO_EXT="$(cd "$PILOTO_EXT" && pwd)" && export PILOTO_EXT
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AQUI"
export DREDS_TESTE=1
PARALELO="${PARALELO:-4}"
TEMPO="${TEMPO:-300}"
LOGS="${LOGS:-$(mktemp -d "${TMPDIR:-/tmp}/pokeidle-logs-XXXXXX")}"
mkdir -p "$LOGS"
# TEMP só desta execução: os testes (os.tmpdir()) criam os perfis aqui e só isto é varrido no fim,
# sem encostar nos de outra execução simultânea. Os logs ficam fora, em $LOGS.
TEMP_PROPRIO="$LOGS/tmp"
mkdir -p "$TEMP_PROPRIO"
export TMPDIR="$TEMP_PROPRIO" TMP="$TEMP_PROPRIO" TEMP="$TEMP_PROPRIO"
VISTO="$(node -e "console.log(require('os').tmpdir())")"
[ "$VISTO" = "$TEMP_PROPRIO" ] || { echo "ERRO: os.tmpdir() ($VISTO) não é o TEMP desta execução ($TEMP_PROPRIO)"; exit 2; }

# extensão que será testada (mesma ordem de _ext.mjs)
if [ -n "${PILOTO_EXT:-}" ]; then EXT="$PILOTO_EXT"
elif [ -f ../piloto-instalada/manifest.json ]; then EXT="$(cd ../piloto-instalada && pwd)"
else EXT="$(cd ../extension && pwd)"; fi
export PILOTO_EXT="$EXT"
VERSAO="$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1]+'/manifest.json','utf8')).version)" "$EXT")"
echo "Extensão testada: $EXT"
echo "Versão do manifest testada: $VERSAO"
echo "Logs: $LOGS"

# fora da regressão: docs-prints (gera prints), changelog (--conferir, abaixo), duvidas-base.cjs (módulo, não teste),
# _ext.* (auxiliares) e idioma-scan (relatório: tratado à parte, conta só se terminar)
FORA=" docs-prints changelog duvidas-base idioma-scan portao portao-hook eslint.config storage-rollback "   # portao*: o portão chama esta suíte (recursão); storage-rollback precisa da pasta da versão anterior (passo 7); eslint.config é configuração
SERIE=" duvidas duvidas-desligado duvidas-uma-conta "   # trava de 5 min do jogo falso: um de cada vez

lista_paralela=()
for f in *.mjs *.cjs; do
  n="${f%.*}"
  case "$n" in _*) continue;; esac   # auxiliares (_ext, _preso) não são testes
  case "$FORA" in *" $n "*) continue;; esac
  case "$SERIE" in *" $n "*) continue;; esac
  lista_paralela+=("$f")
done

rodar_um() { # arquivo [tempo]
  local f="$1" t="${2:-$TEMPO}" n="${1%.*}" ini fim rc
  case "$n" in item-preso*) t=900;; esac   # 3 cenários no jogo falso, a revenda automática passa a cada ~2 min
  ini=$(date +%s)
  if [ "${f##*.}" = cjs ]; then
    timeout -k 5 "$t" node "$f" >"$LOGS/$n.log" 2>&1; rc=$?
  else
    timeout -k 5 "$t" node "$f" >"$LOGS/$n.log" 2>&1; rc=$?
  fi
  fim=$(date +%s)
  echo "$rc $n $((fim-ini))s" >>"$LOGS/_resultado.txt"
  printf '%-4s %-26s %4ss\n' "$([ $rc -eq 0 ] && echo ok || echo "x$rc")" "$n" "$((fim-ini))"
}
export -f rodar_um
export LOGS TEMPO

: >"$LOGS/_resultado.txt"
INICIO=$(date +%s)

echo "== em paralelo ($PARALELO) =="
printf '%s\n' "${lista_paralela[@]}" | xargs -P "$PARALELO" -I{} bash -c 'rodar_um {}'

echo "== em série (duvidas*) =="
for n in $SERIE; do rodar_um "$n.mjs"; done

echo "== changelog --conferir =="
timeout -k 5 60 node changelog.mjs "$EXT" --conferir >"$LOGS/changelog.log" 2>&1; rc=$?
echo "$rc changelog 0s" >>"$LOGS/_resultado.txt"; printf '%-4s %s\n' "$([ $rc -eq 0 ] && echo ok || echo "x$rc")" changelog

echo "== idioma-scan (relatório: tem que terminar e imprimir o JSON) =="
rodar_um idioma-scan.mjs 900
# idioma-scan sai 0 mesmo com textos sem tradução; conta só se terminou e imprimiu um JSON
if ! tail -c 4 "$LOGS/idioma-scan.log" | grep -q ']'; then
  sed -i 's/^0 idioma-scan /1 idioma-scan /' "$LOGS/_resultado.txt"
fi

# resumo
ESPERADO=$(( ${#lista_paralela[@]} + 3 + 2 ))   # paralelos + duvidas* + changelog + idioma-scan
TOTAL=$(wc -l <"$LOGS/_resultado.txt")
FALHAS=$(grep -vc '^0 ' "$LOGS/_resultado.txt")
# todo teste esperado tem que ter deixado uma linha de resultado
FALTANDO=""
for f in "${lista_paralela[@]}"; do grep -q " ${f%.*} " "$LOGS/_resultado.txt" || FALTANDO="$FALTANDO ${f%.*}"; done
for n in duvidas duvidas-desligado duvidas-uma-conta changelog idioma-scan; do grep -q " $n " "$LOGS/_resultado.txt" || FALTANDO="$FALTANDO $n"; done
FIM=$(date +%s)
# REGRA 13: conta os perfis que sobraram ANTES de limpar
SOBROU=$(ls -d "$TEMP_PROPRIO"/pokeidle-teste-* 2>/dev/null | wc -l)
echo
echo "== resumo =="
echo "Versão testada: $VERSAO"
if [ "$FALHAS" -gt 0 ]; then
  echo "Falharam:"; grep -v '^0 ' "$LOGS/_resultado.txt" | while read -r rc n t; do echo "  $n (exit $rc, log: $LOGS/$n.log)"; done
fi
ERRO=0
if [ "$TOTAL" -eq 0 ] || [ "$TOTAL" -ne "$ESPERADO" ] || [ -n "$FALTANDO" ]; then
  echo "ERRO: esperava $ESPERADO resultados, vieram $TOTAL; sem resultado:${FALTANDO:- (nenhum nome, só a contagem)}"; ERRO=1
fi
echo "REGRESSAO $VERSAO: $((TOTAL-FALHAS)) de $TOTAL ok (esperados $ESPERADO), $FALHAS falha(s), $((FIM-INICIO))s"
echo "Perfis sobrando no TEMP (contados antes de limpar): $SOBROU"
[ "$SOBROU" -gt 0 ] && ERRO=1
# limpeza: só o TEMP desta execução (os logs ficam em $LOGS)
rm -rf "$TEMP_PROPRIO"
[ "$FALHAS" -eq 0 ] && [ "$ERRO" -eq 0 ] && exit 0 || exit 1
