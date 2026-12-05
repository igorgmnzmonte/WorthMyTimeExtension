#!/bin/sh
# Roda tests/browser.html num Chrome headless e falha se algum teste falhar.
# Use CHROME=/caminho/do/chrome se o navegador não estiver no PATH.
root=$(cd "$(dirname "$0")/.." && pwd)
chrome=${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser || command -v chrome)}
[ -x "$chrome" ] || { echo "Chrome não encontrado: defina CHROME=/caminho/do/chrome" >&2; exit 2; }
dom=$("$chrome" --headless --disable-gpu --no-sandbox --allow-file-access-from-files --dump-dom "file://$root/tests/browser.html" 2>/dev/null)
result=$(printf '%s\n' "$dom" | grep -E '^(PASS|FAIL|DONE)|<pre id="out">(PASS|FAIL)' | sed 's/.*<pre id="out">//')
printf '%s\n' "$result"
printf '%s\n' "$result" | grep -q '^DONE' || { echo "os testes não terminaram" >&2; exit 1; }
! printf '%s\n' "$result" | grep -q '^FAIL'
