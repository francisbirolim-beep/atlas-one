- 30/12/2026 (PR deste texto, sem migration): tarja vermelha Calcular novamente (components/orcamento/CalcularNovamente.tsx, motivosParaRecalcular em lib/orcamentoPrecificacao.ts) em custos, precificação final e proposta; com mudança pendente a versão não fecha. Preto, preta e pintura preto são a mesma cor, e branco igual (MESMA_COR em lib/orcamentoCor.ts); PINTURA PRETO e PINTURA BRANCO ficam inativas no cadastro.
- 30/12/2026 (PR deste texto; migration 20261230180000 já aplicada no banco): pendências do orçamento. Estoque livre e retalhos na lista de barras; corte juntando obras (/producao/plano-corte/conjunto, lib/corteConjunto.ts, só simula); Resultado dos orçamentos (/relatorios/orcamentos, só quem valida preço); tarefa de 7 dias para o vendedor com o que ficou fora da venda parcial; "PINTURA PRETO" conta como preto. A migration tira da criar_versao_orcamento_v1 o delete em orcamento_item_componentes_overrides, que o usuário não tem permissão de fazer.
- 30/12/2026 (PUBLICADO, PR 1355, sem migration): desenho do perfil junto do código (components/DesenhoPerfil.tsx), quilo e peso por metro ajustáveis nas barras (orcamentos.aproveitamento.pesos ou produtos.peso_kg_m) e peça de correr em 3D pelo QR Code da proposta (/ver-3d, lib/porta3d.ts, three).
- 30/12/2026 (PUBLICADO, PR 1354, migration 20261230170000 aplicada): pacote do orçamento. Proposta nova (components/orcamento/PropostaFolha.tsx, lib/orcamentoProposta.ts), condições, prazo pela cor, desconto com liberação do master, precificação final única, perda, sobra e sucata (lib/orcamentoSobra.ts), versões 737/1 com trava depois do PDF e venda parcial. Backup: backup.orcamentos_20261230_proposta. Rollback da tela: dpl_6HVbiG9Tn1VVU2NYJwzovnYNc4At.
- 29/12/2026 (PR 1350, migration 20261229180000): quilo do alumínio por cor na aba Perfis da Conferência de custos (components/orcamento/QuiloPorCor.tsx): valor, peso, barras e sobra de cada cor do orçamento, com Ajustar só neste orçamento (orcamentos.precos_kg) ou também nos próximos (cores_adicional_empresa, por empresa, só quem valida preço; Cadastro › Materiais grava no mesmo lugar). A sobra passa a custar o quilo da cor do perfil; antes saía sempre no natural.
- 29/12/2026 (PR deste texto, migration 20261229180000 NÃO aplicada): ajuste de materiais no orçamento, em Conferência de custos (perfis, acessórios e vidros). Mostra todas as esquadrias ou uma, com Trocar, Tirar, Incluir e tamanho do vidro (components/orcamento/AjusteMaterial.tsx, regras em lib/orcamentoAjustes.ts). Pergunta onde vale: só nesta esquadria, em todas do orçamento ou padrão da tipologia. O padrão é por empresa (orcamento_componentes_padrao), só quem valida preço cria, e entra por cima da receita compartilhada, que não muda; não vale em orçamento vindo do W.Vetro. Trocar o vidro da receita muda a escolha na esquadria. O que foi mudado tem Desfazer. Limite: os ajustes valem para custo e proposta; ainda não vão para a lista de compra e produção depois da venda. Teste: test:orcamento-ajustes.
- 29/12/2026 (PR deste texto, migrations 20261229160000 e 20261229170000 NÃO aplicadas): leva de pendências. Orçamento: quem abre materiais ou composição sem cálculo encontra o cálculo feito na hora (lib/orcamentoPacoteAtual.ts, só rascunho com tipologia em tudo), aviso quando as esquadrias mudaram depois do cálculo, Continuar do sob medida vai para materiais e custos, e a porta sequencial só é sugerida se a linha não tem o número de folhas pedido. Kanban: Comercial e Geral em primeiro; quadros de setor recolhidos em Quadros por setor. CRM sem select *. W.Vetro: ação guardar deixa outro orçamento como histórico do mesmo card (wvetro_orcamentos_fila com motivo fixo; components/orcamento/OutrosWVetroDoCard.tsx), sem mexer em itens nem valor. Ponto: motivos prontos (components/ponto/MotivosProntos.tsx) e aviso no celular quando o RH responde (lib/pontoDecisaoAviso.ts). WhatsApp particular: gatilho zz_lembrete_whatsapp avisa no celular quando aviso ou relatório é enviado, para qualquer usuário, um a cada 5 minutos. Deu problema: public/deu-problema.html abre sem login e sem banco, com /api/saude. Card do grupo de orçamento: ver a linha dele. Testes: test:orcamento-pacote-atual, test:whatsapp-lembrete, test:wvetro-fila, test:grupo-orcamento.
- 29/12/2026 (PUBLICADO, PR 1349, sem migration): avisos de lei em tom informal, no texto e no áudio, com a lei citada na publicação (extrairBaseLegal em lib/vigia/fontes.ts; só o que está escrito na página). Uma mudança só vira um recado único e completo, bom de encaminhar; várias continuam em lista mais detalhe. Testes: test:vigia-leis e test:voz-relatorios.
- 29/12/2026 (PUBLICADO, PR 1348, sem migration): Vigia de leis como especialista e WhatsApp que não responde a robô. (1) lib/vigia/perfil.ts tria cada publicação pelo perfil da empresa (regime, ramo, CNAE, estado, exporta, importa, funcionários; Jurídico e Fiscal › Sobre a empresa, chave vigia_perfil:<empresa>; regime é o mesmo de tributario_premissas) em pode afetar, vale conferir ou não afeta, sempre com o motivo; sem IA. (2) Avisos saem só pelo número de envio (canalDoAviso tributario), nunca pelo número da empresa; sem ele conectado, esperam. Mensagens: recado, o que mudou (pontos tirados da própria publicação), texto para o escritório, PDF e áudio, sem assinatura. Uma vez por dia, em separado, as notícias que não afetam. Cada mensagem leva um assunto só, no alto (RH, TRIBUTÁRIO). Resumo da semana no dia escolhido (vigia_semana:<empresa> evita repetir). (3) soRobo em lib/whatsappAutomacao.ts reconhece cobrança, propaganda, menu e assistente virtual: não responde, registra automacao_robo_sem_resposta e o plantão continua recebendo. Texto padrão do recesso novo. Testes: test:vigia-leis, test:voz-relatorios, test:whatsapp-recesso.
- 29/12/2026 (PUBLICADO, PR 1344, migration 20261229140000 aplicada): Atlas Ponto, hora extra e banco de horas. O saldo confirmado (dia fechado, todos os meses; mês fechado vale pela cópia) entra como hora extra. Em Ponto da equipe › Horas o RH dá baixa em lote depois do holerite assinado e pago, passa horas para o banco ou de volta, lança folga usando o banco (o dia precisa estar como folga), estorna com motivo, imprime recibo e guarda o assinado nos documentos da pessoa. Relatório do período em /ponto/equipe/relatorio. O colaborador vê tudo em Minhas horas, e a folha impressa traz a posição. Lançamento é imutável (rh_banco_horas_lancamentos) e só entra pela função rh_banco_horas_lancar, com a pessoa travada. Contas em lib/rhBancoHoras.ts, rota /api/ponto/banco, teste scripts/test-ponto-banco-horas.cjs. O holerite não recebe as horas sozinho: a hora extra continua digitada lá, então não há contagem dupla. Volta: deployment anterior; as tabelas podem ficar.
- 29/12/2026 (PUBLICADO, PR 1343, migration 20261229130000 aplicada): W.Vetro para vincular (/kanban/comercial/wvetro). A varredura de 10 em 10 minutos não cria mais card nem cliente: orçamento novo espera em wvetro_orcamentos_fila até alguém vincular a um card, criar o card ou dispensar com motivo (lib/wvetroFila.ts, lib/wvetroFilaServer.ts, /api/integracoes/wvetro/fila). Quem edita orçamento pode pegar; quem pega primeiro fica. Aviso só para os responsáveis escolhidos pelo Master (components/system/AvisoFilaWVetro.tsx). Vincular não sobrescreve mais o nome e os itens do card antes da mescla; card "a identificar" recebe o cliente do W.Vetro; nome diferente pede confirmação. "Criar card sozinho" volta ao comportamento antigo, por empresa (configuracoes_gerais, chave wvetro_fila:<empresa>).
- 29/12/2026 (PUBLICADO, PR 1345, sem migration): a busca do topo e Pesquisar orçamentos mostram a data e a hora da última alteração do orçamento (orcamentos.updated_at, mantido por gatilho; inclui alteração feita por sincronização). Orçamento: escolher o CEP na lista, ou digitar o número que define o CEP, também preenche o bairro (antes só valia para rua com nome parecido). No card, Buscar bairro usa primeiro o CEP da obra e só depois o GPS. No card, endereço do cliente e da obra com edição rápida e compartilhar, pela permissão do Cliente 360 (components/orcamento/EnderecosDoCard.tsx, /api/clientes/[id]/enderecos); avisa quando falta o número da obra. Parceiro digitado à mão liga ao cadastro de mesmo nome ou cria o cadastro (lib/parceirosCadastroServer.ts); o card mostra o que falta (celular, Pix) e deixa completar só o que está vazio. Salvar alterações não fecha mais o card e o aviso de mudança não salva só aparece quando houve mudança (aparecia sempre). No sob medida, tipologia escolhida recolhe sugestões e busca; Trocar abre de novo. O quadro mostra Orçamento nº em cada card; o número do W.Vetro aparece ao lado, sem trocar o do Atlas, para não repetir número.
- 29/12/2026 (PUBLICADO, PR 1347, sem migration): a busca do topo travou o banco às 10h02. Cada letra baixava 300 orçamentos inteiros (select *). Agora lib/listaBusca.ts carrega só as colunas da busca, uma vez por minuto, e filtra na memória; também passa a achar orçamento e cliente antigos. Pesquisar orçamentos deixou de baixar anexos e conteúdo do W.Vetro. Regra: nunca usar select * de orcamentos em lista.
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
- 17/12/2026: Clone W.Vetro aprende fórmula por opção (variantes), grade de fixação, consumo por metros de outras peças e numera peça repetida pela ordem do W.Vetro (lib/cloneWvetro.ts; sem migration). Peças iguais 94,7% → 96,5% em 1.517 itens reais; ripado RIP-REVP-01 38% → 91%.
- 26/12/2026 (PR deste texto, migration 20261226190000): Atendimento automático em /atendimento › Ajustes › Automático (só Master, tudo desligado): rodízio da fila, regras por palavra/horário/cliente novo, encerramento de conversa parada e nota do cliente (1 a 5, média no relatório). Roda na rotina de minuto do WhatsApp, antes do repasse; só no número principal, sem grupos, e só no que chega depois de ligar. Código em lib/atendimentoAutomatico.ts e lib/atendimentoAutomaticoServer.ts. Teste: test:atendimento-automatico. Falta do pacote Chatwoot: campanhas e IA que sugere respostas.
- 26/12/2026 (PUBLICADO, PR 1320, migration 20261226180000 aplicada): Setor Jurídico e Fiscal em /juridico (antes /tributario/vigia, que redireciona), só Master, com grupo próprio no menu (mudanças e assistente, simulação de regimes, consultoria). Três níveis: urgente vai na hora ao WhatsApp particular confirmado, importante no resumo do dia (só com novidade), simples só na tela. Desligado até o Master ligar na tela; só avisa o que apareceu depois de ligar. Sai pelo número principal como 'aviso' em whatsapp_envios. Config em configuracoes_gerais vigia_avisos:<empresa>. O vigia passou a rodar 6 vezes por dia. "O que mudou este mês?" responde sem IA. Teste: test:vigia-leis.
- 26/12/2026 (PUBLICADO, PR 1319, migration 20261226170000 aplicada): Prêmio por linha e comissão de parceiro (RT). Três tabelas novas: comercial_rt_regras, comercial_premios_linha, comercial_extras_apurados. Parceiro: percentual por cadastro e por data da venda, proporcional às alocações 'conta' recebidas, vencimento no próximo dia da semana escolhido (configuracoes_gerais rt_dia_semana:<empresa>); nome digitado sem cadastro só vale se houver um único parceiro igual. Prêmio: linhas escolhidas pelo Master, desconto da venda repartido entre os itens. A rotina /api/comercial/comissoes/fechamento só registra para aprovar; aprovar cria a conta a pagar. Regras em lib/comissaoExtras.ts, rota /api/comercial/premios-parceiros, telas em components/comissoes. Teste: test:premios-parceiros.
- 26/12/2026 (PUBLICADO, PR 1319, sem migration): Comissão do vendedor no RH (components/rh/ComissaoVendedor.tsx, /api/rh/comissao, só Master): percentual único ou faixas, mês de início e dia do pagamento por empresa (configuracoes_gerais comissao_dia_pagamento:<empresa>). Mudar a regra só encurta a anterior (continua aprovada, com fim), para o mês dela ainda ser calculado. Rotina diária /api/comercial/comissoes/fechamento registra a comissão do mês fechado para aprovar e avisa o Master no sino; não aprova nem gera conta. Aprovar já sugere a data. Regras em lib/comissaoFechamento.ts e lib/comissaoPagamento.ts. Teste: test:comissao-rh.
- 26/12/2026 (PUBLICADO, PR 1318, migration 20261226160000 aplicada): Vendedor no orçamento (components/orcamento/VendedorOrcamento.tsx) em Novo orçamento, no cartão do Kanban e em Confirmar venda. Grava orcamentos.vendedor_id; ao confirmar a venda o banco liga o vendedor à obra, sem trocar quem já estava. Comissão usa o vendedor do orçamento vendido. Depois da venda não muda pelo orçamento. Comissão de arquiteto liberada (decisão do Francis), percentual por cadastro. Volta: deployment anterior e `drop trigger trg_orcamento_vendedor_v1 on orcamentos; drop trigger trg_venda_vendedor_obra_v1 on vendas_obras`. Teste: test:orcamento-vendedor.
- 26/12/2026 (sem migration): Endereço separado (components/system/EnderecoSeparado.tsx: CEP que preenche, tipo da via, rua, número) em Novo cliente, cadastro do Cliente 360 (cliente e obra), nova obra, fornecedor, orçamento de balcão e assistência. Mesmas colunas de antes; onde não há coluna de número ele segue junto em endereco ("Rua Tal, 220"). Ainda no formato antigo: Configurações › Empresa, prospecção, local de entrega do orçamento, romaneio e contramarco.
- 26/12/2026 (sem migration): Telefone se formata sozinho ao digitar, em todas as telas: (17) 99999-9999. Fica em components/system/UppercaseInputProvider.tsx + lib/telefoneMascara.ts, pelo rótulo do campo; não mexe em 0800, número com + ou com código do país, busca, nem no que já está gravado. Teste: test:telefone.
- 26/12/2026 (sem migration): RH › Cadastro de pessoas: endereço em campos separados (CEP opcional que preenche rua, bairro e cidade; tipo da via; nome da rua; número). No banco continua o texto único rh_pessoas.endereco, montado e lido por lib/rhEndereco.ts; endereço antigo só muda se alguém editar. Documentos pessoais (RG, CPF, CNH etc.) viram opções prontas no envio, gravadas como tipo "outro", e o cadastro ganhou o botão Enviar documentos. Teste: test:rh-endereco.
- 25/12/2026: testador do fluxo completo (feat/testador-fluxo-completo), ver CURRENT_STATE.md.
- 25/12/2026 (BRANCH feat/atendimento-fase1-20261225, NÃO PUBLICADO, migration 20261226100000 NÃO aplicada): Atendimento novo em /atendimento, ao lado do /whatsapp e com as mesmas permissões (só o Master vê a caixa inteira). Lista por dono, situação e ordem, ações em massa, equipes, prioridade, adiar, etiquetas, macros, filtros salvos, notas com @, respostas prontas com /, grupos e relatório (só Master). Guia: Chatwoot fora de enterprise/ (licenses/CHATWOOT-MIT.txt). Regras em lib/atendimentoCentral*.ts, rotas /api/atendimento/*, teste test:atendimento-central.
- 25/12/2026 (PUBLICADO em 26/12, PR 1314): WhatsApp particular: número só de envio, chat interno pelo WhatsApp, plantão com resposta ao cliente e vários dias sem atendimento. Testes: test:whatsapp-somente-envio, test:whatsapp-recesso e scripts/test-whatsapp-particular-banco.sh (Postgres local). O arquivo da função whatsapp-gateway do repositório estava atrás da versão 41 publicada (faltava o @apelido): o trecho foi trazido.
- 25/12/2026 (BRANCH feat/rh-ponto-lembrete-desligamento-20261225, NÃO PUBLICADO, migration 20261225200000 NÃO aplicada): WhatsApp › Configurações: Recesso e férias coletivas com primeiro e último dia e mensagem própria. Usa a rotina de minuto que já existe: uma mensagem por conversa no recesso inteiro, conversa vai para quem recebe fora do horário, e na volta o que ficou sem resposta vai para o principal. Desligado até o Master ligar. Teste: test:whatsapp-recesso.
- 25/12/2026 (BRANCH feat/rh-ponto-lembrete-desligamento-20261225, NÃO PUBLICADO, migration 20261225190000 NÃO aplicada): RH: cartão alimentação no cadastro; saída da empresa com data (rota /api/rh/desligamento: inativa, encerra o ponto e bloqueia o login só do ponto; não mexe no login do Atlas, só avisa); logins do Atlas sem cadastro no RH aparecem para cadastrar, ligar ou ignorar (rh_pessoas.usuario_id, rota /api/rh/logins). Atlas Ponto: lembrete no celular antes de cada batida e de novo se não bateu, enviado pela rotina de minuto da Vercel /api/ponto/lembretes, com chave própria criada pelo servidor (rh_ponto_chave_aviso) e /ponto-sw.js separado do /sw.js; não depende do computador do WhatsApp. Minutos por empresa em configuracoes_gerais (ponto_lembretes:<empresa>). Teste: test:rh-lembretes. O PR 1310 (férias e folgas) foi PUBLICADO em 25/12.
- 25/12/2026 (BRANCH feat/rh-ferias-folgas-20261225, NÃO PUBLICADO, migration 20261225160000 NÃO aplicada): RH › Férias e folgas: férias, folga, feriado, atestado e falta por dias inteiros, para uma pessoa (no cadastro dela) ou para várias de uma vez (tabela rh_afastamentos, rota /api/rh/afastamentos, regras em lib/rhAfastamento.ts). Na folha do ponto esses dias não esperam batida nem tiram hora; falta tira. Batida em dia parado é gravada e fica pendente. Em Ponto da equipe, dia de trabalho sem batida aparece em Pendentes para dizer o que foi. Almoço virou resultado no editor de horário. Teste: test:rh-afastamentos. O PR 1308 (horário por pessoa, turno em lote, alerta) foi PUBLICADO em 25/12.
- 25/12/2026 (BRANCH feat/rh-horario-dinamico-20261225, NÃO PUBLICADO, sem migration): RH › horário mais simples: um horário só para todos os dias (ou diferente por dia), com sai/volta do almoço e botão de salvar sempre à vista; no funcionário, "Horário só desta pessoa" ou "Usar um turno"; funcionário novo segue direto para o horário; ao salvar um turno escolhe-se quem participa (rota /api/rh/jornadas/lote, até 500); quem ficou fora da última mudança por turno aparece com Manter ou Alterar (lib/rhPendencias.ts, ficaramParaTras; manter grava um lançamento novo com o motivo "Horário mantido"). Atlas Ponto: o funcionário vê horas a mais ou a menos, dias esperando o RH e batidas faltando. Testes: test:rh-jornada, test:rh-pendencias.
- 24/12/2026: Backup completo INSTALADO no Mac do Francis: 12h e 20h pelo launchd (com.atlasone.backup), que abre o Terminal, porque só ele tem permissão na pasta do OneDrive; rotina em ~/.atlas-backup, senhas em ~/.atlas-backup.env, registro em ~/.atlas-backup/diario.log. Falta ensaiar a volta em projeto vazio e passar para o computador da empresa.
- 24/12/2026 (AINDA NÃO INSTALADO): Backup completo para uma pasta como o OneDrive em scripts/backup-completo (banco inteiro, arquivos, código com histórico e LEIA-ME para outro programador remontar). O /api/backup diário cobre só 11 tabelas. Login de teste (PR 1304) PUBLICADO 24/12, migration 20261224230000 aplicada.
- 24/12/2026 (NÃO PUBLICADO, migration 20261224230000 NÃO aplicada): Login de teste com prazo. Em Configurações › Usuários › Novo usuário escolhe-se "Teste" (horas ou dias, até 90 dias; Ponto, Chat da equipe, Sistema). O Master vê quanto falta, prorroga, encerra ou torna definitivo. Trava no servidor em lib/supabaseAdmin.ts (auth.getUser) e no banco (regra restritiva teste_prazo em cada tabela + atlas_conferir_acesso antes de cada pedido à API). Usuário comum não muda. Ver docs/ai-handoff/LOGIN_TESTE_20261224.md.
- 24/12/2026: Catálogo Feld: 238 desenhos de perfis em public/perfis/feld (produtos.foto_url aponta para o site) e cadastro de MG25-247, Y 343 e FC 244 (dados_origem.carga=feld-20261224). Backup das fotos: private.atlas_backup_20261224_fotos_feld.
## 2026-12-26 — Iniciar orçamento pelo card do Kanban

Botão no fim do card, tela de orçamento sob medida por esquadria e sugestões pelo histórico. Migration `20261226220000` (função só de leitura). Teste: `scripts/test-orcamento-sugestoes.cjs`.

## 2026-12-26 — CEP pelo GPS com nome de rua parecido

Rua "Olívia Groco Magion" (mapa) x "Olivia Croco Magron" (Correios): o CEP ficava vazio. Agora aparece como sugestão. Teste em `scripts/test-cep-faixa-20261213.cjs`.

## 2026-12-26 — PDF e áudio nos avisos de lei e nas metas

Tela para o Master ligar e definir o limite, roteiros falados e PDF do aviso de lei. Sem migration. Teste: `npm run test:voz-relatorios`.

## 2026-12-26 — Voz natural para relatórios (PR 1322)

Fila de geração de áudio com teto de gasto por empresa, conversão de WAV para MP3 e envio pelo número particular. Migrations 20261226200000 e 20261226210000. Teste: `npm run test:voz-relatorios`.

## 23/12/2026 — Atlas Ponto, primeira fatia em modo de teste (PUBLICADO 24/12, PR 1302)
- Batida só pela função `rh_ponto_registrar`: hora do banco, número sequencial por empresa, chave que evita batida dobrada. Gatilho impede alterar ou apagar marcação e decisão.
- Fora do local, sem GPS, GPS impreciso ou sem foto: grava e fica pendente. Não bloqueia, porque o Decreto 10.854/2021 (art. 31, § 2º) exige registro fiel e proíbe restringir o horário da marcação e exigir autorização prévia para hora extra. A norma lida não trata de restrição por local; por cautela, não há bloqueio.
- Tolerância por batida mais o limite de 10 minutos no dia (CLT, art. 58, § 1º). Decisão é registro novo, com o valor calculado no servidor.
- Foto por câmera ao vivo, sem campo de arquivo, em bucket privado com link de 60 segundos. Sem reconhecimento facial. GPS e foto vêm do aparelho e podem ser falsificados por quem souber: a conferência é humana.

- 23/12/2026 (PR 1295, PUBLICADO 23/12, sem migration): IA do setor no fim de cada setor também no menu do celular (antes só no computador); setores do celular abrem e fecham; trocar de setor com a tela da IA aberta troca o especialista; aviso claro quando falta permissão; conversa aparece antes da lista de especialistas no celular.
- 23/12/2026: RH: turnos por empresa, horário do colaborador com data de início, histórico e tolerância, contrato e documentos em bucket privado; ação rh.ponto.aprovar (PUBLICADO 23/12).
- 24/12/2026 (BRANCH feat/rh-pendencias-colaborador-20261224, PUBLICADO 24/12 no PR 1302, sem migration): RH › Cadastro de funcionários mostra o que falta em cada funcionário ativo (horário, contrato, CPF, telefone, endereço, cargo, setor, admissão, salário), com contagem e filtro "Só pendentes". Calculado em lib/rhPendencias.ts, nada é gravado. Primeiro horário: a data de início vem da última data futura lançada na empresa; sem nenhuma, fica em branco. Horário futuro aparece na lista como "A partir de".
- 24/12/2026 (PUBLICADO 24/12 no PR 1302, sem migration): Fechamento automático por falta de uso. Padrão 60 min no computador: avisa 2 min antes, sai só daquele aparelho e abre o login já na versão nova. Celular/tablet não saem por padrão, só recarregam se houver versão nova e nada digitado na tela. Sem internet nunca sai. O Master muda em Configurações › Empresa e Identidade (configuracoes_gerais, chave sessao_inatividade:<empresa_id>; 0 desliga). Regras em lib/inatividade.ts, teste npm run test:inatividade. As rotas /api/geocodificacao/* passaram a exigir login (use lib/fetchAutenticado). /api/resolver-login não aceita mais curinga na busca por nome. /api/integracoes/whatsapp/transcrever segue sem login de propósito: só aceita link assinado do armazenamento do WhatsApp e é chamada pela função whatsapp-gateway (a versão publicada dela difere do repositório; conferir antes de republicar).
- 24/12/2026 (PUBLICADO 24/12 no PR 1302, migration 20261224200000 aplicada): Arquivos do chat interno (bucket chat-anexos) passam a privados. chat_mensagens.anexo_url continua guardando o endereço fixo, que sozinho não abre; as telas usam useAnexosAssinados (lib/chatAnexos.ts) para gerar link de 1 hora, renovado com a conversa aberta. Só assina quem pode ler uma mensagem com o arquivo ou quem enviou. ORDEM: publicar o código primeiro, aplicar a migration depois. Volta: bucket public=true. Teste: npm run test:chat-anexos.
- 23/12/2026 (PR 1295, PUBLICADO 24/12 no PR 1302, sem migration): IA do setor no fim de cada setor também no menu do celular (antes só no computador); setores do celular abrem e fecham; trocar de setor com a tela da IA aberta troca o especialista; aviso claro quando falta permissão; conversa aparece antes da lista de especialistas no celular.
- 23/12/2026: RH: turnos por empresa, horário do colaborador com data de início, histórico e tolerância, contrato e documentos em bucket privado; ação rh.ponto.aprovar (NÃO publicado).
- 21/12/2026: Configurações › IA por setor: bloco "Limite de perguntas livres com IA por mês" (só Master; mostra o uso do mês; 0 desliga) pela rota /api/configuracoes/assistente-ia (grava configuracoes_gerais.assistente_ia_limite_mensal). Fluxo de caixa: venda balcão paga na hora (balcao_pagamentos de venda não cancelada, exceto boleto/a prazo, que já viram conta a receber) entra como realizado no dia da venda (id bal-…); cada entrada traz canal obra/balcão/outros e a tela tem o filtro "Origem da venda". Sem banco.
- 20/12/2026: Assistente do Cliente 360 ganhou: etapa da obra (mesma regra da Central: financeiro, compras, produção, instalação + coluna do Kanban central; sem venda mostra a coluna do Kanban comercial), prazo de entrega (obra.previsao_entrega ou orçamento.prazo_entrega_dias contado da venda), vidros pedidos (pacote técnico vigente + etapas da cotação) e tipologias da obra. Código de perfil/acessório citado ("Sul 008", "L-715") filtra perfis, barras, acessórios, cortes e plano (lib/assistenteObra.ts codigosCitados). Pergunta livre vai para a IA só para o Master, com limite mensal por empresa (configuracoes_gerais.assistente_ia_limite_mensal, padrão 100; contexto ai_interacoes 'assistente:cliente360'), usando só dados do Atlas (lib/assistenteObraIA.ts). IA por setor: link "IA do <setor>" em Comercial, Compras, Engenharia, Financeiro, Produção, RH e Assistência no menu lateral → /atlas-ia/especialistas?modulo=…; "IA geral do Atlas" na tela de especialistas encaminha pela palavra-chave ao especialista certo (lib/ai/roteadorSetor.ts, sem custo). Perguntas "como faço / passo a passo" respondem com o processo do Atlas Academy (lib/ai/academyProcesso.ts, sem IA; publicado para todos, rascunho só Master/gerente) com botão de PDF. Teste: npx tsx scripts/test-assistente-setores-20261220.ts. Sem banco.
- 17/12/2026: W.Vetro versão nova após conferência (versao_pendente), Marcar como vendido no Cliente 360, sincronização reconsulta orçamentos ligados, filtro/busca do Kanban comercial estáveis. Ver docs/ai-handoff/WVETRO_VERSAO_NOVA_VENDIDO_20261217.md.
- 17/12/2026: Assistente do Cliente 360 visível: botão saiu de trás do botão verde do chat (fica acima dele, z-81; painel z-90) e aparece também na tela de escolher a ação do cliente (/clientes/identificar). Sem banco.
- 17/12/2026: Assistente do Cliente 360 (botão "Assistente" no painel do cliente), sem IA e sem custo: entende perguntas comuns por palavras-chave (lib/assistenteObra.ts) e responde com dados do Atlas pela rota /api/clientes/[id]/assistente, respeitando as permissões do Cliente 360 (financeiro, orçamentos/vendas; CMV exige vendas + financeiro). Perguntas: em aberto, último pagamento, datas de pagamento, recibo (links para /financeiro/recibo/receber/{id}), primeiro orçamento/lista, quilos de perfil e lista de compra (Barras do W.Vetro), acessórios e perfis com código (filtra pela tipologia citada), lista de corte e plano de corte (otimizador do Atlas) com PDF/Excel (lib/exportarRelatorio), sobras e CMV previsto + lançado. Voz pelo reconhecimento de fala do navegador (grátis). Seletor de orçamento; padrão = último vendido/importado. Teste: npx tsx scripts/test-assistente-obra-20261217.ts. Sem banco.
- 17/12/2026: Compras › Entrada de NF › Cadastrar novo produto: categorias "Produto pronto" e "Insumo" na lista (antes só Acessório/Perfil/Produto/Outro). Sem banco.
- 17/12/2026: Estoque + balcão (migration 20261217200000, aplicada; backup em backup.estoque_balcao_funcoes_20261217 e backup.estoque_saldos_20261217): (1) Balcão vende sem saldo no local do caixa com aviso (confirmação na tela e linha vermelha no carrinho) e DÁ BAIXA, deixando o saldo negativo (movimento de saída com a observação 'sem saldo suficiente — conferir'). Outras unidades seguem como antes (aguardando estoque). Bloqueio continua pela configuração balcao_permitir_venda_sem_estoque / produtos.permite_venda_sem_estoque. Constraint estoque_saldos_reserva_valida aceita físico negativo (reserva ≤ físico positivo). Recebimento de NF sobre saldo negativo recalcula o valor a partir do que sobra positivo. (2) Cadastro › Produtos › botão Estoque: mostra saldo por local e grava a quantidade que existe agora (saldo inicial/contagem), com custo e motivo opcionais; movimento tipo 'ajuste' (origem ajuste_manual). Rota /api/estoque/ajuste (permissão de Estoque), RPC ajustar_estoque_produto (só service_role). (3) Categoria 'Insumo (PU, silicone, fita...)' entre as principais.
- 17/12/2026: Cadastro › Produtos: botão "Duplicar" em cada produto (quem pode criar produto: Master ou quem tiver a permissão de criar em Cadastro › Produtos). Abre o formulário de novo produto com tudo copiado (nome, descrição, categoria, medidas, linha, cor, preço, fiscais e foto) e código novo livre (PL65 → PL66; sem código no original, fica em branco). Salva como item novo; o original não muda. Pensado para produtos prontos (porta/janela padrão) que só mudam a medida. lib/produtoCodigo.ts; teste: npx tsx scripts/test-produto-duplicar-20261217.ts. Sem banco.
- 17/12/2026: Atlas Chat como aplicativo (/atlas-chat/app) com abas Clientes (WhatsApp) e Equipe (chat interno) separadas, sem o menu do Atlas Sistema. Ver docs/ai-handoff/ATLAS_CHAT_APP_20261217.md.
- 17/12/2026: Regras automáticas do número principal do WhatsApp (repasse sozinho ao reserva após o prazo, fora do horário com mensagem automática e responsável de fora de hora, devolução na abertura), configuráveis por empresa. Regra permanente "pronto para vender" no CLAUDE.md. Ver docs/ai-handoff/WHATSAPP_REGRAS_AUTOMATICAS_20261217.md.
- 16/12/2026: Relatórios do Financeiro em Financeiro › Relatórios (/financeiro/relatorios): contas a pagar/receber, por fornecedor/cliente, fluxo por dia, pagamentos e recebimentos feitos, por categoria, por centro de custo, cheques e boletos; exporta PDF, Excel e impressão. Item Relatórios no menu de Produção, Engenharia, Compras e Assistência. Ver docs/ai-handoff/FINANCEIRO_RELATORIOS_20261216.md.
- 16/12/2026: Cheques e boletos a compensar no recebimento do cliente (igual ao banco): dinheiro/PIX baixam na hora; cheque (dados + fotos frente/verso) e boleto (vencimento + PDF) ficam em aberto e só baixam quando o financeiro confirma "Compensou" em Financeiro › Cheques e boletos. Avisos de depositar/conferir extrato, previstos no Fluxo de Caixa. Ver docs/ai-handoff/FINANCEIRO_CHEQUES_20261216.md (migration 20261216150000, aplicada).
- 16/12/2026: Clone W.Vetro › Simular medida ganhou quantidade de esquadrias, perda por corte, sobra aproveitável e **plano de corte** (barras com os cortes desenhados, aproveitamento %, lista de compra de barras) usando lib/aproveitamentoPerfis (best-fit). Barra pelo cadastro do produto; sem cadastro calcula com 6.000 mm e avisa. lib/cloneWvetroPlano.ts (puro, testado).
- 16/12/2026: Clone W.Vetro aprende nº de módulos, fixação em degraus e medida fixa (lib/cloneWvetro.ts; seletor de módulos no Simular; sem migration). Peças iguais 89,9% → 94,7% em 1.497 itens.
- 16/12/2026: Clone W.Vetro v1 (/engenharia/clone-wvetro, menu Engenharia, Master e gerente). Aprende fórmulas de corte de perfis, medidas de vidro e quantidades de acessórios a partir dos itens W.Vetro já importados (pacotes_tecnicos.snapshot_itens: largura/altura + wvetro_composicao), agrupa peças condicionais em "opções" (ex.: contramarco, arremate), testa nos próprios orçamentos e compara peça por peça (clone x W.Vetro). Preço sugerido = custo W.Vetro (perfil por metro, vidro por m², acessório por unidade), pendente até o Master validar. Tabelas novas clone_wvetro_tipologias/componentes e RPCs clone_wvetro_amostras/disponiveis (só service_role), migration 20261216010000 aditiva. Nada altera orçamento, produto ou preço em uso. Teste: npm run test:clone-wvetro.
- 15/12/2026: Kanban › Orçamento › Cliente e local da obra: botão "Compartilhar localização" ao lado de "Abrir rota no mapa". Celular: menu de compartilhar do aparelho; computador: copia a mensagem e abre o WhatsApp Web. Mensagem com obra, cliente, endereço e o mesmo link de rota (lib/enderecoObra.ts › mensagemCompartilharLocalizacao). Sem banco. Teste: scripts/test-kanban-compartilhar-localizacao-20261215.cjs.
- 15/12/2026: Atlas Academy v1 (/academy, tabelas academy_*, migration 20261215110000_atlas_academy_v1).
- 13/12/2026: Perfil Acesso total (gerente, sem excluir) + historico de alteracoes por setor (/historico). Ver docs/ai-handoff/ACESSO_TOTAL.md.

## 2026-12-13 — Teste automático das telas principais
- `scripts/test-telas-principais.cjs` (`npm run test:telas-principais`): abre login, Obras, Orçamentos, Kanban, Prospecção, Metas, Comissões, Contas a pagar, Fluxo de caixa, DRE e Histórico como master, acesso_total e funcionario; falha se a tela ficar em branco, mostrar erro do Next ou gerar erro de JavaScript.
- Supabase e /api são simulados no navegador (nada real é lido/gravado). Roda no CI (build-validation.yml) depois do build. Para nova tela principal, adicionar em TELAS.
## 2026-12-12 — Meta geral

- 13/12: Metas: controle de visitas — contam automaticamente (foto + localização/endereço), duplicadas (mesmo vendedor/dia, <30 m ou mesmo endereço) são ignoradas, e o Master pode rejeitar/restaurar com motivo (metas_visitas_validacao + hist). Lista em Metas › Meta individual › Visitas do período.

- 13/12: Metas: relatórios quinzenal (dia 15) e fechamento do mês anterior (dia 1º), com dia/hora editáveis e liga/desliga próprios (colunas em metas_relatorios_config; modo em metas_relatorios_envios), PDFs por período (pdfPeriodo) para destinatários e vendedores, prévia no painel. Só rodam com a "Programação ativa" ligada.

- 13/12: Metas: vendedor do orçamento (orcamentos.vendedor_id + histórico; precedência: escolhido pelo Master > vínculo da obra > quem abriu, se for vendedor com meta; transferir move a meta) e nova tela /crm/relatorios (Comercial › Relatórios) com período livre, visitas/orçamentos/vendas/conversão/meta do mês por vendedor, CSV e impressão.

- 13/12: Metas: validação de vendas pelo Master (tabelas metas_vendas_validacao e _hist, RPC metas_vendas_validar com histórico). Venda validada passa a contar com o vendedor e o valor final informados; sem validação, vale o vínculo da obra como antes.
- 13/12: Metas: horário do envio editável (config.hora, padrão 08h; cron roda de hora em hora e só envia na hora configurada), taxa de conversão financeira na tela e no PDF gerencial, reenvio de falhas do dia.

- 13/12: Metas: destinatários avulsos do relatório geral (nome + WhatsApp, tabela metas_relatorios_contatos, sem precisar ser usuário) com botão "Enviar teste" pelo canal principal conectado.

- 13/12: Metas dividido em abas "Meta geral" (meta geral, destinatários/dias do relatório, acesso gerencial) e "Meta individual" (só vendedores adicionados pelo Master na tabela metas_comerciais_vendedores; inativar não exclui usuário).

lerMetaGeral/salvarMetaGeral em lib/metasSupabase.ts, rota /api/comercial/metas/geral e bloco "Meta geral da empresa" na tela.

## 2026-12-12 — PDFs de metas

lib/metasPdf.ts, lib/metasPdfEnvio.ts, PUT/POST em /api/comercial/metas/relatorios/config e botões na tela /crm/metas.

## 2026-12-12 — Relatórios de metas

lib/metasRelatoriosServer.ts, rotas /api/comercial/metas/relatorios(/config), seção na tela /crm/metas e link Metas no Comercial.

## 2026-12-12 — Metas comerciais reais

Adaptador Supabase, rota, tela /crm/metas e migration aditiva sobre o motor do #1178; corrigido erro de TypeScript da prévia.

## 2026-12-11 — Metas comerciais #1177

Implementação inicial #1177: cálculo, filtros por vendedor, deduplicação, visitas GPS/endereço com foto, conversões e progresso; testes unitários aprovados.

## 2026-11-25 — Orçamento e registro de venda exclusiva de contramarcos (LOCAL)

Criar/importar posições, reutilizar rascunho ao conferir a medição, receita técnica e consumo líquido, catálogo com fotos, preço unitário informado, proposta A4, aceite, registro comercial e cancelamento motivado; isolamento/versão, testes PGlite e Chromium simulados. Migrations não aplicadas. Integração nativa de financeiro/produção e homologação Supabase real pendentes.

## 2026-11-24 — Dados independentes da obra (contramarcos, branch local)

Identificação por visita, GPS, fotos privadas, nova medição independente, histórico com nome da obra, integração aos relatórios e regras de autorização/versionamento. Migration candidata aditiva, não aplicada. Conversão comercial e validação em homologação pendentes.

## 2026-11-24 — Conferência de contramarcos (branch local)

Seleção de orçamento não vendido exclusiva para contramarcos no Cliente 360, referência dimensional pré-preenchida, confirmação de medidas e folgas, relatório de conferência A4 separado de corte, ajuste de layout e regra geral de responsividade. Sem publicação ou migração. Próximos incrementos e homologação em NEXT_TASK.md.

## 2026-11-18 — Módulo Processos da Empresa, primeiro editor documental isolado
- Rota independente `/processos` com organogramas, fluxogramas, múltiplos processos por setor, quadrinhos arrastáveis, setas rotuladas, procedimentos escritos e imagens comprimidas.
- Rascunho em `localStorage` por Master com cópia JSON; sem banco, sem automações de produção, com nova entrada aditiva Master na navegação, somente na branch. Branch de desenvolvimento não publicada; detalhes em `docs/processos-empresa-editor-v1.md`.

## 2026-11-03 — Deduplicacao de clientes (isolada, nao publicada)
- Busca remota contextual de clientes com estatisticas no orcamento rapido e balcao, gestao inline permitida, confirmacao e motivos.
- Permissao `mesclar` explicita, RPC transacional candidata para homologacao com origem preservada inativa e atualizacao de vinculos operacionais por empresa, auditoria e comparacao de timestamps/CPF.
- Consultas de origens unificadas no Cliente 360 e bloqueio de reativacao da origem. Relatorio paginado de unificacoes e CSV/print. Testes estaticos e TypeScript aprovados; banco nao alterado.

## 2026-11-03 — Corrigir vínculo cliente/obra diretamente no Kanban Comercial

- Novo formulário recolhível na área Cliente e local da obra do modal: pesquisa, seleção do cadastro correto, comparação de origem/destino, seleção de obra de destino, justificativa e confirmação explícita pelo Master.
- API `app/api/kanban/comercial/trocar-cliente/route.ts` com validações server-side de empresa, role, dependências e versão, atualização condicional somente do vínculo e auditoria. A obra anterior permanece no cadastro antigo sem movimento automático.
- `scripts/test-kanban-troca-cliente.cjs`: caso duplicado Valdinei, prévia sem gravação, permissão Master, bloqueio de financeiro e obra errada, concorrência, preservação de valores/fotos/anexos e histórico. Não exige migração SQL.

## 2026-11-03 — Sincronização por número W.Vetro

- API autenticada para prévia e confirmação, busca por número exato, seleção de Cliente 360 existente ou criação explícita por Master e proteção contra troca de cliente.
- Botão na aba Orçamentos do Cliente 360, tela dedicada com origem, itens, valor, situação e avisos. Reuso de `candidatos-cliente` sem alterar seu funcionamento.
- Teste isolado `scripts/test-wvetro-sincronizar-numero.cjs`, cobrindo os dois números, divergência, bloqueio e nenhuma escrita de prévia.

## 2026-10-24/25 — Prévia do Kanban Geral e planejamento de instalação (somente branch isolada)

- Rotas React com oito colunas, modo TV, painel lateral e pedidos separados sem duplicar projeto; leitura de vendas, compras, produto/imagem, ordens e instalação por API autenticada Master.
- Relatório de capacidade: calendário, metas financeiras, gráfico, simulação e RPCs de agendamento/alteração de metas auditadas e Master-only.
- Migrações aditivas 20261025030000 e 20261025031500 geradas mas NÃO aplicadas em qualquer banco. HTML local sem credenciais em http://localhost:4017/atlas-visao-geral-preview.html.
- Testes scripts/test-visao-geral-etapas.cjs e scripts/test-instalacao-capacidade.cjs passam, TypeScript passa; ainda há validação com banco isolado e usuário antes de qualquer publicação.

## 2026-10-24 — Visão Geral de Projetos: regras e Kanban configurável (isolado)

- Definidas etapas semânticas de venda a encerramento, agrupadas em seis colunas editáveis e sem modificar os sistemas operacionais.
- Implementado lib/visaoGeralProjetos.ts com projeção de fase, validação de configuração, transferência de critérios ao excluir, prazo em dias corridos por coluna e alertas com falta de prazo explícita.
- Validação local com testes, TypeScript e release:check concluída usando somente configuração fictícia de build, sem banco real.
- Adicionados documento docs/visao-geral-projetos-v1.md e regressões scripts/test-visao-geral-etapas.cjs. Somente protótipo de domínio: sem UI, migration, escrita em banco, PR ou deploy.

## 2026-10-22 — CMV compra/correção com fornecedor oficial

- Integração incremental de `FornecedorCmvCampo` em `components/clientes/VendaCmvPainel.tsx`: duas entradas, `Adicionar compra` e `Corrigir lançamento existente`. Não muda APIs, payload de CMV, valores, documentos, anexos ou histórico.
- Melhoria da edição de fornecedor: identifica nomes antigos, IDs distintos de campos e modal de cadastro sem submit acidental da compra.
- Adicionado `scripts/test-cmv-fornecedor-cadastro.cjs` com testes estruturais para garantir integração nas telas corretas, preservação do legado, permissões e proteção contra duplo envio.

## 2026-10-22 — CMV: campo de fornecedor com cadastro completo (prévia isolada)

- Adicionado `components/clientes/FornecedorCmvCampo.tsx`: autocomplete reutilizando Fornecedores, seleção por nome, pesquisa por documento e cidade, modal com cadastro completo, validação dos obrigatórios, permissão e prevenção de CPF/CNPJ duplicado.
- Integrado somente a `VendaCmvRecebimentos.tsx`, preservando todo o formulário, anexos, cálculo de custo e bloqueios de confirmação. Gravação do fornecedor novo usa a função existente `criarFornecedor`; não há gravação automática de recebimento ou custo.
- Não houve alteração em produção, banco, rotas de API ou compra. TypeScript e testes locais CMV aprovados. Build completo requer configuração de ambiente isolado.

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

## 2026-10-17 — Pedido de Orçamento: obra/endereço OU GPS obrigatório (isolada, sem deploy)

- Captura GPS existente preservada e ampliada com coordenadas manuais, confirmação explícita Sim/Não e navegação no mapa.
- Seleção de obra existente por cliente e preenchimento automático; ID salvo nos rascunhos/offline; não altera cadastro pessoal do cliente.
- Validação de obra obrigatória + rua/número OU coordenadas confirmadas no formulário e serviço de gravação.
- Feedback salvo nas observações sem apagar texto histórico; GPS rejeitado não é usado para navegação. Segurança: obra existente só se pertencer ao cliente selecionado.
- Página da obra passou a exibir link para traçar rota com GPS ou endereço.
- Não houve mudança de schema, migração, publicação ou execução sobre base de produção.

## 2026-10-12 — Separação de Materiais (candidata local)

- Implementado quadro de conferência por unidade da Medição Final aprovada (inclusive parcial), sem misturar itens não medidos.
- Criados menu, painel, API autenticada com permissão do setor e migration multitenant com RLS, guard de aprovação e auditoria imutável.
- Estados independentes: aguardando, pendente (comentário obrigatório), separado com todos os materiais conferidos.
- Ligação a pacotes técnicos individuais, falha fechada para itens sem pacote ou com `item_ref` duplicado; assinatura técnica invalida conferência obsoleta.
- Sincronização do Kanban expandida para medições parciais; card da obra expõe apenas unidades aprovadas.
- Build/TypeScript e testes de integração local aprovados. Migration e deploy não realizados.

## 2026-10-04 — Assistente IA supervisionado no WhatsApp

- Criado controle de autonomia do WhatsApp com três modos: Observando, Sugerindo e Automático.
- Configuração é feita pelo Master e pode variar por número conectado.
- Multicanal existente foi preservado: visualização continua separada por número; somente conhecimento empresarial validável é compartilhado.
- Canal pessoal usa classificação Empresa/Pessoal/Dúvida; conteúdo pessoal é excluído do aprendizado empresarial.
- Aprendizados detectados em conversas entram em `ai_aprendizado_entradas` / `ai_aprendizado_candidatos` e exigem validação antes de virar memória oficial.
- Sugestões aparecem na própria conversa e podem ser usadas/editadas ou rejeitadas; decisões alimentam métricas de qualidade.
- Atendimento automático exige autorização explícita por canal, confiança alta e classificação de resposta segura.
- Criadas tabelas internas `atendimento_whatsapp_ia_config`, `atendimento_whatsapp_ia_canais`, `atendimento_whatsapp_ia_observacoes` e `atendimento_whatsapp_ia_sugestoes`, protegidas por RLS e sem acesso direto do cliente.
- Nova tela `/administracao/ia/whatsapp` e API `/api/integracoes/whatsapp/ia`.
- Gateway QR atualizado e publicado como Edge Function versão 18.
- Estado inicial mantido em Observando; nenhum canal liberado para resposta automática.
- TypeScript e build completo aprovados (131 rotas/páginas).

[Reading 397 lines from start (total: 397 lines, 0 remaining)]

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
# IMPLEMENTATIONS.md — Atlas One

## 2026-08-30 — Filtro de produtos ao criar necessidade no Compras 360

- adicionados filtros rápidos de catálogo para Todos, Perfis, Acessórios, Vidros, Produto pronto e Outros;
- filtro classifica os produtos pela categoria já cadastrada e preserva a opção de necessidade digitada manualmente;
- o produto selecionado é desvinculado ao escolher uma categoria incompatível, evitando registrar uma necessidade com filtro visual incorreto;
- nenhuma migration, dado mestre, preço, estoque ou regra de compra foi alterado.

---

## 2026-08-30 — Compras 360 integrado à versão atual do Atlas

- substituída a antiga tela inicial de Compras pela Central Compras 360 sem remover as rotas de NF, recebimento, estoque e financeiro;
- criado fluxo visual de necessidade, cotação, aprovação, pedido, espera de entrega e recebimento;
- adicionada comparação de fornecedores por preço, frete, total, prazo e condição de pagamento;
- adicionada escolha persistida da cotação vencedora e bloqueio de aprovação enquanto nenhuma cotação estiver selecionada;
- reutilizados cadastros reais de produtos e fornecedores e histórico do último custo observado em NF;
- mantida a regra de que `Recebido` no planejamento não movimenta estoque; somente a conferência da NF gera entrada física;
- API autenticada valida dados, sequência de status e vínculo entre necessidade e cotação;
- página adaptada à contenção global de largura para funcionar no celular sem extravasamento horizontal;
- migration do Compras 360 alinhada à versão já registrada no Supabase (`20260828180539`);
- restaurados do histórico Git os 26 arquivos de migrations que já estavam aplicados em produção, mas haviam ficado ausentes da `main`.

---

## 2026-08-30 — Menu mobile claro

- gaveta lateral móvel alinhada ao visual claro já aprovado na Home do Atlas;
- fundo branco, bordas suaves e textos/ícones escuros com contraste maior;
- campo de pesquisa e botão de fechar convertidos para superfícies claras;
- seleção azul preservada para indicar a rota atual;
- permissões, grupos, busca, navegação e acessos administrativos preservados;
- nenhuma migration, tabela, dado ou regra operacional alterada.

---

## 2026-08-29 — Correção global de telas estourando no celular

- corrigida a largura do documento, shell e superfície principal para respeitar o viewport móvel;
- adicionados limites responsivos aos containers internos sem remover a rolagem vertical;
- textos longos, campos e imagens passaram a respeitar a largura disponível;
- Central de Compras ajustada especificamente após evidência enviada em iPhone;
- cards de resumo e atalhos ganharam `min-width: 0`, quebra de texto e ícones sem compressão;
- tabelas largas preservam a rolagem horizontal dentro do próprio componente;
- cache local corrompido do Next.js foi isolado e reconstruído;
- build completo aprovado com TypeScript e geração das 90 rotas;
- nenhuma migration, tabela, permissão ou regra operacional foi alterada.

---

## 2026-08-28 — Navegação completa no celular

- criada barra inferior mobile com Início, Kanban, Compras, Favoritos e Menu;
- substituído o botão flutuante de Favoritos que cobria parte dos indicadores;
- criada gaveta lateral azul-marinho com a navegação operacional agrupada por área;
- adicionada pesquisa de módulos, setores e configurações dentro do menu;
- Administração e Configurações permanecem visíveis somente para o usuário master;
- setores ativos adicionais respeitam o mapa de permissões do usuário;
- itens fixos relacionados a setores ocultos deixam de aparecer nos atalhos rápidos quando existe associação de rota;
- extraída a lista administrativa compartilhada para evitar divergência entre desktop e mobile;
- build local completo aprovado com TypeScript e geração das 90 rotas;
- nenhuma migration, tabela ou regra operacional alterada.

---

## 2026-08-28 — Atlas Visual V2

- nova identidade visual global inspirada na Central de Compras aprovada por Francis;
- sidebar compacta azul-marinho com item ativo azul e marca Atlas One;
- fundo geral mais claro, superfícies brancas e hierarquia tipográfica mais suave;
- Home reorganizada com cabeçalho executivo, atalhos e indicadores no topo;
- painéis operacionais da Home clareados por uma camada CSS isolada;
- títulos contextuais adicionados para Compras 360, Cadastros 360, Estoque, Assistências e Engenharia;
- screenshot real do celular revelou compressão no cabeçalho e excesso de altura na primeira tela;
- topbar mobile reduzido para 60 px, com contexto legível e ações compactas;
- hero mobile compactado e placeholder de logo ocultado no celular enquanto não existir logo cadastrado;
- atalhos e indicadores reorganizados em duas colunas no mobile;
- extravasamento horizontal bloqueado na superfície principal;
- lógica, permissões, rotas e banco preservados;
- build local completo reaprovado com TypeScript e 90 rotas após a correção mobile.

---

## 2026-08-28 — PR #281 — Filtro do Kanban por período e tipo de data

- substituído o filtro de dia único por intervalo inclusivo `De` / `Até`;
- adicionada escolha entre `kanban_entrada_em` e `coluna_atualizada_em`;
- mantido fallback de entrada para `created_at` apenas para compatibilidade legada;
- data de entrada agora é renderizada diretamente no card React;
- removida a leitura duplicada do Supabase e a injeção da data por manipulação do DOM;
- consulta principal do Kanban exclui explicitamente balcão e preserva registros legados com `modo_entrada` nulo;
- tipo `OrcamentoRapido` atualizado com `kanban_entrada_em`;
- build local completo aprovado;
- Build Validation #643 aprovado e preview Vercel `READY`;
- base validada: 49 cards do Kanban, 49 com entrada, 49 com movimentação e 0 balcão indevido.

---

> Histórico anterior preservado integralmente em `docs/ai-handoff/archive/2026-08-23-pre-pr258-IMPLEMENTATIONS.md`.

## 2026-08-28 — Cadastros 360 por usuário

- renomeada a Central de Cadastros para Cadastros 360;
- adicionado Clientes à central, apontando para a base única existente;
- criada configuração individual dos cards visíveis por usuário;
- integrada a seleção à criação e edição de usuários;
- preservado acesso total do Master e compatibilidade dos funcionários existentes;
- build local completo aprovado com 90 rotas.


## 2026-08-26 — Balcão fora do Kanban + data fixa de entrada> Histórico anterior permanece no Git e em `docs/ai-handoff/archive/`.

## 2026-08-27 — Novo Orçamento: 3 entradas + catálogo completo de tipologias — PR #280
Implementado em `/orcamento/novo`:
- três entradas principais: `Orçamento Obra`, `Novo Orçamento Sob Medida` e `Venda Balcão`;
- `Orçamento Obra` exibe o catálogo completo de tipologias, com busca em tempo real, filtro por categoria e linha;
- linha é apenas filtro: sem linha selecionada, todas as tipologias ativas ficam visíveis;
- removido o limite visual de 40 cards;
- seleção inicial de tipologia continua sendo repassada ao formulário de orçamento;
- Venda Balcão permanece fora do Kanban de obra.

A tabela `tipologias` já continha 122 tipologias, porém o campo `categoria` aceitava apenas `porta` e `janela`. A migration `20260827171516_tipologias_categorias_completas_v1.sql` ampliou a classificação sem apagar tipologias e redistribuiu os registros em famílias reais: porta, janela, módulo fixo, fachada, box, painel/ripado, ACM, cobertura/clarabóia, contramarco/arremate, espelho, portão/grade, guarda-corpo/corrimão, vidro, tela mosquiteira e outros.

Validação desta rodada:
- Build Validation #620: success;
- Supabase Database Control #343: success;
- Vercel Preview do HEAD `bd9597fb3462b83bfe54c80381067b4c96ed3bae`: READY;
- `/orcamento/novo`: HTTP 200.

---

## 2026-08-27 — Precificação técnica do orçamento — PR #280

Criadas:
- `/orcamento/precificacao`;
- `/orcamento/[id]/precificacao`;
- `lib/orcamentoPrecificacao.ts`;
- `orcamento_precificacao_componentes`;
- `orcamento_item_precificacao`;
- `catalogo_custos_tecnicos`.

Funcionalidades:
- margem geral e individual por item;
- cobrança de sobra geral/individual;
- sobra cobrada somente a custo, sem margem;
- geração de componentes a partir do pacote técnico;
- custo de perfil por peso/comprimento quando cadastro permite;
- custo de produto/catálogo ou pendência explícita;
- custos extras de mão de obra, instalação, deslocamento, frete, pintura, terceiros, consumíveis e outros;
- edição do custo no orçamento;
- opção de salvar custo corrigido no catálogo;
- `custo_otimizado`, `custo_sobra_cobrada` e snapshot de otimização no orçamento.

Migration:
- `20260827020901_orcamento_margem_sobra_otimizacao_v1.sql`;
- `20260827021039_orcamento_precificacao_componentes_catalogo_v1.sql`.

---

## 2026-08-27 — Pacote técnico + aproveitamento + estoque + compra — PR #280

Criada rota `/obras/[id]/materiais` e navegação da Obra.

Estruturas:
- `pacotes_tecnicos`;
- `pacote_tecnico_materiais`;
- `pacote_tecnico_barras`;
- `pacote_tecnico_cortes`;
- `pacote_tecnico_separacoes`;
- `pacote_tecnico_compras`;
- `estoque_sobras_perfis`.

Fluxo implementado:
`Necessidade → otimização de barras → separação de estoque/sobra → compra final`.

A operação permite ajuste manual com justificativa, separação de barra inteira, reserva de retalho, desfazer separação e recalcular o faltante a comprar.

`Projeto conferido` passa a gerar o pacote técnico automaticamente quando o fluxo é concluído pela interface.

Migration:
- `20260827015657_material_planejamento_aproveitamento_estoque_v1.sql`.

---

## 2026-08-27 — Produção e Instalação com gates — PR #280

Produção passa a trabalhar com ordens vinculadas a Cliente/Obra/Venda.

Gate de esquadria:
- Medição Final aprovada;
- Perfis `Liberado`;
- Acessórios `Liberado`;
- Outros `Liberado`.

O card de Produção é sincronizado com as ordens e não aceita movimento manual incompatível.

Gate de Instalação:
- todas as ordens não canceladas concluídas;
- Vidros `Liberado`.

A automação `Produção concluída → Instalação` está ativa. Instalação nasce com fluxo `Agendada → Em instalação → Concluída` e o fechamento conclui a Obra.

Migrations:
- `20260827012106_producao_ordens_vinculadas_revisoes_v1.sql`;
- `20260827013630_fluxo_producao_instalacao_gates_v1.sql`.

---

## 2026-08-27 — Overrides, versionamento e restauração de Tipologias — PR #280

Criadas:
- `orcamento_item_componentes_overrides`;
- `engenharia_tipologia_formulas_historico`;
- rota `/engenharia/historico-tipologias`.

Regras:
- alteração só no orçamento não mexe na tipologia mestre;
- alteração definitiva de perfil/acessório exige master + justificativa;
- alteração técnica relevante incrementa versão;
- restauração cria nova versão baseada na histórica, sem apagar versões anteriores;
- tipologia pode ser duplicada para desenvolvimento sem alterar original.

Migration:
- `20260827021551_orcamento_override_historico_tipologia_v1.sql`.

---

## 2026-08-27 — Normalização de comprimento de barra

Foi identificado que vários perfis possuíam `tamanho_barra_mm_origem` válido, mas `tamanho_barra_mm` operacional nulo.

Migration `20260827023133_produtos_backfill_tamanho_barra_origem_v1.sql` copia o valor de origem somente quando o operacional está vazio, sem sobrescrever cadastro já definido.

---

## 2026-08-26 — Cliente 360 + Motor de Automações — PR #280

Implementado:
- Central 360 e Andamento;
- múltiplas Obras por cliente;
- Financeiro único com recebimentos/alocações por obra;
- fluxo Venda confirmada → Financeiro + Conferir Projeto;
- Projeto conferido → Medição + Perfis + Acessórios + Outros;
- Medição aprovada → Vidros + MEE;
- motor configurável `workflow_automacoes` + auditoria `workflow_execucoes`;
- tarefas/notificações reaproveitam o sistema existente;
- cards carregam cliente/obra/responsável/contexto;
- venda fechada preservada em `vendas_obras` e base de revisões em `venda_obra_revisoes`;
- Balcão rápido permanece fora do workflow de obra.

Validação transacional anterior com ROLLBACK confirmou idempotência do fluxo até Medição aprovada e ausência de registros temporários.

---

## Validação técnica da rodada

HEAD anterior de código `22fa0bf81e5ab8132e2b46808a67412dbee81585`:
- Build Validation #605: success;
- Supabase Database Control #328: success;
- Vercel Preview: READY;
- `/orcamento/precificacao`: HTTP 200.

HEAD atual `bd9597fb3462b83bfe54c80381067b4c96ed3bae`:
- Build Validation #620: success;
- Supabase Database Control #343: success;
- Vercel Preview: READY;
- `/orcamento/novo`: HTTP 200.

PR #280 continua draft e sem merge.

## 2026-09-01 — Explorador de tipologias da base técnica W.Vetro

Implementado por agente de IA (Claude), branch `feat/wvetro-explorador-tipologias-v1`,
sobre `main` já com PR #306 (correção da carga histórica) mesclada.

Adicionado:
- `GET /api/integracoes/wvetro/base-tecnica/tipologias` — lista de referências de
  tipologia com resumo agregado (total, vinculadas ao Atlas, com imagem, com/sem
  composição, com receita oficial).
- `GET /api/integracoes/wvetro/base-tecnica/tipologias/[id]` — detalhe de uma
  referência: dados da tipologia, componentes (perfil/acessório/vidro) com
  código Atlas/W.Vetro, cor, NCM, unidade, quantidade min/max/média, medida
  min/max, custo min/max/último, venda min/max/último, posições, cortes e
  vínculo com produto Atlas; variáveis observadas; receitas técnicas oficiais
  ativas em `engenharia_tipologia_formulas_corte` para a tipologia.
- `/configuracoes/integracoes/wvetro/base-tecnica/tipologias` — tela Master de
  listagem com busca e filtros (sem composição, sem vínculo, sem imagem, com
  receita oficial).
- `/configuracoes/integracoes/wvetro/base-tecnica/tipologias/[id]` — tela de
  detalhe por tipologia (imagem, linha, modelos, perfis, acessórios, vidros,
  ocorrências, custos, componentes vinculados/sem vínculo, variáveis, status de
  validação técnica).
- Link de acesso adicionado ao painel existente de base técnica (edição
  aditiva de uma linha, sem tocar na lógica de carga/checkpoint).

Somente leitura. Não escreve em `wvetro_base_tecnica_execucoes`,
`wvetro_base_tecnica_pendencias` nem em nenhuma tabela de carga histórica.
Não promove dado observado a receita oficial — isso continua manual em
`engenharia_tipologia_formulas_corte`.

`npm run build`: compilou com sucesso localmente (typecheck completo do
projeto historicamente estoura o timeout local — validado via Build
Validation do CI após o push, padrão já usado nesta sessão).

## 2026-09-02 — Investigação: onde estão as variáveis/fórmulas/receitas das tipologias W.Vetro

Investigação feita por agente de IA (Claude), branch separada
`investigacao/wvetro-receitas-variaveis-v1` sobre `main` (com PR #309 já
mesclado), sem tocar em checkpoint/cursor/retry/pendências/execução da carga
histórica nem na lógica da PR #311 (ChatGPT trabalhando nela em paralelo).

Relatório completo em
`docs/ai-handoff/WVETRO_INVESTIGACAO_VARIAVEIS_RECEITAS_2026-09-02.md`. Resumo:

- Auditoria de código (`lib/wvetroApi.ts`, `wvetroBaseTecnicaServer.ts`,
  `wvetroCatalogoCompletoServer.ts`) e do banco de produção confirmou que a
  API W.Vetro não expõe (nem no que já usamos, nem na documentação pública já
  mapeada em `WVETRO_API_MAPPING.md`) um endpoint de "cálculo"/"composição
  paramétrica" que receba `Linha+Modelo+Largura+Altura+Opções` e devolva a
  receita. O que existe é o resultado já calculado de vendas históricas
  (`/vendas/pedidos`, `/vendas/orcamentos`) e catálogo de identidade de
  produto (`/Produtos/produtoByKey`), sem fórmula.
- Confirmado por leitura da função `fn_wvetro_reconstruir_variaveis_explicitas`
  no Postgres: as 10 variáveis que o Atlas tenta reconstruir hoje vêm
  inteiramente de regex sobre o texto livre `modelo_raw` — não há campo
  estruturado de variável na API. Só "folhas" bate consistentemente.
- Confirmado que `produtoByKey?Produtotipo=E` sem código não é suportado pela
  instalação (0 linhas `tipo='E'` em `wvetro_produtos_snapshot`); testar por
  código específico é uma via ainda não tentada (endpoint novo cobre isso).
- Endpoint temporário de diagnóstico, só leitura e restrito a Master, criado durante a investigação e **removido antes do merge**: `GET /api/integracoes/wvetro/base-tecnica/investigacao-variaveis`
  (aceita `?data=`, `?produtoTipo=&produtoCodigo=`, `?linhas=1`; achata chaves
  do payload e destaca as que batem com palavras-chave de variável/fórmula/
  regra). Não pôde ser exercitado neste ambiente por falta de credenciais
  W.Vetro locais — passou no typecheck (`npx tsc --noEmit`).
- Procedimento detalhado de captura via DevTools/Network do navegador
  (filtro, o que olhar em Payload/Response, HAR, `Copy as cURL`, dados
  sensíveis a remover) e roteiro de experimento controlado (5 casos, variando
  um fator por vez) documentados no relatório — depende de execução humana no
  sistema W.Vetro real, nenhum agente de IA tem acesso a essa sessão.
- Proposta de estrutura Tipologia → Variáveis → Regras → Fórmulas →
  Perfis/Acessórios/Vidros → Cortes → Custos, mantendo a separação já usada na
  tela do explorador entre referência histórica e receita técnica validada —
  só proposta, nada implementado.

Nenhuma implementação grande feita nesta rodada, por instrução do usuário.
Nenhum merge para `main`.
# 2026-09-16 — Conferência final do orçamento responsiva

- corrigido o modal de conferência de `/orcamento-rapido` no celular;
- modal agora usa altura dinâmica do viewport e estrutura flexível;
- somente a relação de esquadrias possui rolagem;
- cabeçalho e rodapé de ações permanecem visíveis;
- camada do modal foi posicionada acima da navegação inferior do Atlas;
- adicionada proteção para a área segura inferior do iPhone.
# 2026-09-16 — Prospecção em Campo V1

- criado módulo `/prospeccao` com Kanban, filtros e agenda;
- criado pré-cadastro mobile em `/prospeccao/nova`, incluindo captura GPS;
- criada ficha `/prospeccao/[id]` com contatos, edição posterior, diário e próximas ações;
- próximos retornos podem ser sincronizados com a agenda pessoal do vendedor;
- conversão pesquisa possíveis clientes duplicados, vincula um existente ou cria Cliente 360 e obra;
- conversão usa RPC transacional e preserva o diário da prospecção;
- Master possui visão geral; vendedor fica limitado às próprias oportunidades por RLS;
- navegação, busca global e Home receberam acesso à Prospecção;
- migration `20260916151751_prospeccao_campo_v1.sql` aplicada no Supabase.


# 2026-10-01 — Gate empresarial W.Vetro + IAM da Medição Final

- Reaplicadas sobre a `main` atual as intenções de segurança dos antigos PRs #375/#401/#422, sem mesclar branches com mais de 330 commits de atraso.
- Criado `lib/wvetroAcessoServer.ts` para centralizar autenticação Master + empresa ativa + slug autorizado.
- Adicionado `WVETRO_EMPRESA_SLUG=esquadrifacio` ao `.env.example`.
- A importação `/api/medicao-final/importar-wvetro` agora usa o mesmo modelo de permissão do setor de Medição Final: oculto bloqueia, consulta permite preview, edição permite confirmar.
- Validação local aprovada com `npm run validate` e `npm run release:check`.

## 2026-10-04 — Cliente 360 + sincronização W.Vetro por cliente

- A lista de Orçamentos do Cliente 360 foi simplificada e passou a distinguir origem Atlas/W.Vetro.
- Orçamentos W.Vetro sincronizados exibem o número de origem e uma descrição curta quando disponível.
- Foi acrescentada conferência manual dos últimos 7 dias para Master, mantendo a automação periódica já existente.
- O clique abre a composição técnica atual; a nova apresentação comercial Atlas fica para a etapa seguinte.

[executed on device: MacBook-Air-de-Francis.local (d826e938-c59b-466a-8dd2-7429b4a59e10)]
## 2026-10-04 — Orçamento Atlas V2 / W.Vetro

- visão geral do orçamento em lista, conforme protótipos aprovados;
- detalhe por tipologia com resumo, variáveis e componentes;
- impressão total ou parcial por seleção de tipologias;
- plano de corte filtrável por tipologia;
- lista de materiais filtrável por tipo e seleção;
- regra automática de cobrança de sobra por cor com override manual;
- edição técnica reutiliza o motor já existente de overrides e histórico, sem duplicar regras.

## 2026-10-06 — Sincronização W.Vetro pelo card do Kanban

- Modal do Kanban voltou a exibir anexos e versões mesmo no fluxo de edição direta.
- Botão de sincronização consulta W.Vetro pelo cliente e período recente, com autoidentificação por nome exato quando há somente um resultado.
- Vínculo usa o card atual como destino; dados técnicos do W.Vetro são atualizados sem apagar informações manuais.
- Duplicado W.Vetro já importado pode ser consolidado no card escolhido e ocultado das visões Kanban/Cliente 360.
- Regra de preservação funcional adicionada ao repositório para impedir regressões por alterações fora do escopo.

## 2026-10-13 — Separação WVetro: lista de corte e barras utilizadas (candidato)
Novos `VendaListaCorteWVetro`, `VendaBarrasWVetro`, parser posicional PDF WVetro, API de importação/validação e acompanhamento, página de impressão por card e tabela de feedback. Samuel #872: 18 linhas / 31 barras pendentes, preservando 40 cortes. Build, TypeScript e regressão do PDF real validados; falta teste funcional do preview.

## 2026-10-15 — Compras: saldo visível na conferência de NF (candidato local)

- Branch separada a partir da main #842, sem deploy e sem migrations.
- Conferência de NF exibe imagem cadastrada, estoque físico/reservado/disponível, quantidade projetada de entrada e saldo após recebimento por linha.
- Mensagem de confirmação agora distingue itens realmente movimentados de pendências de vínculo/conversão. Aviso antigo e incorreto de que a conferência nunca alterava estoque foi atualizado para refletir a RPC já existente.
- API de recebimento aplica isolamento por empresa ao buscar nota/itens/produtos/saldos e preenche empresa_id ao gravar conferência, itens e fotos, respeitando as migrações de tenant já em vigor.
- Pendentes: testes autenticados/estoque real em ambiente de homologação e vínculo formal entre pedido de compra e NF. Nenhuma rotina de pedido/cotação original foi alterada.

## 2026-10-15 — Compras: conciliação por item de NF e saldo na entrada (candidato local)

- API e interface para vincular item de NF a necessidade/pedido aprovado com destino Estoque ou Cliente/Obra, incluindo entregas parciais e saldo ainda não vinculado.
- Migration aditiva `20261015173000_compras_nf_vinculo_pedidos_v1.sql` cria vínculos auditáveis, valida empresa, fornecedor da cotação selecionada, produto, unidade, quantidade máxima e bloqueia desfazer vínculo depois do recebimento físico. **Não aplicada.**
- Exibição do saldo físico/reservado/disponível e imagem cadastrada do produto já na prévia da NF; produtos, fornecedores e respectivas referências fiscais passam a respeitar a empresa autenticada.
- Nenhum pedido original, cotação, Kanban, baixa, reserva, custos ou lançamentos existentes foram alterados. Próximo: homologação de integração, XML/PDF/manual e recebimento parcial com notas reais de teste.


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
## 2026-12-12 — Prospecção: painel semanal de visitas
- Módulo de prospecção já existia (Kanban, agenda, mapa, fotos, conversão com vendedor responsável em obra_responsavel_comercial, relatório). Não foi criado CRM paralelo.
- Adicionado `components/prospeccao/PainelVisitasSemana.tsx` em /prospeccao: visitas válidas da semana do usuário (mesmo motor de /crm/metas: foto + GPS/endereço) vs meta inicial 20. Sem migration. Rollback: reverter o PR.
- Meta semanal lida de metas_comerciais_config (padrão 20); painel mostra visitas agendadas da semana x realizadas; botão 'Criar orçamento' (abre /orcamento-rapido com cliente e obra) na prospecção convertida.
- Pendente: homologação em aparelhos reais; publicação na Vercel.

## 21/12/2026 — Perguntas (variáveis) do W.Vetro para porta de giro, portinhola e vai e vem
- Levantamento das janelas "Informe as variáveis" do W.Vetro a partir das fotos do observador (20 gravações locais de 17-18/11; ~70 gravações ainda só na nuvem do OneDrive).
- Cadastro de dados (sem mudança de código ou schema): 22 variáveis novas em `engenharia_variaveis` com as siglas do W.Vetro (D Visão da tipologia, M Tipo de marco, G Montagem da porta (giro), U Usa perfil batedeira, E Sentido de abertura, F Lado da fechadura, M Montagem do marco, G Montagem da portinhola, V Tipo de veneziana, Z Perfil veneziana, F Tipo de fecho, FEC Lado do fecho, LD Lado da dobradiça, PT Perfil da travessa, AT Altura da travessa, DOB Tipo de dobradiça, QTD Qtd. dobradiças, QTB Qtd. batentes, HF Altura da folha, IF Largura inferior da folha, MC Perfil marco lateral, E Montante lateral), 31 opções novas e 2 opções em variáveis existentes (W Corte 90º/90º; Arremate face interna reto).
- Vínculos (`engenharia_tipologia_variaveis`, todos com obrigatorio=false para não travar orçamento): Porta de Giro 01 Folha (L. Suprema), Porta de Giro 02 Folhas (L. Suprema), Portinhola (L. Suprema), Porta de Giro Vai e Vem 01 Folha (L. Suprema). Total 44 vínculos.
- Opções cadastradas = só as vistas nas fotos; as listas completas ainda precisam ser conferidas no W.Vetro. Painéis fixos (canto e junta seca) não foram vinculados por falta de tipologia equivalente clara no Atlas.
- Backup antes: `backup.engenharia_variaveis_20261221`, `backup.engenharia_variavel_opcoes_20261221`, `backup.engenharia_tipologia_variaveis_20261221`. Rollback: apagar as linhas criadas em 21/12 nessas três tabelas ou restaurar das cópias.

## 21/12/2026 — Assistente do Cliente 360: custo x venda e liberação por usuário
- IA livre (Master): o contexto agora separa valor de venda (`valor_de_venda`, `valor_de_venda_orcado`) de custo. Novo bloco `custos_obra` com os mesmos números do painel de CMV da venda: custo previsto sem sobra e com sobra (já com correções validadas pela equipe), sobra de material, custo por categoria e custo realizado lançado. A instrução da IA proíbe tratar valor de venda como custo. Caso real: cliente Marlon, W.Vetro 882 — a IA respondeu R$ 30.172,63 (venda) como custo.
- Permissões (regra do Francis): o assistente só aparece para o Master. Os demais usuários começam ocultos e o Master libera um a um em Permissões do Cliente 360, por grupo: `assistente` (ver o botão), `assistente_financeiro`, `assistente_obra`, `assistente_tecnico`, `assistente_custos`. "Liberar tudo"/"Somente leitura" não liberam o assistente; "Bloquear tudo" bloqueia. As permissões de dados (financeiro, vendas etc.) continuam valendo por cima. A pergunta livre com IA segue só para o Master.

## 21/12/2026 — Assistente em todas as telas do Cliente 360, conversa guardada e histórico do Master
- `app/clientes/[id]/layout.tsx` mostra o Assistente em todas as telas do cliente (menos recibos de impressão); saiu do Cliente360DashboardV2 para não duplicar. Botão de fechar virou "Minimizar": a conversa continua.
- Nova tabela `assistente_cliente360_mensagens` (migration 20261221200000, RLS ligado sem políticas; só service role). Cada pergunta respondida é gravada com usuário, cliente, intenção, origem (pronta, IA, sem resposta, bloqueada) e um resumo da resposta.
- Ao abrir o Assistente, volta a conversa do próprio usuário com aquele cliente (últimas 30).
- Tela do Master: Configurações → Histórico do Assistente (`/configuracoes/assistente-historico`, API `/api/assistente-cliente360/historico`): por usuário, total, clientes, perguntas frequentes (iguais ou parecidas agrupadas) e as conversas com busca.

## 21/12/2026 — PC4 Suprema igual ao W.Vetro (porta de correr 04 folhas em 04 planos)
- Decisão do Francis: seguir o W.Vetro; se precisar, ajustar a regra depois na Engenharia.
- Teste do Francis no W.Vetro (orçamento 1455, *SUCB-PC4-02-EF): 2000x2200, 2500x2500 e 3000x2800, sem e com contramarco CM200. A receita nova bate em perfis, acessórios e vidro nas 6 amostras (`scripts/test-pc4-suprema-wvetro.cjs`, dados em `scripts/fixtures/pc4-suprema-wvetro-20261221.json`).
- Motor (aditivo, sem mudar receitas antigas): `arredondamento` opcional por peça ('cima' | 'truncar' | 'exato'; sem o campo vale a regra antiga de subir travessas/baguete horizontal); acessórios aceitam `condicoes` (fórmula conforme respostas) e `condicao_inativa`; o vidro do planejamento de materiais passou a usar `condicoes_largura/altura`.
- Banco (migration 20261221220000): configuração 19bb34a2 versão 3 ativa e tipologia ee553629 ativa; opções novas "Sem contramarco" (perfil_contramarco) e "Perfil SU246" (largura_inferior_folha); pergunta IF ligada à tipologia. Com CM200 a esquadria desconta 24 mm na largura e 12 mm na altura; contramarco L-48 (1) e H-24 (2); arremate só se pedido; travessa inferior SU225/SU246; mão-amiga externa SU041 (comum sem reforço) ou SU049 (comum com reforço externo); tampa NYL357 = 6; PAR1023 = 2 x (CEIL(H/500)+1); com contramarco CHU838 + PAR1025 + 2 NYL-10002 no lugar de BUC755 + PAR1037. Travessas e baguete horizontal desta receita são truncados como o W.Vetro.
- Backup: `backup.*_pc4_20261221`. Ainda não cobre: CM060/CM174, mão-amiga larga e outros reforços (o cálculo avisa em vez de calcular errado), regra global de contramarco do módulo de contramarco (`calcularPlanoContramarco`, L-50/H-25) que não foi alterada.

## 22/12/2026 — PC4 Suprema: regras das perguntas, perguntas por tipologia, vidros por linha e mão-de-amigo largo (NÃO PUBLICADO)
- Pedido do Francis (21/12, por voz). Branch `feat/pc4-regras-vidros-linha`; publicar só quando ele avisar que terminou os testes no W.Vetro.
- Migration `20261222000000_pc4_regras_perguntas_vidros_linha_v1.sql` (aditiva, idempotente; testada 2x em Postgres local e, sem a receita, dentro de transação desfeita no banco real): coluna `engenharia_tipologia_variaveis.ativo` (padrão true), tabelas `engenharia_tipologia_regras` e `engenharia_vidros_permitidos` (RLS ligada, só service_role), pergunta `reforco_aba` e opção `reforco.interno_externo`, PC4 com Fechadura e Reforço de aba e ordem nova, 31 regras da PC4, vidros da Suprema (6 mm + sem vidro, padrão INCOLOR 06MM TEMPERADO; sem 8 mm e sem laminado 3+3) e lista própria do Maxim-Ar Suprema (MINI-BOREAL 04MM padrão + INCOLOR 06MM temperado/comum), receita v4 (só se ainda estiver na v3).
- Regras: `quando` usa respostas por chave; `_contramarco` = com/sem do orçamento. Tipos: permitir (várias se cruzam), validadas (fora delas: "ainda não validado com o W.Vetro"), padrao, ocultar, pergunta (troca o texto). Motor puro `lib/engenhariaRegrasTipologia.ts`, aplicado em `components/previews/VariaveisTipologiaPreview.tsx` (orçamento sob medida `/previews/orcamento/configurar`).
- Orçamento: "Contramarco geral da obra" + "Contramarco desta tipologia"; vidro filtrado pela linha/tipologia com o padrão já escolhido; Master/autorizado pode marcar "Mostrar vidros fora da linha".
- API `/api/previews/engenharia`: esconde perguntas desligadas, devolve regras e vidros com `permitido/padrao/restrito/podeLiberar` (funciona antes da migration: sem coluna/tabela = tudo liberado). Master: `/api/engenharia/perguntas-tipologia` e `/api/engenharia/vidros-permitidos`.
- Receita v4: mão-de-amigo largo com reforço externo = interno SU243 + externo SU290; travessas/baguete horizontal (LF-263,8)/4 (com CM200 (LF-287,8)/4); vidro FLOOR((LF-287,8)/4) (CM200 -311,8); GUA171 (SU121-235,6)×2/1000. Confere com o W.Vetro em 4 amostras (2000x2200 e 2500x2500, sem e com contramarco); as 6 amostras da v3 não mudam (`scripts/test-pc4-suprema-largo-wvetro.cjs`). Mão-de-amigo comum continua SU040 para todas as variantes comuns; largo sem reforço / interno ainda não calcula (avisa).
- NYL190 (botões do arremate): Francis confirmou (21/12, 22:39) que com contramarco o arremate é obrigatório e os botões entram junto; mantido como está (o teste largo + contramarco do W.Vetro tinha saído sem arremate).
- Contramarco da PC4 Suprema: só CM060 e CM200 (e "sem contramarco"); CM174 sai desta tipologia por regra 'permitir' (continua no catálogo). CM060 segue "ainda não validado com o W.Vetro" até ter teste.


## 30/12/2026 — Notícias do WhatsApp também em áudio
- Regra do Francis: o que vai por escrito vai também em áudio, explicando a notícia. `roteiroNoticias` (lib/voz/roteiros.ts) lê os pontos da própria publicação; um áudio por dia com todos os assuntos, e um no resumo da semana. O lembrete da tarde continua só escrito.
- Respeita o limite mensal de gasto da voz (WhatsApp > relatórios). Se passar, o escrito sai e o áudio não.
