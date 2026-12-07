# Testes do PokeIdle Piloto

Esta pasta é `testes/` na fonte e `tests/` na vitrine; os caminhos dos testes são relativos a ela. Os comandos abaixo supõem a raiz do repositório (na vitrine, troque `testes/` por `tests/`). Requer Node 22 e o Playwright (`npm i playwright` fora da nuvem; na nuvem já vem).

## Rodar tudo (fonte e vitrine)
```bash
bash testes/rodar-tudo.sh            # na fonte: testa ../piloto-instalada; na vitrine (tests/): ../extension
bash testes/rodar-tudo.sh <pasta>    # ou outra cópia da extensão
node testes/<teste>.mjs [pasta]      # um teste só (DREDS_TESTE=1 recomendado)
```
- A extensão é achada por `_ext.mjs`/`_ext.cjs`, nesta ordem: argumento da linha de comando, `PILOTO_EXT`, `../piloto-instalada`, `../extension`. O mesmo arquivo serve na fonte e na vitrine.
- Navegador: Chromium do Playwright, headless e mudo. `PILOTO_CANAL=msedge` (ou `chrome`) usa o navegador instalado, para quem está no Windows.
- Perfil do navegador em `os.tmpdir()/pokeidle-teste-*`, apagado no fim, mesmo com falha, exceção, Ctrl+C/SIGTERM ou timeout.
- `rodar-tudo.sh`: 4 testes em paralelo (`PARALELO`), timeout de 300 s por teste (`TEMPO`), `duvidas*` em série (trava de 5 min do jogo falso), `changelog --conferir` e `idioma-scan` (relatório, ~5 min) ao fim. Fora: `docs-prints` (gera prints), `duvidas-base.cjs` (módulo). Imprime a versão do manifest testada e `REGRESSAO <versão>: N de M ok`; sai com código ≠ 0 se algo falhar. Logs em `$TMP/pokeidle-logs-*`. O script usa um TEMP só dele (`<logs>/tmp`, via `TMPDIR`), confere que `os.tmpdir()` aponta para lá, conta os perfis que sobraram antes de apagar e falha se sobrou algum ou se o total de resultados não for o esperado.
- 14 scripts são relatório (imprimem JSON e saem 0 sem conferir tudo): arte, bola, centro, e2e, hunt, janela, meta, metacaca, pedra, plateia, saude, suporte, time, vendapk. "ok" neles quer dizer que rodaram até o fim.
- `changelog.mjs` **sem `--conferir` grava** o `changelog.json` da extensão testada (por isso a regressão só usa `--conferir`).
- `item-preso.mjs`, `item-preso-estado.mjs`, `item-preso-alvo.mjs` — issue #10 (1.54.5): o jogo prende à conta a stone comprada no Mercado (`automation.itensPresos`). Contas da revenda (sem descontar duas vezes a stone comprada à mão e presa); compra para revender ignora a categoria presa (módulo do jogo, reserva `['stone']`, lista do módulo); delta do jogo que muda as presas depois do welcome; antes de saber o que está preso a stone não é anunciada; Alvo de stone acima do teto não compra; Anunciar à mão do Manual só manda as livres. ~3–5 min cada (`_preso.mjs` é o jogo falso deles).
- `bloqueados.mjs` — injeta `chat.send` e outros comandos sensíveis na lista fechada, só em memória, e confere que BLOQUEADOS ainda os recusa.
- `idioma-scan.mjs` leva ~5 min sozinho e sai 0 mesmo havendo textos sem tradução; confira o JSON que ele imprime.

