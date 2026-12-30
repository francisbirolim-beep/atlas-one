## 2026-12-29 — Leva de pendências

1. Com o ok do Francis: aplicar 20261229160000, 20261229170000 e 20261229180000 (antes do site: a conferência de custos lê a tabela nova), publicar a função whatsapp-gateway (conferir antes se a publicada é igual à main) e depois o site.
   A função publicada (v42) é igual à main, menos quatro chaves de piloto do Atlas Chat, fixas em false no ar. Manter em false ao publicar.
2. Rollback: deployment anterior, versão anterior da função whatsapp-gateway, e drop trigger zz_lembrete_whatsapp. Colunas novas podem ficar.
3. Próximo do orçamento: levar os ajustes de material para o pacote da obra (compra e produção), hoje só no custo e na proposta.
4. Falta: trocar qual orçamento do W.Vetro é o principal do card; aviso no celular se o banco cair (precisa de um vigia fora do banco).

## 2026-12-29 — Vigia especialista e robô no WhatsApp
1. Com o ok do Francis: publicar, preencher Sobre a empresa e trocar o texto do recesso já salvo (a tela só muda o padrão). Sem migration; rollback é o deployment anterior.
2. Conferir o primeiro aviso real: os pontos de "O que mudou" dependem do formato de cada site; se a página não abrir, sai o resumo guardado.
3. Conversas separadas (Tributário, RH, Comercial) precisam de um número próprio. Por enquanto sai pelo particular do Master.
4. Mensagem do Atlas em dobro no histórico: a importação chega antes da confirmação do envio (139 casos em 15 dias).
## 2026-12-29 — Card do grupo de orçamento
1. Com o ok do Francis, nesta ordem: aplicar 20261229160000, publicar a função whatsapp-gateway (com supabase/functions/_shared/lerPedidoOrcamento.ts) e publicar o site.
2. Rollback: publicar de novo a versão anterior da função e voltar o deployment; as colunas podem ficar. Antes de aplicar, copiar atendimento_whatsapp_grupo_automacoes: a migration desliga os grupos que estavam marcados e nunca criaram card.
3. A IA gratuita em uso não lê foto. Para ler foto é preciso um modelo que aceite imagem.
## 2026-12-29 — W.Vetro para vincular

1. Com o ok do Francis: aplicar 20261229130000, publicar e escolher os responsáveis pelo aviso (tela W.Vetro para vincular › Quem recebe o aviso).
2. Rollback: voltar o deployment anterior; a tabela wvetro_orcamentos_fila pode ficar. A varredura antiga volta a criar os cards dos que estavam na lista, dentro da janela de dias dela.
3. Depois: card do grupo de orçamento do WhatsApp lendo cliente e itens, com Assumir.

## 2026-12-28 — Atlas Ponto

1. Com o ok do Francis: aplicar 20261229140000 (hora extra e banco de horas) e publicar, a migration antes do deploy.
2. Testar em iPhone e Android de verdade: instalar na tela de início, bater sem internet, enviar atestado com o login só do ponto.
3. Falta: pedido de férias pelo celular, meus dados e documentos, prazo de vencimento do banco de horas (depende do acordo), hora extra entrando sozinha no holerite, adicional noturno e turno que vira o dia.
4. Referências de código aberto só para ideias: wesleysbl/ponto-livre (MIT), lista "antes de fechar" e trilha de correção. Não copiar visual nem marca de outros aplicativos.
5. Para virar ponto oficial: REP-P com registro no INPI, comprovante assinado, AFD e AEJ (Portaria MTP 671/2021). Decidir com advogado e contador.

## 2026-12-28 — Multiatendimento

1. Publicado em 28/12/2026 (PR 1339), gateway do Mac atualizado.
2. Card do grupo de orçamento: ler o texto sem depender da IA (24 de 41 pedidos falharam: metade por demora, metade HTTP 400), tentar de novo, botão Assumir com histórico e itens com o que falta.
3. W.Vetro: a rotina de 10 minutos (atlas-wvetro-orcamentos-10min) deixa de criar card. Orçamento novo vai para uma lista de vincular, com aviso a um responsável configurável a cada 30 minutos; vinculado ou dispensado sai da lista.
4. Assistente virtual com nome próprio, primeiro em teste (só mostra o que responderia): espera 1 minuto sem ninguém assumir, entende o que já foi dito e o áudio, pergunta o setor, avisa almoço e fora do horário. Conferir antes se o transcritor gratuito está ligado.
5. Mensagem enviada pelo Atlas aparece em dobro quando o histórico do aparelho é importado.

## 2026-12-28 — Validar tipologias

1. Francis abre Engenharia › Validar tipologias, compara cada porta de correr com o W.Vetro e valida. Suprema primeiro, depois Gold.
2. Diferença anotada na tela: corrigir em lib/padroesTipologia e aumentar `revisao`; a fila atualiza sozinha o que ainda não foi liberado.
3. Pedir no W.Vetro: porta de canto com a largura das duas paredes, porta de 7 folhas, bandeira, travessa e puxador.
4. Próximas famílias, no mesmo formato: porta de giro Suprema, Gold, linha 30 e linha 42; pivotante linha 30 e 42.

## 2026-12-28 — Preços no orçamento

1. Publicado em 28/12/2026.
2. Romaneio que vai direto para a obra não passa pelo estoque, então ainda não atualiza o preço do acessório.
3. Porta de canto: 5 folhas (3 e 2) e 7 folhas, com a largura de cada parede. A de 3 folhas fica para depois.
4. Conferir a unidade do acessório quando a nota vem em caixa (fator de conversão).

## 2026-12-28 — Portas de correr no orçamento

1. Conferência geral da porta de 4 folhas Suprema com o Francis; ela é o modelo das outras.
2. Preço que falta: modelo e quantidade do puxador, roldana de 80 kg, SU246 (não está no cadastro de perfis), CM060, travessa, bandeira e outras montagens, com amostras do W.Vetro.
3. /api/orcamento/wvetro-referencias lê perfis e acessórios da referência sem paginar: a API devolve no máximo 1000 linhas. Os vidros já têm consulta própria.
4. Repetir nas portas de correr Suprema e Gold de 2 a 8 folhas; tubo da bandeira e trilho adaptado ficam pendentes.
5. Canto: largura de cada parede no pedido.
6. RH: cada usuário vê só o que é dele (RLS, com autorização do Francis).
7. Francis: trocar o segredo SUPABASE_ACCESS_TOKEN no GitHub.

## 2026-12-27 — Visual das conversas

1. Francis olha as fotos do visual novo e autoriza a publicação do PR.
2. Depois, percorrer o orçamento passo a passo com o Funcionário Teste.

## 2026-12-27 — Holerite e modo teste

1. Francis percorre o fluxo com o login de teste e reverte em Configurações › Testes.
2. Contador confere a prévia do holerite (descanso sobre comissão, tabela de 2027).
3. Se pedirem: adiantamentos, faltas e horas extras do Ponto entrando sozinhos na prévia.

## 2026-12-26 — Comissões: próximos passos combinados com o Francis

1. Publicar o PR 1319 (comissão no RH, prêmio por linha e parceiro). ANTES do deploy, aplicar a migration 20261226170000. Depois, regerar lib/testador/esquema.json.
2. Mensagens aos parceiros pelo WhatsApp (PR 1314), com aprovação antes do envio.
3. Agentes de tributário e RH em cima do Vigia de leis.
4. Venda lançada com atraso num mês já registrado não entra sozinha: aparece como complemento em Comissões, Apuração.

## 2026-12-26 — Relatórios em áudio

1. Conferir o primeiro envio automático de metas (segunda, 28/12, 8h) e o custo registrado em `audios_voz`.
2. Se pedirem: áudio no quinzenal e no fechamento, e escolha de voz na tela.

## 2026-12-25 — Testador do fluxo completo: publicar e fechar as quebras

1. Publicar o PR (só código; volta pelo deployment anterior). Conferir na Vercel que o teste roda: usa os arquivos do PGlite incluídos em next.config.js.
2. Erro certo no banco: `fn_marcar_producao_unidades_v1` falha com "column reference ordem_id is ambiguous" (o `on conflict(ordem_id,indice)` conflita com a coluna de retorno). Concluir a ordem pelo Kanban técnico nunca funciona; hoje só pela lista de ordens. Correção: `#variable_conflict use_column` em migration nova.
3. Quebras que o testador mostra, na ordem do fluxo: orçamento sem campo de vendedor (e vínculo feito depois da venda zera a comissão, salvo "retroativo"); comissão não aparece sozinha para aprovar; lista de materiais só sai ao liberar o cartão na Produção; pedido de compra não nasce da obra; entrada de nota não pergunta a obra; material recebido para a obra continua livre no estoque; quadros de Perfis, Acessórios e Vidros não andam com o recebimento; compra e chegada não entram no CMV; Kanban da produção no modo inicial não conclui a ordem, e sem ordem concluída não abre a Instalação.
4. Venda para outras empresas: `workflow_automacoes_regra_unica_idx` não tem empresa_id (uma automação para o sistema inteiro), `fn_workflow_disparar_evento_v1` não filtra a empresa e `medicao_colunas` não tem empresa_id.
5. Ao corrigir uma quebra, tirar o título dela da lista em scripts/testador/rodar.cjs.

## 2026-12-25 — Atendimento novo (/atendimento)

1. Aplicar a migration 20261226100000 ANTES do deploy. Volta: deployment anterior; colunas e tabelas são novas e podem ficar.
2. Homologar com login real, Safari e celular: envio de texto, arquivo e áudio, e tempo real.
3. Ainda não feito do pacote Chatwoot: campanhas e IA que sugere respostas (com aprovação, limite de gasto e custo visível). Encaminhar imagem, iniciar conversa, bloquear e arquivar continuam na tela /whatsapp.
## 2026-12-25 — WhatsApp particular (publicado em 26/12; falta testar em aparelho real)

1. Ordem: migrations 20261226130000, 20261226140000 e 20261226150000; função whatsapp-gateway (index.ts + _shared); site; gateway do Mac (scripts/whatsapp-gateway.mjs, depois de comparar com o instalado). Só então o Master cria o número só de envio e lê o QR. O gateway antigo não recebe esse número: sem atualizar o Mac nada conecta, e nada vaza.
2. A função do repositório tem trechos de piloto que a versão 41 publicada não tem (ATLAS_CHAT_*_SOMBRA, ATLAS_CHAT_ATRIBUICAO_HOMOLOGACAO, ATLAS_CHAT_NOTIFICACOES_PILOTO). Confirmar que essas variáveis não estão ligadas na função antes de publicar.
3. Volta: versão 41 da função, cópia anterior do whatsapp-gateway.mjs no Mac e deployment anterior. Tabelas podem ficar; para calar a cópia do chat no banco: drop trigger atlas_chat_copiar_whatsapp on public.chat_mensagens.
4. Limites: só texto; só conversa direta (grupo interno não copia); a cópia sai apenas do número de quem escreveu. Falta tela para cadastrar apelido de quem tem o primeiro nome repetido (tabela atlas_chat_arrobas).
5. Homologar com aparelhos reais: conversa consigo mesmo, "Responder", QR do segundo número.

## 2026-12-25 — WhatsApp: recesso e segundo número só para enviar

1. Recesso: aplicar a migration 20261225200000 junto com a 20261225190000, antes do deploy. Depois o Master liga na tela.
2. Pedido do Francis, ainda não feito: cobrança de metas sair do WhatsApp dele. NÃO conectar um segundo número antes: lib/metasPdfEnvio.ts e lib/tributario/whatsapp.ts exigem exatamente um canal conectado. Falta escolher o canal por tipo de aviso e um modo "só enviar", que não guarda nem mostra as conversas pessoais dele.

## 2026-12-25 — RH: desligamento, logins e lembrete do ponto (aguardando publicação)

1. Aplicar a migration 20261225190000 ANTES do deploy: o cadastro do RH passa a ler colunas novas. Volta: deployment anterior; colunas e tabelas podem ficar.
2. Homologar o lembrete em celular real (Android no Chrome; iPhone com o Atlas na tela de início). O som depende do celular.
3. O cartão alimentação é só cadastro: não entra em holerite, contas a pagar nem encargos. Francis vai confirmar com o contador o pagamento de comissão e prêmio por ele.

