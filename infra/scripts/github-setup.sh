#!/bin/sh
# Prepara o deploy pelo GitHub (.github/workflows/deploy.yml) depois de `azd provision`, da raiz do repositório:
#   infra/scripts/github-setup.sh [aprovador ...]
# Cria (ou atualiza) o ambiente `producao` do repositório: só a branch `main`, aprovação obrigatória (padrão: quem está
# logado no gh) e as variáveis do workflow, lidas das saídas do azd. Nenhuma delas é segredo: o login no Azure é OIDC.
# Rodar de novo depois de mudar um toggle NEXT_PUBLIC_* no azd ou o domínio (APP_URL).
set -eu

values=$(azd env get-values | grep -E '^[A-Z_][A-Z0-9_]*=')
set -a
eval "$values"
set +a

: "${AZURE_DEPLOY_CLIENT_ID:?rode azd provision com GITHUB_REPOSITORY definido}"
repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
env=producao

reviewers=""
for login in "${@:-$(gh api user -q .login)}"; do
  id=$(gh api "users/$login" -q .id)
  reviewers="$reviewers{\"type\":\"User\",\"id\":$id},"
done

gh api -X PUT "repos/$repo/environments/$env" --input - >/dev/null <<JSON
{
  "wait_timer": 0,
  "prevent_self_review": false,
  "reviewers": [${reviewers%,}],
  "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true }
}
JSON
if ! gh api "repos/$repo/environments/$env/deployment-branch-policies" -q '.branch_policies[].name' | grep -qx main; then
  gh api -X POST "repos/$repo/environments/$env/deployment-branch-policies" -f name=main -f type=branch >/dev/null
fi

setvar() { gh variable set "$1" --env "$env" --repo "$repo" --body "$2"; }
setvar AZURE_CLIENT_ID "$AZURE_DEPLOY_CLIENT_ID"
setvar AZURE_TENANT_ID "$AZURE_TENANT_ID"
setvar AZURE_SUBSCRIPTION_ID "$AZURE_SUBSCRIPTION_ID"
setvar AZURE_RESOURCE_GROUP "$AZURE_RESOURCE_GROUP"
setvar AZURE_APP_SERVICE_NAME "$AZURE_APP_SERVICE_NAME"
setvar APP_URL "$APP_URL"
# toggles: variável ausente = desligado (o GitHub não aceita variável vazia)
for toggle in NEXT_PUBLIC_FEATURE_ATTACHMENTS NEXT_PUBLIC_FEATURE_FILHOTES; do
  value=$(eval "printf '%s' \"\${$toggle:-}\"")
  if [ -n "$value" ]; then
    setvar "$toggle" "$value"
  else
    gh variable delete "$toggle" --env "$env" --repo "$repo" >/dev/null 2>&1 || true
  fi
done
echo "Ambiente $env pronto em $repo: Actions › Deploy Gestão › Run workflow."
