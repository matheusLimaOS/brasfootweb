# Sprint 8 — Carreira contínua

## Entregas
- Transição explícita após o fim da liga e da copa opcional. O calendário e as classificações são reiniciados; o clube, a chave de recuperação, os saldos, o histórico financeiro e todos os jogos são mantidos.
- Histórico por temporada: classificação final, campeões, saldo ao arquivar, rankings persistidos, resultados e relatórios de partidas.
- Contratos elegíveis quando vencem na temporada atual ou na próxima. Renovação até a temporada atual + 2; reajuste de 10% arredondado para cima e taxa de três salários. O servidor valida titularidade, elegibilidade e saldo em transação; a renovação pode ocorrer inclusive ao fim da temporada.
- Aposentadoria efetiva na transição (36 anos ou previsão existente); contrato que expira sem renovação também retira o atleta do elenco ativo. O banco preserva os registros de atletas afastados para histórico.
- Clubes de IA renovam vínculos expirando quando podem pagar. A base gera jovens fictícios de 18–20 anos, potencial 75–92, conforme lacunas do elenco, sem taxa de transferência. Se possível, promove ao menos um atleta por clube e respeita o limite de 30. O objetivo é manter uma escalação válida de 4-3-3.
- Férias recuperam condição física e zeram lesões, cartões e suspensões; não há segundo envelhecimento, pois a Sprint 5 já envelhece no fim da última rodada.
- As telas preservam o estilo compacto original do projeto. Finanças podem ser consultadas por temporada.
- O bloqueio transacional e `expectedSeason` impedem repetição da transição e comandos atrasados, inclusive quando os números das rodadas se repetem. Clientes antigos sem esse campo funcionam só na primeira temporada.

## Migração sem redefinir o banco
Faça backup; em `backend`, execute `npx prisma migrate deploy` e `npx prisma generate`. Nenhuma migração anterior foi alterada. Saves da Sprint 7 recebem campos retrocompatíveis, e uma temporada já concluída pode ser arquivada diretamente.

## Limites e próximos passos
- Mesma composição da liga; a classificação histórica oferece base para futuras divisões, acessos e descensos, não implementados.
- Não há agentes livres, negociação de cláusulas, empréstimos ou mudança de clube do treinador. O atleta desligado não volta automaticamente ao mercado.
- A economia e os jovens são fictícios; não representam atletas e contratos reais. A lista das movimentações recentes na tela é limitada a 200 registros, preservados no banco. Histórico de rankings permanece arquivado; a tela mostra os cinco principais artilheiros de cada competição, além de títulos, tabela e partidas.
- Testes: `npm test` e `npm run test:integration` no backend com PostgreSQL de teste; build de ambos os projetos.
