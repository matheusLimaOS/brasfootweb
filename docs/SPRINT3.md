# Sprint 3 — Interface e experiência de jogo

## Escopo entregue

- Tema original de manager clássico: navegação lateral desktop, navegação superior mobile, tabelas densas, contraste claro, central do treinador, próximo adversário e desempenho.
- Prancheta tática: formações 4-3-3, 4-4-2 e 3-5-2 (somente quando há atletas suficientes), estilos equilibrado/ofensivo/defensivo, seleção manual dos titulares por posição, reservas e seleção automática.
- Elenco mostra atributos reais da base, titularidade e posição. A identidade do clube é indicada por sigla em vez de escudo oficial.
- Reprise textual de amistosos e partidas da carreira com cronômetro, pausa, avanço ao placar final e visualização dos gols. É uma apresentação ilustrativa do placar previamente calculado, e não um registro de eventos da simulação.
- Carreiras existentes, histórico, amistosos e todas as três migrações anteriores preservados. Nenhuma migração adicional é necessária.

## Contrato de API

`POST /api/careers/:careerId/advance` mantém `expectedRound` obrigatório e aceita opcionalmente `tactics: { formation, style, lineup }`. Lineup contém exatamente 11 IDs distintos do clube gerenciado naquele save. O servidor valida a composição posicional e rejeita IDs de outros clubes/saves. A validação e a rodada fazem parte da mesma transação: erros revertem o claim. As táticas são aplicadas só ao clube treinado; os adversários continuam com escalação automática em 4-3-3. A escolha ofensiva ou defensiva modifica ataque e defesa em sentidos opostos. O snapshot JSON da partida customizada registra a versão 3, as formações, estilos e os titulares; chamadas anteriores sem táticas mantêm o motor 2 e o comportamento anterior.

O plano de jogo fica salvo por carreira no navegador. O plano ainda não sincroniza entre dispositivos; os titulares e as táticas usados em cada jogo ficam persistidos no snapshot do PostgreSQL.

## Validação

- `cd backend && npm test && npm run build`
- `cd backend && npm run test:integration` com banco de testes, API e seed.
- Build do frontend e execução em navegador desktop/mobile: criação de carreira, seleção manual, alteração tática, disputa de rodadas, classificação, calendário, reprise, recuperação das preferências após recarregar, amistoso e histórico.

## Próximas etapas

Idade e condição física ainda não existem no domínio dos atletas. Não foram inventados atributos nem valores no frontend. Mercado, finanças, lesões, substituições durante o jogo, eventos completos no motor, escudos oficiais licenciados, novas temporadas e contas de usuário continuam no backlog. A reprise não altera resultados nem permite intervenção durante a partida.
