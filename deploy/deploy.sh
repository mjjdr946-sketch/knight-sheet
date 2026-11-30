#!/usr/bin/env bash
# Déploiement Knight Sheet sur le VPS — idempotent, non destructif.
#
#   ./deploy/deploy.sh [ref]      # ref = sha, tag ou branche (défaut: origin/main)
#
# Ce que fait le script :
#   1. récupère le code depuis GitHub et se cale EXACTEMENT sur la ref demandée
#      (Dockerfile, compose et deploy/ sont versionnés dans le dépôt ; seul .env
#      reste local et survit à git reset --hard)
#   2. garantit `output: 'standalone'` dans next.config.mjs (requis par l'image ;
#      filet de sécurité si le dev l'enlève)
#   3. build l'image avec le SHA en label, (re)démarre la stack "knight"
#   4. attend le healthcheck du conteneur puis vérifie HTTP en local
#   5. si KNIGHT_DOMAIN est renseigné et le mode host : vérifie aussi en HTTPS
#
# Aucun volume de données : rien à sauvegarder côté serveur (état = localStorage).
# Il ne supprime jamais rien : pas de `down -v`, pas de prune.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TARGET_REF="${1:-origin/main}"
# deploy.sh peut être modifié par son propre `git reset --hard` : bash lit le
# script au fil de l'eau, donc on le relance une fois si son contenu a changé.
SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${0}")"
sum_self() { sha256sum "$SELF" 2>/dev/null | cut -d' ' -f1 || echo none; }
SUM_BEFORE="$(sum_self)"

fail() { echo "❌ $*" >&2; exit 1; }
envval() { grep -E "^$1=" .env 2>/dev/null | head -1 | cut -d= -f2- || true; }

command -v docker >/dev/null || fail "docker non installé"
docker compose version >/dev/null 2>&1 || fail "plugin docker compose absent"
[[ -f .env ]] || fail ".env absent — cp .env.example .env"

echo "== 1/6 code source : $TARGET_REF =="
git fetch --tags --prune origin
FULL_SHA="$(git rev-parse --verify "${TARGET_REF}^{commit}")" || fail "ref inconnue : $TARGET_REF"
git reset --hard "$FULL_SHA" >/dev/null   # .env n'est pas suivi : préservé
if [[ "${KNIGHT_DEPLOY_REEXEC:-0}" != "1" && "$(sum_self)" != "$SUM_BEFORE" ]]; then
  echo "   deploy.sh mis à jour par le reset → relance du script"
  exec env KNIGHT_DEPLOY_REEXEC=1 "$SELF" "$@"
fi
[[ -z "$(git status --porcelain)" ]] || { git status --short; fail "arbre de travail sale après reset"; }
echo "   commit déployé : $FULL_SHA ($(git log -1 --format=%s | cut -c1-60))"

echo "== 2/6 config Next (output: standalone) =="
if grep -q "output" next.config.mjs; then
  echo "   déjà présent (laissé tel quel)"
else
  sed -i "s/^const nextConfig = {/const nextConfig = {\n  output: 'standalone',/" next.config.mjs
  grep -q "output: 'standalone'" next.config.mjs || fail "patch standalone impossible — vérifier next.config.mjs"
  echo "   ajouté par le déploiement (à upstreamer dans le dépôt)"
fi
[[ -d public ]] || mkdir -p public

echo "== 3/6 build image ($FULL_SHA) =="
# Mot de passe d'accès : OBLIGATOIRE en prod (sinon le site resterait ouvert,
# cf. middleware.ts). Jamais un build-arg : secret BuildKit via fichier 600.
PW="$(envval SHEET_PASSWORD)"
[[ ${#PW} -ge 16 ]] || fail "SHEET_PASSWORD absent ou trop court (${#PW} caractères, minimum 16) — renseigner .env"
umask 077
printf '%s' "$PW" > .sheet_password
chmod 600 .sheet_password
trap 'rm -f "$ROOT/.sheet_password"' EXIT
sed -i "s/^KNIGHT_GIT_SHA=.*/KNIGHT_GIT_SHA=$FULL_SHA/" .env
# Un secret BuildKit n'invalide pas le cache : on casse le cache avec le sha256
# du mot de passe (jamais le secret lui-même) quand il change.
PW_HASH="$(printf '%s' "$PW" | sha256sum | cut -d' ' -f1)"
docker compose build --build-arg GIT_SHA="$FULL_SHA" --build-arg SHEET_PASSWORD_HASH="$PW_HASH" app

echo "== 4/6 démarrage stack knight =="
# Le conteneur (uid 1000) écrit ses sauvegardes dans /backup → dossier hôte dédié.
mkdir -p deploy/backups
chown 1000:1000 deploy/backups 2>/dev/null || true
chmod 750 deploy/backups
PORT="$(envval KNIGHT_PORT)"; PORT="${PORT:-8011}"
TLS_MODE="$(envval KNIGHT_TLS_MODE)"; TLS_MODE="${TLS_MODE:-host}"
COMPOSE=(docker compose)
if [[ "$TLS_MODE" == "bundled" ]]; then COMPOSE+=(--profile tls); fi
"${COMPOSE[@]}" up -d --remove-orphans

echo "== 5/6 vérifications (auth) =="
state=unknown
for _ in $(seq 1 40); do
  state="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' knight-app 2>/dev/null || echo missing)"
  [[ "$state" == "healthy" ]] && break
  sleep 3
done
echo "   healthcheck conteneur : $state"
[[ "$state" == "healthy" ]] || { docker logs --tail 40 knight-app; fail "conteneur non healthy"; }

CHECK_PATH="$(envval KNIGHT_CHECK_PATH)"; CHECK_PATH="${CHECK_PATH:-/personnage/combat}"

# a) page de login publique
code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/login")"
echo "   /login (public) → $code"
[[ "$code" == "200" ]] || fail "/login ne répond pas 200 (code $code)"

# b) page protégée SANS session : doit rediriger (jamais 200)
code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}${CHECK_PATH}")"
echo "   ${CHECK_PATH} sans cookie → $code (attendu 3xx/401, jamais 200)"
case "$code" in 3*|401) ;; *) fail "page protégée accessible sans mot de passe (code $code) — SÉCURITÉ";; esac