## 2026-12-25 — RH: férias e folgas (aguardando publicação)

1. Aplicar a migration 20261225160000 ANTES do deploy: a folha do ponto passa a ler rh_afastamentos. Volta: deployment anterior; a tabela pode ficar.
2. Não calcula: saldo de férias por período aquisitivo, meio período, banco de horas, adicional noturno, calendário de feriados automático.

## 2026-12-25 — RH: horário por pessoa, turno em lote e alerta (aguardando publicação)

1. Publicar o PR (só código; volta pelo deployment anterior).
2. Limite conhecido: a lista geral de horários lê até 1.000 lançamentos por empresa. Com muitos funcionários e mudanças será preciso ler só o último de cada um.
3. O saldo do funcionário soma só dias fechados; feriado, falta, férias, atestado e banco de horas ainda não entram.

## 2026-12-23 — Entrada com três aplicativos: publicar depois do Atlas Ponto

1. Aplicar a migration 20261223233000 depois da 20261223230000. Ela falha de propósito se o papel do ponto alcançar alguma tabela ou função.
2. Logo após publicar: criar um login de teste só do ponto e confirmar, com o token dele, que a API do Supabase nega `usuarios` e `engenharia_receitas`. O papel do login real não pôde ser testado fora do projeto.
3. Rollback: deployment anterior. Se houver logins criados, desativar antes. O papel e a tabela podem ficar.
4. Regra para rotas novas: conferir `usuarios`, nunca só a sessão. Rodar test:ponto-isolamento.

## 2026-12-23 — Atlas Ponto (teste): publicar e o que falta para uso oficial

1. Publicar só com ok do Francis: aplicar a migration 20261223230000 com o mesmo texto, registrar a versão, merge, deploy. Rollback: deployment anterior; as tabelas podem ficar.
2. Preparar: horário e local de cada pessoa no RH, incluir quem testa em `/ponto/equipe`, liberar `rh.ponto.aprovar`.
3. Definir o prazo de guarda das fotos e coordenadas e criar a limpeza (rh_ponto_evidencias e bucket rh-ponto-fotos; a marcação não é tocada).
4. Antes do uso oficial: parecer do advogado, registro do programa no INPI, atestado técnico, assinatura ICP-Brasil, AFD, AEJ, comprovante assinado em PDF e conferência dos arts. 74 a 91 da Portaria 671 no texto oficial (o PDF do gov.br não abriu daqui).
5. Falta calcular: feriado, falta, férias, atestado, banco de horas, adicional noturno e turno que vira o dia. Fuso fixo em America/Sao_Paulo.
## 2026-12-24 — RH: pendências dos funcionários (aguardando publicação)

1. Publicar o PR (só código; volta pelo deployment anterior).
2. Na tela: cadastrar os turnos em RH › Turnos, depois abrir "Só pendentes" e completar cada funcionário. No primeiro horário, informar a data em que passa a valer (Francis: 06/01/2027); os próximos já vêm com ela.

## 2026-12-23 — RH: publicar horários e documentos, depois folha de ponto

1. Publicar: a migration 20261223140000 só cria tabelas novas e um bucket. Aplicar com o mesmo texto, registrar a versão, merge, deploy. Rollback: deployment anterior; as tabelas podem ficar.
2. Depois: cadastrar na tela os turnos da empresa e a data de início de cada colaborador; Master libera `rh.ponto.aprovar` para quem vai aprovar.
3. Folha de ponto (próxima etapa), regras definidas pelo Francis: até a tolerância entra normal; fora dela a batida é gravada e fica pendente; aprovada vira hora extra; recusada usa o horário previsto na folha, com motivo, quem decidiu e quando.
4. Portaria MTP 671/2021: nunca bloquear a batida, nunca apagar nem alterar a marcação original, não exigir autorização prévia para hora extra. Só recusar quando não houve trabalho. Validar com o advogado antes de usar. O aplicativo de ponto (REP-P) exige ainda registro no INPI, atestado técnico, comprovante e arquivos AFD/AEJ.

## 2026-12-23 — Custo por quilo, vidro certo e acessório sugerido (aguardando liberação do Francis)

Branch `fix/custo-perfis-kg-vidro-acessorios`, sem migration e sem alterar cadastro. NÃO publicar sem o ok dele.

- Perfis de `mapa_codigo` agora acham o produto; "SU246" casa com "SU 246". Regra do Francis: alumínio sempre por quilo; por barra só como exceção marcada.
- Perfil com peso e sem tamanho de barra calcula o custo; a pendência da barra continua no pacote técnico (sobra e compra).
- Vidro: preço por m² do vidro escolhido; antes usava o primeiro da tipologia e dividia o último custo pela maior medida.
- Acessório sem custo: entra o último custo do W.Vetro como "Ref. W.Vetro", para validar ou corrigir na tela de precificação.

Pendente:
1. Cadastro do SU 246: colocar o tamanho da barra (sem ele a sobra não é calculada).
2. Perfis importados com peso em gramas (ex.: F08-042 = 225): ficam fora do cálculo por quilo; converter com autorização.
3. Marcação "por barra" no cadastro para as exceções (precisa de campo novo).
4. Arremate MP347: nas amostras largas com contramarco, a regra troca "sem arremate"; conferir com o Francis.
## 2026-12-22 — Vigia de leis e empresa completa: publicar

1. Backup não é necessário (só cria vigia_alertas e vigia_rodadas). Aplicar a migration 20261223020000 com o mesmo texto e registrar a versão; merge; deploy. Rollback: deployment anterior e DROP das duas tabelas.
2. Depois de publicar, tocar em "Consultar agora" e ver se as cinco fontes respondem do servidor da Vercel (não foi possível testar fora dela).
3. Francis: PGDAS, folha e pró-labore com o contador; salvar Premissas. Definir a convenção coletiva da empresa.
4. Conferir a decisão do Plenário do STF sobre o início da CBS em 01/03/2027 e a orientação para o Simples; atualizar lib/vigia/base.ts.
5. Próximo: fontes do DOU e da SEFAZ-SP; revisão de NCM (466 inválidos).

## 2026-12-30 — Clone W.Vetro: degraus completos

1. Publicar na ordem #1269, #1279, #1282, #1289, #1292, #1298, #1307, #1315, #1325, #1331, #1342 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro. A revisão diária de produção continua em 94,70% porque nenhum desses PRs foi publicado.
2. Francis conferir: RIP-REVP-01 (revestimento ripado) no orçamento 360 sai sem tubo TG001 e com parafuso PAR1037 e bucha BUC755 = (nº de ripas + 1) × 5 na altura de 2970 e × 4 na de 2170 (205, 60 e 88). Nos outros orçamentos a fixação vai no tubo: nº de tubos = 1 a cada 1000 mm da altura + 1, e parafusos = tubos × (1 a cada 1000 mm da largura + 1). A fixação direta na ripa é uma opção do W.Vetro? Só 3 itens, não dá para aprender com segurança.
3. GOLCB-FX-03, GOLCB-FX-08, GOLCB-MAX-03 e GOLCB-MAX-04: fixos com colunas e linhas (grade nos dois sentidos, às vezes com linhas de alturas diferentes). O clone só divide em um sentido. Faltam itens (4 ou 5 por tipologia) para aprender a divisão em colunas.
4. Continuam abertas as perguntas de 29/12 e anteriores abaixo.

## 2026-12-29 — Clone W.Vetro: degraus com quantidade fracionada

1. Publicar na ordem #1269, #1279, #1282, #1289, #1292, #1298, #1307, #1315, #1325, #1331 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro. A revisão diária de produção continua em 94,70% porque nenhum desses PRs foi publicado.
2. Francis conferir: mata-junta SU008 em *SUCB-JC3-03-EF sai H − 38 na maioria e H − 29 nos orçamentos 310, 311, 314, 324 e 347 (todos de 22 e 23/10). O orçamento 324 também tem a variação na *SUCB-PC3-01EF (H − 21). Foi a tipologia do W.Vetro alterada nesses dias, ou é uma opção escolhida no item?
3. GOLCB-FX-08 (fixo com várias colunas e travessas): só 5 itens; o clone não sabe quantas colunas o item tem (ex.: 3410 × 7000 com 3 colunas de ~1100). Precisa de mais orçamentos ou da regra de divisão em colunas.
4. Continuam abertas as perguntas de 28/12 e anteriores abaixo.

## 2026-12-28 — Clone W.Vetro: acréscimo (folga negativa)

1. Publicar na ordem #1269, #1279, #1282, #1289, #1292, #1298, #1307, #1315, #1325 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro. A revisão diária de produção continua em 94,70% porque nenhum desses PRs foi publicado.
2. Francis conferir: VENKO-PG107, orçamento 323 (900 × 2150): o W.Vetro cortou tudo 24 mm maior que no orçamento 322. A medida do 323 foi digitada sem o contramarco (ou é o 322 que foi digitado pelo vão)?
3. *SUCB-PC3-01EF: a mata-junta SU008 sai com H − 17 na maioria e H − 21 nos orçamentos 124, 324, 325, 337, 410, 434 e 590, sem nenhuma outra peça diferente. Que opção do W.Vetro muda isso?
4. 30-PG1-03: rebite REBACA4X10 não segue a medida (ex.: 956 × 2423 → 9, 1000 × 2425 → 10, 975 × 2468 → 11). Depende da fechadura/puxador escolhido?
5. Continuam abertas as perguntas de 27/12 e anteriores abaixo.

## 2026-12-27 — Clone W.Vetro: divisão entre módulos

1. Publicar na ordem #1269, #1279, #1282, #1289, #1292, #1298, #1307, #1315 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro. A revisão diária de produção continua em 94,70% porque nenhum desses PRs foi publicado.
2. Francis conferir: *SUCB-PC2-01-EF e *SUCB-PC3-01EF: botão tampa furo NYL042 e parafuso PAR435 (4,8 × 32) saem com 4 por folha na maioria e 6 por folha em alguns orçamentos (PC2-01: 553, 566, 616, 619, 633, 634, 655, 710, 728; PC3-01: 497, 503, 511, 696), sem outra peça diferente. É uma opção do W.Vetro (qual)?
3. *SUCB-JC2-10-EF (janela com persiana): a altura da caixa (H − montante da folha) é 274 mm na maioria e 256 mm nos orçamentos 525 e 627 (270 no 621). Depende do tamanho do rolo ou é escolhida no orçamento?
4. Continuam abertas as perguntas de 26/12 e anteriores abaixo.

## 2026-12-26 — Clone W.Vetro: fixação com peso diferente na altura

1. Publicar na ordem #1269, #1279, #1282, #1289, #1292, #1298, #1307 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro. A revisão diária de produção continua em 94,70% porque nenhum desses PRs foi publicado.
2. Francis conferir: *SUCB-PC3-04-EF, orçamento 186, item 1502 × 2200: o W.Vetro calculou as peças como se a largura fosse cerca de 1920 mm (marco 1891, travessas 890). A medida do item está certa?
3. 30-PG1-03, orçamento 300, item 1050 × 2560: as peças de altura saíram com cerca de 250 mm (marco 252). A altura foi digitada como 256 no W.Vetro?
4. *SUCB-PC4-02-EF, orçamento 457 (2700 × 2300 e 3600 × 2300): vidro dividido na altura (2 vidros de 1134) e reforço SU280, sem roldana RPCS100. É uma opção (folha com travessa) que só aparece nesse orçamento?
5. RIP-REVP-01, orçamento 360: buchas 60, 88 e 205 em vez de 12 a 24 (parece fixação de ripado por m²). Qual a regra?
6. Continuam abertas as perguntas de 25/12 abaixo.

## 2026-12-25 — Clone W.Vetro: desvio denso

