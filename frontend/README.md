# Aplicação web Squadra

Aplicação Next.js App Router da fundação técnica. A página inicial consulta
GET /api/v1/bootstrap no servidor Next.js; o navegador não chama a API
Quarkus diretamente.

## Requisitos

- Node.js 26.15.0 LTS, indicado no arquivo .nvmrc da raiz.
- pnpm 12.27.0, fixado em package.json.
- Backend disponível em http://localhost:8081 para ver o estado de sucesso.

## Executar localmente

Na raiz, selecione a versão do Node indicada:

    nvm use
    npm install --global pnpm@12.27.0

Depois, em frontend/:

    pnpm install --frozen-lockfile
    cp .env.example .env.local
    pnpm dev

Abra http://localhost:3000. Se o backend estiver fora do ar, a página
apresentará uma mensagem segura em português.

SQUADRA_API_URL é consumida somente no servidor Next.js.
OTEL_EXPORTER_OTLP_ENDPOINT configura a exportação OTLP/HTTP da aplicação web
(porta padrão 4318). O Quarkus usa OTLP/gRPC na porta 4317. Na raiz, use
`docker compose up -d postgres otel-collector` para iniciar o Collector local;
seu health check está disponível em `http://localhost:13133/`.

## Verificações

    pnpm lint
    pnpm typecheck
    pnpm test
    pnpm build