# c) mauvais mot de passe : refusé
code="$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
  -d '{"password":"mauvais-mot-de-passe-de-test"}' "http://127.0.0.1:${PORT}/api/login")"
echo "   /api/login mauvais mot de passe → $code (attendu 401)"
[[ "$code" == "401" ]] || fail "mot de passe erroné accepté (code $code) — SÉCURITÉ"

# d) la variable est bien injectée dans le conteneur (sinon fail-open prouvé)
docker exec knight-app sh -c '[ -n "$SHEET_PASSWORD" ]' \
  || fail "SHEET_PASSWORD absente de l'environnement du conteneur — le site serait ouvert"
echo "   SHEET_PASSWORD présente dans le conteneur (${#PW} car.)"

# e) bon mot de passe : cookie posé avec les bons attributs
jar="$(mktemp)"
resp="$(printf '{"password":"%s"}' "$PW" | curl -s -D - -o /dev/null -c "$jar" -X POST \
  -H 'Content-Type: application/json' --data-binary @- "http://127.0.0.1:${PORT}/api/login")"
echo "   /api/login bon mot de passe → $(printf '%s' "$resp" | head -1 | tr -d '\r')"
printf '%s' "$resp" | grep -qi '^set-cookie: sheet-auth=' || { rm -f "$jar"; fail "aucun cookie sheet-auth posé"; }
printf '%s' "$resp" | grep -qi 'httponly' || echo "   ⚠️  cookie sans HttpOnly"
printf '%s' "$resp" | grep -qi 'secure'   || echo "   ⚠️  cookie sans Secure"
code="$(curl -s -o /dev/null -w '%{http_code}' -b "$jar" "http://127.0.0.1:${PORT}${CHECK_PATH}")"
rm -f "$jar"
echo "   ${CHECK_PATH} avec cookie (http local) → $code"
[[ "$code" == "200" ]] || echo "   ↳ normal en local : l'attribut Secure empêche l'envoi du cookie en http, parcours complet testé en HTTPS"


# f) DONNÉES (it. 10) : le volume est-il réellement monté ? Sans lui, tout est
#    perdu au prochain rebuild — c'est le risque n°1 de cette architecture.
MOUNTS="$(docker inspect knight-app --format '{{range .Mounts}}{{.Destination}} {{end}}')"
echo "   montages conteneur : ${MOUNTS:-aucun}"
case " $MOUNTS " in
  *" /data "*) ;;
  *) fail "aucun volume monté sur /data — la base serait perdue au rebuild (SÉCURITÉ DONNÉES)";;
esac

# La base est créée paresseusement au premier appel qui touche SQLite : on
# déclenche /api/comptes AVANT de vérifier le fichier. Depuis l'it. 17bis il n'y
# a PLUS de comptes seed (reset complet assumé) : la liste peut être vide, on
# vérifie seulement que l'API répond un JSON valide.
jar3="$(mktemp)"
printf '{"password":"%s"}' "$PW" | curl -s -o /dev/null -c "$jar3" -X POST \
  -H 'Content-Type: application/json' --data-binary @- "http://127.0.0.1:${PORT}/api/login"
comptes="$(curl -s -b "$jar3" --max-time 10 "http://127.0.0.1:${PORT}/api/comptes" || true)"
rm -f "$jar3"
echo "   /api/comptes → $(printf '%s' "$comptes" | head -c 150)"
printf '%s' "$comptes" | grep -q '\"comptes\"' \
  || fail "l'API /api/comptes ne répond pas un JSON valide (réponse : $(printf '%s' "$comptes" | head -c 120))"
