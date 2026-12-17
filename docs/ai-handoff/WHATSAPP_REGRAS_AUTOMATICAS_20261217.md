# Regras automáticas do número principal (17/12/2026)

Pedido do Francis: no número geral, a conversa nova vai para a principal; se não responder em 5 min, passa sozinha para a reserva; fora do horário e no fim de semana vai mensagem automática ao cliente e a conversa vai para ele, com aviso no celular.

## Como funciona
- Configuração por empresa (sem nomes no código): Configuração do WhatsApp › Distribuição › "Regras automáticas do número principal".
  - Repasse automático: o primeiro secundário é o reserva. Prazo conta só dentro do horário (mensagem da madrugada começa a contar na abertura). Conversa que já vinha sendo atendida nas 12 h anteriores não é repassada.
  - Fora do horário: mensagem automática (no máximo 1 a cada 12 h por cliente, `{{proximo_atendimento}}` vira "segunda-feira às 08:00") e conversa com o responsável de fora de hora. Na abertura, o que ficou sem resposta volta para o principal.
  - Horário de atendimento e mensagem ficam no canal principal (colunas que já existiam sem uso).
- Executor: lib/whatsappAutomacaoServer.ts, cron /api/integracoes/whatsapp/automacao a cada minuto (CRON_SECRET). Grava só se a conversa não mudou desde a leitura. Eventos `automacao_*` em atendimento_eventos; avisos em notificacoes (push pendente).
- Ligar as regras só vale para mensagens que chegam depois de salvar (não mexe na fila que já existia).
- Lógica pura e testes: lib/whatsappAutomacao.ts, `npm run test:whatsapp-automacao`.

## Banco
Migration aditiva 20261217100000_whatsapp_regras_automaticas_v1: 3 colunas novas desligadas em atendimento_whatsapp_distribuicao. Rollback: drop das 3 colunas e remover o cron do vercel.json.

## Próximo
Atlas Chat como aplicativo separado (abas Clientes e Equipe, funcionário só com o chat). Aviso das metas pelo chat interno no particular, não pelo WhatsApp geral (Francis pediu para depois).
