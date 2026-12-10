# Squadra — Pacote de planejamento

Pacote Markdown para começar um repositório novo. Não contém código da aplicação nem reutiliza o repositório anterior. Documentos consolidados e enxugados das versões discutidas; não são transcrições literais. Product Brief atualizado para refletir as últimas decisões de negócio. As propostas não aprovadas estão em docs/decisions/pending.md.

## Como usar
1. Extraia o ZIP na raiz de um novo repositório vazio (inclua a pasta oculta .agents).
2. Leia AGENTS.md. As cinco skills seguem o formato SKILL.md, em .agents/skills/. Se seu agente não descobrir essa pasta automaticamente, configure o caminho suportado pela ferramenta ou instrua-o a ler os arquivos diretamente; não assuma compatibilidade universal.
3. Envie ao agente o prompt de docs/features/I00-bootstrap.md. Não inicie outras histórias antes de concluir a fundação.

## Conteúdo
Sete documentos principais em docs/, ADR da stack, registro de pendências, template de feature, especificação/prompt I00, AGENTS.md e cinco skills. Nenhuma implementação, deploy ou teste da aplicação foi executado. A estimativa histórica de esforço é preliminar e deve ser revista após o bootstrap.