## Os testes
- `teste-piloto.mjs` — roda os scripts do mundo MAIN (gancho, cofre, hunt, rotina, Pokébola automática, divisão do reabastecimento, vigia do Centro) num navegador falso com WebSocket simulado: `node teste-piloto.mjs` (tem que dar **TUDO PASSOU**, 28 casos).
- `e2e.mjs` — carrega a extensão de verdade num Chromium (Playwright) numa imitação do pokeidle.io (`fake/`): compra e revenda do Radar, cofre, os modos Off/Manual/Auto, idiomas e tema. `npm i playwright` antes.
- `arte.mjs` — os avisos com o sprite animado do pokémon e o ícone do item (sprites sintéticos em `fake/assets`).
- `bola.mjs` — a Pokébola automática: lança num corpo caído e fica travada com VIP.
- `janela.mjs` — a janela do Piloto fica por cima do jogo (`position: fixed`), sem esticar a página.
- `centro.mjs`, `hunt.mjs`, `trava.mjs` — fila do Centro Pokémon, troca de hunt (com os retratos e o rodízio/Outland na aba Caçar) e travas da janela.
- `time.mjs` — time único (campo + PvP), troca do time no Centro na ordem do jogo, rodízio por turno pelo Centro e o cartão ⏱ no painel Equipe do jogo.
- `meta.mjs` — meta do Ranked (ladder + perfis), marcadores do dia, janela de perfil escondida e ordem do PvP (o mais forte abre).
- `metacaca.mjs` — caçar o meta: escolhe a hunt, guarda a captura, monta o time.
- `pedra.mjs` — compra uma pedra de evolução do time no mercado, só em ouro, sem repetir.
- `plateia.mjs` — abre as salas da Plateia uma vez por sessão e a faixa no bônus da Twitch/Kick, com e sem a Plateia.
- `vendapk.mjs`, `teste-vendapk.cjs`, `teste-compra-pk.cjs` — anúncio automático de pokémon e regras de preço.
- `volta.mjs` — recarrega depois de 5 min parado e espera outra aba.
- `saude.mjs` — checagem dos módulos do jogo e assinatura clicável.
- `suporte.mjs` — Relatar bug e Procurar atualização.
- `idioma-scan.mjs` — lista os textos que ficaram sem tradução em EN/ES.
- `navegadores.mjs` — o fundo como service worker (Chromium) e como página de eventos (Firefox), o manifest único, o arquivo certo do Release em cada navegador e o aviso de permissão no Firefox.
- `guia.mjs` — o guia de primeiro uso (instalação nova) e as Novidades (uma vez por versão), Esc e X.
- `aviso-solto.mjs` — guia, Novidades e "Nova versão" sozinhos no meio da página do jogo, sem abrir o painel (instalação nova, atualização simulada, Release mais novo simulado em PT/EN/ES, Atualizar, X).
- `idioma-inicial.mjs` — idioma da primeira abertura pelo navegador (pt, en, es; outro → inglês); a escolha salva vale mais.
- `ranking.mjs` — ranking da aba Caçar: hunt em que o pokémon morre antes de um abate sai do ranking (Larvitar Nv 20 × Ledyba Nv 230); gasto de poção e XP do desmaio.
- `conta-nova.mjs` — conta nova: marca o kit na hora, compra o primeiro lote, só os itens do kit, guarda 10% do saldo.
- `torneio.mjs` — inscrição nos torneios assim que abrem, nível mínimo, sem cancelar.
- `changelog.mjs` — gera/confere o `changelog.json` da extensão a partir dos textos das Novidades (`node changelog.mjs --conferir`).
- `kit.mjs` — a bola, a poção e o revive escolhidos pela conta e o gancho aceitando só isso.
- `so-meta.mjs` — só os do meta entram no time; a comp que o time segue muda depois de 24 h.
- `outland-meta.mjs` — pokémon da Outland não contam para o meta e as hunts da Outland ficam de fora.
- `sessao-dias.mjs` — o quadradinho dos dias no TEMPO da Sessão do jogo.
- `docs-prints.mjs` — gera os prints de `../docs` (só na vitrine) (jogo falso, sprites provisórios, nenhuma conta real).
- `stub/` e `fake/` — módulos `shared/` mínimos e dados de teste (não são o jogo).

## O portão (`npm run portao`, padrão 4E)
`npm ci` uma vez; depois `npm run portao [-- <pasta>] [--pedido <PEDIDO.md>]` (~20 min, sem GitHub Actions). 8 passos, `ok`/`FALHOU` cada, exit ≠ 0 se algum falhar:
1 lint (`node --check` + ESLint) e a suíte inteira na cópia extraída do zip · 2 versão > origin/main e changelog · 3 diff de superfície do manifest (item novo pede `Permissão nova: <item> — <justificativa>` no PEDIDO) ·
4 grep proibido (eval, innerHTML, import remoto, ofuscado, segredo) · 5 todo onMessage valida remetente e forma · 6 `sw-morto.mjs` (worker morto no meio de cada fluxo) · 7 `storage-rollback.mjs` (a versão da origin/main lê o perfil da nova) · 8 sha256 do zip (reproduzível: data fixa 2026-01-01 UTC ou `SOURCE_DATE_EPOCH`, ordem e permissões fixas; o mesmo conteúdo dá o mesmo sha em qualquer pasta).
Lint, grep e onMessage comparam com `testes/portao-base.json` (da origin/main; `node testes/portao.mjs --gerar-base` regrava): só ocorrência nova falha. `--passos 2,3` roda só alguns (portão PARCIAL, não vale).
O portão verde grava `portao.txt` (HEAD, ZIP sha256) em `propostas/<pasta do PEDIDO>/`; esse arquivo é COMMITADO junto da entrega (o hook só olha `piloto-instalada/` e `testes/` desde o HEAD gravado, então o commit do `portao.txt` não o invalida). O hook Stop (`.claude/settings.json` → `testes/portao-hook.mjs`) bloqueia "pronto" se há mudança em `piloto-instalada/` ou `testes/` sem `portao.txt` verde para o conteúdo atual.
