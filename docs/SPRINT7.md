# Sprint 7 — Competições, rankings e disciplina

## Entregue

- Base inicial ampliada de seis para doze clubes: Cruzeiro, Atlético-MG, Bahia, Fortaleza, Grêmio e Internacional foram adicionados ao seed anterior, com elencos e atributos **fictícios** gerados pelo próprio projeto. O seed continua idempotente e não recria elencos existentes. A seleção do clube treinado está garantida também na liga compacta.
- Nova carreira oferece liga de seis (10 rodadas, 30 jogos) ou doze clubes (22 rodadas, 132 jogos), com Copa Nacional opcional após a liga. A API mantém o comportamento de liga sem copa quando o parâmetro cupEnabled é omitido.
- Copa de jogo único, até quatro fases para doze clubes (11 jogos). Todos os participantes da liga entram; os melhores classificados recebem folga inicial quando necessário para chegar a uma potência de dois. Os classificados são reordenados a cada fase pela posição final na liga, com mando para a melhor campanha. Empates são decididos nos pênaltis, sem alterar gols regulamentares.
- Partidas da copa usam o mesmo motor acompanhado ou rápido. Resultados da copa não alteram tabela da liga, que recebe título e prêmio próprio (R$ 1 milhão); o vencedor da copa recebe R$ 750 mil. Salários e desenvolvimento continuam por rodada global inclusive para clubes com folga ou eliminados.
- Rankings de artilharia, assistências, minutos, cartões e estatísticas por atleta. Filtros por clube, competição e nome; ficha individual também apresenta totais. Os dados são calculados a partir dos relatórios de jogo persistidos, incluindo os da Sprint 6. Gols de disputas de pênaltis não entram na artilharia.
- Registros de transferência preservam a equipe representada em cada partida; na classificação geral, totais do mesmo jogador são somados. Jogos sem relatório, anteriores à Sprint 6, continuam na tabela e na cobertura indicada, mas não inventam autores.
- Disciplina: um jogo de suspensão a cada três amarelos e a cada expulsão; as sanções podem acumular. Ciclo de amarelos é compartilhado pela liga e copa. Suspensos não entram no banco nem na escalação manual ou automática. Penalidades seguem o atleta se transferido; só são cumpridas quando o clube disputa partida. Se suspender todos os atletas elegíveis impedir um 4-3-3 saudável, o excedente é adiado. Lesionados com punição podem cumpri-la enquanto o clube joga.
- Telas de Competições e Estatísticas, fases da copa, resultado por pênaltis, histórico esportivo da temporada, controle disciplinar, pesquisa e filtros. Calendário identifica as fases; ficha individual mostra disponibilidade e números acumulados.

## Migração e arquitetura

Nova migração aditiva nos campos de carreira, jogador e fixture. Liga e copa têm identificação própria, identificador de temporada, resultado regulamentar e desempate separados. A chave única de confrontos inclui temporada e competição, preparando a futura transição entre temporadas. Coleções existentes, posições, placares e snapshots permanecem. Sprints anteriores não recebem copa retroativa e suas punições começam zeradas; rankings aproveitam relatórios existentes.

Os rankings usam agregação SQL parametrizada do JSONB dos relatórios, agrupando por atleta, clube e competição. Novas fases da copa, penalidades, resultados, prêmios, avanço e desenvolvimento são confirmados atomicamente na transação de encerramento da rodada. O bloqueio e as revisões de partida da Sprint 6 são preservados.

Na integração da versão, faça backup, execute npx prisma generate, npx prisma migrate deploy e npx prisma db seed. Não redefina o banco.

## Validação

- 25 testes unitários, com três novos testes para chaves de 2–40 clubes, pênaltis reprodutíveis e suspensões.
- 7 testes integrados, incluindo liga/copa completas, classificação independente, gols dos rankings, suspensões e folgas, modo acompanhado na copa, premiação e concorrência no encerramento.
- Migração testada em save sintético da Sprint 6, incluindo relatório preexistente preservado byte a byte em seus valores JSON.
- Builds do backend e frontend.
- Teste no navegador: criação de carreira compacta com copa, liga inteira, rankings e filtros, todas as fases da copa, campeões, histórico, ficha do jogador, reabertura do save e telas móveis sem overflow horizontal de página.

## Limitações e balanceamento

A copa ocorre após a liga (não intercalada), com reclassificação por campanha a cada fase e pênaltis rápidos calculados ao fim dos 90 minutos; sem prorrogação nem animação de cobranças. Os formatos e valores de premiação são regras próprias simplificadas, não reproduções de competições oficiais. Os elencos são fictícios, não dados esportivos atualizados. A disciplina é compartilhada entre competições para simplificar a gestão, com adiamento em elencos insuficientes. A tela de histórico cobre a temporada atual; renovação de temporada, promoção/rebaixamento, expiração contratual e aposentadoria efetiva continuam planejadas para etapas seguintes.
