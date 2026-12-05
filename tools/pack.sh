#!/bin/sh
# Gera dist/worthmytime-<versão>.zip com só o que a extensão usa (sem testes, ferramentas e documentação),
# pronto para enviar à Chrome Web Store. Não há etapa de build: os arquivos vão como estão.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
version=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' manifest.json | head -1)
out="dist/worthmytime-$version.zip"
mkdir -p dist
rm -f "$out"
files="manifest.json _locales icons fonts popup pages scripts"
if command -v zip >/dev/null 2>&1; then
  zip -qr -X "$out" $files -x '*.DS_Store'
else
  python3 -m zipfile -c "$out" $files   # mesma coisa, com a biblioteca padrão do Python
fi
echo "$out"