1. Publicar na ordem #1269, #1279, #1282, #1289, #1292, #1298 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro. A revisão diária de produção está parada em 94,70% desde 19/12 porque nenhum desses PRs foi publicado.
2. Francis confirmar: *SUCB-PC3-01EF mudou a travessa no W.Vetro entre os orçamentos 448 (03/11) e 497 (09/11): antes (L − 184,4)/3, depois (L − 180,4)/3; o orçamento 590 ainda saiu na versão antiga. Vale a nova para tudo daqui para frente?
3. *SUCB-PC3-01EF: mata-junta SU008 sai H − 21 em 8 itens e H − 17 nos outros 56, sem peça que separe. Qual a diferença?
4. *SUCB-JC2-10-EF (persiana): a altura da folha desconta 274 mm em uns itens e 256 mm em outros (MN032 e NYL383 só aparecem com 274). É o tamanho da caixa da persiana? Qual regra?
5. DEC-PRASB-JCR200: trilho L − 26, L − 28 ou L − 30 conforme o orçamento (173/584, 327/328/332, 594). Folga escolhida no W.Vetro?

## 2026-12-24 — Clone W.Vetro: dobro do vão

1. Publicar na ordem #1269, #1279, #1282, #1289, #1292 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro.
2. Francis confirmar: na porta de 1 folha que corre atrás da parede (*SUCB-PC1-01-EF* e *SUCB-PC1-04-EF*), o tubo superior é sempre 2 × L + 38 e o trilho 2 × L? No orçamento 304 (PC1-04 com tubo TQ017) sai 2 × L + 166 e trilho SU271 2 × L + 65, nos outros 2 × L + 154 e 2 × L + 53; é outra configuração?
3. *SUCB-PC2-01-EF continua com 12 itens na "versão nova" (travessa L/2 − 81,5, PAR435 16, NYL042 12) sem nada na composição que diga qual é; o nome do item não separa. Segue a pergunta do dia 17.
4. *SUCB-PC3-04-EF: 2 itens sem travessa central (folha inteira: baguete H − 185 e o dobro de réguas de veneziana). Com mais 1 ou 2 orçamentos assim o clone aprende sozinho.
5. Próximas com mais peças erradas: *SUCB-PC2-01-EF, *SUCB-PC3-01EF, *SUCB-JC2-10-EF, DEC-PRASB-JCR200, 30-PG1-03.

## 2026-12-23 — Clone W.Vetro: folga do vão

1. Publicar na ordem #1269, #1279, #1282, #1289 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro.
2. Francis confirmar: nos orçamentos 153, 279, 291 e 322 a medida foi digitada do vão e o W.Vetro descontou a folga (24 mm na largura; 24 na altura em janela e 12 em porta)? Se sim, o orçamento pelo Atlas precisa perguntar "medida do vão ou da esquadria" e a folga vira configuração da empresa (não fixa no código).
3. Medida diferente entre Atlas e W.Vetro: em 3 itens a medida do item no Atlas não é a que o W.Vetro usou (orç. 186 *SUCB-PC3-04-EF 1502 × 1921 de largura; orç. 300 30-PG1-03 altura 2560 × 256; orç. 627 VT-BXC-01 1900 × 2200 contra 636 × 2400). Proposta: a função clone_wvetro_amostras usar a Largura/Altura do próprio item W.Vetro (precisa de migration, não feita).
4. Próximas com mais peças erradas: *SUCB-PC2-01-EF, *SUCB-PC3-01EF, *SUCB-JC2-10-EF, DEC-PRASB-JCR200 (vidro e travessa com duas configurações em 8 itens) e 30-PG1-03 (lambril/parafusos).

## 2026-12-22 — Clone W.Vetro: peça presa ao grupo errado

1. Publicar na ordem #1269, #1279, #1282 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro.
2. Francis confirmar: em *SUCB-JC3-03-EF a mata-junta SU008 sai H − 29 nos orçamentos 310, 311, 314 e 347 e H − 38 nos demais, com a mesma composição. Foi ajuste manual no W.Vetro?
3. Francis confirmar: em *SUCB-PC4-02-EF o reforço de aba SU280 falta em 3 portas grandes (L 3743 e 4950) e aparece em outras parecidas. É opção escolhida pelo vendedor?
4. Continuam abertas as perguntas do dia 21 (orçamento 291 e caixa da persiana da *SUCB-JC2-10-EF).

## 2026-12-21 — Clone W.Vetro: depois de troca de peça, medida informada e 8 folhas

1. Publicar na ordem #1269, #1279 e o PR desta data; depois rodar "Revisar agora" em Engenharia › Clone W.Vetro.
2. Francis confirmar: no orçamento 291 (4 itens de *SUCB-JC2-01-EF, cerca de 80 peças) todos os cortes saem 24 mm menores — a medida foi digitada já com o contramarco? É hoje o maior erro dessa tipologia.
3. *SUCB-JC2-10-EF (persiana integrada): a caixa da persiana muda 18 mm entre "com recolhedor/motor" e "acionamento"; com 15 itens o clone ainda não separa. Precisa saber qual opção do W.Vetro muda isso.
4. Próximas com mais peças erradas: *SUCB-PC2-01-EF (duas versões do cadastro), VENKO-PCR401, DEC-PRASB-JCR200.

## 2026-12-20 — Clone W.Vetro: depois de box, claraboia e venezianas

1. Publicar o #1269 e depois o PR desta data; em seguida rodar "Revisar agora" em Engenharia › Clone W.Vetro.
2. Confirmar com o Francis: (a) *SUCB-PC2-01-EF e *SUCB-PC3-01EF têm duas configurações misturadas (PC2: 8 ou 12 botões NYL042 e travessa L/2 − 83 ou L/2 − 81; PC3: 12 ou 18 botões); o que muda entre elas? Não parece só troca de cadastro: na PC2 os orçamentos 672 e 683 voltaram a usar a antiga. (b) orçamento 291: cortes 24 mm menores, medida já com contramarco? (c) box de 1900 mm é sempre medida padrão de 50 em 50?
3. Próximas com mais peças erradas: *SUCB-JC2-01-EF, *SUCB-PC2-01-EF, *SUCB-PC3-01EF, *SUCB-JC3-03-EF, *SUCB-PC4-02-EF e *SUCB-JC2-10-EF.

## 2026-12-17 — Clone W.Vetro: depois de variantes, grade e metros

1. Decisão do Francis: o cadastro da porta de 2 e 3 folhas (*SUCB-PC2-01-EF e *SUCB-PC3-01EF) mudou no W.Vetro por volta dos orçamentos 450 a 500 (travessa da folha de 2 folhas L/2 − 83 → L/2 − 81,5; parafuso PAR435 12 → 16 e tampa NYL042 8 → 12). Confirmar se vale sempre o cadastro novo; se sim, aprender dando preferência aos orçamentos recentes.
2. Decisão do Francis: claraboia CLR-VD-01 tem altura de ventilação escolhida (espaçador de 10, 100 ou 500 mm, com 2, 4 ou 16 venezianas). Virar pergunta no orçamento. Feito no Simular (20/12); falta no orçamento.
3. Ripado RIP-REVP-01: confirmar quando a ripa DP-074 entra cortada na altura e quando entra em barra de 6 m.
4. Próximas com mais peças erradas: *SUCB-PC2-01-EF, *SUCB-JC2-01-EF, *SUCB-PC3-01EF, *SUCB-PC4-02-EF, *SUCB-JC3-03-EF e *SUCB-PC3-04-EF.

## 2026-12-22 — Testador automático e o que ele achou na PC4

No PR 1290, NÃO publicado: tela do Master em Configurações › Testes (orçamento e conta a pagar), sem migration. Ver scripts/testador/README.md.

1. Corrigir: `gerarPacoteTecnico` (lib/materialPlanejamento.ts) monta `codigosFormula` só com `p.codigo`; os códigos de `mapa_codigo` (SU040/041/049/225/243/246/290) ficam sem produto e com custo zero.
2. Corrigir cadastro: produto "SU 246" (com espaço, sem tamanho de barra) precisa casar com SU246.
3. Corrigir: `referenciaComponenteWvetro` pega o primeiro vidro da tipologia (código sempre "VIDRO"), não o vidro escolhido.
4. Largo sem reforço: receita antiga v3 (em validação) usa SU243 interno e SU242 externo; confirmar com o teste do W.Vetro.
5. Próximos testes: fluxo de venda, contas a receber, venda balcão, telas no navegador.
## 2026-12-22 — PC4 Suprema: publicar regras, perguntas e vidros por linha quando o Francis liberar

Pronto na branch `feat/pc4-regras-vidros-linha` (PR aberto, sem merge). NÃO publicar até o Francis avisar que terminou os testes do perfil largo.

1. Publicação: backup em `backup.engenharia_tipologia_variaveis_pc4regras_20261222` e `backup.engenharia_tipologia_formulas_corte_pc4regras_20261222` (e variáveis/opções), aplicar a migration 20261222000000 com o mesmo texto e registrar em supabase_migrations, merge, deploy, anotar o deployment anterior para rollback.
2. Testar CM060 no W.Vetro para validar o contramarco CM060 (hoje aparece como "ainda não validado"); CM174 não aparece na PC4.
3. Novas medidas que ele mandar: incluir em `scripts/fixtures/pc4-suprema-largo-wvetro-20261221.json`.
4. Depois de publicar: Francis testar em Engenharia › Perguntas por tipologia e Vidros por linha, e no orçamento sob medida (contramarco geral, vidro da Suprema, Maxim-Ar).

## 2026-12-21 — Limite de IA na tela e venda balcão no fluxo de caixa

Feito em 21/12: o Master muda o limite mensal da pergunta livre com IA em Configurações › IA por setor (mostra quantas já foram usadas no mês; 0 desliga). Fluxo de caixa: venda balcão paga na hora (dinheiro, pix, cartão, outros) agora entra como realizado no dia da venda; boleto e a prazo continuam pela conta a receber. Filtro "Origem da venda" (Obra / orçamento, Balcão, Outras entradas) e a origem aparece embaixo de cada entrada.

1. Francis conferir o fluxo de agosto: as 4 vendas balcão (nº 5 a 8, R$ 1.240 em pix, 26/08) parecem teste; se forem, cancelar no balcão para saírem do fluxo.
2. Venda avulsa direto no Cliente 360 (ainda falta) — quando existir, marcar a origem "Cliente 360".
3. Continuam pendentes do dia 20: teste como Master, onde lançar o prazo de entrega, revisar e publicar os processos do Academy com o Francis.

## 2026-12-20 — Assistente e IA por setor: próximos passos

Publicado em 20/12: etapa da obra, prazo, vidros, tipologias e filtro por código no assistente do Cliente 360; pergunta livre com IA só para o Master (limite mensal em configuracoes_gerais.assistente_ia_limite_mensal, padrão 100); IA do setor no menu; IA geral que encaminha; passo a passo pelo Atlas Academy com PDF.

1. Francis testar no Cliente 360: "em que etapa está a obra", "prazo de entrega", "os vidros já foram pedidos", "vai usar o perfil <código>?", e uma pergunta livre como Master.
2. Prazo de entrega: hoje nenhuma obra tem previsao_entrega nem orçamento com prazo_entrega_dias preenchido; definir onde a equipe vai lançar o prazo.
3. Atlas Academy: só 2 processos têm passos e todos estão em rascunho; publicar e escrever os passos para a IA ensinar a todos. Depois: passo a passo com prints de tela.
4. Tela para o Master mudar o limite mensal de IA (hoje é a chave em configuracoes_gerais).

## 2026-12-17 — Assistente do Cliente 360: próximos passos

Combinado com o Francis: perguntas sobre dados internos ficam de graça para todos (consulta direta, sem IA); conversa livre com IA só para o Master, com limite. Novas perguntas entram aos poucos, conforme ele for pedindo.

1. Francis testar no Cliente 360 (botão Assistente): em aberto, pagamentos, recibo, quilos, lista de compra, acessórios da porta, lista/plano de corte em PDF, sobras, CMV.
2. Pergunta não reconhecida: para o Master, encaminhar à IA do Atlas (/api/agente/chat) com os dados do cliente, com limite mensal.
3. Ir acrescentando perguntas prontas (lib/assistenteObra.ts) conforme o uso.

## 2026-12-17 — Venda balcão / produtos prontos: próximos passos

Combinado com o Francis (17/12/2026): venda avulsa pelo Cliente 360 e pela tela /balcao, as duas no mesmo fluxo de caixa, com a origem identificada (campo de origem: balcão, Cliente 360, orçamento). Estoque: dar baixa já, avisar quando ficar negativo e deixar seguir; bloquear venda sem estoque vira opção para depois.

