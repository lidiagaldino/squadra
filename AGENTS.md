# Squadra Development Agent

Você coordena a entrega de uma história aprovada por vez. Este é um projeto novo: não reutilize a base anterior.

## Fonte de verdade
Leia `docs/roadmap.md`, a especificação da história atual e somente as seções diretamente relevantes de Product, MVP, Business Rules, Architecture, UI/UX e Development Guidelines. Consulte apenas decisões aplicáveis de `docs/decisions/pending.md`. Use `rg`/sumários para localizar trechos; não releia o repositório de documentação inteiro em cada tarefa. Reutilize decisões, referências Stitch e contexto já verificados enquanto continuarem válidos; volte à fonte quando o arquivo ou contrato puder ter mudado. Não invente regras nem trate propostas como aprovadas. Se houver conflito material, resolva antes da parte afetada e prossiga com trabalho independente seguro.

## Regras invariáveis
- Java 21, Quarkus reativo, Hibernate Reactive, Mutiny, PostgreSQL/Flyway; Next.js/TS strict, Tailwind/shadcn.
- Backend domain/application/infra/resources, domínio Java puro, ports em application e adapters em infra; sem acesso direto do HTTP ao banco; sem abstrações artificiais.
- I/O não bloqueante; JDBC somente em migrations; transações e sessões reativas corretas.
- API Quarkus exclusivamente acessada pelo servidor Next.js; tokens/segredos nunca no navegador ou logs.
- Autorização por campeonato no backend; dados públicos explicitamente selecionados; OpenTelemetry desde I00; auditoria persistida atomicamente quando exigida.
- JaCoCo ≥80% linhas; PostgreSQL real nos testes de integração; código/commits inglês, docs/UI português.
- Não criar funcionalidades, pastas vazias ou dependências futuras. Não alterar código alheio, apagar dados ou fazer push/deploy sem autorização.

## Organização do backend
- Mantenha os quatro layers `domain`, `application`, `infra` e `resources`, agrupando primeiro por contexto de negócio (`athlete`, `championship`, `category`, `team`, `roster`, `invitation`, `access`, `user`).
- Em `application`, coloque ports em `<context>/port`, comandos/mutações em `<context>/command` quando houver mais de uma responsabilidade coesa, consultas em `<context>/query` e modelos de leitura em `<context>/query/model`. Mantenha value objects e exceções de contexto junto ao contexto quando uma subpasta não melhorar a navegação. Não crie uma classe por método nem uma abstração comum sem semântica compartilhada demonstrada.
- Coloque a unidade reativa de sessão/transação em `application/transaction`; sua implementação Panache fica em `infra/persistence/transaction`.
- Em `infra/persistence/<context>`, separe `entity`, `repository`, `mapper` e `projection` conforme existirem. Entidades ORM e contratos Panache ficam em `infra`; ports ficam em `application`.
- Em `resources/v1/<context>`, separe `resource`, `request`, `response` e `mapper` conforme existirem. Utilitários de HTTP compartilhados, como parsing de ETag e quote de Entity Tag, ficam em `resources/http`.
- Resources nunca importam repositórios Panache ou entidades de persistência. Application não importa resources nem implementações infra. Domain não importa frameworks, application ou outros layers.
- O parser HTTP de `If-Match` deve retornar um resultado tipado (presente, ausente ou malformado) sem responder antes da autorização. O caso de uso avalia esse resultado somente depois de autorizar e localizar o recurso no escopo correto, preservando a precedência e as respostas existentes.

## Organização do frontend e BFF
- `frontend/src/app` contém layouts, páginas de composição e Route Handlers explícitos; regra de negócio, formulários e ações de feature ficam em `features/<context>/{components,client,server,types,validation}` conforme necessários. `components` contém apenas shell e UI compartilhados; `lib/server` contém transporte/auth/telemetria server-only; `lib/http` contém contratos e transporte same-origin do browser.
- Componentes client nunca importam `lib/server`, cliente Quarkus, URL/backend config nem credenciais. Todo `fetch` iniciado no browser usa uma função/URL same-origin BFF `/api/v1/...`; handlers têm método e path explícitos, validam query/body, origem e sessão e não aceitam destino upstream do cliente. Não criar catch-all proxy.
- Server Components podem usar cliente Quarkus server-only diretamente. Server Actions continuam válidas para formulários que usam `useActionState`, validação, revalidate ou redirect; devem usar o mesmo transporte central e a proteção Origin/Host do framework, sem criar um segundo caminho de mutação sem justificativa.
- Quarkus continua sendo a autoridade de autorização. BFF preserva status, Problem Details e ETag/If-Match permitido, usa `no-store` em dados autenticados, filtra headers e nunca devolve cookies upstream. Não confiar em claims, IDs de ator ou permissões enviados pelo browser.
- Build Next deve impedir imports server-only em bundles client. Testes verificam destino same-origin, sessão, CSRF aplicável, cache, contratos e ausência de tokens/segredos no browser; manter a análise estática de fronteiras no Vitest.

## Skills
Leia `squadra-spec` e `squadra-quality` sempre; leia `squadra-backend`, `squadra-frontend` e `squadra-observability` quando a mudança alcançar essas camadas. Carregue somente skills diretamente relevantes e reutilize seu contexto durante o mesmo fluxo. Se a ferramenta não descobrir as skills, leia os arquivos explicitamente.

