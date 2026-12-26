# Sprint 4 — Mercado de transferências e finanças

## Entregue

- Cada clube de cada carreira tem um caixa isolado, inicializado com R$ 8 milhões, e um extrato persistente (valores inteiros em reais).
- Idade inicial de 18–34 anos, valor de mercado, salário por rodada e contrato até a terceira temporada, calculados a partir dos atributos fictícios existentes. A transferência renova o contrato por três temporadas incluindo a atual; não altera os atributos esportivos.
- Mercado com pesquisa, filtros de clube/posição, jogadores disponíveis, paginação, ficha individual e compra pelo preço de mercado após confirmação.
- Anúncio de jogadores do elenco, ofertas simuladas dos adversários (95% do valor de mercado), aceite, recusa e retirada do anúncio. Clubes elegíveis são selecionados por necessidade posicional e caixa; anúncios sem proposta podem receber uma nas rodadas seguintes.
- Receitas de bilheteria (R$ 180–280 mil por partida em casa), bônus por vitória (R$ 80 mil) ou empate (R$ 30 mil) e título (R$ 1 milhão). Salários são debitados uma vez por rodada, inclusive folga, de todos os clubes.
- Interface financeira com caixa, receitas/despesas (sem contar abertura como receita), folha salarial, resumo por categoria e extrato com filtros. Elenco atualizado e ficha de jogador. Se um titular for vendido, o plano tático local é recalculado preservando estilo e formação quando possível.

## Segurança e consistência

`POST /api/careers/:id/market` exige a chave de carreira e aceita objetos estritos:
- `{type:"buy", playerId, teamId}`
- `{type:"list"|"unlist", playerId}`
- `{type:"accept"|"reject", offerId}`

Preços são calculados exclusivamente no servidor. A compra é debitada do comprador e creditada ao vendedor em uma transação, juntamente com a mudança do atleta. Ofertas só podem ser consumidas uma vez. A trava da linha da carreira serializa ações do mercado e o avanço da rodada; falhas revertem todas as alterações. As regras rejeitam jogadores externos ao save, clubes sem caixa para compras, plantel comprador de 30 atletas e vendas que impeçam a escalação 4-3-3. Salários podem gerar saldo negativo (dívida), mas não se permite contratação sem caixa. O extrato e o saldo são atualizados juntos. Táticas e snapshots das partidas anteriores permanecem intactos.

## Compatibilidade

A quarta migração é aditiva: acresce atributos econômicos aos jogadores das carreiras anteriores, inicia os caixas e registros de abertura na rodada de migração. **Não cobra salários nem calcula receitas retroativamente**. Resultados, calendário, identificadores e chaves anteriores permanecem. Para instalar: backup do banco, `npx prisma generate`, `npx prisma migrate deploy`, build de backend e frontend. Não execute reset.

## Validação

- 16 testes unitários preexistentes e 4 testes integrados (novo teste cobre isolamento, compra e venda concorrentes, proposta recusada, bloqueio por orçamento e manutenção de elenco, conservação de caixa entre clubes e lançamentos da rodada).
- Migração SQL de uma carreira sintética anterior à Sprint 4 (partida disputada preservada, atributos esportivos inalterados, abertura de caixa na rodada correta).
- Build dos dois projetos e teste de navegador: criação, compra, anúncio, venda, três rodadas e persistência do extrato após reabrir a carreira; desktop e mobile sem overflow de página.

## Limitações planejadas

Economia fictícia e parametrização inicial uniforme; os valores são escolhas de balanceamento, não dados reais. Compra tem preço fixo e proposta não permite contraproposta nesta versão. Mercado ainda não implementa janela de transferências, salário negociável, renovação/expiração de contrato ou IA autônoma entre adversários. Envelhecimento, condição física e treinamento ficam para a Sprint 5; temporadas contínuas e gestão plena de contratos para a Sprint 8. Nenhuma transação envolve dinheiro real.
