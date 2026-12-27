#!/usr/bin/env bash
# Legt nur die fertige App in die öffentliche Ablage, immer als einen einzigen Stand ohne Verlauf.
# ZIEL: Adresse der Ablage. APP_SCHLUESSEL: Deploy Key (base64, eine Zeile), nur aus den GitHub-Secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/pruefe-oeffentlich.mjs dist
arbeit=$(mktemp -d)
trap 'rm -rf "$arbeit"' EXIT
if [ -n "${APP_SCHLUESSEL:-}" ]; then
  (umask 077; printf %s "$APP_SCHLUESSEL" | tr -d '[:space:]' | base64 -d > "$arbeit/schluessel") || { echo "Der Schlüssel ist nicht lesbar."; exit 1; }
  echo '' > "$arbeit/hosts"
  export GIT_SSH_COMMAND="ssh -F /dev/null -i $arbeit/schluessel -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$arbeit/hosts"
  unset APP_SCHLUESSEL
fi
cp -r dist "$arbeit/app"
touch "$arbeit/app/.nojekyll"
git -C "$arbeit/app" init -q -b main
git -C "$arbeit/app" add -A
git -C "$arbeit/app" -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -qm 'App'
git -C "$arbeit/app" push -q --force "$ZIEL" main
# Gegenprobe: zurückholen, was jetzt wirklich öffentlich ist
git clone -q -b main "$ZIEL" "$arbeit/probe"
zweige=$(git ls-remote "$ZIEL" | awk '{print $2}' | grep -vx HEAD | tr '\n' ' ')
[ "$zweige" = "refs/heads/main " ] || { echo "In der öffentlichen Ablage liegt mehr als die App: $zweige"; exit 1; }
[ "$(git -C "$arbeit/probe" rev-list --all --count)" = 1 ] || { echo "Die öffentliche Ablage hat einen Verlauf."; exit 1; }
[ "$(git -C "$arbeit/probe" log -1 --format=%B)" = App ] || { echo "Der Text am Stand ist nicht neutral."; exit 1; }
rm -rf "$arbeit/probe/.git" "$arbeit/app/.git"
diff -r "$arbeit/app" "$arbeit/probe"
node scripts/pruefe-oeffentlich.mjs "$arbeit/probe"
echo "Veröffentlicht, ein Stand ohne Verlauf."
