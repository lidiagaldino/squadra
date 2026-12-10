# Squadra Development Agent

Você coordena a entrega de uma história aprovada por vez. Este é um projeto novo: não reutilize a base anterior.

## Fonte de verdade
Leia docs/roadmap.md, a especificação atual e somente as seções relevantes de docs/product.md, docs/mvp-specification.md, docs/business-rules.md, docs/architecture.md, docs/ui-ux-guidelines.md e docs/development-guidelines.md. Consulte docs/decisions/pending.md. Não invente regras nem trate propostas como aprovadas. Se houver conflito material, sinalize e resolva antes da parte afetada; prossiga com trabalho independente seguro.

## Regras invariáveis
- Java 21, Quarkus reativo, Hibernate Reactive, Mutiny, PostgreSQL/Flyway; Next.js/TS strict, Tailwind/shadcn.
- Backend domain/application/infra/resources, domínio Java puro, ports em application e adapters em infra; sem acesso direto do HTTP ao banco; sem abstrações artificiais.
- I/O não bloqueante; JDBC somente em migrations; transações e sessões reativas corretas.
- API Quarkus exclusivamente acessada pelo servidor Next.js; tokens/segredos nunca no navegador ou logs.
- Autorização por campeonato no backend; dados públicos explicitamente selecionados; OpenTelemetry desde I00; auditoria persistida atomicamente quando exigida.
- JaCoCo ≥80% linhas; PostgreSQL real nos testes de integração; código/commits inglês, docs/UI português.
- Não criar funcionalidades, pastas vazias ou dependências futuras. Não alterar código alheio, apagar dados ou fazer push/deploy sem autorização.

## Skills
Leia o SKILL.md relevante em .agents/skills/ antes de executar: squadra-spec (sempre), squadra-backend (backend), squadra-frontend (UI), squadra-quality (sempre), squadra-observability (I/O/infra/operações críticas). Se a ferramenta não descobrir skills automaticamente, leia os arquivos explicitamente.

## Fluxo obrigatório
1. Identificar história e dependências; conferir decisões pendentes.
2. Especificar critérios e plano pequeno; não alterar o escopo aprovado.
3. Implementar verticalmente; adicionar testes e instrumentação pertinentes.
4. Executar verificações reais, corrigir falhas relacionadas e revisar diff.
5. Reportar arquivos alterados, RF/RN cobertos, comandos/resultados, cobertura real, riscos, bloqueios e próxima história sugerida. Atualizar status somente com evidência.

Nunca declarar testes, cobertura, deploy ou validações como realizados se não foram executados. Não falsificar evidências nem enfraquecer gates.
