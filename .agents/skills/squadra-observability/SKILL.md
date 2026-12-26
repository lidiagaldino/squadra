---
name: squadra-observability
description: Instrumentar Next.js server-side e Quarkus com OpenTelemetry, correlação e telemetria segura.
---

# squadra-observability

Leia AGENTS.md e apenas as decisões de arquitetura/telemetria do fluxo alterado. Instrumentação base: W3C Trace Context, OTLP Collector, health checks e logs correlacionados; métricas conforme suporte estável. Propague contexto no cliente HTTP server-side. Spans manuais só quando melhorarem diagnóstico; nomes estáveis/atributos baixa cardinalidade, sem tokens, cookies, segredos, IDs pessoais, nomes ou payloads. Exportação limitada por fila/timeout; falhas não podem bloquear negócio. Auditoria é persistência transacional independente da telemetria.

Siga os modos de AGENTS.md. FAST: confira propagação, redaction ou comportamento alterado no componente tocado. STANDARD: valide o fluxo correlacionado e a falha relevante do Collector/serviço quando o I/O foi alterado. FULL: valide traces Next.js–Quarkus–PostgreSQL, exportação, correlação e degradação sem Collector/serviço conforme aplicável.

As integrações de observabilidade hospedadas ficam no workflow manual independente de integração. Elas não são gate de merge de feature; preserve os testes e suas assertions. Uma implantação de produção ainda exige release validation e security gates obrigatórios.

Ao afirmar correlação distribuída, valide `Trace ID` **e** a cadeia `Parent Span ID` → `Span ID` entre serviços; um trace ID compartilhado não prova parentesco. Use rotas/span names templated e redija a evidência. Enquanto `opentelemetry-api` Java vulnerável a GHSA-ccrj-gw8r-854m permanecer vulnerável, não encaminhe `tracestate` ou baggage sem decisão de segurança; considere instrumentação HTTP automática que possa reinjetar contexto. Essa contenção não corrige o advisory nem permite deployment exposto.

Para Grafana Cloud, consulte a semântica de endpoint/sinal OTLP e mantenha credenciais em runtime server-side. Um Collector transformando atributos depois do recebimento não prova que um exportador direto da aplicação redige dados. Não habilite exportação externa direta até provar low-cardinality e redaction antes do envio; quando a allowlist reside no Collector/Alloy, use esse caminho aprovado. Preserve filas, timeouts e tentativas de export bounded e independentes da operação de negócio. Métricas/logs só são reportadas como disponíveis se readers/exporters estiverem efetivamente configurados.

Em Cloud Run, mantenha local Collector/Compose independente da configuração hosted. Hosted exporter deve permanecer desligado até owner aprovar endpoint, TLS, sampling, redaction e segredo OTLP; não criar/grant um segredo não usado. No estado de I04.7.6, API usa `QUARKUS_OTEL_ENABLED=false` e workflow não envia `OTEL_EXPORTER_OTLP_HEADERS` nem endpoint hosted. O advisory GHSA-ccrj-gw8r-854m tem exceção precisa somente para staging sintética até 2027-03-31; scanner e finding continuam ativos. Não chamar a exceção de resolução. Quarkus 3.40 LTS/BOM permanecem.

Não exija varredura ponta a ponta em correções sem relação com I/O; não reporte trace como observado sem evidência. Não imponha Grafana/Tempo/Loki/Prometheus fora de decisão aprovada.
