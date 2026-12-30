- 29/12/2026 (PR deste texto, migration 20261229180000 NÃO aplicada): ajuste de materiais no orçamento, em Conferência de custos (perfis, acessórios e vidros). Mostra todas as esquadrias ou uma, com Trocar, Tirar, Incluir e tamanho do vidro (components/orcamento/AjusteMaterial.tsx, regras em lib/orcamentoAjustes.ts). Pergunta onde vale: só nesta esquadria, em todas do orçamento ou padrão da tipologia. O padrão é por empresa (orcamento_componentes_padrao), só quem valida preço cria, e entra por cima da receita compartilhada, que não muda; não vale em orçamento vindo do W.Vetro. Trocar o vidro da receita muda a escolha na esquadria. O que foi mudado tem Desfazer. Limite: os ajustes valem para custo e proposta; ainda não vão para a lista de compra e produção depois da venda. Teste: test:orcamento-ajustes.
- 29/12/2026 (PR deste texto, migration 20261229140000 NÃO aplicada, não publicado): Atlas Ponto, hora extra e banco de horas. O saldo confirmado (dia fechado, todos os meses; mês fechado vale pela cópia) entra como hora extra. Em Ponto da equipe › Horas o RH dá baixa em lote depois do holerite assinado e pago, passa horas para o banco ou de volta, lança folga usando o banco (o dia precisa estar como folga), estorna com motivo, imprime recibo e guarda o assinado nos documentos da pessoa. Relatório do período em /ponto/equipe/relatorio. O colaborador vê tudo em Minhas horas, e a folha impressa traz a posição. Lançamento é imutável (rh_banco_horas_lancamentos) e só entra pela função rh_banco_horas_lancar, com a pessoa travada. Contas em lib/rhBancoHoras.ts, rota /api/ponto/banco, teste scripts/test-ponto-banco-horas.cjs. O holerite não recebe as horas sozinho: a hora extra continua digitada lá, então não há contagem dupla. Volta: deployment anterior; as tabelas podem ficar.
- 29/12/2026 (PUBLICADO, PR 1343, migration 20261229130000 aplicada): W.Vetro para vincular (/kanban/comercial/wvetro). A varredura de 10 em 10 minutos não cria mais card nem cliente: orçamento novo espera em wvetro_orcamentos_fila até alguém vincular a um card, criar o card ou dispensar com motivo (lib/wvetroFila.ts, lib/wvetroFilaServer.ts, /api/integracoes/wvetro/fila). Quem edita orçamento pode pegar; quem pega primeiro fica. Aviso só para os responsáveis escolhidos pelo Master (components/system/AvisoFilaWVetro.tsx). Vincular não sobrescreve mais o nome e os itens do card antes da mescla; card "a identificar" recebe o cliente do W.Vetro; nome diferente pede confirmação. "Criar card sozinho" volta ao comportamento antigo, por empresa (configuracoes_gerais, chave wvetro_fila:<empresa>).
- 29/12/2026 (PR deste texto, migration 20261229160000 NÃO aplicada, função whatsapp-gateway NÃO publicada): Card do grupo de orçamento. O card nasce da leitura da mensagem por regras (supabase/functions/_shared/lerPedidoOrcamento.ts): cliente, telefone, cidade, cor e itens com medida e quantidade. A IA só preenche o que ficou vazio, nunca troca o que a pessoa mudou nem a etapa. Falhou: tenta de novo em 2, 15 e 60 minutos; foto recusada pela IA é relida só com o texto. O id do card é o do pacote, então não nasce em dobro. Pacote parado no meio é retomado. Conversa solta não vira card e fica em "Mensagens do grupo que não viraram card" no quadro (desliga por grupo em WhatsApp › Configurações). Assumir e Soltar com histórico (orcamentos.assumido_*, components/system/PedidoGrupo.tsx, /api/integracoes/whatsapp/orcamento-grupo). O grupo vale pelo que está ligado na tela, sem nome fixo no código. Salvar as configurações não apaga mais os pedidos do grupo (a automação era apagada e levava os pacotes junto).
- 28/12/2026 (PUBLICADO, PR 1341, migration 20261229060000 aplicada): Atlas Ponto, fechamento do mês. Ponto da equipe ganhou Hoje (foto, hora, endereço com CEP aproximado e soma) e Fechamento. No dia 1º, à 1h, a rotina de lembretes fecha o mês anterior de quem não tem pendência (lib/rhFechamentoServer.ts). A folha fechada (rh_ponto_folhas) é uma cópia imutável com versão e código; corrigir é reabrir com motivo. Colaborador confere ou pede correção em /ponto. Impressão uma a uma ou todas, com assinaturas; a folha assinada vai para os documentos do RH (tipo folha_ponto) e entra no backup completo do OneDrive. Esqueci de bater (rh_ponto_ajustes): pedido aceito pelo RH entra como batida incluída, sem tocar nas originais; o RH também inclui direto. Testes: test:rh-ponto e test-rh-lembretes.
- 28/12/2026 (PUBLICADO, PR 1340, migrations 20261229040000 e 20261229050000 aplicadas): Atlas Ponto. Fora do horário avisa, pede o motivo e nunca impede (lib/pontoAviso.ts). Sem internet a batida fica no celular (lib/pontoFila.ts, public/ponto-sw.js) e entra com a hora do banco menos o tempo guardado, sempre pendente. Fazer um teste (rh_ponto_testes) não entra na folha. Saída no meio do dia separada do almoço (tiposDasBatidas em lib/rhPonto.ts). Justificar falta com foto ou PDF (rh_justificativas, /api/ponto/justificativas, função rh_justificativa_decidir): fica a validar; aceita vira afastamento e documento do RH; parte do dia abona só o que faltou. Tela mostra rua pelo GPS, jornada, horas de hoje, semana e saldo. Em Pessoas: link pelo WhatsApp e último teste. Continua em modo de teste, não é REP-P. Testes: test:rh-ponto.
- 28/12/2026 (PUBLICADO, PR 1339, migration 20261229030000 aplicada): WhatsApp em tela única. Chat interno virou item do menu da esquerda com não lidas (saiu a coluna da direita). Atendimentos com Em aberto e Finalizadas; Grupos mostra só grupos. Grupo não tem aceitar atendimento: escreve quem tem permissão nele (precisaAssumir em lib/whatsappServer.ts), escrever não troca o responsável, e as não lidas são de cada pessoa (atendimento_leituras, atlas_grupos_nao_lidas). Master vê todos os grupos do número principal; o contador de pendências dele segue só com os atribuídos. Arroba no grupo, com cada pessoa e todos (lib/whatsappMencoes.ts, lib/whatsappMembrosServer.ts); quem usa o Atlas e pode ver o grupo recebe aviso. O destaque da marcação no WhatsApp depende do scripts/whatsapp-gateway.mjs novo no Mac; com o antigo, sai o nome escrito. Permissões de número e grupos também em RH › pessoa. Teste: test:multiatendimento-setores.
- 28/12/2026 (PUBLICADO, PR 1338, migration 20261229020000 aplicada): Multiatendimento. Setores com responsável e prazo em WhatsApp › Configurações (atendimento_setores, components/whatsapp/SetoresWhatsApp.tsx, /api/integracoes/whatsapp/setores), usados na transferência. Cadastrar na conversa pergunta: Fornecedor, Cliente 360 ou Só contato, com Quem atende sempre (gatilho seguir_contato_cadastrado: assunto novo cai direto com a pessoa; transferência manual vale; fornecedor sem pessoa fixa guarda quem recebeu a primeira transferência). Celular particular em /chat/whatsapp com QR que só abre o WhatsApp com o código (não liga o aparelho ao Atlas) e a opção Receber clientes quando eu demorar: aberta, depois do prazo; no almoço, na hora, e sem resposta no prazo segue para o plantão; noite e fim de semana iguais. Tudo desligado por padrão. No /whatsapp, Em aberto e Finalizadas separadas, busca também dentro das mensagens (atlas_atendimento_buscar, só nas conversas que a pessoa já vê). Monitoramento: Multiatendimento geral em cima, com busca, situação e Assumir (Master), e abaixo as conversas de cada pessoa, com clientes e internas. Teste: test:multiatendimento-setores e test:whatsapp-recesso, os dois na CI.
- 28/12/2026 (PUBLICADO, PR 1337, migration 20261229011500 aplicada): WhatsApp. Lista e conversa mostram o nome do perfil (letra enfeitada vira comum) e o telefone formatado em separado; sem nome, só o telefone. Um gatilho no banco impede que a sincronização troque o nome pelo número. A mensagem automática de fechado responde só o que chegou com a empresa fechada e não repete a cada 12 h se o cliente não escreveu de novo (deveMandarForaHorario); agradecimento ou despedida logo depois da resposta da equipe também não gera mensagem (soCortesia). Quem já conversou antes é chamado pelo nome da pessoa, sem a apresentação (lib/nomeDeTratamento.ts; na dúvida, sem nome). Falta: a mensagem enviada pelo Atlas aparece duas vezes na conversa quando o histórico do aparelho é importado.
- 28/12/2026 (PUBLICADO, PR 1337, sem migration): No /whatsapp, Acompanhar na lista abre a conversa para leitura, sem assumir o atendimento. Quem já acompanha vê o botão Ver conversa; parar de acompanhar continua em Mais ações, na conversa aberta.
- 28/12/2026 (PUBLICADO, PR 1335, migration 20261228231500 aplicada): Engenharia › Validar tipologias (/engenharia/validar-tipologias, só o Master valida, gerente vê). Fila por linha, com croqui, escolhas, cálculo do Atlas ao lado de orçamentos reais do W.Vetro, anotação de diferença, PDF pela impressão, validar e voltar para a fila. Os padrões ficam em lib/padroesTipologia e entram na fila sozinhos quando o Master abre a tela, sempre inativos; só vão para o orçamento ao validar (função liberar_tipologia_validada_v1, desfaz com reabrir_tipologia_validada_v1). Primeira leva: portas de correr Suprema e Gold de 2 a 8 folhas, conferidas com 96 orçamentos iguais. Pendente: 7 folhas (sem amostra), canto (falta a largura das paredes), bandeira, travessa e puxador no material. Teste: test:portas-correr.
- 28/12/2026 (PUBLICADO, PR 1334, migration 20261228210000 aplicada): Preço de acessório e vidro no orçamento: sugerido do W.Vetro, provisório ou definitivo, com data (lib/orcamentoPrecoAcessorio.ts, components/orcamento/PrecosConferencia.tsx). Definitivo grava em produtos.custo ou, no vidro, em catalogo_custos_tecnicos (R$/m² por empresa) pela função validar_precos_v1. Só o Master valida; outros por liberação nominal 'Validar preço' em Cadastros 360, Precificação. Sem preço ou sem validar trava rascunho; provisório segue e trava só a confirmação da venda. Orçamento importado do W.Vetro não entra nessa conferência. Compra que chega: acessório fica com o preço mais caro, nunca baixa sozinho; perfil não muda; alteração na mão vale. Tela /cadastro/conferencia-precos com prazo por tipo (padrão 90 dias). Teste: test:orcamento-precos.
- 28/12/2026 (PUBLICADO, PR 1333, migration 20261228193500 aplicada): Porta de correr 04 folhas Suprema no orçamento sob medida: croqui de verdade (medida, movimento, fechadura, puxador, travessa, bandeira e canto com folhas por lado; lib/croquiCorrer.ts), respostas preenchidas pelo padrão com conferência obrigatória (lib/orcamentoVariaveisPadrao.ts), regras do cadastro valendo na tela. Cores vêm do cadastro e o perfil custa o quilo do natural mais o adicional da cor (contramarco sempre natural, como no W.Vetro; lib/orcamentoCor.ts). Vidros só os liberados para a linha e com preço por m² (lib/orcamentoVidro.ts). A receita calcula só 'todas móveis': puxador, roldana 80 kg, CM060, travessa, bandeira e outras montagens ainda não entram no preço. Backups: backup.engenharia_tipologia_regras_pc4_20261228, backup.engenharia_tipologia_formulas_corte_pc4_20261228 e backup.engenharia_vidros_permitidos_20261228. Teste: test:orcamento-variaveis.
- 28/12/2026 (PUBLICADO, PR 1332, sem migration): RH › Cadastro de pessoas ganhou a liberação de login no Atlas, ponto e chat na própria pessoa (lib/rhAcessos.ts, /api/rh/acessos, components/rh/AcessosPessoa.tsx), só Master. Pessoa sem vínculo não recebe login ainda: antes, cada usuário precisa ver só os próprios clientes (mudança de RLS). Teste: scripts/test-rh-acessos.cjs.
- 27/12/2026 (PR deste texto, sem migration, NÃO PUBLICADO): Visual novo em /whatsapp, Atlas Chat e chat da equipe, no padrão da central /atendimento. Verde = cliente, azul = conversa interna. No /whatsapp, os filtros viraram a lista 'Mostrar' e as ações menos usadas da conversa ficam em 'Mais ações'; nenhuma ação foi retirada. O botão Permissões vira uma aba na lateral nas telas de conversa. app/whatsapp-preview.css agora só cuida da janela 'Nova conversa interna'. Fotos em 1440, 1024, 390 e 320 px, com dados fictícios; falta conferir em aparelho real.
- 27/12/2026 (PR deste texto, migration 20261228010000 aplicada): Holerite com prévia automática em /rh/holerites (salário, comissão, descanso semanal, INSS, imposto de renda, FGTS; tabelas em lib/holeriteCalculo.ts, acrescentar a de 2027 quando sair). Comissão no holerite por vendedor (RH, cadastro, Comissão de vendedor; campo comercial_beneficiarios.pagar_no_holerite): aprovar não gera conta a pagar e a emissão reserva a apuração em holerite_id. Comissão pendente ou simulada não pode ser emitida. Prêmio por linha continua em Contas a pagar. Holerite de login de teste não entra na folha da consultoria. Central de atendimento não mostra mais a cópia do histórico do WhatsApp. Teste: test:holerite-previa.
- 27/12/2026 (PUBLICADO, PRs 1326, 1327 e 1328, migrations 20261227110000, 20261227120000 e 20261227150000 aplicadas): Modo teste com reversão (docs/ai-handoff/MODO_TESTE_20261227.md) e plantão com almoço, conversa em atendimento e arquivos no WhatsApp particular. Testes: test:modo-teste, test:plantao-midia.
- 26/12/2026 (PR deste texto, migration 20261226190000): Atendimento automático em /atendimento › Ajustes › Automático (só Master, tudo desligado): rodízio da fila, regras por palavra/horário/cliente novo, encerramento de conversa parada e nota do cliente (1 a 5, média no relatório). Roda na rotina de minuto do WhatsApp, antes do repasse; só no número principal, sem grupos, e só no que chega depois de ligar. Código em lib/atendimentoAutomatico.ts e lib/atendimentoAutomaticoServer.ts. Teste: test:atendimento-automatico. Falta do pacote Chatwoot: campanhas e IA que sugere respostas.
- 26/12/2026 (PUBLICADO, PR 1320, migration 20261226180000 aplicada): Setor Jurídico e Fiscal em /juridico (antes /tributario/vigia, que redireciona), só Master, com grupo próprio no menu (mudanças e assistente, simulação de regimes, consultoria). Três níveis: urgente vai na hora ao WhatsApp particular confirmado, importante no resumo do dia (só com novidade), simples só na tela. Desligado até o Master ligar na tela; só avisa o que apareceu depois de ligar. Sai pelo número principal como 'aviso' em whatsapp_envios. Config em configuracoes_gerais vigia_avisos:<empresa>. O vigia passou a rodar 6 vezes por dia. "O que mudou este mês?" responde sem IA. Teste: test:vigia-leis.
- 26/12/2026 (PUBLICADO, PR 1319, migration 20261226170000 aplicada): Prêmio por linha e comissão de parceiro (RT). Três tabelas novas: comercial_rt_regras, comercial_premios_linha, comercial_extras_apurados. Parceiro: percentual por cadastro e por data da venda, proporcional às alocações 'conta' recebidas, vencimento no próximo dia da semana escolhido (configuracoes_gerais rt_dia_semana:<empresa>); nome digitado sem cadastro só vale se houver um único parceiro igual. Prêmio: linhas escolhidas pelo Master, desconto da venda repartido entre os itens. A rotina /api/comercial/comissoes/fechamento só registra para aprovar; aprovar cria a conta a pagar. Regras em lib/comissaoExtras.ts, rota /api/comercial/premios-parceiros, telas em components/comissoes. Teste: test:premios-parceiros.
- 26/12/2026 (PUBLICADO, PR 1319, sem migration): Comissão do vendedor no RH (components/rh/ComissaoVendedor.tsx, /api/rh/comissao, só Master): percentual único ou faixas, mês de início e dia do pagamento por empresa (configuracoes_gerais comissao_dia_pagamento:<empresa>). Mudar a regra só encurta a anterior (continua aprovada, com fim), para o mês dela ainda ser calculado. Rotina diária /api/comercial/comissoes/fechamento registra a comissão do mês fechado para aprovar e avisa o Master no sino; não aprova nem gera conta. Aprovar já sugere a data. Regras em lib/comissaoFechamento.ts e lib/comissaoPagamento.ts. Teste: test:comissao-rh.
- 26/12/2026 (PUBLICADO, PR 1318, migration 20261226160000 aplicada): Vendedor no orçamento (components/orcamento/VendedorOrcamento.tsx) em Novo orçamento, no cartão do Kanban e em Confirmar venda. Grava orcamentos.vendedor_id; ao confirmar a venda o banco liga o vendedor à obra, sem trocar quem já estava. Comissão usa o vendedor do orçamento vendido. Depois da venda não muda pelo orçamento. Comissão de arquiteto liberada (decisão do Francis), percentual por cadastro. Volta: deployment anterior e `drop trigger trg_orcamento_vendedor_v1 on orcamentos; drop trigger trg_venda_vendedor_obra_v1 on vendas_obras`. Teste: test:orcamento-vendedor.
- 26/12/2026 (sem migration): Endereço separado (components/system/EnderecoSeparado.tsx: CEP que preenche, tipo da via, rua, número) em Novo cliente, cadastro do Cliente 360 (cliente e obra), nova obra, fornecedor, orçamento de balcão e assistência. Mesmas colunas de antes; onde não há coluna de número ele segue junto em endereco ("Rua Tal, 220"). Ainda no formato antigo: Configurações › Empresa, prospecção, local de entrega do orçamento, romaneio e contramarco.
- 26/12/2026 (sem migration): Telefone se formata sozinho ao digitar, em todas as telas: (17) 99999-9999. Fica em components/system/UppercaseInputProvider.tsx + lib/telefoneMascara.ts, pelo rótulo do campo; não mexe em 0800, número com + ou com código do país, busca, nem no que já está gravado. Teste: test:telefone.
- 26/12/2026 (sem migration): RH › Cadastro de pessoas: endereço em campos separados (CEP opcional que preenche rua, bairro e cidade; tipo da via; nome da rua; número). No banco continua o texto único rh_pessoas.endereco, montado e lido por lib/rhEndereco.ts; endereço antigo só muda se alguém editar. Documentos pessoais (RG, CPF, CNH etc.) viram opções prontas no envio, gravadas como tipo "outro", e o cadastro ganhou o botão Enviar documentos. Teste: test:rh-endereco.
- 25/12/2026 (BRANCH feat/testador-fluxo-completo, NÃO PUBLICADO, sem migration): Configurações › Testes ganhou "Fluxo completo: do orçamento à instalação" (43 passos, resultado por etapa e PDF). Roda o código real das telas e rotas sobre uma cópia vazia do banco em memória (PGlite, lib/testador/bancoPostgres.ts e esquema.json), com gatilhos e funções reais; nada é gravado em produção. Mostra 12 quebras do fluxo atual, listadas em NEXT_TASK.md. Nova dependência: @electric-sql/pglite. Teste: test:testador-fluxo.
- 25/12/2026 (BRANCH feat/atendimento-fase1-20261225, NÃO PUBLICADO, migration 20261226100000 NÃO aplicada): Atendimento novo em /atendimento, ao lado do /whatsapp e com as mesmas permissões (só o Master vê a caixa inteira). Lista por dono, situação e ordem, ações em massa, equipes, prioridade, adiar, etiquetas, macros, filtros salvos, notas com @, respostas prontas com /, grupos e relatório (só Master). Guia: Chatwoot fora de enterprise/ (licenses/CHATWOOT-MIT.txt). Regras em lib/atendimentoCentral*.ts, rotas /api/atendimento/*, teste test:atendimento-central.
- 25/12/2026 (PUBLICADO em 26/12, PR 1314, migrations 20261226130000, 20261226140000 e 20261226150000 aplicadas; função whatsapp-gateway publicada a partir da main com os quatro pilotos trocados por false; gateway do Mac com reenvio persistente em scripts/durable-outbox.mjs): WhatsApp particular (/chat/whatsapp). (1) Número só de envio, em tabela própria (whatsapp_canais_envio): fora da central e das regras; o gateway do Mac não manda ao Atlas nada das conversas dele. Master escolhe por qual número saem metas e resumo tributário (lib/whatsappAvisos.ts). (2) O dono escreve para si mesmo "@fulano recado": entra no chat interno e segue para o particular de quem ligou o recebimento; a resposta com "Responder" volta ao chat interno. (3) Fora do horário, recesso ou dia sem atendimento: quem está de plantão recebe o texto do cliente no particular e responde com "Responder"; sai pelo principal. (4) Outros dias sem atendimento (atendimento_recessos), além do recesso. Chat interno e relatório por número de envio nunca saem pelo principal (CHECK no banco). Tudo nasce desligado.
- 25/12/2026 (BRANCH feat/rh-ponto-lembrete-desligamento-20261225, NÃO PUBLICADO, migration 20261225200000 NÃO aplicada): WhatsApp › Configurações: Recesso e férias coletivas com primeiro e último dia e mensagem própria. Usa a rotina de minuto que já existe: uma mensagem por conversa no recesso inteiro, conversa vai para quem recebe fora do horário, e na volta o que ficou sem resposta vai para o principal. Desligado até o Master ligar. Teste: test:whatsapp-recesso.
- 25/12/2026 (BRANCH feat/rh-ponto-lembrete-desligamento-20261225, NÃO PUBLICADO, migration 20261225190000 NÃO aplicada): RH: cartão alimentação no cadastro; saída da empresa com data (rota /api/rh/desligamento: inativa, encerra o ponto e bloqueia o login só do ponto; não mexe no login do Atlas, só avisa); logins do Atlas sem cadastro no RH aparecem para cadastrar, ligar ou ignorar (rh_pessoas.usuario_id, rota /api/rh/logins). Atlas Ponto: lembrete no celular antes de cada batida e de novo se não bateu, enviado pela rotina de minuto da Vercel /api/ponto/lembretes, com chave própria criada pelo servidor (rh_ponto_chave_aviso) e /ponto-sw.js separado do /sw.js; não depende do computador do WhatsApp. Minutos por empresa em configuracoes_gerais (ponto_lembretes:<empresa>). Teste: test:rh-lembretes. O PR 1310 (férias e folgas) foi PUBLICADO em 25/12.
- 25/12/2026 (BRANCH feat/rh-ferias-folgas-20261225, NÃO PUBLICADO, migration 20261225160000 NÃO aplicada): RH › Férias e folgas: férias, folga, feriado, atestado e falta por dias inteiros, para uma pessoa (no cadastro dela) ou para várias de uma vez (tabela rh_afastamentos, rota /api/rh/afastamentos, regras em lib/rhAfastamento.ts). Na folha do ponto esses dias não esperam batida nem tiram hora; falta tira. Batida em dia parado é gravada e fica pendente. Em Ponto da equipe, dia de trabalho sem batida aparece em Pendentes para dizer o que foi. Almoço virou resultado no editor de horário. Teste: test:rh-afastamentos. O PR 1308 (horário por pessoa, turno em lote, alerta) foi PUBLICADO em 25/12.
- 25/12/2026 (BRANCH feat/rh-horario-dinamico-20261225, NÃO PUBLICADO, sem migration): RH › horário mais simples: um horário só para todos os dias (ou diferente por dia), com sai/volta do almoço e botão de salvar sempre à vista; no funcionário, "Horário só desta pessoa" ou "Usar um turno"; funcionário novo segue direto para o horário; ao salvar um turno escolhe-se quem participa (rota /api/rh/jornadas/lote, até 500); quem ficou fora da última mudança por turno aparece com Manter ou Alterar (lib/rhPendencias.ts, ficaramParaTras; manter grava um lançamento novo com o motivo "Horário mantido"). Atlas Ponto: o funcionário vê horas a mais ou a menos, dias esperando o RH e batidas faltando. Testes: test:rh-jornada, test:rh-pendencias.
- 23/12/2026 (BRANCH feat/atlas-entrada-apps-20261223, NÃO PUBLICADO, migration 20261223233000 NÃO aplicada; depende do Atlas Ponto): entrada `/entrada` com Atlas, Atlas Ponto e Atlas Chat depois do login. Login exclusivo do ponto: papel `atlas_ponto` sem nenhuma permissão no banco e sem linha em `usuarios`, por isso as outras rotas recusam. Usuários atuais não mudam. Testes: test:rh-ponto e test:ponto-isolamento (este exige build com NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399).
- 23/12/2026 (BRANCH feat/atlas-ponto-teste-20261223, NÃO PUBLICADO, migration 20261223230000 NÃO aplicada): Atlas Ponto em MODO DE TESTE. `/ponto` (batida com selfie ao vivo e GPS, folha do mês), `/ponto/equipe` (pendentes, folha, participantes), `/ponto/espelho` (impressão) e local do ponto no cadastro do RH. Regras em lib/rhPonto.ts. Não é REP-P e não vale como ponto oficial. Teste: npm run test:rh-ponto.
- 23/12/2026 (PR 1295, PUBLICADO 23/12, sem migration): IA do setor no fim de cada setor também no menu do celular (antes só no computador); setores do celular abrem e fecham; trocar de setor com a tela da IA aberta troca o especialista; aviso claro quando falta permissão; conversa aparece antes da lista de especialistas no celular.
- 23/12/2026 (PR 1294, PUBLICADO 23/12, migration 20261223140000 aplicada): RH › Cadastro de funcionários ganhou Turnos (por empresa), horário do colaborador por dia da semana com data de início, histórico e tolerância por batida (rh_turnos, rh_jornadas) e contrato, aditivos e outros documentos em bucket privado (rh_documentos, rh-documentos). Contas e avisos da CLT em lib/rhJornada.ts. Nova ação rh.ponto.aprovar, só com liberação nominal do Master; ainda não tem tela, é para a folha de ponto. Teste: npm run test:rh-jornada.
- 24/12/2026 (BRANCH feat/rh-pendencias-colaborador-20261224, NÃO PUBLICADO, sem migration): RH › Cadastro de funcionários mostra o que falta em cada funcionário ativo (horário, contrato, CPF, telefone, endereço, cargo, setor, admissão, salário), com contagem e filtro "Só pendentes". Calculado em lib/rhPendencias.ts, nada é gravado. Primeiro horário: a data de início vem da última data futura lançada na empresa; sem nenhuma, fica em branco. Horário futuro aparece na lista como "A partir de".
- 23/12/2026 (PR 1295, NÃO PUBLICADO, sem migration): IA do setor no fim de cada setor também no menu do celular (antes só no computador); setores do celular abrem e fecham; trocar de setor com a tela da IA aberta troca o especialista; aviso claro quando falta permissão; conversa aparece antes da lista de especialistas no celular.
- 23/12/2026 (BRANCH feat/rh-horarios-documentos-20261223, NÃO PUBLICADO, migration 20261223140000 NÃO aplicada): RH › Cadastro de funcionários ganhou Turnos (por empresa), horário do colaborador por dia da semana com data de início, histórico e tolerância por batida (rh_turnos, rh_jornadas) e contrato, aditivos e outros documentos em bucket privado (rh_documentos, rh-documentos). Contas e avisos da CLT em lib/rhJornada.ts. Nova ação rh.ponto.aprovar, só com liberação nominal do Master; ainda não tem tela, é para a folha de ponto. Teste: npm run test:rh-jornada.
- 22/12/2026 (BRANCH feat/vigia-leis-empresa-completa, NÃO PUBLICADO, migration 20261223020000 NÃO aplicada): Tributário › Vigia de leis (só Master): cron diário /api/vigia/diario lê notícias de Receita, Simples, CGIBS, eSocial e MTE, classifica sem IA, grava em vigia_alertas e avisa no sino; base conferida do que muda por regime e RH (lib/vigia/base.ts), oportunidades para o advogado, pergunta (base grátis, depois IA com limite) e PDF para o contador. Tributário ganhou 'Empresa completa' (lucro por regime, folha do RH, e se). CBS padrão 10,4%; regra de CBS só a partir de 2027-03 (anoRegra).
- 22/12/2026 (PR 1290, PUBLICADO 22/12): Configurações › Testes, só Master: roda orçamento sob medida e conta a pagar/fluxo de caixa com o código real e banco em memória (lib/testador, /api/testes), resultado na tela e em PDF. Sem banco.
- 22/12/2026 (BRANCH feat/pc4-regras-vidros-linha, PR ABERTO, NÃO PUBLICADO, migration 20261222000000 NÃO aplicada): regras das perguntas da PC4 Suprema (contramarco geral da obra + troca por tipologia; com contramarco arremate obrigatório; sem contramarco "Quer manter o arremate?"; fechadura sim → montante lateral largo; reforço de aba sim → só largo; montagem todas móveis/folha fixa; padrões = configuração conferida com o W.Vetro; opção fora do conferido mostra "ainda não validado com o W.Vetro"), regras em engenharia_tipologia_regras + lib/engenhariaRegrasTipologia.ts; Master: /engenharia/perguntas-tipologia (ordem, Aparece sim/não = engenharia_tipologia_variaveis.ativo, obrigatória, criar pergunta) e /engenharia/vidros-por-linha (engenharia_vidros_permitidos por empresa/linha/tipologia, com padrão; linha sem lista mostra todos; vidro fora da lista só Master ou ação comercial.orcamento.vidro_fora_linha); receita PC4 v4 com mão-de-amigo largo + reforço externo (SU243/SU290) igual ao W.Vetro em 4 amostras (2000x2200 e 2500x2500, sem e com contramarco). Testes: npm run test:pc4-suprema. Ver IMPLEMENTATIONS 22/12.
- 21/12/2026: Configurações › IA por setor: bloco "Limite de perguntas livres com IA por mês" (só Master; mostra o uso do mês; 0 desliga) pela rota /api/configuracoes/assistente-ia (grava configuracoes_gerais.assistente_ia_limite_mensal). Fluxo de caixa: venda balcão paga na hora (balcao_pagamentos de venda não cancelada, exceto boleto/a prazo, que já viram conta a receber) entra como realizado no dia da venda (id bal-…); cada entrada traz canal obra/balcão/outros e a tela tem o filtro "Origem da venda". Sem banco.
- 20/12/2026: Assistente do Cliente 360 ganhou: etapa da obra (mesma regra da Central: financeiro, compras, produção, instalação + coluna do Kanban central; sem venda mostra a coluna do Kanban comercial), prazo de entrega (obra.previsao_entrega ou orçamento.prazo_entrega_dias contado da venda), vidros pedidos (pacote técnico vigente + etapas da cotação) e tipologias da obra. Código de perfil/acessório citado ("Sul 008", "L-715") filtra perfis, barras, acessórios, cortes e plano (lib/assistenteObra.ts codigosCitados). Pergunta livre vai para a IA só para o Master, com limite mensal por empresa (configuracoes_gerais.assistente_ia_limite_mensal, padrão 100; contexto ai_interacoes 'assistente:cliente360'), usando só dados do Atlas (lib/assistenteObraIA.ts). IA por setor: link "IA do <setor>" em Comercial, Compras, Engenharia, Financeiro, Produção, RH e Assistência no menu lateral → /atlas-ia/especialistas?modulo=…; "IA geral do Atlas" na tela de especialistas encaminha pela palavra-chave ao especialista certo (lib/ai/roteadorSetor.ts, sem custo). Perguntas "como faço / passo a passo" respondem com o processo do Atlas Academy (lib/ai/academyProcesso.ts, sem IA; publicado para todos, rascunho só Master/gerente) com botão de PDF. Teste: npx tsx scripts/test-assistente-setores-20261220.ts. Sem banco.
- 17/12/2026: Cliente 360 › Orçamentos: "Marcar como vendido" (mesma confirmação do Kanban) e "Versão nova do W.Vetro" (ver o que mudou, aceitar/descartar sem perder conferência); sincronizar do cliente reconsulta orçamentos já ligados; Kanban comercial não pisca mais ao filtrar/buscar. Ver docs/ai-handoff/WVETRO_VERSAO_NOVA_VENDIDO_20261217.md.
- 17/12/2026: Assistente do Cliente 360 visível: botão saiu de trás do botão verde do chat (fica acima dele, z-81; painel z-90) e aparece também na tela de escolher a ação do cliente (/clientes/identificar). Sem banco.
- 17/12/2026: Assistente do Cliente 360 (botão "Assistente" no painel do cliente), sem IA e sem custo: entende perguntas comuns por palavras-chave (lib/assistenteObra.ts) e responde com dados do Atlas pela rota /api/clientes/[id]/assistente, respeitando as permissões do Cliente 360 (financeiro, orçamentos/vendas; CMV exige vendas + financeiro). Perguntas: em aberto, último pagamento, datas de pagamento, recibo (links para /financeiro/recibo/receber/{id}), primeiro orçamento/lista, quilos de perfil e lista de compra (Barras do W.Vetro), acessórios e perfis com código (filtra pela tipologia citada), lista de corte e plano de corte (otimizador do Atlas) com PDF/Excel (lib/exportarRelatorio), sobras e CMV previsto + lançado. Voz pelo reconhecimento de fala do navegador (grátis). Seletor de orçamento; padrão = último vendido/importado. Teste: npx tsx scripts/test-assistente-obra-20261217.ts. Sem banco.
- 17/12/2026: Compras › Entrada de NF › Cadastrar novo produto: categorias "Produto pronto" e "Insumo" na lista (antes só Acessório/Perfil/Produto/Outro). Sem banco.
- 17/12/2026: Estoque + balcão (migration 20261217200000, aplicada; backup em backup.estoque_balcao_funcoes_20261217 e backup.estoque_saldos_20261217): (1) Balcão vende sem saldo no local do caixa com aviso (confirmação na tela e linha vermelha no carrinho) e DÁ BAIXA, deixando o saldo negativo (movimento de saída com a observação 'sem saldo suficiente — conferir'). Outras unidades seguem como antes (aguardando estoque). Bloqueio continua pela configuração balcao_permitir_venda_sem_estoque / produtos.permite_venda_sem_estoque. Constraint estoque_saldos_reserva_valida aceita físico negativo (reserva ≤ físico positivo). Recebimento de NF sobre saldo negativo recalcula o valor a partir do que sobra positivo. (2) Cadastro › Produtos › botão Estoque: mostra saldo por local e grava a quantidade que existe agora (saldo inicial/contagem), com custo e motivo opcionais; movimento tipo 'ajuste' (origem ajuste_manual). Rota /api/estoque/ajuste (permissão de Estoque), RPC ajustar_estoque_produto (só service_role). (3) Categoria 'Insumo (PU, silicone, fita...)' entre as principais.
- 17/12/2026: Cadastro › Produtos: botão "Duplicar" em cada produto (quem pode criar produto: Master ou quem tiver a permissão de criar em Cadastro › Produtos). Abre o formulário de novo produto com tudo copiado (nome, descrição, categoria, medidas, linha, cor, preço, fiscais e foto) e código novo livre (PL65 → PL66; sem código no original, fica em branco). Salva como item novo; o original não muda. Pensado para produtos prontos (porta/janela padrão) que só mudam a medida. lib/produtoCodigo.ts; teste: npx tsx scripts/test-produto-duplicar-20261217.ts. Sem banco.
- 17/12/2026: PUBLICADO em produção (dpl_AAJF2cmCrzTNu8AWzP1qdi2V4vG8, main 52b7d03): Cliente 360 Marcar como vendido / versão nova do W.Vetro / Kanban sem recarregar ao filtrar (PR #1273). Rollback: dpl_DsrbJFN77DTC6Kj3ydjJyMpZ3uWB.
- 17/12/2026: PUBLICADO em produção (dpl_DsrbJFN77DTC6Kj3ydjJyMpZ3uWB): regras automáticas do WhatsApp ligadas para a Esquadrifácio (Keila → Daiane em 5 min; fora do horário com o Francis) e Atlas Chat em /atlas-chat/app.
- 17/12/2026: Atlas Chat como aplicativo (/atlas-chat/app) com abas Clientes (WhatsApp) e Equipe (chat interno) separadas, sem o menu do Atlas Sistema. Ver docs/ai-handoff/ATLAS_CHAT_APP_20261217.md.
- 17/12/2026: Regras automáticas do número principal do WhatsApp (repasse sozinho ao reserva após o prazo, fora do horário com mensagem automática e responsável de fora de hora, devolução na abertura), configuráveis por empresa. Regra permanente "pronto para vender" no CLAUDE.md. Ver docs/ai-handoff/WHATSAPP_REGRAS_AUTOMATICAS_20261217.md.
- 16/12/2026: Relatórios do Financeiro em Financeiro › Relatórios (/financeiro/relatorios): contas a pagar/receber, por fornecedor/cliente, fluxo por dia, pagamentos e recebimentos feitos, por categoria, por centro de custo, cheques e boletos; exporta PDF, Excel e impressão. Item Relatórios no menu de Produção, Engenharia, Compras e Assistência. Ver docs/ai-handoff/FINANCEIRO_RELATORIOS_20261216.md.
- 16/12/2026: Cheques e boletos a compensar no recebimento do cliente (igual ao banco): dinheiro/PIX baixam na hora; cheque (dados + fotos frente/verso) e boleto (vencimento + PDF) ficam em aberto e só baixam quando o financeiro confirma "Compensou" em Financeiro › Cheques e boletos. Avisos de depositar/conferir extrato, previstos no Fluxo de Caixa. Ver docs/ai-handoff/FINANCEIRO_CHEQUES_20261216.md (migration 20261216150000, aplicada).
- 30/12/2026 (PR aberto, não publicado, em cima do PR de 29/12): Clone W.Vetro aceita fixação em degraus que fecha em todos os itens mesmo com ganho de 1 item sobre a reta arredondada (ex.: chumbador CHU838 da porta de giro = 2 a cada 500 mm da altura + 2; a reta 5,04 × H + 1,16 errava a porta de 2000 mm). No empate entre degraus fica o de um eixo só, sem folga e sem fixo negativo. Sem migration. Medido fora do ar com 1.553 itens reais (só leitura): 98,05% → 98,14% das peças; itens 100% iguais 1.275 → 1.287; fora do aprendizado 91,44% → 91,76%; 21 tipologias melhoraram e nenhuma perdeu.
- 29/12/2026 (PR aberto, não publicado, em cima do PR de 28/12): Clone W.Vetro aprende fixação em degraus com quantidade fracionada (ex.: fita de ligação da persiana FIT247 = 0,2 m a cada 600 mm de largura). Antes ficava "0,6 fixo" e errava as janelas e portas de 2 e 4 fitas. Medido fora do ar com 1.553 itens reais (só leitura): 98,03% → 98,05% das peças; *SUCB-PC2-08-EF* e *SUCB-JC2-10-EF* com FIT247 100% certo. Sem migration.
- 28/12/2026 (PR aberto, não publicado, em cima do PR de 27/12): Clone W.Vetro reconhece o acréscimo (folga negativa): item em que o W.Vetro cortou a esquadria inteira maior que a medida digitada (ex.: VENKO-PG107, orçamento 323, 900 × 2150 com todos os cortes 24 mm maiores na largura e na altura). A busca da folga do vão agora testa também −5 a −30 mm por lado, em busca separada; viaja como "folga:-24|-24" e os dois eixos têm o mesmo sinal. Em empate o desconto continua tendo preferência. Sem migration, sem mudança de tela. Medido fora do ar em 1.553 itens: peças iguais 97,98% → 98,03%; itens 100% iguais 1.271 → 1.274; fora do aprendizado igual (93,10%); só VENKO-PG107 mudou (90 → 113 de 113).
- 27/12/2026 (PR aberto, não publicado, em cima do #1315): Clone W.Vetro aprende a divisão entre módulos: fixo com 1, 2 ou 4 vidros separados por montante tem baguete e vidro = (L − perda − (módulos − 1) × largura do montante) ÷ módulos (ex.: VENKO-FX-01, (L − 46 − (n − 1) × 30) ÷ n). Antes o clone guardava um desvio solto por nº de módulos já orçado e errava nº de módulos novo; agora calcula de 1 a 12. A divisão que fecha em todos os itens vale com 5 itens; item só de vidro (sem perfil) não conta na presença da peça que revela os módulos. Sem migration. Medido fora do ar em 1.553 itens: peças iguais 97,94% (#1315) → 97,98%; itens 100% iguais 1.270 → 1.271; fora do aprendizado 92,31% → 92,32%; nenhuma tipologia perdeu peças iguais.
- 26/12/2026 (PR aberto, não publicado, em cima do #1307): Clone W.Vetro aprende fixação com peso diferente na altura e na largura (ex.: bucha BUC755 e parafuso PAR1037 = 1 a cada 500 mm da largura + 2 a cada 500 mm da altura, porque as duas laterais têm pontos). Antes a regra de degraus usava o mesmo nº de peças nos dois eixos e criava variante por faixa de largura para compensar. Sem migration. Medido fora do ar em 1.553 itens: peças iguais 97,77% (#1307) → 97,94%; itens 100% iguais 1.250 → 1.270; fora do aprendizado 91,09% → 91,41%; nenhuma tipologia perdeu peças iguais.
- 25/12/2026 (PR aberto, não publicado, em cima do #1298): Clone W.Vetro escolhe o desvio da fórmula pelo que acerta mais peças dentro da tolerância de 1 mm ("desvio denso"), e não pelo valor exato que mais se repete. O W.Vetro arredonda em 0,5 a 1 mm; quando nenhum desvio se repetia, a moda pegava o de 2 itens de outra configuração (DEC-PRASB-JCR200: vidro L/4 + 308 em vez de L/2 − 66). No empate continua a moda de sempre. Sem migration. Medido fora do ar em 1.553 itens: peças iguais 97,52% → 97,77%; itens 100% iguais 1.242 → 1.250; fora do aprendizado 92,23% → 92,60%; nenhuma tipologia perdeu peças iguais (*SUCB-PC3-01EF perde 3 itens perfeitos: travessa mudou de versão entre os orçamentos 448 e 497).
- 24/12/2026 (PR aberto, não publicado, em cima do #1292): Clone W.Vetro aprende o dobro do vão: porta de 1 folha que corre atrás da parede (*SUCB-PC1-01-EF*, *SUCB-PC1-04-EF*, *SUCB-PC1-03-EF) tem tubo superior D 102 = 2 × L + 38 e trilho CX-1226 = 2 × L; antes o clone só conhecia L, L/2 ... L/8 e errava essas peças em todo item de largura diferente. A fórmula 2 × L só entra com pelo menos 3 itens e 2 acertos a mais que as outras. Sem migration. Medido fora do ar em 1.553 itens: peças iguais 97,44% (#1292) → 97,52%; itens 100% iguais 1.228 → 1.242; fora do aprendizado 90,67% → 90,74% (mesma separação); nenhuma tipologia piorou.
- 23/12/2026 (PR aberto, não publicado, em cima do #1289): Clone W.Vetro reconhece a folga do vão: item orçado com a medida do vão, em que o W.Vetro calculou a esquadria com 24 mm a menos na largura e na altura (janela, 4 lados) ou 24 mm na largura e 12 na altura (porta, sem folga embaixo). O clone descobre a folga no próprio item (opção "folga:24|24"), reaprende sem esses itens puxarem as fórmulas e o Simular ganhou os campos "Folga do vão" (vazio = medida da esquadria, cálculo igual ao de antes). Orçamentos 153, 279, 291 e 322. Sem migration. Medido fora do ar em 1.553 itens: peças iguais 96,97% (#1289) → 97,44%; itens 100% iguais 1.217 → 1.228; fora do aprendizado 91,71% → 92,14%; nenhuma tipologia piorou.
- 22/12/2026 (PR aberto, não publicado, em cima do #1282): Clone W.Vetro tira do grupo errado a peça que só acompanhava outra opção por coincidência (ex.: borracha GUA259/GUA171 presa ao arremate MP347 em *SUCB-JC3-03-EF) quando a troca por outra peça (GUA256/GUA157) explica a presença dela com pelo menos 3 itens de erro a menos. Sem migration. Medido fora do ar em 1.553 itens: peças iguais 96,87% (#1282) → 96,97%; itens 100% iguais 1.206 → 1.217; fora do aprendizado 90,12% → 90,27%; nenhuma tipologia piorou.
- 21/12/2026 (PR aberto, não publicado, em cima do #1279): Clone W.Vetro aprende troca de peça por opção (marco comum sai quando entra o marco da grade), medida informada no orçamento (altura da folha do maxim-ar com peitoril fixo: fixo = H − folha − 82; campo no Simular) e folha de 7 e 8 folhas (L/8). Sem migration. Medido fora do ar em 1.553 itens: peças iguais 96,73% (#1279) → 96,87%; itens 100% iguais 1.199 → 1.206; fora do aprendizado 91,45% → 91,61%.
- 20/12/2026 (PR aberto, não publicado, em cima do #1269): Clone W.Vetro aprende medida padrão de fábrica por faixa de altura (box até 1900 mm em múltiplos de 50), réguas de veneziana/lambril a cada 60/100 mm descontado o quadro, medida escolhida no orçamento (altura da ventilação da claraboia, com seletor no Simular) e consumo fino (silicone 0,2 × L + 0,3 × H). Revisão diária busca as amostras uma vez por tipologia. Sem migration. Medido fora do ar em 1.553 itens: peças iguais 94,7% (produção) → 96,5% (#1269) → 96,7%; itens 100% iguais 952 → 1.137 → 1.199.
- 17/12/2026: Clone W.Vetro — quatro regras novas em lib/cloneWvetro.ts (só regra jsonb, sem migration): (1) variantes: fórmula que muda com uma opção (ex.: sem travessa inferior, baguete H − 150 em vez de H − 185), aparece na tela em "Fórmulas"; (2) peça repetida (#2, #3) numerada pela ordem do W.Vetro e não pela medida; (3) grade: fileiras × pontos (ripado: 1 a cada 1000 mm + 1 por tubo); (4) metros: consumo pelos metros de outras peças (silicone do ripado = cantoneira ÷ 12). Medido fora do ar com 1.517 itens reais (só leitura): peças iguais 94,7% → 96,5%; itens 100% iguais 933 → 1.113; em orçamentos que o clone não viu (validação cruzada) 89,5% → 90,6%. As regras gravadas só mudam quando a revisão diária (ou "Revisar agora") rodar com esta versão publicada.
- 16/12/2026: Clone W.Vetro › Simular medida ganhou quantidade de esquadrias, perda por corte, sobra aproveitável e **plano de corte** (barras com os cortes desenhados, aproveitamento %, lista de compra de barras) usando lib/aproveitamentoPerfis (best-fit). Barra pelo cadastro do produto; sem cadastro calcula com 6.000 mm e avisa. lib/cloneWvetroPlano.ts (puro, testado).
- 16/12/2026: Clone W.Vetro — três regras novas em lib/cloneWvetro.ts (só regra jsonb, sem migration): (1) módulos: a mesma tipologia orçada com 1, 2, 3... módulos é reconhecida pela peça reveladora, medidas usam L/módulos e quantidades "por módulo"; viaja nas opções como `modulos:N` e tem seletor no Simular; (2) degraus: fixação (parafuso, bucha, chumbador, botão) a cada X mm com folga de ponta; (3) medida fixa (conexão/cunha 22 mm) e coeficientes redondos. Medido fora do ar com 1.497 itens reais (só leitura): peças iguais 89,9% → 94,7%; itens 100% iguais 520 → 913. As regras gravadas só mudam quando a revisão diária rodar com esta versão publicada.
- 16/12/2026: Clone W.Vetro v1 (/engenharia/clone-wvetro, menu Engenharia, Master e gerente). Aprende fórmulas de corte de perfis, medidas de vidro e quantidades de acessórios a partir dos itens W.Vetro já importados (pacotes_tecnicos.snapshot_itens: largura/altura + wvetro_composicao), agrupa peças condicionais em "opções" (ex.: contramarco, arremate), testa nos próprios orçamentos e compara peça por peça (clone x W.Vetro). Preço sugerido = custo W.Vetro (perfil por metro, vidro por m², acessório por unidade), pendente até o Master validar. Tabelas novas clone_wvetro_tipologias/componentes e RPCs clone_wvetro_amostras/disponiveis (só service_role), migration 20261216010000 aditiva. Nada altera orçamento, produto ou preço em uso. Teste: npm run test:clone-wvetro.
- 15/12/2026: Kanban › Orçamento › Cliente e local da obra: botão "Compartilhar localização" ao lado de "Abrir rota no mapa". Celular: menu de compartilhar do aparelho; computador: copia a mensagem e abre o WhatsApp Web. Mensagem com obra, cliente, endereço e o mesmo link de rota (lib/enderecoObra.ts › mensagemCompartilharLocalizacao). Sem banco. Teste: scripts/test-kanban-compartilhar-localizacao-20261215.cjs.
## Vigia de leis e robô no WhatsApp (29/12/2026, publicado no PR 1348)

Triagem por regras do que pode afetar a empresa, avisos só pelo número particular de envio, notícias do dia em separado e resumo da semana. Mensagem de sistema não recebe resposta automática. Nada testado em aparelho real.

## 2026-12-26 — Iniciar orçamento pelo card do Kanban

- Fim do card do Kanban comercial: "Iniciar orçamento" (ou "Continuar orçamento") abre `/orcamento/[id]/sob-medida`, uma esquadria por vez, e grava a tipologia no próprio item do pedido, sem criar item novo. Não aparece em card do W.Vetro nem em vendido.
- "Sugestões do Atlas": `lib/orcamentoSugestoes.ts` compara descrição, folhas e tamanho com o que a própria empresa já orçou (função `atlas_historico_tipologias`). Não usa IA paga. Cada escolha salva entra no histórico e no aprendizado técnico.
- Não sugere vidro, cor, reforço nem preço. Poucas tipologias têm perguntas cadastradas em `engenharia_tipologia_variaveis`.

## 2026-12-26 — CEP pelo GPS com nome de rua parecido

- Orçamento rápido e prospecção: quando o mapa e os Correios escrevem o nome da rua com poucas letras diferentes, o Atlas mostra a rua dos Correios com CEP e bairro para a pessoa tocar. Nunca preenche sozinho (`ruasParecidas` em `lib/geocodificacaoCep.ts`).
- José Bonifácio/SP tem CEP por rua; o 15200-000 não existe mais na base postal, embora o mapa ainda o informe.

## 2026-12-26 — Voz natural para relatórios (PR 1322) e relatórios em áudio

- Tabela `audios_voz` é a fila e o registro de gasto. Cron `/api/voz/fila` (a cada minuto) gera um áudio por vez pela Vercel AI Gateway, guarda em `whatsapp-midia` e põe em `whatsapp_envios` (que passou a aceitar `audio`) pelo número só de envio.
- Desligado por padrão: só gera se a empresa tiver `configuracoes_gerais` `voz_relatorios:<empresa>` = `{"ativo":true,"limiteUsd":N}`. Teto por mês; modelos permitidos e preços em `lib/voz/base.ts`.
- Falha depois de chamar a voz não repete sozinha, para não cobrar de novo. Sem crédito (402/403/429), tenta de novo a cada 5 minutos por até 3 dias.
- O Master liga em Chat, WhatsApp particular, "Relatórios em áudio": metas (relatório semanal da empresa) e mudanças de lei, com limite por mês. Só ele recebe, e só pelo número particular escolhido para o relatório.
- Roteiros em `lib/voz/roteiros.ts`: sem IA, com números por extenso. O áudio de metas leva só os totais da empresa, sem nome de vendedor ou cliente. Aviso de lei também passa a levar um PDF.
- Áudio e PDF de lei são complemento: a falha deles não segura o aviso escrito nem o PDF de metas.
- Voz padrão: ElevenLabs v4, escolhida pelo Francis. Não há escolha de voz na tela. Quinzenal e fechamento do mês ainda não têm áudio.

## 2026-12-15 — Atlas Academy v1
- 15/12/2026 CampoMoeda (formato="br" emite "1234,56") em CMV da venda (valor conferido/compra/edição), central da obra (descontos e formas de pagamento) e preços do contramarco. Fora de propósito: preço unitário por Kg (precoKg, adicional R$/Kg, preco_unitario do recebimento CMV) por exigir mais de 2 casas decimais; mm e quantidades.
- 15/12/2026 CampoMoeda também em Compras (entrada manual), Tributário (faturamento e salário) e Balcão/Caixa (preço, desconto, pagamento, saldos). Orçamentos não têm campo em reais (só mm e %). RH já tinha máscara BR. Faltam componentes de clientes/medição/previews.
- 15/12/2026 CampoMoeda (R$ ao digitar) agora também no Financeiro (contas bancárias, contas a pagar, lançamento manual, recebimento) e Comissões (faixas). Modo controlado: value/onValue em string decimal com ponto. Faltam Orçamentos e demais telas.
- 15/12/2026 Regra de UI: todo campo de valor em reais usa `components/CampoMoeda.tsx` (mostra R$ ao digitar, envia decimal no `name`). Aplicado em Metas (metas de valor e valor final da validação). Demais telas ainda usam input numérico (~42 arquivos), a migrar em pacote.

- Nova tela /academy (menu › Academy) com trilhas por setor (Comercial, Financeiro, RH, Estoque e Compras, Produção) e processos passo a passo (passos com responsável e decisão Sim/Não), link de vídeo, PDF gerado no navegador (jsPDF) e "Marcar como aprendido".
- Tabelas academy_setores, academy_processos, academy_progresso (migration 20261215110000, aditiva). RLS: master/acesso_total veem tudo e editam (só master exclui); funcionário vê publicados; "Restrito ao setor" só para quem é do setor (setor principal ou permissão nos setores do Atlas ligados à trilha, função private.academy_usuario_no_setor). Auditoria em atlas_auditoria.
- Seeds: 5 trilhas e 2 processos de exemplo no Comercial (pedido de orçamento, processo de venda) como rascunho, para o Master revisar e publicar.
- A tela /processos (editor de fluxograma em localStorage) continua igual.

## 2026-12-12 — Metas no menu e acesso gerencial
- 15/12/2026 Metas: envio de PDF por WhatsApp não exige mais assumir a conversa; usa a conversa existente do número (ex.: a da Daiane) sem alterar responsável, status ou não lidas (`enviarRelatorioWhatsApp`). Rollback: reverter o PR; deploy anterior 4e9636d (dpl_BrpDwgDjHut2fWpsuJCU7GSyr1vz).

- 13/12: Metas: diagnóstico comercial e técnico diário por regras sobre dados reais (cron 07h SP em /api/comercial/metas/diagnostico; tabela metas_diagnosticos; painel em Metas › Meta geral › Diagnóstico diário, com "Gerar agora"). Achado: tabela backups sem registro desde 16/10.
- 13/12: Backup automático diário corrigido (parou em 05/09: leitura de orcamentos estourava statement_timeout de 8s do Supabase). Leitura paginada em páginas pequenas e maxDuration=300 em /api/backup. Confirmar novo registro tipo=automatico após o cron das 06:00 UTC.
- 14/12: Backup diário: INSERT do snapshot (~45MB jsonb) estourava statement_timeout de 8s (POST 520). Agora grava gzip+base64 em backups.tabelas_gz (migration 20261214063254, aditiva); restauração lê os dois formatos. Confirmar registro automatico após cron 06:00 UTC de 15/12.

- 13/12: Metas: controle de visitas — contam automaticamente (foto + localização/endereço), duplicadas (mesmo vendedor/dia, <30 m ou mesmo endereço) são ignoradas, e o Master pode rejeitar/restaurar com motivo (metas_visitas_validacao + hist). Lista em Metas › Meta individual › Visitas do período.

- 13/12: Metas: relatórios quinzenal (dia 15) e fechamento do mês anterior (dia 1º), com dia/hora editáveis e liga/desliga próprios (colunas em metas_relatorios_config; modo em metas_relatorios_envios), PDFs por período (pdfPeriodo) para destinatários e vendedores, prévia no painel. Só rodam com a "Programação ativa" ligada.

- 13/12: Metas: vendedor do orçamento (orcamentos.vendedor_id + histórico; precedência: escolhido pelo Master > vínculo da obra > quem abriu, se for vendedor com meta; transferir move a meta) e nova tela /crm/relatorios (Comercial › Relatórios) com período livre, visitas/orçamentos/vendas/conversão/meta do mês por vendedor, CSV e impressão.

- 13/12: Metas: validação de vendas pelo Master (tabelas metas_vendas_validacao e _hist, RPC metas_vendas_validar com histórico). Venda validada passa a contar com o vendedor e o valor final informados; sem validação, vale o vínculo da obra como antes.
- 13/12: Metas: horário do envio editável (config.hora, padrão 08h; cron roda de hora em hora e só envia na hora configurada), taxa de conversão financeira na tela e no PDF gerencial, reenvio de falhas do dia.

- 13/12: Metas: destinatários avulsos do relatório geral (nome + WhatsApp, tabela metas_relatorios_contatos, sem precisar ser usuário) com botão "Enviar teste" pelo canal principal conectado.

- 13/12: Metas dividido em abas "Meta geral" (meta geral, destinatários/dias do relatório, acesso gerencial) e "Meta individual" (só vendedores adicionados pelo Master na tabela metas_comerciais_vendedores; inativar não exclui usuário).

"Metas" na seção Comercial do menu (lib/guias.ts), para todos; a API decide o escopo: Master e usuários marcados em metas_comerciais_gerentes (configurado na tela) veem/editam tudo; os demais veem só as próprias metas. Config de relatórios/WhatsApp segue só Master.

## 2026-12-12 — Envio automático de metas (seg/qua/sex)

Com a programação ATIVA (Master), o cron 17:35 SP gera a fila do dia e envia os PDFs por WhatsApp: individual a cada vendedor com meta e WhatsApp cadastrado, gerencial aos destinatários escolhidos. Envio em nome do Master que salvou a programação (conversas ficam com ele). Sem WhatsApp cadastrado, canal indisponível ou conversa de outro atendente = estado falha na fila. Sem retentativa no mesmo dia. NÃO testado em produção.

## 2026-12-12 — Meta geral da empresa

Meta geral cadastrável em /crm/metas (mesma tabela metas_comerciais_config com vendedor_id = uuid zero, independente das individuais; rota /api/comercial/metas/geral, só Master, com auditoria). O PDF gerencial usa a meta geral cadastrada e cai na soma das individuais só onde faltar.

## 2026-12-12 — PDFs de metas e envio ao Master

lib/metasPdf.ts reproduz os PDFs aprovados (individual e gerencial) com dados reais; lib/metasPdfEnvio.ts gera e, só por ação do Master com confirmação, envia os PDFs ao WhatsApp do PRÓPRIO Master pelo canal conectado (fluxo de atendimento existente). Envio automático aos vendedores NÃO implementado. Meta geral da empresa ainda não cadastrada (usa soma das individuais).

## 2026-12-12 — Relatórios automáticos de metas (seg/qua/sex)

Em código: aba Metas no Comercial (só Master), programação de dias/destinatários, geração das mensagens por vendedor e gerencial num outbox (metas_relatorios_envios, estado pendente_canal), cron Vercel seg/qua/sex 20:35 UTC (17:35 SP, exige CRON_SECRET). NÃO envia WhatsApp: falta definir canal/número remetente e homologar. Migration 20261212224310 já aplicada.

## 2026-12-12 — Metas comerciais reais (sobre #1178)

Funcionando em código (branch, NÃO publicado): tabelas metas_comerciais_config/auditoria + função de gravação atômica (migration 20261212221100, já aplicada no Supabase; rollback no cabeçalho do arquivo), adaptador lib/metasSupabase.ts com dados reais (prospecções com foto, orçamentos enviado/vendido com valor_estimado, vendas confirmadas), rota /api/comercial/metas e tela /crm/metas. Atribuição de orçamento/venda depende de obra_responsavel_comercial (hoje vazia: aparece sem vendedor). Não implementado: WhatsApp, PDF, agenda real, destinatários, metas gerais da empresa/equipe.

## 2026-12-11 — Metas comerciais #1177

Motor puro inicial em lib/metasComerciais.ts; testes Node 24 aprovados. Sem tela, banco, integração ou envio; não publicado.

## 2026-11-25 — Contramarcos: comercial independente e identificação da obra (LOCAL, NÃO PUBLICADO)

- Branch isolada feat/contramarco-comercial-20261125 baseada em a4f0e96f (preserva prospecção, Kanban e alertas recentes). Reaproveita os ajustes de identificação da obra, GPS sob ação do usuário, fotos privadas, relatório e múltiplas medições.
- Novo acesso Cliente 360 (visão, orçamentos e vendas), composição do orçamento de esquadrias e resumo de Medida Final. Criar posições manuais, importar orçamento ou medição real; retirar posições, informar folgas e preço de venda unitário, calcular consumo líquido usando receita original. Perfil e dois acessórios são selecionados do cadastro ativo com foto obrigatória. Não estima custos de barras, perdas, margem ou mão de obra automaticamente.
- Rascunho, emissão, PDF comercial, aceite explícito, venda exclusiva registrada e cancelamento motivado; snapshots protegidos por versão e transições no banco. Reaproveita o rascunho da proposta original quando a medição real fica disponível; ao substituir posições, preços precisam ser revistos. Não converte a venda de esquadrias. **Ainda não cria venda nativa em vendas_obras, contas a receber, ordem de produção ou sincronização comercial/financeira.** Não confundir registro exclusivo com integração operacional completa.
- Migrations candidatas aditivas 20261124235000_medicao_contramarco_local_v1.sql e 20261125090000_contramarco_comercial_v1.sql; RLS, acesso servidor, checagem de empresa/cliente, bloqueio de exclusão de medições com novos registros, storage restrito. Não aplicadas ao Supabase. Branch remota antiga de homologação incompleta; testes locais PostgreSQL PGlite (schema mínimo representativo) passaram. Testes TypeScript, regras originais, fluxo e navegador Chromium com APIs e dados fictícios passaram (320/360/390/768/1024/1440 e paisagem 844x390; GPS e foto simulados; PDF efetivo). Não equivale a homologação real de Supabase Storage, Safari, aparelhos físicos ou integração contábil.
- Antes de produção: validar com ambiente Supabase isolado completo e dados fictícios, catálogo real somente leitura (códigos, fotos, acessórios, unidades), papéis reais, alterações concorrentes, PDFs e aparelhos. Implementar vínculo comercial/financeiro/OP exclusivo sem vender o orçamento de esquadrias. Publicação requer aprovação e revisão de migração; não alterar dados reais no teste.

## 2026-11-24 — Identificação independente de obra de contramarcos (LOCAL, NÃO PUBLICADA)

- A mesma branch de conferência recebeu cadastro de nome/número, endereço e cidade independentes, GPS sob solicitação do usuário, observações e fotos privadas. Vínculo original de cliente/obra/orçamento não é alterado. Nova medição avulsa explícita preserva as anteriores; histórico mostra o nome salvo da obra.
- API autenticada por empresa e permissão de Medida Final; gravação com controle de versão; fotos privadas com links temporários, envio de até 3 MB por foto (compactação no navegador quando suportada), formatos JPG/PNG/WebP/HEIC/HEIF. PDF existente usa identificação salva; relatório de conferência inclui endereço, GPS e observações. Sem publicação ou migração aplicada.
- Migration candidata 20261124235000_medicao_contramarco_local_v1.sql é aditiva. Deve ser testada em banco de homologação, com permissões de leitura/edição e isolamento entre empresas, upload e GPS em aparelhos reais, antes de release.
- Conversão comercial independente ainda não implementada: não reaproveitar confirmação de venda de esquadrias para vender apenas contramarcos. Definir precificação, vínculo explícito da venda exclusiva e segurança da exclusão de medições ligadas a orçamento antes de publicar.

## 2026-11-24 — Candidato de release parcial, sem migração

- Conferência vinculada a proposta ativa, relatório de campo e ajustes responsivos. Exclusão de contramarco ligado a proposta sem venda ativa bloqueada antes de tocar cartões; conferência vinculada requer venda ativa. GPS/fotos e nova estrutura ficaram em branch separada: homologação de banco indisponível. Conversão comercial permanece pendente.

## 2026-11-24 — Conferência de contramarcos vinculada ao orçamento (LOCAL, NÃO PUBLICADA)

- Branch isolada `feat/contramarco-conferencia-responsiva-20261124` a partir de 1d3a436f. Cliente 360 permite selecionar propostas atuais de contramarco mesmo sem venda, sem mudar o filtro de vendas para medição final de esquadrias. Medições vinculadas de contramarco podem ser retomadas.
- A abertura da posição usa a medida já salva ou, quando ausente, a referência do orçamento. A confirmação continua exigindo as folgas e salvamento explícito; a origem não é reescrita. Relatório A4 de conferência inclui posições pendentes, medidas do orçamento, vão real, folgas, fabricação e observações; não substitui plano de corte.
- Layout responsivo dos controles de conferência; regra geral de responsividade registrada em CLAUDE.md. Fluxo de produção e receitas de corte preservados; proposta não é convertida automaticamente em venda.
- PENDENTE: validação de navegador/aparelhos e release completo, homologação de integração com base de teste, identificação independente da obra (nome, GPS, fotos), orçamento/venda exclusiva de contramarcos e vínculo comercial seguro. Não publicado, nenhuma alteração de dados reais.

## 2026-11-18 — Processos da Empresa (BRANCH ISOLADA, NÃO PUBLICADA)

- Nova rota documental `/processos` disponível somente na branch `feat/processos-editor-20261118`; bloqueio inicial Master, sem API, migração, leitura ou escrita do banco.
- Editor de organogramas e fluxogramas por setor e processo: criar e arrastar caixas, ligar setas, decisões Sim/Não, editar responsáveis, passo a passo e imagens, salvar rascunho local, exportar/importar JSON.
- Exemplo Compras/Recebimento apenas ilustrativo; **não** altera condições oficiais de liberação da produção e instalação. Sem alteração de módulo operacional; link aditivo Master no menu da branch, não publicado.
- Documentação e escopo em `docs/processos-empresa-editor-v1.md`. Pendente teste CI, revisão visual/mobile, revisão de permissões e aprovação para preview; nenhum deploy realizado.

## 2026-11-03 — Cadastros de clientes: busca contextual, inativacao e unificacao segura (BRANCH ISOLADA, NAO PUBLICADA)

- Branch `feat/clientes-deduplicacao-20261103`, baseada em `origin/main` 9b0e8709. Nada implantado no dominio ou banco real.
- Busca de clientes por texto do servidor em Novo Orcamento Balcao e Pedido de Orcamento Obra, sem carregar lista de 1000 clientes no navegador. Mostra apelido, CPF/CNPJ, contato, cidade, cadastro e contagens exatas de orcamentos, orcamentos de balcao, obras, vendas e assistencias (contagem indisponivel nao vira zero).
- Cada resultado permite selecionar, abrir Cliente 360, inativar (permissao especifica preexistente) ou unificar (nova permissao `mesclar`, opt-in a usuarios nao Master). Justificativa de 8 a 500 caracteres, comparacao lado a lado e confirmacao explicita.
- Migration ADITIVA `20261103233500_clientes_unificacao_segura.sql` candidata em homologacao. RPC transacional usa empresa/autenticacao/permissao, lock, versao dos dois registros, compara CPF/CNPJ e transfere vinculos de tabelas operacionais por empresa; qualquer conflito invalida toda a transacao. Origem fica inativa e apontada ao destino, nunca e excluida. Dados e auditorias preservados.
- A guia Cadastro no Cliente 360 exibe os registros anteriores unidos, com os contatos, enderecos e observacoes legados, como consulta RLS sem sobrescrever campos do principal. Trigger candidato impede reativar a origem ja mesclada.
- Relatorio de unificacoes em `/relatorios/clientes-unificacoes` com paginacao, filtro, CSV e PDF/impressao, a partir da trilha existente `cliente_mesclagens` e `cadastros_status_auditoria`, com acesso protegido. Vinculado a Cadastros e Central de Relatorios.
- A mesclagem de Cadastros/Pendencias usa agora a mesma RPC segura com JWT do usuario, justificativa, confirmacao e controle de atualizacao dos dois clientes; o motor legado destrutivo nao e mais chamado no fluxo.
- Verificacoes locais: `npm run typecheck`, `node scripts/test-clientes-unificacao-segura.cjs`, `node scripts/test-cadastros-rbac-20261015.cjs` e `node scripts/test-cliente360-cadastro.cjs` aprovados. Build Next.js completo aprovado com variaveis ficticias de compilacao; sem acesso ao banco de producao.
- Ainda PENDENTES: migracao e testes de conflito/rollback em banco de homologacao, teste visual mobile e desktop, regressao operacional de documentos, W.Vetro e financeiro, e autorizacao expressa para publicar. NENHUMA unificacao real foi executada.

## 2026-11-03 — Kanban Comercial: corrigir cliente vinculado ao orçamento

- Adicionada ao modal do card a ação **Trocar cliente vinculado** (somente Master), com busca de Cliente 360 ativo, prévia do ID/nome realmente associado e seleção explícita da obra no cadastro de destino.
- Rota autenticada `GET/POST /api/kanban/comercial/trocar-cliente`: escopo de empresa, origem/destino validados, atualização concorrente controlada por `updated_at`, justificativa e confirmação, registro em histórico. Não move nem inativa clientes ou obras antigos automaticamente.
- Bloqueia orçamento finalizado, convertido/aprovado, W.Vetro já vinculado, assistência, dependências financeiras/produção/CRM e obra de outro titular. Atualiza somente `cliente_id`, `cliente_nome`, `cliente_whatsapp`, `obra_id`, `updated_at`. Itens, medidas, valores, fotos, anexos e estágios ficam intocados.
- Caso Valdinei Noel: cadastro anterior "VALDINEI NOEL (BRANCO)" e correto "VALDINEI NOEL DA COSTA" confirmados em leitura; o card #361 e a obra antiga não foram migrados automaticamente. O correto tem as obras CASA e LOJA. Teste simulado e TypeScript aprovados.

## 2026-11-03 — W.Vetro: sincronização por número (IMPLEMENTADA, A PUBLICAR)

- Rota `/api/integracoes/wvetro/orcamentos/sincronizar-numero` e tela `/integracoes/wvetro/sincronizar-numero`, atalho aditivo no Cliente 360. Consulta exata primeiro histórico e, se ausente, `pedidoByKey`; prévia sem gravação.
- Token HMAC por usuário/empresa/número/nome/cliente; confirmação explícita, confirmação extra de divergência e bloqueio de vínculo com outro cliente. Master pode criar cadastro novo somente com aprovação; reutiliza o fluxo histórico já existente.
- #588 Ronaldo Seron: histórico com 12 itens, Cliente 360 "RONALDO S"; #714 Roberto Marcio Barreto Santos: histórico com 7 itens, cliente ainda inexistente. Ambos aguardam conferência, sem importação automática.
- Sem alteração de cálculos, precificação, integração por datas, banco, anexos ou Kanban. Testes de TypeScript, W.Vetro existentes e novo teste de prévia/segurança aprovados.

## 2026-10-24/25 — Kanban Geral e Capacidade de Instalação (NOVO PREVIEW, NÃO PUBLICADO)

- Branch isolada feat/visao-geral-etapas-20261024, com páginas /visao-geral-projetos e /relatorios/instalacoes, APIs exclusivas de consulta e configuração Master e prévia HTML interativa sem banco em public/atlas-visao-geral-preview.html.
- Oito colunas aprovadas; card por venda/obra e mini-card por pedido de compra/obra, sem alterar os Kanbans de cada setor. Nome do cliente e número do orçamento em destaque, valor oculto na TV, painel lateral com perfis/vidros/acessórios, fornecedor e fotos reais do catálogo quando disponíveis.
- Meta de valor mensal, calendário, gráfico, alerta ao ultrapassar limite e SQL/RPC candidatos para persistir com segurança e auditoria. Integração de valores e agenda fica aguardando aplicação e testes das migrações em homologação, jamais aplicadas diretamente em produção.
- Executados com sucesso: testes de classificação de etapas, testes de capacidade financeira, TypeScript e análise sintática JS da prévia; build e release check serão relatados separadamente após execução.
- **Limites conhecidos:** Cliente 360 e estoque não foram homologados contra uma base real; medições com cabeçalho não são consideradas integralmente aprovadas; percentuais não confiáveis aparecem como Não apurado; meta em R$ não comprova capacidade física. Nenhum deploy.
- Ver docs/visao-geral-projetos-v1.md para o escopo, arquivos, riscos e testes pendentes.

## 2026-10-24 — Visão Geral de Projetos, modelagem de etapas (LOCAL, não publicado)

- Branch isolada feat/visao-geral-etapas-20261024 com regras puras de projeção por venda/obra em lib/visaoGeralProjetos.ts.
- Seis colunas visuais padrão, eventos reais separados do layout, operações seguras de criar/renomear/reordenar/excluir com transferência obrigatória de critérios e alertas de prazo.
- Documento docs/visao-geral-projetos-v1.md; testes scripts/test-visao-geral-etapas.cjs. Nenhuma rota, tabela, gatilho, permissão, compra, ordem, medição, instalação ou produção alterada. Nenhum deploy.
- Testes do classificador passaram, TypeScript passou e npm run release:check terminou em PREFLIGHT_OK usando somente URL/chaves fictícias de build isolado. Não houve conexão ao Supabase real.
- **Ainda não há UI ou integração de dados reais**: modelagem da primeira etapa apenas. Próximo incremento exige adaptador autenticado de leitura, persistência por empresa e tela TV.

## 2026-10-22 — Complemento: fornecedor no cadastro CORRETO do CMV (prévia local, NÃO publicado)

- Print do usuário confirmou que a tela operacional é `Custos / CMV da obra` → `Adicionar compra` ou `Corrigir lançamento existente` (e não a prévia do quadro de recebimentos).
- Agora ambos usam `FornecedorCmvCampo`: busca fornecedores ativos por nome, cidade, CPF/CNPJ e contato, seleção explícita, novo cadastro oficial completo. Correção mantém fornecedor original, inclusive nomes antigos sem correspondência atual, até o usuário escolher outro.
- O modal de cadastro não dispara o envio do formulário pai (parada de propagação do submit); vários formulários simultâneos usam identificadores acessíveis únicos. Não alterou as regras do Custo/CMV, nem o controle de Recebimentos, nem dados de produção.
- Validado com `npm run typecheck`, testes CMV de regras/pesos e `node scripts/test-cmv-fornecedor-cadastro.cjs` (checagens estruturais). Necessita homologação visual/funcional antes de publicar.

## 2026-10-22 — CMV: busca e cadastro completo de fornecedor (ISOLADO; NÃO publicado)

- Branch local `feat/cmv-fornecedor-busca-20261022`, baseada em `origin/main` c30da1d. Somente o campo Fornecedor em Recebimento de material passou a buscar fornecedores ativos por nome, CPF/CNPJ, telefone, cidade e contato, com seleção explícita; novo registro usa a mesma tabela e campos do cadastro oficial de Fornecedores.
- Cadastro novo exige nome, CPF/CNPJ e telefone com DDD; mantém demais campos cadastrais e comerciais opcionais, respeita permissão de criação e evita duplicar CPF/CNPJ. Recebimentos antigos com texto livre permanecem preservados ao editar.
- O backend do recebimento segue recebendo o nome do fornecedor para compatibilidade; NÃO foi criada chave estrangeira de fornecedor. Nenhum registro de fornecedor foi criado em teste; sem migração ou escrita em produção.
- A proteção existente do Recebimento de material continua bloqueando salvar/conferir enquanto a estrutura separada não for homologada. Sem publicação no atlasonesystem.com.
- `npm run typecheck` passou; testes de regra e peso CMV passaram. `next build` compilou, mas a etapa de geração das páginas não completou por ausência de SUPABASE_URL neste worktree isolado.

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

## 2026-10-17 — Localização de obras no Pedido de Orçamento (candidata LOCAL, NÃO publicada)

Branch isolada `feat/localizacao-obras-pedido-orcamento-20261017`, base `ac64684` da `main` de 16/10/2026. Nenhuma alteração enviada a produção, migrations ou dados.

- `app/orcamento-rapido`: exige nome de obra e rua+número (S/N aceito) OU coordenadas GPS confirmadas; exige cidade como antes. Pode usar GPS no local, colar coordenadas enviadas remotamente ou digitar endereço. Confirmação Sim/Não impede usar GPS rejeitado como navegação.
- Seleção de obra previamente cadastrada do mesmo cliente, com preenchimento de endereço e localização. Rascunho/offline guarda o ID da obra e a confirmação, evitando perda e obras duplicadas quando escolhida a existente.
- `lib/orcamentos`: servidor e fila offline obedecem validação; vinculação a obra preexistente exige `cliente_id` correto. Endereço e feedback são preservados em `obras`; apenas os campos da obra vinculada são atualizados, conservando outras observações.
- `app/obras/[id]`: ação para abrir rota no Google Maps pelo GPS válido existente, senão pelo endereço registrado. Compatível com localizações legadas em `obras.observacoes`.
- Feedback de confirmação/rejeição fica registrado como texto auditável nas observações da obra, SEM afirmar que uma IA já foi treinada. Migrar futuramente para eventos estruturados multiempresa e avaliação da IA.
- Escopo futuro separado: confirmar GPS na Prospecção, transferir localização existente da Prospecção ao converter para Obra, apresentar navegação em Assistências, Cliente 360, Instalação e Medição Final; exigir endereço ou localização na Assistência, sem alterar seus fluxos existentes.

## 2026-10-15 — Compras: conferência de NF + estoque visível — em branch, NÃO publicada

Branch: `feature/compras-recebimento-estoque-20261015` criada a partir de `main` (#842). Desenvolvimento local **sem deploy nem migração no banco real**. Pedidos com destino cliente/obra ou estoque, importação XML/PDF e entrada manual existentes foram preservados. A entrada da NF passou a consultar saldos do produto vinculado (físico, reservado, disponível), mostrar imagens cadastradas e filtrar produtos/fornecedores pelo `empresa_id` do usuário. A conferência de recebimento apresenta saldo, entrada projetada, saldo após a entrada e pendências; reforçado isolamento da empresa e preenchimento de `empresa_id` nas gravações. A movimentação física continua exclusivamente pela RPC existente `aplicar_estoque_recebimento`, depois da confirmação; avarias não entram no estoque.

Nova conciliação **pedido de compra ↔ item da nota** na tela de detalhe da NF: vínculo manual a necessidade/pedido aprovado, destino estoque ou cliente/obra, quantidades e saldos pendentes, múltiplas NFs para um mesmo pedido e múltiplos pedidos por NF. Nova migração ADITIVA `20261015173000_compras_nf_vinculo_pedidos_v1.sql` cria tabela e gatilhos de validação por empresa, fornecedor/cotação selecionada, produto e unidade compatíveis, além de limites quantitativos e impedimento de exclusão após recebimento. A migração ainda **NÃO foi aplicada**; função de vínculo precisa da migração no ambiente de teste e teste autenticado. Associar pedido à NF não reserva, movimenta ou consome o estoque; esses eventos seguem independentes. Faltam teste funcional com notas/estoque de homologação e aprovação de release.

## 2026-10-12 — Separação de Materiais por peça aprovada — em desenvolvimento (não publicada)

Branch: `feat/producao-separacao-parcial-20261012`.

- Menu Produção ganha `Kanban Geral` (rota antiga preservada) e `Separação de Materiais` em `/producao/separacao`.
- Painel de separação lista somente unidades `medicao_itens` com `medido=true`, `status_medicao='aprovada'` e quantidade 1, inclusive em medição parcial; as demais não aparecem.
- Card do Kanban abre resumo dessas peças aprovadas e link para separação; o sincronizador passa a reconhecer medições parciais com ao menos uma posição aprovada, sem duplicar os cards existentes.
- Separação registra aguardando, pendente com motivo ou materiais conferidos, histórico imutável e responsável.
- Para marcar materiais conferidos, exige pacote técnico `medicao_final`, vínculo explícito da unidade `medicao_item_id` quando houver `item_ref` comercial compartilhado e todos os materiais conferidos. Fórmulas pendentes, perfil sem produto e material manual sem unidade bloqueiam conclusão. Alteração posterior do pacote/quantidade invalida a conclusão anterior na leitura.
- Novo botão **Gerar pacote técnico das peças aprovadas** em Produção → Separação: endpoint autenticado com permissão de edição, vínculo tenant/obra e sessão Supabase do próprio usuário (RLS). Usa Medição Final individual aprovada, gera lista/cálculo de pacote sem liberar ordem, reservar estoque ou substituir pacotes antigos; mantém o caminho legado de aprovação total inalterado.
- Testes de pacote parcial cobrem tipologias repetidas, medições incompletas, quantidade agrupada, medidas inválidas e item não identificado. Migration de vínculo individual segue pendente de implantação.
- Primeiro incremento NÃO reserva nem baixa estoque, NÃO altera status de ordens ou gates, NÃO libera Instalação. O estado de materiais é um checklist físico independente.
- Migration `20261012151500_producao_separacao_por_peca_v1.sql` ainda NÃO aplicada. Inclui vínculo `pacote_tecnico_materiais.medicao_item_id`, que preserva o `item_ref` comercial, bloqueia materiais manuais sem unidade associada e valida tenant/orçamento no banco. Antes de usar o fluxo: aplicar migration de forma controlada, validar usuário Master/produção, medição parcial e lote duplicado, depois PR e release manual.
- Validações: TypeScript, build Next.js e testes de regressão locais aprovados (não são teste funcional autenticado).

## 2026-10-04 — WhatsApp IA supervisionada — candidata a teste

Branch: `feat/whatsapp-ia-aprendizado-v1`

### Implementado

- Controle Master do Assistente IA do WhatsApp em três estágios: **Observando**, **Sugerindo** e **Atendendo**.
- Estado inicial seguro em **Observando**; nenhuma resposta automática é liberada por padrão.
- Reaproveitado o multicanal existente do WhatsApp: Empresa, Francis particular e futuros números continuam separados na tela, enquanto o aprendizado empresarial pode ser compartilhado.
- Cada canal pode ser habilitado/desabilitado como fonte de aprendizado, ter classificação automática/forçada e setor padrão.
- Em canal pessoal, a IA classifica contexto como **empresa**, **pessoal** ou **dúvida**. Conteúdo classificado como pessoal não vira conhecimento, sugestão nem memória empresarial.
- Conteúdo empresarial reutilizável entra primeiro como **candidato** na Central de Aprendizado; só vira memória oficial após validação.
- Em modo Sugerindo, o WhatsApp mostra **Sugestão da IA**, confiança e setor, com ações **Usar e editar** ou **Descartar**. O feedback fica auditável.
- Em modo Automático, a resposta só pode sair quando: o Master liberou aquele canal, a confiança atingiu o mínimo, a IA marcou o caso como seguro e o assunto não envolve preço/desconto, reclamação, cobrança sensível, promessa de prazo ou decisão técnica de risco.
- O atendente continua podendo assumir a conversa.
- Nova tela Master: `/administracao/ia/whatsapp`.
- Nova API autenticada: `/api/integracoes/whatsapp/ia`.

### Banco e runtime

- Migration `20261004224708_whatsapp_ia_aprendizado_v1.sql` aplicada no Supabase.
- Tabelas novas são backend-only, com RLS habilitado e acesso direto de `anon`/`authenticated` revogado.
- `whatsapp-gateway` publicado no Supabase Edge Functions como versão **18**, status **ACTIVE**.
- Configuração inicial confirmada: **1 canal aprendendo**, **0 canais automáticos**, modo **Observando**.

### Validação técnica

- `npm run typecheck`: aprovado.
- `npm run validate`: aprovado; Next.js compilou e gerou **131 rotas/páginas**.
- Bundle do Edge Function aceito pelo Supabase.
- Próximo passo é validação funcional controlada com Francis antes de qualquer liberação automática.

[Reading 585 lines from start (total: 585 lines, 0 remaining)]

## 2026-09-30 — INFRA LOCAL-FIRST / BAIXO CONSUMO VERCEL

- Workspace persistente criado no Mac: `~/Atlas-One-Dev`.
- Desenvolvimento pode ser testado em `http://localhost:3000` e, na mesma rede, pelo IP do Mac na porta 3000.
- `npm run typecheck`, `npm run validate` e `npm run release:check` configurados.
- Gates de release impedem producao fora da `main`, com working tree suja ou diferente de `origin/main`.
- Integracao GitHub -> Vercel desconectada deliberadamente: commits, branches e PRs nao devem gerar deployments.
- `vercel.json` tambem mantem `git.deploymentEnabled=false` como defesa adicional.
- Preview e producao agora sao manuais: `npm run vercel:preview` / `npm run vercel:prod`.
- Producao existente permaneceu ativa e respondeu HTTP 200 depois da desconexao do Git.
- Variaveis Production/Preview permaneceram cadastradas na Vercel.
- Preflight de producao da `main` validado com TypeScript + build completo e 111 paginas geradas.
- Objetivo operacional: acumular mudancas, testar localmente e gastar Vercel apenas em candidatos reais de release.

## 2026-09-30 — Maiúsculas globais sem perder o onChange (PR #490)

- `components/system/UppercaseInputProvider.tsx` passou a gravar o texto em maiúsculas pelo setter nativo do protótipo (`HTMLInputElement.prototype` / `HTMLTextAreaElement.prototype`), em vez de `alvo.value = ...`.
- Causa: a atribuição direta atualizava o `_valueTracker` do React; o React concluía que o campo não mudou e não disparava o `onChange`. O campo mostrava o texto, mas o estado da tela ficava vazio sempre que a última tecla era uma letra minúscula.
- Sintomas corrigidos: busca em `/clientes/identificar` sem resultado até dar espaço ou apagar; campos de cadastro (ex.: nome em `/clientes/novo`) com estado vazio apesar do texto visível.
- Validado com teste isolado (React 18.3 + jsdom + user-event), preview Vercel aprovado pelo usuário e merge em `main` (`3ccf6ec`).
- Dados conferidos: nenhum cliente salvo sem nome. Os 26 clientes criados desde 12/08 sem cidade também não têm bairro, WhatsApp nem telefone, padrão de cadastro rápido só com nome, e não de perda por este defeito.

## 2026-09-28 — Medição Final: descrição e acesso ao checklist

- Cartões do controle mostram a descrição completa e abrem o checklist da peça pelo ID, com rolagem e foco; numeração e quantidade são secundárias.
- Descrição do PDF preservada. Orçamentos estruturados sem descrição usam nome, folhas e ambiente, sem o fallback Item N.
- Linhas legadas genéricas recuperam a identificação na leitura apenas quando ordem, tipo, quantidade e total de linhas conferem com o orçamento. Nenhuma medida, foto, resposta ou status é regravado.
- Checklist existente mantido: larguras/alturas, fotos, padrões fixos e campos configurados por tipologia. Não foi criado um checklist técnico novo.
- Regressão: node scripts/test-medicao-descricao.cjs. Validação de interface autenticada e publicação em produção ainda pendentes.
# CURRENT_STATE.md — Atlas One

> Checkpoints anteriores permanecem no histórico Git e em `docs/ai-handoff/archive/`.

## EM VALIDAÇÃO — PROSPECÇÃO EM CAMPO V1 — 2026-09-16

Branch: `feat/prospeccao-campo-v1`

### Implementado

- pré-cadastro rápido pelo celular com nome/identificação obrigatória e demais dados opcionais;
- captura da localização atual com latitude, longitude, precisão e link para mapa;
- cadastro de pessoas da obra: cliente, pedreiro, mestre de obras, arquiteto, engenheiro, construtora e outros;
- fase da obra, interesses, temperatura, observações e próxima ação;
- Kanban próprio com nove etapas e movimentação por arrastar;
- filtros por vendedor (Master), cidade, bairro e busca textual;
- agenda de retornos com identificação de atrasados;
- integração da próxima ação com a agenda pessoal do vendedor;
- ficha da prospecção com edição posterior, contatos e diário cronológico;
- conversão segura para Cliente 360, com busca de possíveis duplicidades e criação opcional da obra;
- Master vê o geral; funcionário acessa somente as prospecções sob sua responsabilidade;
- tabelas protegidas por empresa, RLS e grants explícitos somente para usuários autenticados.

### Banco aplicado

- migration `20260916151751_prospeccao_campo_v1.sql` aplicada no projeto Supabase de produção;
- tabelas `prospeccoes`, `prospeccao_contatos` e `prospeccao_interacoes`;
- RPC transacional `fn_converter_prospeccao_v1`.

### Validação pendente

- build e Preview da Vercel;
- teste com Francis/Master e um vendedor;
- captura real do GPS no iPhone;
- criação de prospecção, retorno na agenda, movimentação no Kanban e conversão controlada.

## EM VALIDAÇÃO — CONFERÊNCIA DO ORÇAMENTO NO CELULAR — 2026-09-16

Branch: `fix/orcamento-rapido-modal-mobile`

- o modal final de `/orcamento-rapido` respeita a altura visível do celular;
- cabeçalho e ações permanecem fixos, enquanto somente a lista de itens rola;
- `Voltar e corrigir` e `Confirmar e enviar` ficam acima da navegação mobile;
- a área segura inferior do iPhone é respeitada;
- nenhuma regra de orçamento, envio ou persistência foi alterada.

## EM VALIDAÇÃO — CADASTROS 360 POR USUÁRIO — 2026-08-28

Branch: `feat/cadastros-360-permissoes`

### Implementado no código

- a antiga Central de Cadastros passou a se apresentar como **Cadastros 360**;
- Clientes foi incluído na mesma central, reutilizando o cadastro único existente em `/clientes`;
- a lista de cards visíveis pode ser configurada individualmente em `Usuários e Acesso`;
- usuário Master continua com acesso completo e não pode ter os cadastros ocultados;
- funcionário vê apenas os cards marcados pelo Master;
- usuários antigos preservam a visibilidade atual até receberem uma configuração explícita;
- a configuração usa `configuracoes_gerais` por usuário, sem migration e sem duplicar clientes, produtos, fornecedores ou materiais.

### Validação concluída

- build local completo passou, incluindo TypeScript e geração das 90 rotas;
- nenhum cadastro mestre ou regra comercial/técnica foi alterado.

### Limite desta primeira etapa

- esta entrega controla a composição visual do Cadastros 360;
- autorização profunda por rota e ações separadas (`ver`, `criar`, `editar`, `excluir`, `aprovar`) permanece para a próxima evolução, integrada ao modelo geral de permissões.

## EM VALIDAÇÃO — COMPRAS 360 INTEGRADO À MAIN — 2026-08-30

Branch: `fix/compras-360-main`

### Implementado no código

- `/compras` passou a ser a Central Compras 360, com lista de faltas, cotação, aprovação, pedido, entrega e recebimento;
- comparação de fornecedores mostra preço unitário, frete, total, prazo e forma de pagamento;
- o comprador escolhe explicitamente a cotação vencedora antes de aprovar a compra;
- produtos, fornecedores e último preço real das NFs do Atlas são reutilizados na mesma tela;
- atalhos preservam Entrada por NF, recebimentos, vínculos pendentes, estoque e contas a pagar;
- marcar a necessidade como recebida não altera estoque; o saldo continua entrando somente pela conferência da NF;
- a página recebeu contenção de largura e quebra de textos para não estourar no celular;
- a API valida a sequência do processo e impede aprovação sem cotação selecionada.

### Ajuste pendente de validação — filtro de categoria ao adicionar falta

- o seletor de produto cadastrado passou a ter filtros rápidos: **Todos, Perfis, Acessórios, Vidros, Produto pronto e Outros**;
- os filtros usam a categoria já existente em `produtos`, sem criar cadastro, preço ou regra paralela;
- ao trocar para uma categoria que não contém o produto selecionado, o vínculo é removido para impedir o envio de um item fora do filtro;
- a opção de digitar material manualmente permanece disponível em todas as categorias.

### Banco e histórico

- tabelas `compras_necessidades` e `compras_cotacoes` já existentes e vazias no Supabase de produção foram conferidas;
- migration local reconciliada com a versão remota `20260828180539`;
- 26 migrations já aplicadas no banco, mas ausentes na `main`, foram restauradas a partir do próprio histórico Git para que o controle do Supabase volte a comparar local e remoto corretamente;
- RLS permanece habilitado nas duas tabelas do Compras 360 e o acesso ocorre pela API autenticada do servidor.

### Validação pendente

- build, TypeScript, preview Vercel e controle de migrations do novo PR;
- teste no celular e no computador do fluxo completo até `Recebido`;
- confirmação do deploy de produção após o merge.

## EM VALIDAÇÃO — MENU MOBILE CLARO — 2026-08-30

Branch: `feat/mobile-menu-claro`

### Implementado no código

- a gaveta lateral do celular passou do azul-marinho para uma superfície branca, alinhada à identidade clara da Home;
- textos, ícones, campo de pesquisa, divisórias, botão de fechar e rodapé receberam contraste adequado no tema claro;
- o item selecionado continua azul para preservar a orientação visual;
- fundo externo permanece suavemente escurecido para destacar a gaveta aberta;
- rotas, grupos, busca, favoritos, permissões por setor e acesso administrativo não foram alterados.

### Conferência funcional pendente

- validar o menu aberto no iPhone;
- pesquisar e acessar Compras, Estoque, Cadastros e Configurações;
- conferir o item selecionado e a leitura dos itens não selecionados;
- conferir um usuário com acesso limitado por setor.

## EM VALIDAÇÃO — CORREÇÃO GLOBAL DE LARGURA NO CELULAR — 2026-08-29

Branch: `feat/mobile-navigation-v2`

### Implementado no código

- `html`, `body`, shell e superfície principal agora respeitam a largura real do viewport e bloqueiam extravasamento horizontal do documento;
- containers flex/grid internos podem encolher corretamente com `min-width: 0` e `max-width: 100%`;
- títulos e textos longos quebram linha no celular sem ampliar a página;
- inputs, selects, textareas e imagens ficam limitados à largura disponível;
- a Central de Compras recebeu contenção responsiva própria nos cabeçalhos, cards de resumo e atalhos;
- tabelas e quadros que precisam de largura continuam usando a rolagem horizontal interna já existente;
- nenhuma rota, permissão, regra operacional, migration ou dado foi alterado.

### Validação concluída

- cache local corrompido do Next.js isolado e regenerado;
- compilação e TypeScript aprovados;
- build completo aprovado com geração das 90 rotas;
- `git diff --check` aprovado.

### Conferência funcional pendente

- validar no preview a Home, Compras, Estoque, Cadastros e Configurações em um iPhone;
- confirmar que não é mais possível deslocar a página inteira lateralmente;
- confirmar que tabelas largas continuam rolando apenas dentro do próprio quadro.

## EM VALIDAÇÃO — NAVEGAÇÃO COMPLETA NO CELULAR — 2026-08-28

Branch: `feat/mobile-navigation-v2`

### Implementado no código

- criada barra inferior mobile permanente com **Início, Kanban, Compras, Favoritos e Menu**;
- atalhos de Kanban e Compras deixam de aparecer quando a permissão correspondente estiver oculta;
- botão **Menu** abre uma gaveta lateral em tela cheia com a mesma navegação operacional do desktop;
- gaveta organizada por grupos, com pesquisa por nome do módulo/setor;
- setores adicionais ativos aparecem somente quando liberados para o usuário;
- Administração, Cadastros, Usuários, Permissões e Configurações continuam exclusivos do usuário master;
- Favoritos passou para a barra inferior e o antigo botão flutuante, que cobria indicadores da Home, foi removido;
- ao abrir a gaveta, a rolagem da página de fundo é bloqueada e pode ser fechada pelo fundo, botão ou tecla Escape;
- lista administrativa foi extraída para `lib/navegacaoAdmin.ts` e é compartilhada entre desktop e mobile;
- nenhuma rota, migration, regra operacional ou dado foi alterado.

### Validação concluída

- build local completo aprovado;
- TypeScript aprovado;
- 90 rotas geradas;
- `git diff --check` aprovado.

### Conferência funcional pendente

- validar no preview em celular real;
- abrir e fechar Menu e Favoritos;
- acessar Compras, Estoque, Cadastros e Configurações;
- pesquisar uma opção dentro da gaveta;
- conferir Francis/master com acesso total e um funcionário com opções limitadas por setor.

## EM VALIDAÇÃO — ATLAS VISUAL V2 — 2026-08-28

Branch: `feat/atlas-visual-v2`

### Implementado no código

- criada uma camada visual transversal inspirada no protótipo do Compras 360;
- sidebar desktop reduzida para 236 px, com identidade Atlas, fundo azul-marinho e seleção azul;
- a área principal passou a usar fundo claro e suave, com superfícies brancas e bordas discretas;
- Home ganhou cabeçalho executivo claro, saudação, empresa, data e atalhos operacionais compactos;
- indicadores de gestão foram reposicionados logo após o cabeçalho;
- painéis escuros da Home passaram a superfícies claras sem alterar dados ou ações;
- topbar reconhece Compras 360, Cadastros 360, Estoque, Assistências e Engenharia;
- após validação por screenshot real no celular, o topbar mobile foi reduzido e deixou de comprimir grupo/título;
- no mobile, o bloco de saudação ganhou espaçamentos e tipografia menores e o placeholder de logo sem cadastro não ocupa mais a primeira tela;
- atalhos e indicadores passaram a uma grade compacta de duas colunas no celular;
- a área principal bloqueia extravasamento horizontal sem esconder rolagem vertical;
- preservadas rotas, permissões, busca e regras operacionais.

### Validação concluída

- build local completo aprovado, incluindo TypeScript e geração das 90 rotas;
- correção mobile recompilada com sucesso, incluindo TypeScript e geração das 90 rotas;
- nenhuma migration e nenhuma alteração de banco.

### Conferência funcional pendente

- validar visualmente no preview a Home corrigida no desktop e no celular;
- conferir contraste da sidebar e do tema por usuário;
- navegar por Compras, Cadastros, Estoque, Kanban e Produção;
- confirmar que atalhos, busca global e menu do perfil permanecem funcionando.

## EM VALIDAÇÃO — FILTRO DO KANBAN POR PERÍODO E TIPO DE DATA — 2026-08-28

Branch: `feat/kanban-filtro-periodo-datas`

### Implementado no código

- o filtro de data única foi substituído pelo intervalo inclusivo `De` / `Até`;
- o usuário pode escolher entre **data de entrada no Kanban** e **data da última movimentação**;
- entrada usa `kanban_entrada_em`, com fallback para `created_at` apenas em registros legados;
- movimentação usa exclusivamente `coluna_atualizada_em`, preservando a separação de significado entre as duas datas;
- datas ausentes ou inválidas não entram no resultado quando existe filtro de período ativo;
- os limites `De` / `Até` se ajustam para impedir intervalo invertido;
- a data `📅 Entrada: DD/MM/AAAA` passou a ser renderizada diretamente no componente React do card;
- removida a consulta duplicada e a injeção de data por `MutationObserver`/manipulação do DOM;
- a consulta principal do Kanban ganhou proteção explícita para excluir `modo_entrada='balcao'`, preservando registros legados com modo nulo.

### Validação concluída

- build local completo passou, incluindo TypeScript e geração das 90 rotas;
- consulta real na base: 49 orçamentos, 49 válidos para o Kanban, 49 com data de entrada, 49 com última movimentação e 0 balcão indevido;
- nenhuma migration nova foi necessária.

### Validação remota concluída

- PR #281 aberto com um único commit e os seis arquivos esperados;
- Build Validation #643 concluído com sucesso;
- Preview Vercel confirmado como `READY`.

### Conferência funcional pendente

- conferir visualmente o layout dos filtros no desktop e no celular;
- testar um período pela data de entrada e o mesmo período pela última movimentação;
- confirmar que `Limpar filtros` restaura o tipo padrão para data de entrada.

## INTEGRADO NA MAIN — BALCÃO FORA DO KANBAN + DATA DE ENTRADA — PR #279## EM VALIDAÇÃO — CLIENTE 360 + FLUXO + PRECIFICAÇÃO + MATERIAIS — 2026-08-27
Branch: `feat/cliente-360-obras-financeiro-v1`
PR: #280 — draft. **Não fazer merge antes da validação visual/funcional do usuário.**

## Novo Orçamento / Tipologias — atualização 2026-08-27

`/orcamento/novo` agora é o hub principal com três opções:
- `Orçamento Obra`: fluxo completo com seleção inicial de tipologia e catálogo completo;
- `Novo Orçamento Sob Medida`: abre diretamente o formulário técnico;
- `Venda Balcão`: fluxo rápido fora do Kanban de obra.

O catálogo contém 122 tipologias ativas. Antes, a coluna `tipologias.categoria` aceitava somente `porta` e `janela`, apesar de existirem registros de fachada, ACM, ripados, vidro, guarda-corpo, portão etc. A migration `20260827171516_tipologias_categorias_completas_v1.sql` ampliou a classificação sem excluir registros.

Categorias atuais: `porta`, `janela`, `modulo_fixo`, `fachada`, `box`, `painel_ripado`, `acm`, `cobertura_claraboia`, `contramarco_arremate`, `espelho`, `portao_grade`, `guarda_corpo_corrimao`, `vidro`, `tela_mosquiteira`, `outros`.

Na tela de Orçamento Obra:
- busca filtra em tempo real;
- categoria e linha são filtros independentes;
- sem linha selecionada, todas as tipologias ficam disponíveis;
- não há mais limite visual de 40 cards;
- tipologia selecionada é repassada ao formulário técnico;
- imagens reais têm prioridade; ausência de foto usa miniatura esquemática.

Regra de Kanban criada anteriormente continua válida: orçamento de formulário concluído entra em `Orçamento feito`; Venda Balcão continua fora do Kanban de obra.

### Validação técnica concluída

- PR #279 mesclado na `main` em 2026-08-26;
- deploy Vercel do merge confirmado com status `success`;
- base reconferida em 2026-08-28: 49/49 cards com `kanban_entrada_em` e 0 registro de balcão em `orcamentos`.

### Conferência funcional recomendada em produção

- abrir `/kanban` e confirmar visualmente a data na posição combinada;
- mover um card de coluna e confirmar que `Entrada` permanece a mesma;
- filtrar pelo calendário e confirmar o dia de entrada;
- criar um Orçamento Balcão e confirmar que aparece apenas em `/balcao/orcamentos`, nunca no `/kanban`.Validação funcional do HEAD de código `bd9597fb3462b83bfe54c80381067b4c96ed3bae`:
- Build Validation #620: success;
- Supabase Database Control #343: success;
- Vercel Preview: READY;
- `/orcamento/novo`: HTTP 200.

## Fluxo oficial da venda sob medida
### Venda confirmada
Cria somente:
1. snapshot em `vendas_obras`;
2. Financeiro conforme regra ativa;
3. `Engenharia — Conferir Projeto`;
4. só então `orcamentos.status='vendido'`.

Não criar Medição Final, materiais, Produção ou Instalação diretamente em `Vendido`.

### Projeto conferido
Cria/garante:
- Medição Final;
- Perfis;
- Acessórios;
- Outros;
- pacote técnico da obra a partir das fórmulas validadas;
- ordens de Produção vinculadas quando aplicável.

Vidros ainda não são liberados nesta etapa.

### Medição Final aprovada
Cria/garante:
- Vidros;
- MEE/Engenharia técnica pós-medição.

## Gates atuais de Produção e Instalação

Produção não é liberada por simples entrada em Vendido.

A ordem de esquadria só pode ser liberada quando:
- Medição Final estiver `aprovado`;
- Perfis estiverem `Liberado`;
- Acessórios estiverem `Liberado`;
- Outros estiverem `Liberado`.

O card de Produção acompanha o estado real das ordens e não deve ser arrastado manualmente para um estado incompatível.

Instalação só é criada/liberada quando:
- todas as ordens de produção não canceladas estiverem concluídas;
- Vidros estiverem `Liberado`.

A automação `Produção concluída → Instalação` está ativa. A regra genérica `Materiais liberados → Produção` continua inativa porque a liberação de Produção é feita pelo gate técnico das ordens, não por criação cega de card.

Instalação usa as colunas iniciais:
`Agendada → Em instalação → Concluída`.

Concluir Instalação conclui a Obra e dispara o evento de fechamento correspondente.

## Cliente 360 / Obras

Implementado:
- `/clientes/[id]/central`;
- `/clientes/[id]/central?aba=andamento`;
- múltiplas Obras por cliente;
- `/obras` e `/obras/[id]`;
- Financeiro único por cliente/obra;
- recebimentos gerais, por obra e multiobra;
- documentos, histórico, assistências, orçamentos/vendas, relatórios e IA;
- Andamento derivado dos cards reais dos setores, sem status paralelo.

A obra agora possui navegação para:
- Visão da Obra;
- Materiais / Estoque;
- Produção.

## Materiais / Estoque da Obra

Nova rota: `/obras/[id]/materiais`.

Fluxo operacional:
`Necessidade técnica → Plano de barras → Separação física do estoque → Compra final`.

Estruturas principais:
- `pacotes_tecnicos`;
- `pacote_tecnico_materiais`;
- `pacote_tecnico_barras`;
- `pacote_tecnico_cortes`;
- `pacote_tecnico_separacoes`;
- `pacote_tecnico_compras`;
- `estoque_sobras_perfis`.

A tela permite:
- gerar/regerar pacote técnico;
- editar quantidade de material com justificativa;
- incluir/remover material manualmente;
- visualizar plano de barras e cortes;
- separar barras inteiras do estoque;
- reservar retalhos/sobras;
- desfazer separação;
- recalcular aproveitamento;
- ajustar a quantidade final que realmente será comprada;
- incluir compra manual;
- marcar pacote conferido.

Regra permanente: **comprado não é igual a consumido**. Reserva, sobra, retorno ao estoque e consumo realizado devem permanecer conceitos distintos.

## Precificação do Orçamento

Rotas:
- `/orcamento/precificacao`;
- `/orcamento/[id]/precificacao`.

Base implementada:
- margem geral do orçamento;
- margem individual por item/tipologia;
- cobrança de sobra geral ou por item;
- sobra cobrada entra somente a custo, sem margem comercial;
- cálculo/otimização de barras antes da venda;
- componentes por Perfis, Acessórios, Vidros e custos extras;
- custos extras: mão de obra, instalação, deslocamento, frete, pintura, terceiros, consumíveis e outros;
- custo pendente explícito quando cadastro/regra não é suficiente;
- edição do custo no orçamento;
- opção de persistir custo corrigido em `catalogo_custos_tecnicos` para próximos orçamentos;
- `custo_otimizado`, `custo_sobra_cobrada` e snapshot de otimização em `orcamentos`.

Automação técnica só usa fórmula com status validado. Fórmula sem evidência suficiente gera pendência; não inventar material.

## Overrides e histórico de Tipologias

Alterações de componente podem ter dois escopos:
- `orcamento`: vale somente naquele orçamento via `orcamento_item_componentes_overrides`;
- `tipologia_definitiva`: altera a fórmula técnica e cria nova versão histórica.

Histórico:
- tabela `engenharia_tipologia_formulas_historico`;
- toda alteração técnica relevante cria versão;
- restauração não apaga a versão atual: cria uma nova versão baseada na escolhida;
- restauração e alteração definitiva são master-only;
- tipologia pode ser duplicada para desenvolvimento sem alterar a original;
- rota `/engenharia/historico-tipologias` está disponível no menu da Engenharia.

## Produção

`/producao` trabalha com ordens vinculadas a Cliente → Obra → Venda.

- Contramarco e esquadria podem ser ordens separadas;
- ordem de esquadria pode nascer bloqueada aguardando gates;
- status de ordem: `aguardando`, `liberada`, `em_producao`, `conferencia`, `concluida`, `cancelada`;
- card do setor é sincronizado a partir das ordens;
- Plano de Corte continua como snapshot operacional da receita técnica.

## Dados técnicos de perfis

Migration `20260827023133_produtos_backfill_tamanho_barra_origem_v1.sql` preenche `produtos.tamanho_barra_mm` a partir de `tamanho_barra_mm_origem` somente onde o campo operacional estava nulo e a origem possuía valor válido. Não sobrescreve valor operacional existente.

## Financeiro e Venda Balcão

- Financeiro continua sendo base única;
- Cliente e Obra são dimensões da mesma base;
- snapshot de venda fica em `vendas_obras`;
- alterações pós-venda devem usar revisão com justificativa;
- Venda/Orçamento Balcão rápido continua fora do workflow de obra;
- Balcão compartilha cadastros, estoque e financeiro, sem duplicar base.

## Migrations desta etapa

Além das migrations Cliente 360/workflow já registradas, entraram:
- `20260827012106_producao_ordens_vinculadas_revisoes_v1.sql`;
- `20260827013630_fluxo_producao_instalacao_gates_v1.sql`;
- `20260827015657_material_planejamento_aproveitamento_estoque_v1.sql`;
- `20260827020901_orcamento_margem_sobra_otimizacao_v1.sql`;
- `20260827021039_orcamento_precificacao_componentes_catalogo_v1.sql`;
- `20260827021551_orcamento_override_historico_tipologia_v1.sql`;
- `20260827023133_produtos_backfill_tamanho_barra_origem_v1.sql`;
- `20260827164537_orcamento_obra_entrar_orcamento_feito_v1.sql`;
- `20260827171516_tipologias_categorias_completas_v1.sql`.

Todas estão aplicadas no Supabase e versionadas no repositório.

## Ainda pendente / não considerar concluído

- teste visual e operacional do usuário no Preview;
- validar as 3 opções do Novo Orçamento e o catálogo completo de tipologias;
- validar Precificação com um orçamento real contendo tipologias/fórmulas validadas;
- validar Materiais/Estoque em uma obra real;
- validar separação de barra/retalho e desfazer;
- validar Produção completa e gate de Instalação com cenário real;
- definir responsáveis das etapas além do Financeiro;
- completar o módulo de custos `Previsto → Otimizado → Comprado → Realizado` com consumo real, devolução e custo realizado;
- interface completa para revisão financeira pós-venda ainda é evolução posterior.

## Merges recentes (2026-09-01)

- PR #280 (Cliente 360 completo, obras, financeiro, fluxo operacional): mesclada.
- PR #305 (base técnica completa W.Vetro: tabela `wvetro_tipologia_componentes`,
  colunas `custo_wvetro_*`/`venda_wvetro_*` em `produtos`, painel
  `/configuracoes/integracoes/wvetro/base-tecnica`, endpoint
  `/api/orcamento/wvetro-referencias`): mesclada.
- PR #304 (conferência de itens W.Vetro antes de salvar na confirmação de venda,
  vínculo obra na confirmação de venda): mesclada.
- Merges feitos em modo fix-forward (sem clique-a-clique manual do checklist do
  autor), com autorização explícita do usuário, resolvendo conflitos de merge
  manualmente e cobrindo com CI (Build Validation + Supabase Database Control)
  antes do merge final. Validação funcional em produção continua pendente do
  usuário.
- PR #306 (`fix/wvetro-pendencias-historico-v9`, corrige a carga histórica
  W.Vetro travar em dia com erro) estava em andamento por outro agente na data
  desta atualização — não mexer nos arquivos dela.

## Base técnica W.Vetro para Orçamento Sob Medida

Auditoria original em `docs/ai-handoff/WVETRO_AUDITORIA_BASE_TECNICA_2026-09-01.md`.
A PR #306 (não mexer) corrigiu a carga histórica travar em dia com erro; ela foi
retomada e está `em_andamento`, avançando com dias problemáticos virando
pendência auditável em vez de travar tudo. Números direto do Supabase em
2026-09-01 (tarde), depois da retomada:
- 664 dias processados (subiu de 626), 13 dias em pendência (`wvetro_base_tecnica_pendencias`);
- composição por tipologia (`wvetro_tipologia_componentes`): 504 linhas (subiu de 97), 264 vinculadas a produto Atlas, 17 tipologias já com alguma composição (de 111 referências, 109 vinculadas à tipologia Atlas);
- 34 tipologias já com imagem (subiu de 12);
- 2 receitas técnicas oficiais já ativas em `engenharia_tipologia_formulas_corte`.

Nova tela de auditoria por tipologia (Master):
`/configuracoes/integracoes/wvetro/base-tecnica/tipologias` (lista com filtros) e
`/configuracoes/integracoes/wvetro/base-tecnica/tipologias/[id]` (detalhe: imagem,
linha/modelo, vínculo Atlas, composição perfil/acessório/vidro com
quantidade/medida/custo/venda/posição/corte/vínculo de produto, variáveis
observadas, status de receita oficial). Só leitura — implementada na PR
`feat/wvetro-explorador-tipologias-v1`, aguardando Preview/merge.

Ainda falta para reproduzir o Orçamento Sob Medida como o W.Vetro: a maioria
das 111 tipologias ainda não tem nenhuma composição (só 17 têm), e a carga
segue em andamento — reauditar quando ela concluir.

## Regras técnicas a preservar

- GitHub é fonte da verdade.
- Nunca commit direto em `main`; branch → PR → checks → Preview → merge manual.
- Cliente é centro do relacionamento; Obra é centro da execução.
- Cliente 360 deriva status dos processos reais.
- Venda confirmada não libera downstream completo.
- Vidros nunca antes da Medição Final aprovada.
- Produção depende de Medição aprovada + Perfis/Acessórios/Outros liberados.
- Instalação depende de Produção concluída + Vidros liberados.
- Workflow deve ser idempotente e auditável.
- Fórmula técnica não validada não deve gerar compra automática inventada.
- Alteração definitiva de tipologia gera nova versão; restauração nunca apaga histórico.
- Sobra cobrada no orçamento entra somente a custo, sem margem.
- Compra, separação, consumo e sobra são estados distintos.
- Venda fechada preserva snapshot; revisão exige justificativa.
- Venda/Orçamento Balcão rápido não entra no workflow de obra.


## 2026-10-01 — Segurança W.Vetro reaplicada sobre a main atual

Branch: `fix/wvetro-seguranca-main-atual`

- importação W.Vetro da Medição Final passou a respeitar o nível real do setor `/producao/medicao-final`;
- usuário `oculto` não acessa nem preview; usuário `consulta` pode visualizar preview, mas não confirmar importação; somente `edicao` e Master podem criar Medição Final;
- rotas administrativas globais de W.Vetro passaram a usar um gate centralizado em `lib/wvetroAcessoServer.ts`;
- o gate exige sessão válida, usuário Master, empresa ativa e slug compatível com `WVETRO_EMPRESA_SLUG` (fallback `esquadrifacio`);
- rotas protegidas: preview, comparador técnico, migração operacional (captura e preview), auditoria, base técnica, linhas, tipologias, detalhe de tipologia, custos, imagens pendentes e reprocessamento;
- nenhuma regra de parser, fórmula, custo, migração ou composição foi alterada;
- validação local aprovada com TypeScript, build completo de 112 páginas e `release:check`.

## 2026-10-04 — Cliente 360: orçamentos W.Vetro sincronizados por cliente

Branch: `feat/cliente360-wvetro-orcamentos-20261004`

- Cliente 360 passou a carregar nos orçamentos os metadados de origem W.Vetro (`modo_entrada`, `wvetro_fluxo`) e os itens necessários para descrição curta.
- A aba **Orçamentos** mostra os orçamentos correntes do Atlas e os sincronizados do W.Vetro na mesma lista, preservando selo de origem.
- Para orçamento W.Vetro, o número principal exibido é o número W.Vetro; quando houver, é mostrada uma descrição curta derivada do orçamento/item.
- Cada orçamento abre a composição técnica existente do Atlas; a futura apresentação comercial Atlas será uma etapa separada.
- Master ganhou **Sincronizar W.Vetro agora**, que força a conferência dos últimos 7 dias e recarrega o Cliente 360. A automação periódica existente continua sendo a fonte normal de atualização.
- O histórico W.Vetro antigo continua separado para consulta e não é confundido com os novos orçamentos operacionais sincronizados.

[executed on device: MacBook-Air-de-Francis.local (d826e938-c59b-466a-8dd2-7429b4a59e10)]
## 2026-10-04 — Orçamento Atlas V2 sobre sincronização W.Vetro

Branch: `feat/orcamento-atlas-v2-20261004`

- A rota `/orcamento/[id]/composicao` foi transformada na visão geral comercial/técnica do Orçamento Atlas, preservando a origem W.Vetro sem usar o visual do W.Vetro como tela principal.
- O orçamento agora abre em lista compacta por tipologia, com custo, sobra, custo com sobra, venda, margem e flag individual de cobrança de sobra.
- É possível selecionar uma, várias ou todas as tipologias para gerar relatórios parciais; listas de Perfis, Acessórios, Vidros, Lista de corte e Plano de corte respeitam o conjunto selecionado.
- Nova rota `/orcamento/[id]/tipologia/[itemRef]` concentra resumo, componentes, variáveis, lista/plano de corte e atalhos para editar perfis, acessórios, vidros e serviços/despesas da tipologia.
- Nova rota `/orcamento/[id]/plano-corte` apresenta barras, cortes, aproveitamento e sobra, podendo receber `refs` para impressão parcial.
- `/orcamento/[id]/materiais` passou a aceitar `refs` e `filtro` para impressão parcial por tipologia e grupo de material.
- A conferência de custos aceita `itemRef` e filtra os componentes para editar somente a tipologia escolhida.
- Regra automática de sobra introduzida via `configuracoes_gerais`: preto e branco não cobram sobra por padrão; demais cores cobram. A decisão manual por item prevalece.
- O botão de PDF original W.Vetro só é habilitado quando a sincronização tiver recebido uma URL real de PDF no payload; o sistema não inventa um PDF W.Vetro.

## 2026-10-06 — Kanban: vínculo W.Vetro sem perder dados

Branch: `fix/kanban-wvetro-sync-preservacao-v1`

- restaurada a área visível de anexos/versões no modal do orçamento do Kanban;
- adicionado botão **Sincronizar W.Vetro** no próprio card;
- busca os orçamentos dos últimos 7 dias e identifica automaticamente quando existe um único orçamento com o mesmo nome do cliente;
- quando houver mais de um candidato, o usuário escolhe o orçamento correto;
- o vínculo reaproveita o card existente para evitar duplicidade e preserva anexos, fotos, observações, histórico e demais dados manuais;
- se o orçamento W.Vetro já tiver sido importado como outro card, ele é mesclado no card escolhido e o duplicado técnico fica oculto das visões principais;
- a sincronização W.Vetro ganhou comentário/invariante explícita de patch seletivo;
- regra global de preservação funcional registrada em `CLAUDE.md` e `DECISIONS.md`.

Validação técnica pendente nesta branch.

## 2026-10-13 — WVetro: corte de Produção x barras comerciais de Compras

Branch `fix/wvetro-corte-barras-setores-20261013` — preview não publicado em produção sem validação.

- Orçamento #872 (Samuel): PDF real do W.Vetro recuperado de sessão autorizada do usuário, identificado por número, e analisado com texto/colunas por posição. 18 linhas = 31 barras de 6.000 mm; o pacote técnico tem 40 linhas de peças cortadas.
- Banco: `venda_wvetro_barras` (barras comerciais separadas do pacote técnico), `venda_wvetro_barras_aprendizado` (registro de validações/correções), migração aditiva aplicada. Samuel importado com todas as 18 linhas pendentes de validação; nenhuma compra ou corte existente alterado.
- Aba Produção: lista de corte por material, medida, tipologia, PDF por categoria e botão para edição técnica.
- Aba Compras: Kanban independente de barras comerciais por código/tratamento/tipo/comprimento; importação futura de PDF com prévia editável, validação/correção supervisionada, status operacionais e PDF geral ou por card validado.
- Cotação de perfis a partir de cortes bloqueada somente para vendas ligadas ao W.Vetro; fluxo Atlas nativo e cotações já existentes são preservados.
- Correções podem gerar sugestões reutilizáveis no próximo relatório, sem replicar quantidades automaticamente.
- Próximo passo: validar visualmente o preview autenticado; conferir 31 barras, cores, lista de 40 cortes, cards legados, correção/validação e PDF antes do merge.

## 2026-10-13 — Correção de localização da lista (feedback visual do Samuel)

- A aba **Materiais** (não "Editar cortes") mostra a tabela de **Barras Utilizadas do WVetro** destinada à compra, com códigos, acabamentos, quantidades BR, tamanhos, peso/sobra e validação/correção.
- **Produção** mostra a lista de peças cortadas e, ao clicar Editar cortes, expande o editor técnico nessa própria aba; não usa Materiais para exibir 40 cortes.
- **Compras** exibe o Kanban das barras, preservando cotações históricas já movimentadas sem consolidá-las ou reescrevê-las.
- Mudança visual solicitada pelo usuário após testar PR #811; preview original não atendia à posição correta. Validar esta revisão antes de publicar em produção.

## 2026-10-13 — Regra transversal obrigatória de imagens
- Perfis e acessórios nas listas de Materiais, Compras, Produção e PDFs: resolver por cadastro ID/código exato com isolamento de empresa, alternativamente desenho técnico do próprio item WVetro.
- Ausência de foto não pode ser representada por imagem arbitrária; mostrar claramente `Imagem pendente` e exigir completar cadastro, sem apagar registros nem misturar cards.
- Implementação inicial na lista de barras comerciais WVetro, cards de Compras, lista de corte e PDFs de barras/cortes. Demais fluxos usam esta decisão como requisito de aceitação.

## 2026-10-13 — Instalação por tipologia da venda, fase inicial

Branch `fix/instalacao-tipologias-venda-20261013` (preview apenas).
- Caso de validação: cliente `1ffc2956-7b0b-4df4-9557-af0abc0da8ed`, venda `e3ee802a-d65e-413c-9b80-0f3f93f890c0` (#18, orçamento #177). Snapshot vendido tem 1 tipologia, obra_id NULL, nenhuma OP ou checklist preexistente.
- Origem do problema: aba Instalação interrompia em `!obraId` e nem preparava os itens; agora POST autenticado e idempotente usa snapshot vendido e suporta `obra_id` nulo, sem reescrever registros antigos.
- UI Instalação: Kanban por tipologia, foto técnica/croqui quando disponível, dimensões, quantidade instalada, pendência de acabamento/cantoneira/arremate, checklist de 4 etapas e confirmação específica da finalização.
- Fechamento requer checklists, produção, ausência de pendências e obra formalmente vinculada. Progresso de Instalação no resumo reflete unidades efetivamente **finalizadas**, com quantidade instalada fisicamente informada à parte.
- Testes unitários `scripts/test-instalacao-tipologias-vendidas-20261013.cjs` e `scripts/test-venda-instalacao-producao.cjs`, typecheck e build aprovados.
- Pendente: preview autenticado e validação funcional da venda #18, em seguida testar venda com várias tipologias e instalação parcial antes do merge em produção.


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
- 21/12/2026: Assistente do Cliente 360 só para o Master por padrão; demais usuários liberados um a um por grupo de perguntas (Permissões do Cliente 360). IA livre recebe custos da obra separados do valor de venda.
- 21/12/2026: Assistente do Cliente 360 em todas as telas do cliente, com conversa guardada por usuário e tela de histórico para o Master (Configurações → Histórico do Assistente).
- 21/12/2026: Porta de correr 04 folhas Suprema (PC4) ativa e igual ao W.Vetro com e sem contramarco CM200 (6 amostras sem divergência). Travessas desta receita truncam como o W.Vetro; demais receitas mantêm o arredondamento para cima.
