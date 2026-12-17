# Frontend Squadra

Aplicação Next.js App Router que atende o navegador e chama a API Quarkus
somente no servidor. Para iniciar a aplicação completa em containers, siga as
instruções do [README raiz](../README.md); o `.env` raiz configura o Auth0 e os
serviços locais.

O runtime containerizado recebe `SQUADRA_API_URL=http://api:8081` e exporta
OTLP/HTTP para `http://otel-collector:4318`. O endereço privado da API e os
tokens não são enviados ao navegador. O cookie Auth0 permanece `HttpOnly`,
`SameSite=Lax` e `Secure` em runtime de produção.

## Suíte E2E automatizada

A suíte usa um projeto Compose isolado com PostgreSQL, Keycloak descartável,
Mailpit e Collector. Ela não usa nem exige um tenant ou credenciais Auth0 reais.
Os dados, contas e volumes de teste são descartáveis e independentes do ambiente
local padrão.

Instale a versão de Node.js e pnpm fixadas pelo projeto e os browsers Playwright
uma vez:

```sh
nvm use
npm install --global pnpm@12.27.0
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
```

Execute a partir deste diretório:

```sh
pnpm test:e2e
```

A suíte também verifica falha do Collector durante criação/edição, falha do
banco com erro de formulário seguro e retry, envio por teclado e reflow
responsivo.

## Verificações frontend

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm build
```
