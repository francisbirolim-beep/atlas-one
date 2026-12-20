# Atlas Chat como aplicativo (17/12/2026)

Pedido do Francis: Atlas Chat separado do Atlas Sistema (para quem só conversa), sem misturar cliente e equipe, pronto para vender junto ou separado.

- Rota /atlas-chat/app, sem o menu do Atlas Sistema (AuthGate). Mesmo login e mesmo banco.
- Abas no topo: **Clientes** (azul) = multiatendimento do WhatsApp (tela /whatsapp) e **Equipe** (amarela) = conversa interna (tela /chat). Faixas avisam "vai para o cliente" / "o cliente não vê".
- Dentro do app, a tela do WhatsApp esconde a Equipe interna (botões e painel) para não misturar; em /whatsapp nada muda (alturas usam var(--atlas-vh,100dvh) e var(--atlas-topo,0px), com o padrão de antes).
- Instalação: manifesto /atlas-chat.webmanifest agora abre /atlas-chat/app (atalhos Clientes e Equipe). O piloto /atlas-chat continua acessível pelo endereço.
- Login com destino=atlas-chat-app volta ao app.
- Permissões: cada aba usa as permissões que já existem (WhatsApp por canal/Master; chat interno para todos).

## Próximos
- Funcionário só com o Atlas Chat: abrir direto no app quando o usuário não tiver outros setores.
- Contador de não lidas nas abas.
- Aviso das metas pelo chat interno no particular.
