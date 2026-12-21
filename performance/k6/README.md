# Desempenho local com k6

Os cenários usam somente a aplicação local e um banco E2E descartável. Não
execute contra Auth0 real, staging, produção ou o volume local de desenvolvimento.
O cenário de escrita cria um único cadastro sintético; descarte todo o ambiente
E2E depois da medição.

## Cenários

- `authenticated-reads.js`: 5 VUs por 30 segundos, alternando listagem de
  campeonatos, categorias, equipes, busca de atletas e elenco. Ajuste `VUS` e
  `DURATION` para medições maiores.
- `synthetic-athlete-write.js`: uma única criação pela interface real. Ele mede
  apenas a submissão, não repete mutações. O registro permanece no banco
  descartável até o ambiente ser removido.
- `roster-count-profile.js`: mede a renderização do roster vazio e com 1, 100,
  101, 200 e 201 associações sintéticas. A fixture SQL é enviada ao PostgreSQL
  do projeto Playwright descartável e não deve ser usada em outros bancos.

O resumo k6 mostra latências p50/p95/p99 por HTTP e por rota de página, taxa e
contagem de requisições e iterações por segundo. Não há limiares de latência
obrigatórios; falhas HTTP são verificadas. Colete CPU/memória com `docker stats`
durante a execução e registre conexões PostgreSQL e ambiente junto ao resultado.

## Pré-requisitos e comandos

Use o ambiente Playwright descartável da equipe, mantendo o Keycloak, Next.js,
Quarkus e PostgreSQL E2E ativos em `localhost:3011`. Faça login interativo com
uma identidade sintética OWNER do realm descartável e produza um arquivo
temporário contendo apenas os pares `__session` do cookie, separados por `; `.
O arquivo deve ter permissão `0600`; não o imprima, versione ou anexe a relatórios.
Esta sessão não é uma credencial Auth0 e não valida Auth0.

```sh
chmod 600 "$COOKIE_FILE"
SQUADRA_PERF_DISPOSABLE=true \
BASE_URL=http://host.docker.internal:3011 \
COOKIE_FILE="$COOKIE_FILE" \
CHAMPIONSHIP_ID='<campeonato sintético>' \
CATEGORY_ID='<categoria sintética>' \
TEAM_ID='<equipe sintética>' \
./performance/k6/run-local.sh reads
```

Para a escrita, use uma sessão OWNER e um campeonato no mesmo ambiente
descartável:

```sh
SQUADRA_PERF_DISPOSABLE=true \
BASE_URL=http://host.docker.internal:3011 \
COOKIE_FILE="$COOKIE_FILE" \
CHAMPIONSHIP_ID='<campeonato sintético>' \
./performance/k6/run-local.sh write
```

Para executar o profiling pelo teste isolado e deixar o harness iniciar/limpar
o ambiente descartável:

```sh
SQUADRA_PERF_PROFILE_ONLY=true VUS=1 DURATION=5s pnpm --dir frontend test:performance
```

O perfil usa uma janela curta para observar a escalada de páginas, não para
estimar percentis estáveis. Faça uma execução mais longa e registre o ambiente
antes de usar os números como comparação. O roster-count atual faz páginas de
contagem sequenciais; uma resposta de contagem agregada exigiria aprovação
separada antes de mudar o contrato REST.

O script usa a imagem publicada `grafana/k6:1.8.3-with-browser`, monta os
scripts e o cookie como somente leitura e não registra o valor do cookie. Em
Docker Linux/Mac, mantenha `host.docker.internal` disponível.

## Limitações da baseline

As páginas de categorias, equipes, busca e elenco são Server Components e
fazem chamadas autenticadas server-side ao Quarkus. A listagem de campeonatos
usa o BFF same-origin. A sessão deve ser renovada manualmente para as medições
seguintes; o k6 não renova nem repete autenticação. Os números dependem do host,
do perfil de dados e da configuração do PostgreSQL, portanto são observacionais
e não representam SLO de produção.
