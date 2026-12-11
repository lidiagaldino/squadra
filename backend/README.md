# Backend — Squadra

## Requisitos locais

- Java 21 LTS
- Docker com suporte a Testcontainers para os testes de integração
- O Maven Wrapper baixa a distribuição Maven fixada pelo projeto

## Executar os testes

Na raiz do repositório:

```sh
./backend/mvnw -f backend/pom.xml verify
```

Os testes iniciam um PostgreSQL real via Quarkus Dev Services, aplicam as migrations Flyway e verificam a conexão pelo cliente reativo.

## Executar em desenvolvimento

Na raiz do repositório, inicie PostgreSQL e Collector:

```sh
test -f .env || cp .env.example .env
docker compose up -d postgres otel-collector
```

Em outra sessão, carregue as mesmas credenciais locais e execute o Quarkus:

```sh
set -a
. ./.env
set +a
./backend/mvnw -f backend/pom.xml quarkus:dev
```

Endpoints técnicos disponíveis:

- `GET /api/v1/bootstrap`
- `GET /q/health/live`
- `GET /q/health/ready`

O backend envia telemetria OTLP/gRPC para `OTEL_EXPORTER_OTLP_ENDPOINT` (padrão local: `http://localhost:4317`). A exportação é assíncrona; Collector indisponível não interrompe respostas HTTP. O Dev Service automático de observabilidade do Quarkus fica desativado no perfil `dev` para usar o Collector do Compose.

O health check do Collector responde em `http://localhost:13133/`. Para
encerrar os serviços locais sem apagar o banco, execute `docker compose down`.
