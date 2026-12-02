#!/bin/zsh
# Starts a local WordPress multisite with the SW Consultation plugin, for development only.
# Never touches the live server. The app account's application password is written to
# secrets/app-password.txt (git-ignored); it is never printed.
HERE="$(cd "$(dirname "$0")" && pwd)"
PLUGIN="$HERE/../sw-consultation"
LOG="$HERE/secrets/server.log"
mkdir -p "$HERE/secrets"
rm -f "$HERE/secrets/app-password.txt" "$HERE/secrets/setup-log.txt"
npx -y @wp-playground/cli@3.0.54 server --port=9400 \
  --mount="$PLUGIN:/wordpress/wp-content/plugins/sw-consultation" \
  --mount="$HERE/secrets:/secrets" \
  --mount="$HERE/tools:/wordpress/devtools" \
  --blueprint="$HERE/blueprint.json" > "$LOG" 2>&1 &
for i in {1..120}; do grep -q "Ready!" "$LOG" 2>/dev/null && break; sleep 1; done
curl -s http://127.0.0.1:9400/devtools/activate.php
echo "WordPress: http://127.0.0.1:9400"
wait