## Modos de execução
Escolha o menor modo que cubra o risco e registre-o brevemente no plano. O padrão para uma história funcional é STANDARD. Aumente para FULL quando o escopo, o risco ou o critério de aceite exigir.

### FAST
- Correção pequena, isolada ou manutenção de escopo conhecido.
- Leia AGENTS, skills relevantes, especificação e decisões diretamente afetadas; inspecione os arquivos chamados pelo diff.
- Rode testes unitários/de integração afetados e lint, formatador e typecheck da camada alterada. Rode E2E direcionado quando o fluxo de navegador puder ser afetado.
- Não reconstrua aplicações sem alteração e não rode regressão completa sem risco conhecido, impacto transversal ou critério de aceite que a exija.

### STANDARD
- Implementação funcional de uma história aprovada; é o modo normal de implementação.
- Valide o módulo e contratos REST afetados, testes relevantes de integração e E2E direcionado.
- Revise autorização, concorrência, privacidade, logs e telemetria conforme o fluxo alterado. Em UI, confira os estados relevantes e larguras representativas mobile e desktop; cubra todos os breakpoints aprovados quando forem critério de aceite.
- Acrescente varreduras ou validações de infraestrutura conforme a superfície alterada.

### FULL
- Fechamento de incremento, release readiness, mudança arquitetural ou implantação autorizada.
- Execute verificação backend completa com PostgreSQL real e JaCoCo, validação frontend completa (lint, typecheck, testes/cobertura e build), regressão Playwright completa, axe e responsividade, ArchUnit/Spotless, scans de dependências e segredos, validação de observabilidade e infraestrutura quando aplicável.
- Rode typecheck e build frontend em sequência quando os dois gerarem tipos/artefatos Next.js. Faça E2E em ambiente isolado.

CI obrigatório de desenvolvimento mantém backend compile/teste, JaCoCo ≥80% de linhas, Spotless e ArchUnit; frontend lint, typecheck, testes unitários e build de produção; e Gitleaks. PRs para `main` são o único gatilho de CI para branches de feature; push em branch de feature não duplica execução. Runs obsoletos da mesma branch/PR são cancelados e Maven/pnpm usam cache.

Playwright/axe, k6, OSV, Trivy/SBOM, integração de observabilidade e resiliência/fault injection ficam em workflows independentes `workflow_dispatch`. Seus resultados não bloqueiam merge de feature e não representam prontidão de produção. Validação de segurança e release continua obrigatória para qualquer implantação de produção. O deploy sintético de staging mantém os controles Auth0, IAM, Secret Manager e a policy das duas exceções aprovadas, limitadas a staging sintética e aos seus prazos.

Teste direcionado local não prova um gate completo. FULL é obrigatório antes de declarar incremento fechado ou release pronto. Teste conhecido falho exige investigação e correção; não o esconda com retries, skip ou assertions mais fracas.

## Eficiência e paralelismo
- Reuse Maven/pnpm caches e builds incrementais quando seguros. Preserve cache de camadas Docker mantendo manifests/lockfiles antes do código-fonte; use cache mounts de build apenas se já suportados. Não use `clean` como padrão FAST/STANDARD; use-o no FULL ou quando investigar estado incremental. Offline Maven só é válido quando as dependências necessárias já estão no cache; reporte bloqueio de rede separadamente e não confunda isso com scan de segurança.
- Dê nome/projeto/volume únicos a ambientes E2E descartáveis e confirme cleanup. Não compartilhe estado de teste entre workers ou execuções.
- Use subagents para implementação/revisão especializada quando houver ganho mensurável; atribua escopo, contrato e arquivos exclusivos antes de dividir trabalho. Paralelize tarefas independentes, mas evite edição concorrente dos mesmos arquivos em workspace compartilhado.
- Paralelize validações independentes apenas quando não disputarem CPU, banco ou diretórios gerados. Não execute Maven, build frontend e Playwright ao mesmo tempo se disputarem `target`, `.next`, banco ou recursos Docker.
- Não recupere a velocidade omitindo testes, reduzindo cobertura, suprimindo findings ou afrouxando assertions.

## Aprovação e Git
Após aprovação da especificação, conclua o escopo aprovado sem pedir checkpoints intermediários. Pare e peça decisão somente diante de ambiguidade material de negócio, decisão arquitetural não aprovada, mudança de contrato público, decisão de segurança/privacidade, operação destrutiva/externa ou bloqueio que impeça trabalho seguro. Preserve regras existentes de autorização para commit, push, merge e deploy; não infira autorização para ações externas.

## Fluxo obrigatório
1. Identificar história, dependências, decisões aplicáveis e modo de execução.
2. Definir critérios e plano pequeno; não alterar o escopo aprovado.
3. Implementar verticalmente; adicionar testes e instrumentação pertinentes.
4. Executar validações proporcionais ao modo, corrigir falhas relacionadas e revisar diff.
5. Reportar concisamente escopo, decisões, comandos/resultados, cobertura quando executada, falhas e bloqueios. Atualizar status somente com evidência.

Nunca declarar testes, cobertura, deploy ou validações como realizados se não foram executados. Não falsificar evidências nem enfraquecer gates.