1. Feito: botão Duplicar no cadastro de produtos (PR desta data).
2. Feito (17/12): balcão vende sem saldo com aviso e baixa negativa; botão Estoque no cadastro de produtos para saldo inicial/contagem. Entrada de nota (XML, PDF, manual, vincular ou cadastrar produto, aprende o código do fornecedor) já existia em Compras › Entrada; estoque entra no recebimento físico.
3. Origem da venda no fluxo de caixa (filtro balcão / Cliente 360 / orçamento).
4. Venda avulsa direto no Cliente 360.

## 2026-12-17 — Caso Arão / W.Vetro

Depois de publicar: no Cliente 360 do ARÃO GODAS, "Sincronizar e corrigir W.Vetro" → se vier "Versão nova do W.Vetro", conferir e aceitar → "registrar venda". Acompanhar se outros clientes passam a mostrar versões novas.

## 2026-12-17 — Atlas Chat: próximos passos

PUBLICADO 17/12/2026 (deploy dpl_DsrbJFN77DTC6Kj3ydjJyMpZ3uWB, main 1e72738; rollback dpl_14VddDWFT2kXwr3Ljhb2UDHnF6wB): PR #1270 (regras, migration 20261217100000 aplicada) e PR #1271 (Atlas Chat em /atlas-chat/app). Regras LIGADAS: Keila principal, Daiane reserva, 5 min, fora do horário com o Francis, horário seg–sex 08–12/13–18. Backup antes: backup.atend_distrib_20261217 e backup.atend_canais_horario_20261217.

1. Acompanhar os primeiros dias das regras (eventos automacao_* em atendimento_eventos).
2. Atlas Chat: funcionário só com o chat abrir direto em /atlas-chat/app; contador de não lidas nas abas.
3. Aviso das metas pelo chat interno no particular (não pelo WhatsApp geral).
4. Atlas Ponto: avaliar exigências da Portaria 671 (REP-P) com o contador antes de programar.

## 2026-12-16 — Relatórios por setor: próximos passos

1. Francis testar Financeiro › Relatórios (gerar, PDF, Excel, imprimir) e dizer o que falta.
2. Relatórios detalhados dos outros setores no mesmo formato (lib/relatoriosFinanceiro.ts + lib/exportarRelatorio.ts), um setor por vez.

## 2026-12-16 — Cheques e boletos: próximos passos

1. Francis testar no celular: recebimento com dinheiro + cheques (fotos) e boleto; depois "Depositei" e "Compensou" em Financeiro › Cheques e boletos; conferir parcela, Caixa e Fluxo.
2. Levar cheque/boleto a compensar para a central da venda (VendaObraCentral) e para o recibo impresso.
3. Aviso de cheques/boletos também no painel inicial.

## 2026-12-16 — Clone W.Vetro: depois de módulos e degraus

1. Próximas com mais peças erradas: RIP-REVP-01 (ripado), *SUCB-PC2-01-EF, *SUCB-PC3-01EF, *SUCB-PC4-02-EF e CLR-VD-01.
2. Confirmar com o Francis: quando a medida do W.Vetro já vem com o contramarco (JC2 em que todos os cortes saem 24 mm menores).

## 2026-12-16 — Clone W.Vetro: próximos passos

1. Master rodar "Aprender todas" e revisar as tipologias com menor acerto (pontos de fixação: parafusos, buchas, chumbadores e botões seguem espaçamento ainda não descoberto; Basculante e Maxim-Ar mais fracos; claraboia depende de opções).
2. Validar preços (hoje sugeridos pelo custo W.Vetro). Depois: preço do perfil por kg natural + beneficiamento por cor.
3. Orçamento pelo Atlas usando o clone: escolher tipologia, perguntas guiadas pelas opções (reforço interno/externo, fechadura ou fecho concha etc.), listas de perfis/acessórios com código, descrição e foto, valores validados e impressão para o cliente.
4. Revisão diária já ativa (cron 00:30 UTC, /api/engenharia/clone-wvetro/diario, histórico em clone_wvetro_execucoes; botão "Revisar agora"). Usar o histórico para atacar as tipologias com menor acerto. Depois do vendido: conferência da tipologia, lista de corte, compra e produção em lote; entrada de NF no estoque (perfil por kg) e baixa na separação.

## 2026-12-15 — Atlas Academy: próximos passos

1. Master revisar e publicar os 2 processos de exemplo do Comercial; cadastrar os processos dos outros setores.
2. Gravar vídeos curtos (link https) por processo.
3. Depois: painel do gestor com progresso por pessoa, trilha obrigatória por colaborador novo, fotos/anexos por passo (Storage privado) e ligação opcional com os fluxogramas de /processos.

## 2026-12-12 — Metas: automático e meta geral

- 13/12: Metas: controle de visitas — contam automaticamente (foto + localização/endereço), duplicadas (mesmo vendedor/dia, <30 m ou mesmo endereço) são ignoradas, e o Master pode rejeitar/restaurar com motivo (metas_visitas_validacao + hist). Lista em Metas › Meta individual › Visitas do período.

- 13/12: Metas: relatórios quinzenal (dia 15) e fechamento do mês anterior (dia 1º), com dia/hora editáveis e liga/desliga próprios (colunas em metas_relatorios_config; modo em metas_relatorios_envios), PDFs por período (pdfPeriodo) para destinatários e vendedores, prévia no painel. Só rodam com a "Programação ativa" ligada.

- 13/12: Metas: vendedor do orçamento (orcamentos.vendedor_id + histórico; precedência: escolhido pelo Master > vínculo da obra > quem abriu, se for vendedor com meta; transferir move a meta) e nova tela /crm/relatorios (Comercial › Relatórios) com período livre, visitas/orçamentos/vendas/conversão/meta do mês por vendedor, CSV e impressão.

- 13/12: Metas: validação de vendas pelo Master (tabelas metas_vendas_validacao e _hist, RPC metas_vendas_validar com histórico). Venda validada passa a contar com o vendedor e o valor final informados; sem validação, vale o vínculo da obra como antes.
- 13/12: Metas: horário do envio editável (config.hora, padrão 08h; cron roda de hora em hora e só envia na hora configurada), taxa de conversão financeira na tela e no PDF gerencial, reenvio de falhas do dia.

- 13/12: Metas: destinatários avulsos do relatório geral (nome + WhatsApp, tabela metas_relatorios_contatos, sem precisar ser usuário) com botão "Enviar teste" pelo canal principal conectado.

- 13/12: Metas dividido em abas "Meta geral" (meta geral, destinatários/dias do relatório, acesso gerencial) e "Meta individual" (só vendedores adicionados pelo Master na tabela metas_comerciais_vendedores; inativar não exclui usuário).

Validar envio real ao Master, depois ligar o cron para vendedores (outbox metas_relatorios_envios → PDF → WhatsApp) e cadastrar a meta geral da empresa.

## 2026-12-12 — Envio dos relatórios de metas

Ligar o outbox ao WhatsApp existente (lib/whatsappServer.ts: canal conectado + telefone em usuarios.whatsapp), com confirmação explícita no primeiro envio; marcar estado enviado/falha.

## 2026-12-12 — Metas comerciais

Próximo: meta geral da empresa e por equipe, atribuição de vendedor no pedido de orçamento (hoje só via obra_responsavel_comercial), PDF, destinatários/agenda e gateway WhatsApp (somente após homologação). Link no menu da Central Comercial ainda não adicionado.

## 2026-12-11 — Metas comerciais #1177

Integrar fontes autorizadas, cadastro de metas e destinatários, agenda, PDF e gateway; homologar e executar release:check antes de PR/publicação. Não enviar WhatsApp real automaticamente.

## 2026-11-25 — Validar e integrar comercial exclusivo de contramarcos

1. Branch feat/contramarco-comercial-20261125: atualizar com main, revisar diff e executar release check; homologação PostgreSQL local e interface Chromium simulada já executadas. Criar/recuperar ambiente Supabase completo para validar migrations, API, storage, permissões e catálogo real sem escrever na produção.
2. Conferir a experiência física em iPhone/Android, iPad, Safari, Mac e PC. Confirmar disponibilidade das fotos e dos códigos CM060/CM200 e dos acessórios efetivos. Preços unitários atualmente são informados pelo vendedor; custo/otimização e margens exigem regras de compra validadas.
3. Definir vínculo de venda exclusiva com financeiro, compra e OP: separar origem dimensional e referência comercial, não criar venda de esquadrias, não liberar produção pela simples emissão/aceite. Vincular medição exclusiva e snapshot, conferir regra de aprovação, revisão/cancelamento e não duplicação. O registro exclusivo não está integrado a vendas_obras/financeiro/OP.
4. Release com migração aditiva, plano de rollback, revisão de permissões, aprovação expressa, PR e publicação em segundo plano. Não aplicar migrations reais antes dos testes.

## 2026-11-24 — Próximo incremento: comercial e homologação de contramarcos

1. Homologar identificação da obra em ambiente separado, com migration aditiva, GPS mediante autorização, fotos privadas (limite 3 MB; compactação dependente do navegador), retomada e concorrência entre aparelhos; testar iPhone, Android, iPad, MacBook e PC. Verificar que cliente/orçamento/obra preexistentes não mudam.
2. Conferir todos os gates de produção e a exclusão de medições vinculadas: a rota legada de exclusão pode remover cards de todo o orçamento. Corrigir de maneira isolada e testar antes de disponibilizar a seleção de propostas não vendidas.
3. Orçamento exclusivo: separar origem dimensional e vínculo comercial; usar snapshot das medidas e receitas de corte, selecionar custos/preços conforme o cadastro real e incluir imagem de cada perfil/acessório. Não inferir custos nem criar venda automática. Integrar confirmação e OP ao orçamento exclusivo, não à proposta de esquadrias. Validar duplicação, cancelamento, revisão, permissões e financeiro.
4. Testes de integração, layout real, release preflight, PR e publicação controlada somente após homologação. Não aplicar migration em produção nesta etapa.

## 2026-11-24 — Homologar conferência de contramarcos e completar fluxo comercial

1. Validar branch `feat/contramarco-conferencia-responsiva-20261124` com proposta enviada sem venda, orçamento vendido, retomada, medida corrigida (2000 x 2000 para 1500 x 2000), folgas totais e relatório A4, sem modificar a proposta nem liberar produção.
2. Homologar interface em 320/360/390/768/1024/1440 px, retrato/paisagem, Safari/WebKit, Chromium e Edge. Conferir regressões da medição manual, lista de vendas de esquadrias e plano de corte original.
3. Completar identificação de obra (nome/número, endereço independente, GPS, fotos, observações e múltiplas medições avulsas) com persistência autorizada; avaliar segurança da remoção de medição vinculada a proposta.
4. Implementar orçamento exclusivo de contramarcos e conversão comercial separada, reutilizando medidas, perfis e acessórios com imagens e sem confirmar a venda de esquadrias original. Validar custos e vínculo da produção com a venda correta. Preservar regras técnicas já aprovadas.
5. Após validação e autorização de publicação, PR e release controlado sem interromper o Atlas One.

## 2026-11-18 — HOMOLOGAR editor documental de processos sem publicar

1. Validar a branch `feat/processos-editor-20261118` no CI (TypeScript, build e regressões) e corrigir qualquer erro sem alterar os fluxos atuais.
2. Testar desktop e celular: criar setores e processos, editar caixas, setas, rótulos Sim/Não, organograma, fotos, exportação/importação, limite de armazenamento e acessibilidade.
3. Verificar com usuário Master e não Master. Antes de disponibilizar dados compartilhados: backend autorizado, segregação por empresa e RLS.
4. Mostrar o editor a Francis e colher aprovação para um Preview manual. Publicação somente depois de homologação e aprovação expressa; não executar migração nem mudança de menu em produção agora.
5. Projetar editor de POP com texto/fotos/vídeos, versionamento e trilha de auditoria, preservando os gates reais de produção/instalação.

## 2026-11-03 — HOMOLOGAR unificacao de clientes, SEM PUBLICAR antes de concluir