rc="$(docker inspect -f '{{.RestartCount}}' knight-app)"
[[ "$rc" == "0" ]] || fail "le conteneur a redémarré $rc fois pendant les vérifications (crash d'un handler API)"

docker exec knight-app test -s /data/knight.db \
  || fail "base absente (/data/knight.db) — le conteneur n'a pas pu l'initialiser"
docker exec knight-app node -e "
const Database = require('better-sqlite3');
const db = new Database('/data/knight.db', { readonly: true });
const integ = Object.values(db.prepare('PRAGMA integrity_check').get())[0];
const n = (t) => db.prepare('SELECT count(*) AS n FROM ' + t).get().n;
console.log('   DB integrity : ' + integ + ' | comptes : ' + n('accounts') + ' | chevaliers : ' + n('chevaliers') + ' | adversaires : ' + n('adversaires'));
if (integ !== 'ok') process.exit(1);
" || fail "vérification de la base échouée (intégrité)"

DOMAIN="$(envval KNIGHT_DOMAIN)"
if [[ -n "$DOMAIN" && "$DOMAIN" != "localhost" && "$TLS_MODE" == "host" ]]; then
  # --resolve : le résolveur du VPS peut garder un NXDOMAIN/NXDOMAIN+TTL en cache
  # (le certificat et le SNI sont toujours validés, seul le DNS est forcé).
  R=(--resolve "${DOMAIN}:443:127.0.0.1")
  hcode="$(curl -s "${R[@]}" -o /dev/null -w '%{http_code}' --max-time 15 "https://${DOMAIN}/login" || true)"
  echo "   HTTPS https://${DOMAIN}/login → ${hcode:-000}"

  # parcours authentifié de bout en bout À TRAVERS Caddy (cookie Secure inclus)
  # FAUX POSITIF CORRIGÉ (v27) : le cookie du login seul ne contient PAS de
  # compte choisi — le middleware redirige /personnage/combat vers /quijoue
  # (307) et c'est le comportement VOULU. Le parcours complet exige l'étape
  # « Qui joue ? » : POST /api/comptes (compte recette) avant le GET final.
  jar2="$(mktemp)"
  printf '{"password":"%s"}' "$PW" | curl -s "${R[@]}" -o /dev/null -c "$jar2" -X POST \
    -H 'Content-Type: application/json' --data-binary @- "https://${DOMAIN}/api/login"
  h2="$(curl -s "${R[@]}" -b "$jar2" -o /dev/null -w '%{http_code}' --max-time 15 "https://${DOMAIN}${CHECK_PATH}" || true)"
  echo "   HTTPS ${CHECK_PATH} avec cookie sans compte → ${h2:-000} (attendu 3xx — /quijoue est voulu)"
  case "${h2:-000}" in 3*|401|000) ;; *) echo "   ⚠️  ${CHECK_PATH} accessible avec un cookie sans compte (code $h2) — SÉCURITÉ";; esac
  # sélection du compte : le premier de la liste publique (comptes recette « (test) »)
  PREMIER_NOM="$(curl -s "${R[@]}" -b "$jar2" --max-time 15 "https://${DOMAIN}/api/comptes" | sed -n 's/.*"nom":"\([^"]*\)".*/\1/p' | head -1)"
  if [[ -n "$PREMIER_NOM" ]]; then
    printf '{"nom":"%s"}' "$PREMIER_NOM" | curl -s "${R[@]}" -b "$jar2" -c "$jar2" -o /dev/null -X POST \
      -H 'Content-Type: application/json' --data-binary @- "https://${DOMAIN}/api/comptes"
    h4="$(curl -s "${R[@]}" -b "$jar2" -o /dev/null -w '%{http_code}' --max-time 15 "https://${DOMAIN}${CHECK_PATH}" || true)"
    echo "   HTTPS ${CHECK_PATH} avec cookie complet (compte « ${PREMIER_NOM} ») → ${h4:-000} (attendu 200)"
    [[ "${h4:-000}" == "200" ]] || echo "   ⚠️  parcours HTTPS authentifié à vérifier (DNS, Caddy, cookie Secure)"
  else
    echo "   ⚠️  aucun compte récupéré via /api/comptes — vérifier le compte recette"
  fi
  h3="$(curl -s "${R[@]}" -o /dev/null -w '%{http_code}' --max-time 15 "https://${DOMAIN}${CHECK_PATH}" || true)"
  rm -f "$jar2"
  echo "   HTTPS ${CHECK_PATH} sans cookie → ${h3:-000} (attendu 3xx)"
  case "${h3:-000}" in 3*|401|000) ;; *) echo "   ⚠️  page protégée accessible sans cookie en HTTPS (code $h3) — SÉCURITÉ";; esac
fi

echo "✅ déployé : $FULL_SHA sur 127.0.0.1:${PORT}"
docker ps --filter name=knight-app --format '   {{.Names}} {{.Status}} ({{.Image}})'