#!/bin/sh
# Empacota o Gestão (Next standalone + scripts de manutenção) e publica no App Service por zip deploy.
# Da raiz do repositório, depois de `azd provision` (lê as saídas e os toggles do ambiente do azd):
#   infra/scripts/deploy-app.sh             build, pacote e deploy (o app reinicia: 30–60 s fora do ar)
#   infra/scripts/deploy-app.sh --pacote    só build e pacote, em apps/gestao/.deploy (para conferir)
# O pacote é a raiz do standalone: o App Service roda `node apps/gestao/server.js` (infra/resources.bicep).
set -eu

root=$(git rev-parse --show-toplevel)
cd "$root"
out=apps/gestao/.deploy
zipfile=apps/gestao/.deploy.zip

# saídas do Bicep e toggles NEXT_PUBLIC_* do ambiente do azd (exportados para o build); sem ambiente, só o pacote
if values=$(azd env get-values 2>/dev/null | grep -E '^[A-Z_][A-Z0-9_]*='); then
  set -a
  eval "$values"
  set +a
fi

# NEXT_PUBLIC_* entram no bundle do navegador: mudar um toggle exige novo deploy
GIT_SHA=$(git rev-parse --short HEAD) npm run build --workspace=@geas/gestao

rm -rf "$out" "$zipfile"
mkdir -p "$out"
# -L: o standalone tem links simbólicos (pacotes externos do Turbopack); o zip deploy recebe arquivos reais
cp -RL apps/gestao/.next/standalone/. "$out/"
mkdir -p "$out/apps/gestao/.next" "$out/apps/gestao/assets" "$out/apps/gestao/scripts" "$out/apps/gestao/db"
cp -R apps/gestao/.next/static "$out/apps/gestao/.next/static"
rm -rf "$out/apps/gestao/public" "$out/apps/gestao/assets/fonts"
cp -R apps/gestao/public "$out/apps/gestao/public"
# fontes dos PDFs, lidas do disco pelo @react-pdf
cp -R apps/gestao/assets/fonts "$out/apps/gestao/assets/fonts"
# worker de PDF (gerada no build): sem ela os relatórios voltam para a thread principal e travam o servidor
test -f apps/gestao/pdf-worker/pdf-worker.mjs || { echo "Falta apps/gestao/pdf-worker/pdf-worker.mjs" >&2; exit 1; }
rm -rf "$out/apps/gestao/pdf-worker"
cp -R apps/gestao/pdf-worker "$out/apps/gestao/pdf-worker"
# manutenção pelo SSH (apps/gestao/db/README.md): scripts, schema inicial e o driver postgres (sem dependências),
# que o bundle do app traz embutido e o standalone não copia
cp apps/gestao/scripts/db.mjs apps/gestao/scripts/maintenance.mjs "$out/apps/gestao/scripts/"
cp -R apps/gestao/db/init "$out/apps/gestao/db/init"
cp -R apps/gestao/db/changes "$out/apps/gestao/db/changes"
rm -rf "$out/node_modules/postgres"
cp -RL node_modules/postgres "$out/node_modules/postgres"
# nenhum segredo local no pacote
find "$out" -name '.env*' -exec rm -f {} +

(cd "$out" && zip -qry "$root/$zipfile" .)
echo "Pacote: $zipfile ($(du -h "$zipfile" | cut -f1))"

if [ "${1:-}" = "--pacote" ]; then
  exit 0
fi

: "${AZURE_RESOURCE_GROUP:?rode azd provision antes}"
: "${AZURE_APP_SERVICE_NAME:?rode azd provision antes}"
az webapp deploy --resource-group "$AZURE_RESOURCE_GROUP" --name "$AZURE_APP_SERVICE_NAME" \
  --src-path "$zipfile" --type zip --clean true --restart true
echo "Publicado em ${APP_URL:-https://$AZURE_APP_SERVICE_HOST}"