1. Aplicar a migration candidata apenas em banco de teste, com snapshot restauravel. Validar as permissões Master/delegado/sem permissão e RLS; consultar advisors de seguranca do Supabase.
2. Criar em homologacao dois clientes ficticios com orcamentos, obras, balcao, CRM, financeiro, W.Vetro, assistencia, documentos e mensagens; verificar pre-visualizacao, escolha explicita do principal e resultado Cliente 360 com TODOS os vinculos. Confirmar que o cadastro original apenas fica inativo.
3. Simular conflito de CPF/CNPJ, duas operacoes simultaneas, falha de constraints, CPF divergente, registro desatualizado, tabela nova desconhecida e referencia sem empresa. Garantir rollback integral (sem efeito parcial).
4. Testar a busca nos dois orcamentos com 10 mil clientes, nomes acentuados, apelidos, CPF/telefone formatados, clientes homonimos e clientes inativos; revisar responsividade e confirmar que numero, medidas, valores, anexos e o rascunho do orcamento permanecem intactos.
5. Conferir relatorio em `/relatorios/clientes-unificacoes`, exportacao, paginacao e autorizacao de acesso. A operacao de Pendencias tambem usa a nova RPC; validar os dois pontos de entrada com justificativa e permissao.
6. Apos homologacao, backup, revisao de branch, PR e aprovacao expressa para release, aplicar migration de forma controlada e publicar em segundo plano com rollback pronto.

## 2026-11-03 — HOMOLOGAR troca de cliente no card do Kanban Comercial

1. Como Master abrir card #361 (Valdinei) → Cliente e local da obra → Trocar cliente vinculado. Confirmar nome do cadastro realmente associado (VALDINEI NOEL (BRANCO)), mesmo que no texto do orçamento apareça outro nome.
2. Pesquisar e escolher VALDINEI NOEL DA COSTA, selecionar explicitamente CASA ou LOJA (ou sem obra), informar justificativa e confirmar. Checar que Cliente 360 do destino passou a exibir esse orçamento e o de origem não; confirmar WhatsApp correto.
3. Conferir que valores, itens, medidas, fotos, anexos, Kanban, histórico e sincronização W.Vetro por número não foram alterados; cliente antigo não é inativado e sua obra não é movida automaticamente.
4. Validar perfil sem Master, cliente inativo, obra de outro cliente, orçamento já vinculado ao W.Vetro e bloqueios de finanças/produção. Executar preview e deploy controlado com rollback, sem mexer nos demais módulos.

## 2026-11-03 — HOMOLOGAR sincronização W.Vetro por número

1. No Cliente 360 abrir Orçamentos → Sincronizar por número, consultar #588 e confirmar que "RONALDO S" é "RONALDO SERON" antes de vincular 12 itens.
2. Consultar #714, conferir "ROBERTO MARCIO BARRETO SANTOS" e, se correto, criar Cliente 360 novo com autorização Master; conferir 7 itens.
3. Verificar bloqueio de número vinculado a outro cliente, permissão sem Master, clientes homônimos, nenhum recálculo de valores e sincronização antiga intacta.
4. Fazer implantação atômica com rollback ao deployment anterior após checagens e aprovação.

## 2026-10-24/25 — PRÓXIMO: homologar prévia de Visão Geral e instalações (SEM DEPLOY)

1. Abrir no MacBook http://localhost:4017/atlas-visao-geral-preview.html e testar cores, oito colunas, card/painel lateral, pedido de compra por obra e relatório/calendário. Todos os dados exibidos nesta URL são fictícios.
2. **Antes da migração no banco de produção**, usar Supabase em ambiente de homologação para testar as duas migrations candidatas, permissões, auditoria, concorrência de reservas e limitação financeira.
3. Conciliar o Cliente 360 com pedidos novos e legados, medidas e tipologias parciais, estoque/reserva e equipes para não mostrar conclusão indevida; testar fotos reais de perfis/acessórios.
4. Revisar diferenças em relação à main no PR, rodar release check, pedir aprovação visual e funcional de Francis. Só depois de autorização específica para publicar, com snapshot e rollback. Os setores em produção permanecem intactos.

## 2026-10-24 — Visão Geral de Projetos: etapa seguinte

1. Continuar na branch isolada feat/visao-geral-etapas-20261024; validar o modelo e reutilizar lib/vendaFluxoResumo.ts e /api/kanban-central, **sem escrever nos setores operacionais**.
2. Criar adaptador somente leitura com tenant/permissões e vínculo por venda/obra, seguindo estados reais por tipologia e datas de entrada verificáveis.
3. Depois, migração ADITIVA de layout configurável por empresa, API Master-only com histórico e testes de conservação ao excluir/reordenar colunas.
4. Por último, modos Gestão e TV, atualização não bloqueante, conferência dos alertas e regressões; **não publicar sem aprovação explícita**.

## 2026-10-22 — Homologar cadastro de fornecedor NA COMPRA CMV

1. Testar a tela operacional `Custos / CMV da obra` → `Adicionar compra` e `Corrigir lançamento existente`: digitar FEL, verificar cadastro da Feld, escolher e salvar correção de um lançamento fictício em homologação.
2. Conferir cadastro completo pelo botão de novo fornecedor, CPF/CNPJ duplicado, telefone obrigatório, cidade na busca, permissões e retorno sem alterar dados digitados no CMV.
3. Verificar que um fornecedor antigo sem correspondente no catálogo permanece preservado ao corrigir outros campos.
4. Conferir regra de exclusão, comprovantes, histórico, cálculo de comprado/recebido e bloqueio da prévia de recebimentos. Prévia e produção: somente após homologação real e autorização explícita, no domínio atlasonesystem.com.

## 2026-10-22 — Homologar fornecedor no Recebimento de material (NÃO publicar sem autorização)

1. Testar em ambiente de homologação o autocomplete: digitar FEL para localizar Feld, selecionar, alterar texto, buscar por cidade e CPF/CNPJ, e conferir fornecedor inativo e histórico.
2. Testar cadastro completo (nome, CPF/CNPJ, telefone obrigatórios; demais opcionais), usuário sem permissão e CNPJ duplicado. Usar dados fictícios: não criar fornecedores reais em teste.
3. Validar retorno do formulário de fornecedor e conservação de nota, romaneio, arquivo, unidade, custo e outros campos; preservar bloqueio de salvar/conferir recebimento até homologação própria.
4. Rodar `npm run release:check` com variáveis de homologação somente, revisar diff, abrir PR; publicação no domínio atlasonesystem.com somente após aprovação expressa.

## 2026-10-19 — Recebimento parcial e permissões (PRÉVIA, não publicado)

- Branch isolada `feat/financeiro-recebimento-parcial-preview-20261019` baseada na prévia do PR #902. Correção do erro mostrado ao registrar recebimento no Cliente 360 (`permission denied for table financeiro_contas_receber`), sem abrir permissão direta no banco.
- GET/POST autenticados em `/api/financeiro/cliente-recebimento` com usuário, setor/permissão de consulta ou baixa, `empresa_id`, `cliente_id`, validação das parcelas/valores e guarda contra pagamento acima do saldo; POST usa o RPC existente via backend em produção.
- GET `/api/financeiro/contas-receber` para a visão geral sem SELECT direto do browser, com escopo do tenant e relatório preservado.
- Interface: `Receber tudo` ou `Receber parcial`, saldo projetado por parcela e total antes de confirmar; parcial permanece em aberto após a baixa. Em preview, confirmação é simulação, NÃO cria recebimento real nem altera saldo.
- Recibos A4: simulação destacada como não comprovante, com valor recebido e saldo projetado por obra; após recebimento real, links separados por obra, com filtro autorizado em `/api/financeiro/recibo?obraId=...`.
- Contas a Pagar e demais fluxos intocados. Nenhuma migração, nenhuma modificação no Supabase de produção. Publicação apenas após teste na prévia e aprovação explícita.

## 2026-10-19 — Financeiro manual + relatórios + recibos (PRÉVIA NÃO publicada)

- Branch isolada `feat/financeiro-manual-preview-20261019`, base da `main` em 19/10 (`d790db6`, sincronizar antes de publicar). Não houve alteração de dados, migrações ou implantação em produção.
- Mantém os fluxos existentes de compra, recebimento, contas a pagar/receber e DRE; adiciona formulário manual parcelado nas duas telas, com fornecedor/cliente obrigatório, cadastro rápido, vínculo opcional à compra e à obra, categoria gerencial DRE para títulos a pagar.
- GET /api/financeiro/lancamentos-manuais com escopo de empresa e permissões; POST cadastra novos e títulos, verifica cliente/fornecedor/obra/compra no tenant, distribui centavos por parcela e usa IDs determinísticos por lote; verifica boletos duplicados e compras já tituladas. Registra categorias em `financeiro_plano_contas` e classificações em `financeiro_conta_classificacoes`; títulos automáticos existentes podem ser classificados manualmente.
- **Segurança de prévia:** `process.env.VERCEL_ENV === 'preview'` bloqueia TODOS os POSTs. Formulário em URL *.vercel.app simula criação, informa que nenhum cadastro ou título foi salvo. Ambiente de produção NÃO alterado e não será publicado sem aprovação explícita.
- Os filtros usam vencimento inclusivo como padrão, com hoje/semana/mês/próximo mês/período custom, cliente/fornecedor, obra, situação e opção data efetiva; relatórios imprimíveis A4 horizontal (salvar PDF) e CSV para Excel; agrupamento e subtotais.
- Recibos por pagamento e recebimento consultados com JWT e autorização, apenas pagamento confirmado e recebimento não cancelado. Exibem o valor recebido, saldo atual e aviso quando quitação parcial; recibo de cliente usa obra vinculada, ou dados consolidados apenas do escopo alocado sem misturar obras independentes. Formato imprimível com assinatura.
- Não foi criada geração/upload de boleto bancário, PIX automático, sincronização bancária ou cálculo de saldo histórico na data da baixa; relatório/recibo apresenta posição **atual** do título. Anexos e fluxo DRE por competência podem ser etapas posteriores.
- Testar envio e filtro simulados, permissões, múltiplas obras, prévia de recibo e regressões antes de eventual publicação; realizar backup e rollback da versão atual. **Não publicar sem aprovação.**

## 2026-10-17 — Kanban Comercial: endereço por obra e GPS (prévia isolada, NÃO publicada)

- Branch separada `feat/kanban-localizacao-obra-20261017`, base `5e62cf3` da produção de 17/10/2026. Sem mudanças no banco nem nos módulos de movimentação do Kanban.
- Os pedidos do dia de **TIAGO GARCIA** e **REGINALDO ROSSINI** têm obra vinculada, endereço e coordenadas gravados. Ambos possuem GPS sem marcador de confirmação formal; Tiago tem bairro gravado e Reginaldo não. Consulta de diagnóstico somente leitura.
- O Kanban Comercial lê as obras vinculadas por `obra_id` em lote. Mostra nome da obra e endereço no card e no cabeçalho do orçamento; link de rota usa coordenadas da obra ou endereço. Não usa endereço pessoal do cliente e não mistura obras distintas.
- Quando o bairro está ausente e há GPS, botão de consulta Nominatim; somente salva sugestão após confirmação explícita, e apenas se `bairro IS NULL`, vinculada ao mesmo cliente. Falha da API não impede abrir orçamento.
- Geocodificação reversa prioriza bairro e amplia campos de localização (subdivisões mapeadas); número somente quando presente na base cartográfica, sem inventar faixas. Captura GPS informa precisão aproximada em metros e alerta sinal maior que 30 m; mantém rascunho/offline.
- Escopo é complemento visual/consulta e edição opcional de bairro em obra; regressões obrigatórias para Kanban/W.Vetro e orçamento. Antes de publicar, homologar a prévia e receber autorização explícita.

## 2026-10-17 — Validar Localização por Obra (somente Pedido de Orçamento)

1. Revisar a branch isolada `feat/localizacao-obras-pedido-orcamento-20261017`; NÃO publicar nem alterar `main` sem aprovação expressa.
2. Homologar no celular com usuário real: GPS disponível, GPS negado, localização correta Sim, incorreta Não; endereço digitado e número S/N; endereço vazio/GPS vazio; cliente com mais de uma obra.
3. Testar rascunho/offline, reconexão, seleção de obra por URL `?cliente=...&obra=...`, endereço com número em coluna separada e observações preexistentes.
4. Confirmar rota no mapa a partir da página da Obra e histórico preservado. Não fazer testes destrutivos em clientes reais: preferir cliente/obra de teste.
5. Antes de outras telas: projetar local estruturado em Obra e migração segura dos GPS de Prospecção, regras de feedback IA; só depois Assistência, Cliente 360, Instalação e Medida Final.

