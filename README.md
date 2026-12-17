# Squadra

Aplicação web para gestão de campeonatos, com frontend Next.js, API reativa
Quarkus, PostgreSQL/Flyway e OpenTelemetry. O navegador acessa somente o
frontend; o Next.js chama a API pela rede interna do Compose.

## Iniciar o ambiente local

Requer Docker Engine e Docker Compose. Maven, Java, Node.js e pnpm não são
necessários para iniciar a aplicação.

1. Se o `.env` ainda não existir, crie-o e preencha os valores do seu tenant
   Auth0 e do banco:

   ```sh
   test -f .env || cp .env.example .env
   ```

2. Na raiz do repositório, execute:

   ```sh
   docker compose up
   ```

O Compose constrói as imagens a partir dos Dockerfiles com versões fixadas,
inicia PostgreSQL e Collector, aguarda o banco saudável, inicia a API, aguarda
seu readiness e então inicia o frontend. O Flyway aplica as migrations
automaticamente. Abra <http://localhost:3000>.

| Serviço | Acesso local |
| --- | --- |
| Frontend Next.js | `http://localhost:3000` |
| PostgreSQL | `localhost:55433` |
| OTLP/gRPC | `localhost:4317` |
| OTLP/HTTP | `localhost:4318` |
| Saúde do Collector | `http://localhost:13133/` |
| API Quarkus | Somente na rede Compose, em `http://api:8081` |

As portas publicadas escutam apenas em loopback. O PostgreSQL usa o volume
nomeado `squadra-local_postgres-data-v18`; `docker compose down` mantém os dados.
Não use `docker compose down -v` se quiser preservar o banco.

O `.env` raiz é a única fonte de configuração deste ambiente. O Compose entrega
as credenciais Auth0 somente ao runtime do frontend. O backend recebe apenas
issuer e audience OIDC, e conecta ao banco em `postgres:5432`. Arquivos `.env`
são ignorados pelo Git e excluídos dos contextos de build.

## Configurar Auth0

Use um tenant Auth0 de desenvolvimento já criado. Não coloque credenciais no
código, em argumentos de build ou em variáveis `NEXT_PUBLIC_*`.

No Auth0 Dashboard:

1. Crie ou selecione uma **Regular Web Application**.
2. Configure **Allowed Callback URLs** como
   `http://localhost:3000/auth/callback`.
3. Configure **Allowed Logout URLs** e **Allowed Web Origins** como
   `http://localhost:3000`.
4. Na API do Auth0, use o identifier `https://api.squadra.example` e o algoritmo
   de assinatura **RS256**.
5. Habilite os grants **Authorization Code** e **Refresh Token**, e habilite
   **Allow Offline Access** para a API.
6. Habilite uma conexão **Database** de email/senha para a aplicação. O login,
   cadastro e recuperação de senha continuam hospedados pelo Auth0.
7. Autorize a Regular Web Application a acessar a API em **User-Delegated
   Access**. Na API, confira **Settings > Application Access Policy**: se a
   política exigir autorização por aplicação, conceda acesso à aplicação em
   **Application Access**. O fluxo Authorization Code atua em nome do usuário;
   não configure apenas **Client Access**, que é para Machine-to-Machine. Dê
   somente as permissões da API necessárias à aplicação. Consulte a
   [documentação de client grants do Auth0](https://auth0.com/docs/get-started/applications/application-access-to-apis-client-grants).

Se o callback mostrar `Client is not authorized to access resource server`,
confira essa autorização para a API e a aplicação que correspondem aos valores
locais. O erro acontece antes da criação da sessão; repetir o login sem ajustar
a autorização no Dashboard não o corrige.

Preencha no `.env`:

- `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID` e `AUTH0_CLIENT_SECRET` da Regular Web
  Application.
- `AUTH0_SECRET` com um segredo aleatório hexadecimal de 64 caracteres.
- `APP_BASE_URL=http://localhost:3000`.
- `SQUADRA_API_AUDIENCE=https://api.squadra.example`.
- `OIDC_ISSUER` com o issuer publicado pelo tenant, incluindo a barra final;
  `OIDC_AUDIENCE` deve ser igual ao identifier da API e ao audience acima.
- `DB_USERNAME` e `DB_PASSWORD` para o usuário local do PostgreSQL.

O runtime Next.js usa `NODE_ENV=production`: os cookies de sessão e de
transação permanecem `HttpOnly`, `SameSite=Lax` e `Secure`, inclusive quando a
origem configurada é `http://localhost:3000`. O SDK gerencia o callback em
`/auth/callback`; tokens permanecem no servidor.

### Checagem manual do tenant

Com uma conta de teste já existente no tenant, abra `http://localhost:3000`,
inicie o login e confirme que o Auth0 retorna a `/auth/callback` e depois à
aplicação. No armazenamento do navegador, confira `HttpOnly`, `Secure` e
`SameSite=Lax` no cookie de sessão. Faça logout e confirme o retorno a
`http://localhost:3000` e o bloqueio de uma nova visita a `/dashboard` sem
autenticação. O E2E automatizado usa Keycloak descartável e não substitui essa
checagem do tenant real.

## Ambientes e validação

Validar a configuração Compose sem imprimir os valores interpolados do `.env`:

```sh
docker compose config --quiet
```

O comando de infraestrutura isolada continua disponível para desenvolvimento
fora dos containers:

```sh
docker compose up -d postgres otel-collector
```

A homologação local continua separada e usa seu próprio arquivo e projeto:

```sh
test -f .env.homologation || cp .env.homologation.example .env.homologation
docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml config --quiet
docker compose --project-name squadra-homologation --env-file .env.homologation -f compose.yaml -f compose.homologation.yaml up --build -d
```

A suíte E2E mantém PostgreSQL, Keycloak, Mailpit e Collector isolados; não usa
credenciais Auth0 reais. Para executá-la, instale Node/pnpm e os browsers de
teste conforme [frontend/README.md](frontend/README.md).

Os testes de regressão podem ser executados assim:

```sh
./backend/mvnw -f backend/pom.xml verify
cd frontend
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

A cobertura backend exigida é de pelo menos 80% das linhas. O aviso de
segurança OpenTelemetry registrado em
`docs/features/US0006-homologation-preparation.md` permanece aberto; esta
entrega não o suprime nem altera dependências.

`docker compose down` encerra os serviços sem apagar o volume do banco. A
homologação externa segue pendente até escolha e aprovação da hospedagem.
