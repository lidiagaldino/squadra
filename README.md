# Squadra

Monólito modular para gestão de campeonatos, com API Quarkus reativa e
aplicação web Next.js. A implementação atual está na fundação técnica I00; não
há funcionalidades de negócio.

## Stack inicial

- Backend: Java 21, Quarkus Reactive, Hibernate Reactive, Mutiny, PostgreSQL e
  Flyway. Consulte [backend/README.md](backend/README.md).
- Frontend: Node.js 26.15.0 LTS, pnpm 12.27.0, Next.js App Router, TypeScript strict,
  Tailwind CSS e shadcn/ui. Consulte [frontend/README.md](frontend/README.md).
- Telemetria: OpenTelemetry com exportação OTLP configurada por ambiente.

## Validações locais

    test -f .env || cp .env.example .env
    docker compose up -d postgres otel-collector
    ./backend/mvnw -f backend/pom.xml verify
    cd frontend
    pnpm install --frozen-lockfile
    pnpm lint
    pnpm typecheck
    pnpm test
    pnpm build

O Compose inicia PostgreSQL em `localhost:55433` e o Collector em
`localhost:4317` (OTLP/gRPC), `localhost:4318` (OTLP/HTTP) e
`localhost:13133` (health check). PostgreSQL mantém os dados no volume
`squadra-local_postgres-data-v18`; `docker compose down` preserva esse volume.
Use `docker compose down -v` somente quando quiser apagar explicitamente o banco
local. O backend usa PostgreSQL real nos testes de integração. A CI está
definida em `.github/workflows/ci.yml`; deploy externo permanece bloqueado até a
escolha e aprovação de hospedagem.

## Preparação local para homologação

Copie `.env.homologation.example` para `.env.homologation` e defina uma senha
local para `DB_PASSWORD`. Esse arquivo local é ignorado pelo Git.

    docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml config
    docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml up --build -d
    curl -fsS http://127.0.0.1:3001/
    docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml ps
    docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml down

A preparação executa somente containers locais: o frontend é publicado em
loopback, a API fica restrita à rede Compose e o PostgreSQL/Collector usam
portas locais configuráveis. Não há publicação de imagens ou deploy externo.