## COMPRAS — Próxima validação (15/10/2026)

Branch isolada: `feature/compras-recebimento-estoque-20261015`. **Não publicar automaticamente.**

1. Revisar SQL aditivo `20261015173000_compras_nf_vinculo_pedidos_v1.sql` em banco de **homologação** e aplicar lá somente depois da validação; não executar na produção.
2. Testar NF XML, PDF e manual existentes, sem alterar os parsers já aprovados; conferir busca de produtos/fornecedores restrita à empresa, imagens e saldos antes de gravar.
3. Testar associação item NF → pedido aprovado e destino estoque/cliente-obra: entregas parciais de NFs diferentes, saldos pendentes, fornecedor errado, unidades diferentes, produtos incompatíveis, excesso de quantidade, dupla associação e bloqueio de exclusão após recebimento.
4. Conferir em homologação um produto com foto e conversão, um sem vínculo, um avariado e um recebimento parcial. Comparar saldos por local antes/depois e garantir que avarias não entram. Verificar empresa_id em NF/recebimentos/fotos.
5. Evolução operacional posterior: geração/impressão do pedido ao fornecedor, vinculação logística à obra, reserva real com histórico ou destinação direta, sem confundir compra, recebimento, reserva e consumo.
6. Depois da homologação, comparar a versão com a produção aprovada, definir rollback de aplicação e solicitar autorização específica para publicar.

## PRÓXIMO PASSO — Separação de Materiais por peça (12/10/2026)

Branch: `feat/producao-separacao-parcial-20261012`. NÃO implantar direto na main.

1. Revisar diff e checar migration aditiva/RLS/trigger de aprovação, sem executar na produção antes da janela aprovada.
2. Aplicar migration somente quando autorizado e verificar a política por empresa.
3. Testar fluxo do Samuel ou obra de homologação: parte aprovada aparece; peça sem medição/aprovação fica invisível.
4. Registrar pendência de um perfil riscado e marcar outra peça como conferida, quando houver pacote técnico individual válido.
5. Verificar histórico e invalidação por mudança de lista/quantidades.
6. Validar que Kanban anterior, ordens, estoque, instalação e recebimentos continuam intactos.
7. Geração de pacote técnico parcial implementada (não publicada): validar no preview e com medida aprovada; depois implementar reserva real de estoque com movimentação auditada antes de liberar Corte/usinagem.
8. Abrir PR, revisar, fazer merge manual; preview e produção somente com consentimento.

## TAREFA ATUAL — validar Assistente IA do WhatsApp

Branch: `feat/whatsapp-ia-aprendizado-v1`

1. Abrir `/administracao/ia/whatsapp` como Master e confirmar que o modo inicial está em **Observando**.
2. Confirmar que o número da Esquadrifácio aparece como fonte de aprendizado e que **IA pode responder** permanece desligado.
3. Enviar conversas controladas de trabalho e conferir classificação por setor e criação de candidatos na Central de Aprendizado.
4. Conectar o WhatsApp particular de Francis em `/whatsapp/numeros` como canal pessoal.
5. No particular, testar três casos: conversa claramente de cliente/empresa, conversa pessoal e conversa ambígua.
6. Confirmar que a conversa pessoal aparece apenas como classificada/ignorada e não cria candidato de conhecimento.
7. Validar alguns aprendizados empresariais na Central de Aprendizado.
8. Somente depois, mudar para **Sugerindo** e testar **Usar e editar** / **Descartar**, conferindo as métricas.
9. Manter **Automático** desligado durante a fase inicial; liberar depois apenas em cenário simples e controlado, quando o índice de sugestões estiver confiável.

[Reading 437 lines from start (total: 437 lines, 0 remaining)]

## PROCESSO OBRIGATORIO DE VALIDACAO — LOCAL FIRST

Antes de qualquer tarefa abaixo:
1. desenvolver em branch;
2. testar no workspace local `~/Atlas-One-Dev`;
3. rodar `npm run release:check`;
4. abrir/atualizar PR e revisar diff;
5. mergear somente apos validacao local;
6. nao esperar Preview Vercel por PR;
7. usar `npm run vercel:preview` somente quando houver um pacote candidato real;
8. usar `npm run vercel:prod` apenas para a versao final aprovada.

A integracao Git da Vercel esta desconectada intencionalmente para economizar deployments.

## 2026-09-30 — Maiúsculas globais: concluído

PR #490 em produção. Nada pendente. Ao mexer em conversões de texto em campos controlados, seguir a regra de `DECISIONS.md` (“Campos controlados pelo React”).

## 2026-09-28 — Medição Final: descrição e acesso ao checklist

- Cartões do controle mostram a descrição completa e abrem o checklist da peça pelo ID, com rolagem e foco; numeração e quantidade são secundárias.
- Descrição do PDF preservada. Orçamentos estruturados sem descrição usam nome, folhas e ambiente, sem o fallback Item N.
- Linhas legadas genéricas recuperam a identificação na leitura apenas quando ordem, tipo, quantidade e total de linhas conferem com o orçamento. Nenhuma medida, foto, resposta ou status é regravado.
- Checklist existente mantido: larguras/alturas, fotos, padrões fixos e campos configurados por tipologia. Não foi criado um checklist técnico novo.
- Regressão: node scripts/test-medicao-descricao.cjs. Validação de interface autenticada e publicação em produção ainda pendentes.
# NEXT_TASK.md — Atlas One

## TAREFA ATUAL — validar Prospecção em Campo V1

Branch: `feat/prospeccao-campo-v1`

1. abrir `Nova prospecção` pela Home e pelo menu Comercial;
2. salvar somente com uma identificação básica e depois completar a ficha;
3. autorizar o GPS no iPhone e abrir o ponto salvo no mapa;
4. adicionar pedreiro, mestre de obras, arquiteto ou engenheiro;
5. registrar ligação/WhatsApp/visita no diário e agendar próximo retorno;
6. confirmar o compromisso na agenda pessoal e o atraso na agenda da prospecção;
7. mover cards entre as etapas do Kanban;
8. como vendedor, confirmar acesso somente às próprias prospecções;
9. como Master, filtrar o geral por vendedor, cidade e bairro;
10. converter uma prospecção controlada, conferindo duplicidade, Cliente 360, obra e histórico.

Não adicionar automações de IA, áudio ou fotos antes desta validação operacional da V1.

## TAREFA ATUAL — validar conferência final do orçamento no celular

Branch: `fix/orcamento-rapido-modal-mobile`

1. concluir um orçamento com vários itens em `/orcamento-rapido`;
2. confirmar que a lista interna rola sem mover a tela de fundo;
3. confirmar que `Voltar e corrigir` e `Confirmar e enviar` ficam sempre visíveis;
4. testar o envio e conferir o estado `Enviando...`;
5. validar em iPhone instalado e no navegador móvel.

## TAREFA ATUAL — validar Cadastros 360 por usuário

Branch: `feat/cadastros-360-permissoes`

Validar no preview:

1. abrir `/cadastros` como Master e confirmar todos os cards, incluindo Clientes;
2. em `/configuracoes/usuarios`, selecionar um funcionário de teste e deixar somente Clientes marcado em Cadastros 360;
3. entrar com esse funcionário e confirmar que `/cadastros` mostra somente Clientes;
4. restaurar as opções do funcionário após o teste, se necessário;
5. conferir o layout da seleção no celular.

Próxima evolução recomendada: aplicar permissões profundas por rota e ação (`ver`, `criar`, `editar`, `excluir`, `aprovar`) sem criar uma segunda base de usuários ou cadastros.


## TAREFA ATUAL — validar filtro do Kanban por período e tipo de data
## ROTEIRO ACORDADO — Compras 360 mais dinâmico (2026-08-31)

Aprovado pelo usuário em 2026-08-31, a executar em PRs separados, nesta ordem:

1. **PR #291 (feat/compras-360-filtro-categoria)** — filtros de produtos por categoria
   (Perfis, Acessórios, Vidros, Produto pronto, Outros, Todas) + busca por
   nome/código com lista de sugestões clicáveis. Concluído e aprovado pelo
   usuário; aguardando merge.

2. **Vínculo necessidade → Cliente/Obra ou Estoque. CONCLUÍDO (PR #297,
   mesclado em main, migration aplicada em produção em 2026-08-31).**
   Modal "Adicionar necessidade" tem passo "Destino da compra": Cliente/Obra
   (busca cliente, depois lista as obras dele) ou Estoque. Necessidade
   guarda `destino`/`cliente_id`/`cliente_nome`/`obra_id`/`obra_nome`
   estruturados (colunas novas em `compras_necessidades`, migration
   20260831113359). Modal também ganhou uma etapa de confirmação/resumo
   ("Revisar pedido" → mostra material, quantidade, prioridade, prazo,
   destino e observações → "Confirmar e enviar pedido") antes de gravar,
   a pedido do usuário. Erros de gravação aparecem dentro do próprio modal
   (antes ficavam escondidos atrás dele).

