# Sprint 2 — Modo carreira e pontos corridos

## Escopo entregue

- Criar uma carreira persistente com nome, treinador e clube escolhido.
- Copiar a base inicial de clubes e jogadores para cada carreira, sem alterar amistosos ou dados de outras carreiras.
- Disputar uma temporada de turno e returno com 2 a 40 clubes (incluindo números ímpares, com folga).
- Com a base original de seis clubes: 10 rodadas, 30 partidas, três partidas por rodada. Com 20 clubes: 38 rodadas, 380 partidas.
- Classificação por pontos (3/1/0), vitórias, saldo de gols, gols marcados e sigla/ID como desempate estável. Não pretende reproduzir regulamentos específicos de ligas reais.
- Simular todos os jogos da rodada usando os 11 titulares automáticos e o motor versão 2 da Sprint 1.
- Acompanhar tabela, rodada, elenco, resultados e campeão ao final da temporada.
- Retomar saves no mesmo navegador ou com uma chave de recuperação.

## Modelo de dados

`Career` mantém o treinador, clube escolhido (ID do clube de origem), temporada e próxima rodada. `CareerTeam` e `CareerPlayer` são cópias independentes do catálogo; alterações futuras à base não mudam uma carreira criada. `CareerFixture` representa a partida agendada ou concluída. As FKs compostas impedem que uma partida ou jogador referencie um clube de outra carreira.

A classificação é derivada das partidas concluídas, evitando inconsistências entre resultados e uma tabela persistida separadamente. Cada resultado contém seed, versão do motor e snapshot dos titulares para reprodução. A migração é aditiva e não apaga dados da Sprint 1.

## API

| Método | Rota | Entrada/saída |
|---|---|---|
| POST | /api/careers | `{name, managerName, teamId}`; retorna `{data: {career, token}}` (201) |
| GET | /api/careers/:id | Bearer token da carreira; retorna estado atual |
| POST | /api/careers/:id/advance | Bearer token e `{expectedRound}`; retorna estado atualizado |

O servidor gera uma chave aleatória de 256 bits para cada carreira, guardando apenas o hash SHA-256. O frontend mantém a chave localmente e permite copiá-la para recuperar o save. Não use a chave na URL nem compartilhe com terceiros. Não há autenticação de conta ou lista global de saves nesta fase. A API ainda é um MVP local; para produção, adicione autenticação de conta, HTTPS, rate limiting, gestão/recuperação de chaves e controles de acesso.

O avanço usa uma transação PostgreSQL: valida a chave, compara a rodada esperada, reivindica a rodada com atualização condicional e processa todas as partidas. Duas requisições simultâneas da mesma rodada não avançam duas vezes; a concorrente recebe 409. Erros revertem toda a transação. A última rodada encerra a temporada; não há início automático de outra temporada.

## Executar

A partir das instruções do README, aplique todas as migrações (`npx prisma migrate deploy`), execute o seed não destrutivo e abra o frontend. A aba Carreira permite criar o save e disputar as rodadas.

`npm test` valida motor, calendário e classificação. `npm run test:integration` requer API rodando e PostgreSQL de teste; cobre as rotas de amistoso e uma carreira completa, token inválido, isolamento entre saves e concorrência. O GitHub Actions executa esses verificadores em ambiente com PostgreSQL.

## Validação desta entrega

- 15 testes unitários (5 da Sprint 1 e 10 de liga/classificação) aprovados.
- 2 testes de integração aprovados contra PostgreSQL 16 temporário, incluindo migrações, seed, amistoso, histórico, replay, concorrência, isolamento e encerramento da temporada.
- Build de produção do backend e frontend aprovado.
- Teste de navegador em viewport de 390 × 844: criar carreira, avançar rodada, consultar classificação/elenco, recarregar e recuperar a carreira em outro contexto. Sem erros de JavaScript no fluxo verificado. Este smoke test foi executado localmente, sem dependência adicional no projeto.

## Fora de escopo

Escalação manual, táticas customizadas, eventos minuto a minuto, lesões/cartões, mercado, contratos, finanças, outras competições, acesso/rebaixamento, múltiplas temporadas, cadastro de usuários e multiplayer. As funcionalidades de amistoso e histórico da Sprint 1 continuam disponíveis.
