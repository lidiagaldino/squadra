# Squadra — Development Guidelines
Versão 1.0.0

## Processo e fonte de verdade
Consultar product, mvp-specification, business-rules, roadmap, architecture e ui-ux-guidelines conforme a história. Divergências que afetam comportamento devem ser registradas e resolvidas. Não inventar regras. Spec → plano → implementação vertical → testes → revisão → entrega. Uma história pronta possui objetivo, escopo, RF/RN, critérios de aceite, dependências e dúvidas resolvidas. Não antecipar funcionalidades, tabelas, endpoints ou abstrações.

## Código
Inglês em código, contratos, erros técnicos e commits; português em documentação e UI. KISS, YAGNI, SOLID pragmático. Java: PascalCase/camelCase/UPPER_SNAKE_CASE, records para DTOs quando apropriado, injeção por construtor, métodos coesos. Sem Lombok por conveniência, BaseService/BaseResource ou interfaces artificiais. Quatro camadas e subpastas por responsabilidade; domain Java puro; application coordena; infra implementa ports; resources HTTP. Consultar architecture.md para dependências.

## Reatividade e dados
Mutiny: map síncrono, chain assíncrono, invoke efeito síncrono, call efeito assíncrono, onFailure para falhas. Proibido await bloqueante, subscribe manual, sleep, JDBC/ORM bloqueante no fluxo, operações paralelas na mesma sessão. Não engolir falhas. Transações reativas abrangem unidade completa; criação de evento + proprietária, agenda + validação, resultado + auditoria. Não manter transação aberta durante chamadas externas desnecessárias. Panache Repository, mapeamento explícito, evitar N+1 e consultas ilimitadas. Flyway JDBC exclusivamente para migrations; V001__create_users.sql como convenção proposta; não alterar aplicadas, seeds fictícios separados. PostgreSQL real nos testes.

## API e segurança
REST versionado, DTOs explícitos, OpenAPI, Problem Details e códigos estáveis. Validar identidade, vínculo, permissão, pertencimento, estado e entradas no backend. Nunca confiar em IDs/permissões do navegador. Contratos públicos separados e minimizados. Para PATCH protegido por `If-Match`: 400 valor malformado, 428 header ausente, 412 versão obsoleta, 409 apenas conflito de negócio independente; verificar autorização e escopo antes de comparar versão. Não registrar segredos, tokens, cookies, dados pessoais. Auditoria atômica e independente de logs. Cookies protegidos, CSRF, HTTPS em produção, segredos externos.

## Frontend
Next.js App Router, TS strict, Server Components padrão, Client Components apenas para interatividade. Acesso Quarkus exclusivamente server-side via módulo server-only central, com sessão, timeout, erros e trace context. Server Actions validam sessão e inputs; Route Handlers quando necessários. Zod para formulários; backend fonte definitiva. Tailwind + shadcn/ui, tokens, features isoladas, sem estado global desnecessário ou useEffect indiscriminado. Aplicar estados, acessibilidade, responsividade e tradução de erros.

## Observabilidade
OpenTelemetry desde I00, W3C Trace Context, OTLP Collector, logs estruturados correlacionados. Spans estáveis sem dados dinâmicos sensíveis; métricas de baixa cardinalidade; instrumentação automática primeiro. Falha de exportação não bloqueia negócio. Logs DEBUG/INFO/WARN/ERROR coerentes, sem duplicação nem payloads pessoais.

## Qualidade
JUnit domínio puro, Quarkus integração reativa, RestAssured, PostgreSQL real, migrations, autorização e concorrência. JaCoCo ≥80% de linhas, Spotless e ArchUnit são gates obrigatórios no CI; exclusões explícitas revisadas, nunca excluir regras para atingir meta. Testar sucesso, erro e fronteiras. Vitest/Testing Library para componentes, formulários e funções server-side. CI de feature: backend compile/testes, cobertura, Spotless, ArchUnit; frontend lint, typecheck, testes unitários e build de produção; Gitleaks. Playwright/axe, k6 antes do piloto, OSV, Trivy/SBOM, integração de observabilidade e resiliência/fault injection ficam em workflows separados acionados manualmente e não bloqueiam merge de feature. Esses resultados não demonstram prontidão de produção; production deployment exige security scanning e release validation obrigatórios. Não declarar sucesso sem evidência; registrar comandos, resultados e verificações não executadas.

## Git e entrega
Conventional Commits (ex.: feat(match): add result registration), branches curtas, sem alterações alheias. Não fazer push/deploy produção sem autorização. DoD: critérios atendidos, testes verdes, cobertura, arquitetura, segurança, integridade, observabilidade, UI responsiva, documentação e build; disponibilidade para validação. Homologação externa depende de hospedagem; registrar bloqueio em vez de simular. ADR para mudanças relevantes. IA não deve reduzir cobertura, desabilitar segurança ou ajustar testes para esconder falhas.