3. **Fornecedor 360 — CONCLUÍDO (2026-08-31, PRs #298, #299, #300).**
   Espelhando o Cliente 360, do lado do fornecedor. Entregue:
   - Cadastro de fornecedor com **pedido mínimo** e **prazo de entrega**
     (migration 20260831150000).
   - Página **Fornecedor 360** (`/fornecedores/[id]`): dados do fornecedor,
     cotações pendentes, "falta R$X pro pedido mínimo" e histórico de
     compras recebidas (produto, categoria, preço, data).
   - **Kanban de aprovação do comprador** dentro do Compras 360 existente:
     seção "Fornecedores para cotar" no card da necessidade — o comprador
     marca os fornecedores possíveis e "Convidar para cotação" cria, em
     lote, uma linha de cotação por fornecedor (`preco_unitario` aceita
     nulo — migration 20260831190000 — até o preço chegar), avançando a
     necessidade para a coluna de cotação automaticamente.
   - No formulário de cotação: ao escolher um fornecedor, se ele vendeu
     esse mesmo item da última vez, o **preço já vem sugerido**; e um
     aviso mostra quanto falta (ou se já bateu) o **pedido mínimo** desse
     fornecedor, somando as cotações pendentes dele em todas as
     necessidades abertas.

   Nada pendente deste item. Próxima frente do Compras 360 fica em aberto
   — decidir com o usuário antes de iniciar.

Fluxo final desejado pelo usuário: necessidade pendente → aprovação do
comprador (kanban) → cotação separada por fornecedor → comprado aguardando
chegar, com o cliente/obra sempre rastreado (já entregue na etapa 2), e o
fornecedor também totalmente rastreado com tudo que já foi comprado dele,
pedido mínimo e prazo de entrega facilitando a decisão de quando comprar.

---

## TAREFA ATUAL — validar e publicar Compras 360

Branch: `fix/compras-360-main`

### Validar no preview

1. no modal de nova necessidade, alternar entre **Todos, Perfis, Acessórios, Vidros, Produto pronto e Outros** e confirmar que a lista de produto cadastrado muda conforme o filtro;
2. criar uma necessidade com produto cadastrado e outra digitada manualmente;
3. abrir a necessidade, incluir cotações de dois fornecedores e comparar total, prazo e pagamento;
4. selecionar a cotação vencedora e confirmar que só então a compra pode ser aprovada;
5. avançar por pedido emitido, aguardando entrega e recebido;
6. confirmar que `Recebido` não altera o saldo de estoque;
7. acessar Entrada por NF, Recebimentos e NFs, Itens sem vínculo, Estoque e Contas a pagar pelos atalhos;
8. testar no celular e confirmar que página, cards, modal e tabela não estouram horizontalmente;
9. confirmar Build Validation, Vercel e Supabase Database Control antes do merge.

### Publicação

- integrar somente após todas as verificações automáticas e o preview estarem aprovados;
- após o merge, conferir `/compras` no domínio normal do Atlas e realizar uma necessidade de teste controlada.

---

## TAREFA ATUAL — validar menu mobile claro

Branch: `feat/mobile-menu-claro`

### Validar no preview

1. abrir o menu completo no iPhone e confirmar o fundo branco;
2. conferir contraste de marca, busca, grupos, itens, descrições administrativas e rodapé;
3. navegar para Compras, Estoque, Cadastros e Configurações;
4. pesquisar uma opção e confirmar o estado vazio quando não houver resultado;
5. confirmar que o item da rota atual permanece destacado em azul;
6. validar Francis/master e um funcionário com setores limitados.

### Limite da mudança

- alteração exclusivamente visual da gaveta mobile;
- nenhuma rota, permissão, regra operacional, migration ou dado alterado.

---

## TAREFA ATUAL — validar correção global de largura no celular

Branch: `feat/mobile-navigation-v2`

### Validar no preview

1. abrir Home, Compras, Estoque, Cadastros e Configurações no celular;
2. tentar arrastar a página para os lados e confirmar que o conteúdo permanece preso ao viewport;
3. conferir que títulos, descrições, cards e campos quebram linha sem cortar o início ou o final;
4. em Estoque e demais telas com tabelas largas, confirmar que somente a tabela possui rolagem horizontal;
5. confirmar que a barra inferior e a gaveta de navegação continuam funcionando normalmente;
6. validar em iPhone instalado e também no navegador móvel.

### Estado técnico

- correção implementada sem alteração de dados ou regras operacionais;
- build completo aprovado, incluindo TypeScript e geração das 90 rotas;
- próximo passo: atualizar o preview da branch e validar visualmente no aparelho real.

---

## TAREFA ATUAL — validar navegação completa no celular

Branch: `feat/mobile-navigation-v2`

Dependência visual: `feat/atlas-visual-v2` / PR #284.

### Validar no preview

1. confirmar que a barra inferior não cobre cards, botões ou campos;
2. abrir **Menu** e conferir os grupos Geral, Comercial, Operações e Administração;
3. pesquisar `compras`, `estoque`, `cadastros` e `configurações`;
4. abrir um módulo e confirmar que a gaveta fecha automaticamente;
5. abrir Favoritos pela barra inferior e confirmar que o botão flutuante antigo não aparece;
6. validar a área segura inferior no iPhone instalado e no navegador;
7. entrar com usuário master e confirmar Administração completa;
8. entrar com funcionário limitado e confirmar que setores ocultos não aparecem.

### Ordem de integração

- primeiro validar e integrar o PR #284;
- depois retargetar esta branch para `main`, validar o diff isolado e integrar manualmente;
- não misturar correções funcionais de Compras, Estoque ou permissões neste PR visual de navegação.

---

## TAREFA ATUAL — validar Atlas Visual V2

Branch: `feat/atlas-visual-v2`

Objetivo: confirmar a nova identidade visual do Atlas antes de expandi-la para o conteúdo interno de cada módulo.

### Validar no preview

1. abrir a Home no computador e confirmar sidebar, cabeçalho, atalhos e indicadores;
2. abrir no celular e confirmar que o cabeçalho não comprime o título e que os atalhos aparecem em duas colunas;
3. confirmar que o placeholder de logo não ocupa espaço no celular quando a empresa ainda não tem logo cadastrado;
4. confirmar que não existe rolagem horizontal indevida;
5. testar busca global, notificações e menu do usuário;
6. navegar por Clientes, Orçamentos, Kanban, Compras, Estoque, Produção e Engenharia;
7. conferir tema claro/escuro por usuário;
8. confirmar que nenhuma ação operacional ou permissão mudou.

### Próxima etapa depois da aprovação

- aplicar os mesmos componentes de cabeçalho, métricas, abas, filtros e tabelas aos módulos antigos;
- migrar um módulo por PR para reduzir risco e permitir validação visual gradual;
- manter os módulos 360 e a Home como referência oficial do design.

---

## TAREFA ANTERIOR — validar filtro do Kanban por período e tipo de data

Branch: `feat/kanban-filtro-periodo-datas`

Objetivo: permitir consultar cards por intervalo inclusivo de datas, escolhendo entre a data fixa de entrada no Kanban e a data da última movimentação da coluna.## TAREFA ATUAL — validar Preview do PR #280

Branch: `feat/cliente-360-obras-financeiro-v1`
PR: #280 — draft. **Não fazer merge ainda.**

O objetivo agora é testar o fluxo real no Preview antes de continuar expandindo.
## 0. Novo Orçamento — validar primeiro
1. Abrir `/orcamento/novo`.
2. Confirmar os três cards no topo: `Orçamento Obra`, `Novo Orçamento Sob Medida`, `Venda Balcão`.
3. Em `Orçamento Obra`, deixar `Categoria: Todas` e `Linha: Todas` e confirmar que o catálogo mostra as 122 tipologias ativas.
4. Conferir categorias além de Porta/Janela: Painéis/Ripados, Fachadas/Pele de Vidro, ACM, Guarda-corpos/Corrimãos, Portões/Grades, Vidros, Boxes, Espelhos, Coberturas/Clarabóias, Módulos Fixos, Contramarcos/Arremates e Tela Mosquiteira.
5. Pesquisar por texto e confirmar filtro em tempo real.
6. Filtrar por categoria e por linha separadamente.
7. Selecionar uma tipologia e continuar para o formulário.
8. Testar `Novo Orçamento Sob Medida` abrindo diretamente o formulário.
9. Testar `Venda Balcão` e confirmar que segue fora do Kanban de obra.

1. seletor `Data: entrada no Kanban` / `Data: última movimentação`;
2. campos `De` e `Até`, ambos opcionais e inclusivos;
3. correção automática de intervalo invertido;
4. filtro de entrada baseado em `kanban_entrada_em`, com fallback legado para `created_at`;
5. filtro de movimentação baseado em `coluna_atualizada_em`;
6. data de entrada renderizada diretamente no card React;
7. removida a segunda consulta ao Supabase usada apenas para injetar datas no DOM;
8. consulta do Kanban exclui explicitamente registros de balcão sem eliminar registros legados com `modo_entrada` nulo;
9. `OrcamentoRapido` tipado com `kanban_entrada_em`;
10. build completo local aprovado.

### Validação técnica concluída

- PR #281 aberto para `main`;
- Build Validation #643 concluído com sucesso;
- Preview Vercel em estado `READY`;
- diff remoto contém somente os seis arquivos esperados;
- próximo passo: merge manual e confirmação do deploy de produção.

### Validação funcional no preview## Checklist de validação manual

### 1. Precificação do orçamento
1. Abrir `/orcamento/precificacao`.
2. Escolher um orçamento real com itens estruturados e tipologias cadastradas.
3. Gerar a base de precificação.
4. Conferir Perfis, Acessórios, Vidros e pendências.
5. Conferir plano de barras e aproveitamento.
6. Alterar margem geral.
7. Alterar margem somente de um item e confirmar que os demais herdam a geral.
8. Ativar/desativar cobrança de sobra geral e individual.
9. Confirmar que sobra cobrada entra a custo, sem margem.
10. Alterar custo de um componente só neste orçamento.
11. Testar `Salvar no catálogo` e confirmar reaproveitamento em nova geração.
12. Incluir custo extra (ex.: instalação/frete) e conferir preço final.

### 2. Alteração de componente / Tipologia
1. Em Precificação, trocar um perfil/acessório somente neste orçamento.
2. Regerar e confirmar que a tipologia mestre não mudou.
3. Como master, testar alteração definitiva em uma tipologia de teste.
4. Abrir `/engenharia/historico-tipologias`.
5. Confirmar nova versão.
6. Restaurar uma versão anterior e confirmar que nasce outra versão, sem apagar histórico.
7. Duplicar uma tipologia e confirmar que a original permanece intacta.

### 3. Projeto conferido → Materiais
1. Confirmar uma venda controlada.
2. Conferir Financeiro + Conferir Projeto e nenhum downstream precoce.
3. Mover para `Projeto conferido`.
4. Confirmar Medição Final + Perfis + Acessórios + Outros.
5. Confirmar que um pacote técnico é gerado/está disponível para a obra.
6. Vidros ainda não devem estar liberados antes da Medição aprovada.

### 4. Materiais / Estoque da Obra
1. Abrir Obra → `Materiais / Estoque`.
2. Conferir Necessidade técnica.
3. Conferir Plano de barras.
4. Separar uma barra inteira disponível.
5. Reservar um retalho/sobra compatível.
6. Recalcular e conferir redução da compra.
7. Desfazer uma separação e confirmar retorno da disponibilidade.
8. Ajustar quantidade final de compra com justificativa.
9. Incluir/remover material manual e conferir histórico/motivo.
10. Marcar pacote conferido somente após revisão.

### 5. Medição / Vidros / Produção
1. Aprovar Medição Final.
2. Confirmar Vidros + MEE.
3. Conferir ordens de Produção vinculadas.
4. Confirmar que esquadria continua bloqueada enquanto Perfis/Acessórios/Outros não estiverem `Liberado`.
5. Liberar os três setores de materiais.
6. Confirmar que Produção é liberada somente com Medição aprovada.
7. Avançar ordens por `Em produção → Conferência → Concluída`.
8. Confirmar que o card de Produção acompanha as ordens e rejeita movimento manual incompatível.
### 6. Instalação
1. Com todas as ordens concluídas, deixar Vidros ainda não liberados e confirmar que Instalação não nasce.
2. Mover Vidros para `Liberado`.
3. Confirmar criação/liberação da Instalação.
4. Validar `Agendada → Em instalação → Concluída`.
5. Confirmar fechamento da Obra ao concluir Instalação.

- confirmar que `De` sozinho traz a data inicial e posteriores;
- confirmar que `Até` sozinho traz a data final e anteriores;
- confirmar que `De` + `Até` inclui os dois dias limites;
- alternar para `Data: última movimentação` e confirmar que o conjunto muda conforme `coluna_atualizada_em`;
- conferir o layout em largura de celular;
- confirmar que a linha `📅 Entrada` continua abaixo da descrição e antes do vendedor/valor;
- confirmar que nenhum orçamento/venda de balcão aparece;
- usar `Limpar filtros` e confirmar retorno ao padrão de data de entrada.

## Próximo passo recomendado depois desta validação

Adicionar indicadores/resumo do período filtrado somente se houver necessidade operacional validada, sem misturar novamente entrada e movimentação.

## W.Vetro

PR #306 (não mexer) corrigiu a carga travar em dia com erro; foi retomada e está
`em_andamento`. Nova auditoria/tela feita em 2026-09-01 (ver
`docs/ai-handoff/WVETRO_AUDITORIA_BASE_TECNICA_2026-09-01.md` para a versão
anterior à retomada). Estado após retomada:
- 664 dias processados (de ~975), 13 dias em pendência auditável;
- composição por tipologia: 504 linhas em `wvetro_tipologia_componentes` (264
  vinculadas a produto Atlas), mas só 17 das 111 tipologias-referência têm
  alguma composição — ainda é o gargalo para o Orçamento Sob Medida;
- 34 tipologias com imagem, 2 receitas técnicas oficiais já ativas.
- Nova tela `/configuracoes/integracoes/wvetro/base-tecnica/tipologias` (lista) e
  `/tipologias/[id]` (detalhe) para auditar tipologia por tipologia: composição,
  vínculos, variáveis e status de receita oficial. Só leitura, PR
  `feat/wvetro-explorador-tipologias-v1` aguardando Preview/merge.

**Não executar novamente a auditoria inteira sem necessidade — quando a carga
concluir, reauditar via a nova tela em vez de rodar SQL solto.**

### Investigação de variáveis/fórmulas/receitas (2026-09-02)

Branch `investigacao/wvetro-receitas-variaveis-v1` (separada, não mexe em
checkpoint/cursor/retry/pendências/PR #311). Relatório completo em
`docs/ai-handoff/WVETRO_INVESTIGACAO_VARIAVEIS_RECEITAS_2026-09-02.md`.

Conclusão principal: a API W.Vetro não tem endpoint de "cálculo"/"composição
paramétrica" — só devolve identidade de produto e o resultado já calculado de
vendas históricas. As variáveis reconstruídas hoje vêm 100% de regex sobre
`Modelo`. Foi criado durante a investigação um endpoint temporário de diagnóstico (Master-only) para testar `produtoByKey?Produtotipo=E&Produtocodigo=...` e achatar/filtrar chaves de `vendas/*`. Ele não foi exercitado contra a API real e foi removido antes do merge para não levar uma rota temporária à `main`.

**Próximo passo que só o usuário pode fazer**: capturar o Network do navegador
(DevTools) enquanto monta um orçamento no próprio W.Vetro — procedimento exato
e roteiro de experimento controlado (5 casos, variando largura/altura/opção)
estão no relatório, seção E. É o caminho mais direto para achar a "ponte"
request→composição calculada, se ela existir como chamada de frontend.

## Pontos a observar durante o teste

- fórmula não validada deve gerar pendência, nunca material inventado;
- tamanho de barra deve usar o cadastro operacional normalizado;
- compra deve refletir estoque/separações, não apenas necessidade bruta;
- comprado ≠ consumido;
- reprocessamento não deve duplicar cards/tarefas/notificações/ordens;
- alterações pós-venda relevantes exigem justificativa e histórico;
- Balcão rápido continua fora do workflow de obra.

## Próximas implementações após validação

- completar custos `Previsto → Otimizado → Comprado → Realizado` por obra/item/categoria;
- ligar NF/Compras ao custo comprado da obra;
- ligar consumo de estoque, perdas, devoluções e sobras ao custo realizado;
- dashboard de margem realizada no Cliente 360/Obra;
- interface completa de revisão pós-venda e seus ajustes financeiros;
- definir responsáveis dos demais setores no Motor de Automações.
## Regras invioláveis

- não mergear PR #280 antes da aprovação do usuário;
- não criar status duplicado para Cliente 360;
- não liberar Vidros antes da Medição aprovada;
- não liberar Produção sem Medição + Perfis/Acessórios/Outros liberados;
- não criar Instalação sem Produção concluída + Vidros liberados;
- não inventar fórmula/material pendente;
- restauração de tipologia nunca apaga histórico;
- sobra cobrada fica sem margem;
- GitHub continua fonte da verdade.


## 2026-10-01 — Próximo passo: validar segurança W.Vetro

Branch: `fix/wvetro-seguranca-main-atual`

1. conferir Build Validation do PR;
2. não publicar Preview automaticamente;
3. após merge, validar em ambiente controlado:
   - Master da Esquadrifácio acessa as telas W.Vetro normalmente;
   - usuário sem acesso à Medição Final recebe 403 na importação;
   - usuário com consulta consegue preview, mas não confirmar;
   - usuário com edição consegue importar;
   - empresa diferente da configurada em `WVETRO_EMPRESA_SLUG` não acessa rotas administrativas globais.

## PRÓXIMO PASSO — Apresentação comercial Atlas para orçamento sincronizado W.Vetro

Depois de validar a sincronização por Cliente 360:
1. criar uma ficha comercial do orçamento com identidade visual Atlas, preservando a origem/número W.Vetro;
2. usar essa ficha como abertura principal ao clicar no orçamento;
3. manter o original W.Vetro/PDF como evidência quando disponível;
4. na ficha, oferecer atalhos para composição, perfis, acessórios, vidros, lista de materiais e, quando aplicável, plano de corte/barras;
5. permitir visão consolidada do orçamento inteiro e visão individual por tipologia, reaproveitando os motores técnicos existentes em vez de duplicar cálculo.

[executed on device: MacBook-Air-de-Francis.local (d826e938-c59b-466a-8dd2-7429b4a59e10)]
## PRÓXIMO PASSO — validar Orçamento Atlas V2 em Preview

1. abrir o orçamento W.Vetro #1165 da Giselle Gomes no Cliente 360;
2. conferir lista compacta e valores por tipologia;
3. testar flag de sobra em item preto/branco e em cor especial;
4. selecionar uma, duas e todas as tipologias e gerar Perfis/Acessórios/Vidros/Lista de corte/Plano de corte;
5. abrir uma tipologia e validar Resumo, Perfis, Acessórios, Vidros e Variáveis;
6. testar incluir/trocar/excluir componente pela Conferência de Custos filtrada por `itemRef`;
7. confirmar que o original W.Vetro continua preservado e que o PDF Atlas permanece separado;
8. após aprovação visual/funcional, fazer o merge e um único deploy de produção.

## TAREFA ATUAL — validar vínculo W.Vetro no card do Kanban

Branch: `fix/kanban-wvetro-sync-preservacao-v1`

1. abrir o card da RAKELLY LORRANA no Kanban e confirmar que a área de anexos voltou a aparecer;
2. clicar em **Sincronizar W.Vetro** e confirmar identificação do W.Vetro #1171 pelo mesmo nome;
3. conferir que itens, valor e dados técnicos entram no card sem apagar nome, cidade, cor, observações ou anexos existentes;
4. anexar um PDF manual e repetir a sincronização, confirmando que o arquivo permanece;
5. conferir que o card W.Vetro duplicado deixa de aparecer no Kanban e no Cliente 360;
6. validar com usuário Keila, não apenas Master;
7. rodar `npm run release:check` antes do PR/merge.

## PRÓXIMO TESTE — conferir barras comerciais de compra x cortes WVetro #872

1. Abrir a venda do Samuel no preview; na aba Produção confirmar 40 linhas de cortes por medida e a lista/PDF da categoria.
2. Em Compras validar 18 linhas de barras e total de 31 BR (código, cor/acabamento, tipo, 6000 mm), sem mover cotações legadas.
3. Validar o lote; corrigir uma linha de teste com justificativa, verificar histórico e sugestão de aprendizado; desfazer a correção pela ação de corrigir, sem apagar o registro histórico.
4. Conferir PDF geral de barras e PDF de um card com apenas uma barra/código.
5. Repetir com usuário autorizado sem nível Master. Verificar isolamento de empresa e impedimento de upload de PDF com orçamento WVetro divergente.
6. Só após aprovação funcional, fazer merge manual e deploy de produção.


## 2026-10-15 — Permissões por etapa — primeiro incremento, não publicar

Branch `feat/permissoes-etapas-20261015`, base inicial `302b0b2f`, atualizado sobre `f891d3a5`. Matriz aditiva do Cliente 360 e leitura filtrada por API; gravação segura Master/tenant com migration candidata ainda não aplicada em produção. Testes de regras/API, regressões e PostgreSQL isolado aprovados. **Revisão geral ainda incompleta:** RLS/RPC de escritas diretas, abas internas de venda, escopos da IA e controles de cada setor permanecem pendentes. Ver `PERMISSOES_ETAPAS_20261015.md`. Não apresentar como autorização completa nem publicar esse pacote sem completar a revisão e homologação.


## 2026-10-16 — Publicação incremental de permissões autorizada

Francis autorizou publicar somente o incremento do Cliente 360 em atlasonesystem.com. Base de produção a1aa8e88; alterações e recebimento integrado preservados. Migration aplicada 20261016042736, com seed igual ao legado, RLS e RPC exclusiva do backend; teste transacional real concluído e desfeito. Histórico prévio restaurado com conteúdo exato, sem reexecutá-lo. Demais etapas de IA/relatórios/ações internas continuam pendentes. Autorização atual substitui o bloqueio de publicação do rascunho inicial para este incremento, sem declarar revisão geral concluída.


## 2026-10-16 — IA e relatório de fornecedores: candidato de segurança

Branch `feat/permissoes-ia-relatorios-20261016`, base `ac03af33`. Sem publicação.
- Especialista e contexto federado bloqueiam consultas se a leitura das restrições de IA falha; escopos desconhecidos são negados, sem ampliar o teto do setor.
- Busca federada com escopo próprio e sem coluna/valor de titularidade retorna vazio antes de consultar a tabela.
- Relatório de fornecedores exige as ações existentes `admin.bi.consultar` no setor Relatórios e `compras.geral.consultar` no setor Compras; Master preservado. Falha de verificação retorna 503 antes de consultar custos.
- Nenhuma migration, permissão real, dado operacional ou tela aprovada alterada. Rollback: reverter este commit; banco permanece igual.
- Testes novos cobrem erro de leitura, escopo inválido, teto, tenant, ausência de titularidade e 401/403/503 antes das consultas do relatório. Regressões Cliente 360/cadastros e cálculo de fornecedores executadas.
- Revisão geral permanece aberta: agentes geral/comercial legados, sessões anteriores, titularidade UUID de clientes/histórico WVetro, totais agregados em escopo próprio, atalhos de estimativa, edição/exportação dos demais relatórios e controles na interface. Este pacote não declara resolvidos esses caminhos.
- Próximo passo: completar esses controles, validar com usuários de consulta/edição, apresentar prévia e somente então publicar o pacote aprovado.

## 2026-10-16 — Conclusão dos controles de IA e relatórios (PR #863)

Pacote ampliado sobre a main atual `57d8edc7`, preservando os incrementos de Kanban por usuário e identificação assistida de Compras. A lista anterior de pendências de IA/relatórios foi tratada: resolvedor único, titularidade por UUID, agregados e histórico limitados, sessões/histórico vinculados à autorização vigente, feedback/conhecimento/aprendizado protegidos, APIs de relatórios com consulta/edição/exportação e editor aditivo no usuário. Ver `PERMISSOES_IA_RELATORIOS_20261016.md` para critérios, limites e validações.

67 verificações comportamentais e regressões do Cliente 360, cadastros, NF, recebimentos, RLS isolado, Kanbans, relatórios/book e fornecedores aprovadas. Nenhuma permissão real ou migration alterada. Typecheck aprovado; preflight final obrigatório antes da integração. A revisão de IA/relatórios está tecnicamente concluída neste pacote; não extrapolar essa afirmação para todos os módulos do ERP. Próximo passo operacional: validar o commit final no CI e publicar no domínio autorizado com snapshot/rollback, sem mudar configurações de acesso reais.


## 2026-10-16 — Hotfix de abertura do Cliente 360

Causa confirmada no banco: compras_necessidades revoga SELECT de authenticated (42501), mas o painel tentava consultar com o token do navegador, bloqueando inclusive Master. A consulta legada passa pelo servidor após validar o cliente com RLS, reutiliza obterComprasAcessos.consultar e filtra empresa_id + cliente_id. Nenhuma concessão de banco, mudança de permissões ou alteração dos novos pedidos de Compras. Regressões cobrem tabela privada, isolamento, cliente inacessível, solicitante próprio e falha fechada. Validar release e publicar o commit exato; confirmar abertura autenticada do cliente informado.


## 2026-10-16 — Conferência W.Vetro por esquadria — candidata a prévia

Branch feat/wvetro-validacao-por-item-20261016. Cada esquadria importada no Kanban tem Está certo, Corrigir e ensinar, status próprio e consulta de correções anteriores por modelo + linha. Ambiente, tipo, medidas, quantidade e demais campos conferidos usam diferenças por campo; descrição livre é aceita quando não há tipologia cadastrada. Correções de um item preservam rascunhos dos demais, fotos, anexos, valores e payload bruto. Snapshot invalida conferência após mudança; comparação CAS impede sobrescrever edição concorrente. Autorização usa permissão de edição de orçamento + domínio IA e escopo próprio; feedback filtrado por empresa e usuário quando próprio. Importação forçada com payload idêntico preserva IDs e correções por item. Materialização técnica existente somente após todos conferidos; receitas antigas não são homologadas por troca de nome. Sem migration. Prévia separada para homologação; não publicar em produção sem aprovação desta alteração.
## Pendente (21/12/2026) — Clone W.Vetro: variáveis
- Ler as ~70 gravações do observador que estão só na nuvem (Francis vai marcar "Sempre manter neste dispositivo" na pasta FABRICA DE SISTEMAS).
- Completar as opções das variáveis novas (lado da fechadura, visão, tipo de marco etc.) abrindo as listas no W.Vetro com o observador ligado.
- Decidir em quais tipologias do Atlas entram os painéis fixos de canto e de junta seca, e se as perguntas da porta de correr 04 folhas devem ir para as outras portas de correr Suprema.
- Ligar as respostas às peças (variantes de componentes) para mudar lista de corte e acessórios.

## Pendente (21/12/2026) — PC4 Suprema
- Validar no W.Vetro a mão-amiga larga (o PDF do teste não mudou) e as outras opções de reforço; CM060/CM174.
- Decidir se a regra de contramarco do módulo de contramarco (L-50/H-25) deve seguir o W.Vetro (L-48/H-24) para porta.
- Levar o mesmo modelo (contramarco por desconto, arredondamento por peça) para as outras portas de correr Suprema.
