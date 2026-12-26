# Sprint 6 — Partidas acompanhadas e motor de eventos

## Entregue

- Novo motor de carreira v5, calcula eventos dos minutos 1 a 90, com placar, autoria dos gols, assistências, finalizações, defesas, faltas, cartões amarelos e vermelhos, segundo amarelo, intervalo e encerramento.
- Modo acompanhado: controle automático em blocos de cinco minutos (pausa no intervalo) e avanço manual de um, cinco, quinze minutos ou até o intervalo/final. Cronologia e estatísticas correspondem aos lances reais gerados pelo servidor, não a um roteiro derivado do placar.
- O treinador pode mudar a postura (equilibrada, ofensiva, defensiva) e efetuar até cinco substituições de posições equivalentes, sem reentrada e sem trocar jogadores expulsos. A IA adversária tenta trocar jogadores aos 60 e 75 minutos. A simulação rápida faz o mesmo para ambos os clubes.
- Condição física pré-jogo reduz atributos, desgaste durante o jogo reduz rendimento, vantagem numérica afeta ataque e defesa. O desgaste ao fechar a rodada e o risco de lesão são proporcionais aos minutos disputados. O histórico de desenvolvimento mantém o indicador de participação para titulares e reservas que entraram.
- Estatísticas por equipe (posse, finalizações, no alvo, faltas, cartões, trocas) e por atleta (minutos, gols, assistências, finalizações, cartões); relatório pode ser aberto no calendário de qualquer jogo da rodada.
- Acompanhar partida salva a sessão no PostgreSQL; ao recarregar, o mesmo minuto, placar, escalação, estilo e eventos são recuperados. Mercado e treinamento ficam bloqueados até a partida terminar. Para folgas, use a simulação rápida.

## Persistência e API

Migração aditiva: careers.liveMatch e career_fixtures.matchReport, ambos JSONB opcionais. Partidas anteriores preservam o placar, snapshot e motor de origem, usando a reprise ilustrativa identificada da Sprint 3. Novos jogos têm snapshots de estado inicial, seed e histórico de decisões, e relatório final persistido. O motor pode reproduzir a cronologia a partir desses dados. A API pública da carreira não entrega a seed de uma partida em andamento.

- POST /api/careers/:id/live/start: expectedRound e tactics opcional; inicializa o jogo sem avançar a liga.
- POST /api/careers/:id/live/step: expectedRound, expectedRevision, minutes (0–45) e decision opcional (style ou substitution com out/in). Revisão evita que dois comandos concorrentes sejam aplicados. Zero minutos exige uma decisão.
- GET /api/careers/:id/fixtures/:fixtureId/report: relatório da partida encerrada, null para partidas legadas.
- POST /api/careers/:id/advance: mantém a simulação instantânea, agora também com relatórios v5. Rejeita enquanto partida acompanhada está aberta.

Todos exigem a chave da carreira. Uma trava por carreira serializa decisões, avanço da rodada, mercado e treino. No encerramento, resultados da liga, classificação derivada, receitas, salários e desenvolvimento são confirmados em uma transação. Não há encerramento parcial nem repetição automática de comando após resposta perdida.

## Validação

- 22 testes unitários: três novos testes de avanço segmentado, replay de decisões e consistência estatística em 120 partidas.
- 6 testes integrados: um novo cenário de partida acompanhada, com autorização, retomada, decisões, revisão concorrente, fechamento e participação de reservas; testes anteriores adaptados para validar o novo snapshot v5.
- Migração testada em save sintético da Sprint 5, preservando campos anteriores, resultados, finanças e desenvolvimento.
- Build backend e frontend.
- Teste em navegador desktop e mobile: abertura, avanço, mudança de postura, substituição, intervalo, recarga, encerramento, relatório, simulação rápida e acesso ao elenco; sem erros de JavaScript ou overflow horizontal de página no celular.

## Limitações e balanceamento

O cronômetro é virtual e o servidor avança sob comando (não em tempo real em segundo plano); ao sair da tela a partida fica aguardando. A simulação tem 90 minutos regulamentares, sem acréscimos ou prorrogação. As substituições mantêm a posição e formação inicial; mudanças durante a partida afetam a postura, não a formação. Cartões influenciam a partida atual; suspensões entre rodadas, lesões durante a partida e torneios eliminatórios serão evoluções futuras. O motor mantém no mínimo sete atletas por lado, usando cobertura improvisada se o goleiro for expulso. A narração, probabilidades e estatísticas são geradas por regras próprias com parâmetros fictícios iniciais; o balanceamento deve ser refinado com testes de temporadas. Amistosos conservam as regras e o replay anteriores.
