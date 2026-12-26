# Sprint 5 — Condição física, treinamento e desenvolvimento

## Entregue

- Condição física de 0–100, potencial por idade e atributos, progresso de desenvolvimento, lesões de uma a três rodadas e sinalização de aposentadoria a partir de 36 anos.
- Cinco planos por clube: equilibrado (padrão), recuperação, ataque, técnica e defesa. O foco determina o atributo treinado, acelera a progressão e pode aumentar o risco de lesão. Reservas recuperam mais energia; goleiros sofrem menor desgaste.
- O motor de carreira v4 calcula atributos efetivos de cada titular usando o fator 0,65 + 0,35 × condição/100. A escalação automática e manual exclui lesionados. Amistosos conservam suas regras anteriores.
- Desenvolvimento determinístico por carreira, temporada, rodada e jogador. Jovens progridem mais rápido e veteranos podem perder atributos. A idade aumenta ao fim da liga. Mudanças de atributos recalculam o valor de mercado, não o salário.
- Relatório persistente da rodada por jogador, com diferenças de atributos, condição, lesão e idade. A interface apresenta a central de treino, lesões atuais, planos, histórico recente (até 180 registros), condição e potencial no elenco, seleção tática e ficha individual.
- As lesões e o mercado protegem a disponibilidade mínima de um 4-3-3 saudável. Caso uma transferência ou lesão invalide a escalação, a interface recalcula uma alternativa.

## API e persistência

O plano de treinamento é salvo por meio de POST em /api/careers/:id/training, autenticado pela chave do save, com plano e expectedRound. A alteração é serializada com o avanço de rodada; salvar novamente não gera experiência nem recuperação extra. O cálculo é executado uma vez por rodada para todos os clubes, na mesma transação dos resultados e lançamentos financeiros. Snapshots de partidas antigas permanecem iguais.

A quinta migração acrescenta os campos e a tabela de relatórios. Saves anteriormente existentes recebem condição 100, plano equilibrado, potencial inicial e zero lesões/experiência; não são inventados relatórios nem são alterados resultados anteriores. Aplique a migração com backup prévio, npx prisma generate e npx prisma migrate deploy. Não redefina o banco.

## Validação

- 19 testes unitários e 5 testes integrados, incluindo novos cenários de desgaste, recuperação, evolução, envelhecimento, lesões, escalação e persistência por rodada.
- Builds do backend e frontend.
- Migração testada sobre um save sintético anterior à Sprint 5: preservação das partidas, finanças e atributos existentes.
- Teste real no navegador: criação de carreira, seleção de plano, avanço de cinco rodadas, relatório de evolução, elenco, prancheta, ficha, persistência do plano ao recarregar e layout móvel sem overflow de página.

## Limitações e decisões de balanceamento

Regras de desgaste, recuperação, evolução, risco de lesão e idades são parâmetros fictícios iniciais, não dados médicos ou esportivos reais. O desgaste é calculado por rodada, não por minuto. O risco é limitado para manter o mínimo posicional necessário a uma escalação legal. A aposentadoria é sinalizada, sem remover jogadores do save; a transição efetiva entre temporadas e a gestão completa dos contratos permanecem planejadas. A IA dos adversários usa o plano equilibrado por padrão.
