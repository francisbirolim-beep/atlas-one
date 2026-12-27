create function ok(c boolean, n text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FALHOU: %', n; end if; end $$;
create function u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
\set E '''00000000-0000-4000-8000-000000000001'''
insert into empresas values (u(1)),(u(2));
insert into usuarios (id,nome,role,empresa_id) values (u(11),'Dono','master',u(1)),(u(12),'Keila','funcionario',u(1)),(u(13),'GABRIEL TRINCA','funcionario',u(1)),(u(14),'Bia Um','funcionario',u(1)),(u(15),'Bia Dois','funcionario',u(1)),(u(21),'Outra','master',u(2));
insert into atendimento_whatsapp_canais (id,empresa_id,nome,principal,ativo,gateway_status,horario_atendimento_ativo) values (u(31),u(1),'P',true,true,'connected',false),(u(32),u(2),'P2',true,true,'connected',false);
create function zap(tel text, id text, txt text, cit text default null, tipo text default 'text') returns text language sql as $$ select atlas_zap_principal(u(1),u(31),tel,tel||'@s.whatsapp.net',id,tipo,txt,cit) $$;
create function prox(canal uuid) returns jsonb language sql as $$ select atlas_envio_proximo(u(1),canal) $$;
create function envelhece() returns void language sql as $$ update whatsapp_envios set created_at=created_at-interval '20 seconds' where status='pendente'; update chat_mensagens set created_at=created_at-interval '20 seconds' $$;

-- Confirmação de número
select ok(zap('5517911110001','a0','Oi, quero um orçamento') is null,'cliente segue para o atendimento');
insert into whatsapp_pessoas (usuario_id,empresa_id,codigo,codigo_ate) values (u(11),u(1),'11111111',now()+interval '10 min'),(u(12),u(1),'22222222',now()+interval '10 min'),(u(13),u(1),'33333333',now()-interval '1 min');
select ok(zap('5517911110002','a1','ATLAS 99999999') is null,'código errado vai para o atendimento');
select ok(zap('5517911110003','a2','atlas 33333333') is null,'código vencido');
select ok(zap('5517922220011','a3','ATLAS 11111111')='confirmado','dono confirma'); select ok(zap('5517922220012','a4','atlas 22222222')='confirmado','keila confirma');
select ok(zap('5517922220011','a3','ATLAS 11111111')='duplicada','não repete');
select ok((select telefone from whatsapp_pessoas where usuario_id=u(12))='5517922220012','número do aparelho'); select ok((select not receber_chat and not receber_plantao from whatsapp_pessoas where usuario_id=u(12)),'confirmar não liga nada');
do $$ begin for i in 1..6 loop perform zap('5517900000009','b'||i,'ATLAS 0000000'||i); end loop; end $$;
update whatsapp_pessoas set codigo='44444444',codigo_ate=now()+interval '5 min' where usuario_id=u(13);
select ok(zap('5517900000009','b9','ATLAS 44444444') is null,'cinco erros travam a tentativa'); select ok(zap('5517922220013','b10','ATLAS 44444444')='confirmado','outro aparelho confirma');
update whatsapp_envios set status='cancelado' where origem='aviso';

-- Número só de envio e regra de ouro
insert into whatsapp_canais_envio (id,empresa_id,usuario_id,nome,numero_conectado,gateway_status) values (u(41),u(1),u(11),'Dono','5517922220011','connected');
do $$ begin insert into whatsapp_envios (empresa_id,canal_principal_id,origem,telefone,texto) values (u(1),u(31),'chat','5517922220012','x'); perform ok(false,'chat pelo principal'); exception when check_violation then null; end $$;
do $$ begin insert into whatsapp_envios (empresa_id,canal_principal_id,origem,telefone,texto) values (u(1),u(31),'relatorio','5517922220012','x'); perform ok(false,'relatório pelo principal'); exception when check_violation then null; end $$;
select ok(atlas_zap_proprio(u(1),u(41),'c0','@keila oi')='ignorada','empresa desligada não faz nada');
insert into whatsapp_envio_config (empresa_id,chat_ativo) values (u(1),true);
select ok(atlas_zap_proprio(u(1),u(41),'c1','@keila Traz a chave amanhã')='aviso','entra no chat, avisa que ela não recebe');
select ok((select count(*)=1 from chat_mensagens where texto='Traz a chave amanhã' and usuario_id=u(11)),'está no chat interno'); select ok(not exists(select 1 from whatsapp_envios where origem='chat'),'sem cópia sem o aceite dela');
update whatsapp_envios set status='cancelado'; update whatsapp_pessoas set receber_chat=true where usuario_id in (u(12),u(13));
select ok(atlas_zap_proprio(u(1),u(41),'c2',E'@Keila  linha 1\nlinha 2')='interna','recado'); select ok(atlas_zap_proprio(u(1),u(41),'c2','@Keila linha')='duplicada','não duplica');
select ok((select count(*)=1 from chat_conversas),'mesma conversa direta'); select ok((select texto like E'linha 1\nlinha 2%' and telefone='5517922220012' and canal_envio_id=u(41) from whatsapp_envios where origem='chat'),'cópia sai do número do dono');
select ok(prox(u(41)) is null,'espera 15 s: pode ser lida no Atlas'); select ok(prox(u(31)) is null,'nunca pelo principal'); select envelhece();
create temp table s as select prox(u(41)) j; select ok((select j->>'telefone' from s)='5517922220012','sai'); select ok(prox(u(41)) is null,'só uma vez');
select ok(atlas_envio_confirmar(u(2),u(41),(select (j->>'id')::uuid from s),true,'W1',null) is false,'outra empresa não confirma'); select ok(atlas_envio_confirmar(u(1),u(41),(select (j->>'id')::uuid from s),true,'W1',null),'confirma');
select ok(atlas_zap_proprio(u(1),u(41),'c3','@fulano oi')='aviso','apelido que não existe'); select ok(atlas_zap_proprio(u(1),u(41),'c4','@bia oi')='aviso','duas Bias: não adivinha'); select ok(atlas_zap_proprio(u(1),u(41),'c5','@keila')='aviso','sem texto'); select ok(atlas_zap_proprio(u(1),u(41),'c6','lembrar do leite')='ignorada','anotação dele não é guardada'); select ok(not exists(select 1 from whatsapp_entradas where whatsapp_id='c6'),'nem o registro');
-- Respostas
select ok(atlas_zap_resposta(u(1),u(41),'5517922220012','d1','W1','Levo sim')='interna','resposta citando'); select ok((select usuario_id=u(12) from chat_mensagens where texto='Levo sim'),'em nome dela');
select ok(not exists(select 1 from whatsapp_envios where origem='chat' and usuario_id=u(11)),'não volta cópia: sem laço'); select ok(atlas_zap_resposta(u(1),u(41),'5517922220012','d1','W1','Levo sim')='duplicada','resposta não duplica');
select ok(atlas_zap_resposta(u(1),u(41),'5517933330000','d2','W1','intruso')='ignorada','outro telefone citando'); select ok(atlas_zap_resposta(u(1),u(41),'551722220012','d3','W1','sem nono dígito')='interna','nono dígito'); select ok(atlas_zap_resposta(u(1),u(41),'5517922220012','d4','W9','particular')='ignorada','assunto particular'); select ok(not exists(select 1 from whatsapp_entradas where whatsapp_id='d4'),'nada guardado');
select ok((select ultima_leitura_em is not null from chat_participantes where usuario_id=u(12)),'respondeu, está lido');
-- Mensagem escrita na tela, sigilo e leitura
select ok(atlas_chat_escrever(u(12),u(13),'segredo entre os dois',false) is not null,'keila fala com gabriel'); select ok(not exists(select 1 from whatsapp_envios where texto like 'segredo%'),'não passa pelo número do dono');
select atlas_chat_escrever(u(11),u(13),'para o Gabriel',false); select ok((select count(*)=1 from whatsapp_envios where texto like 'para o Gabriel%'),'escrita na tela também copia');
update chat_participantes set ultima_leitura_em=now()+interval '1 hour' where usuario_id=u(13); update whatsapp_envios set created_at=created_at-interval '20 seconds' where status='pendente'; update whatsapp_envios set status='cancelado' where origem='aviso' and status='pendente';
select ok(prox(u(41)) is null,'já leu no Atlas: não manda'); select ok((select status='cancelado' from whatsapp_envios where texto like 'para o Gabriel%'),'dispensada');
-- Permissão do chat e login vencido
insert into usuario_comunicacao_permissoes (empresa_id,usuario_id,chat_interno) values (u(1),u(12),false); select ok(atlas_zap_resposta(u(1),u(41),'5517922220012','d5','W1','sem permissão')='ignorada','chat bloqueado pelo Master'); delete from usuario_comunicacao_permissoes;
insert into usuarios_teste (usuario_id,empresa_id,expira_em,apps) values (u(12),u(1),now()-interval '1 day',array['chat']); select ok(atlas_zap_resposta(u(1),u(41),'5517922220012','d6','W1','vencido')='ignorada','login de teste vencido'); delete from usuarios_teste;
select ok(coalesce(current_setting('request.jwt.claims',true),'')='','identidade devolvida');
-- Horário e recesso
update atendimento_whatsapp_canais set horario_atendimento_ativo=true, horario_timezone='America/Sao_Paulo', horario_semanal='{"seg":[{"inicio":"08:00","fim":"12:00"},{"inicio":"13:00","fim":"18:00"}],"sab":[]}' where id=u(31);
select ok(atlas_empresa_aberta(u(1),'2026-12-28 08:00-03') and atlas_empresa_aberta(u(1),'2026-12-28 12:30-03') and not atlas_empresa_aberta(u(1),'2026-12-28 07:59-03') and not atlas_empresa_aberta(u(1),'2026-12-28 18:00-03') and not atlas_empresa_aberta(u(1),'2026-12-26 10:00-03') and not atlas_empresa_aberta(u(1),'2026-12-27 10:00-03'),'horário');
update atendimento_whatsapp_canais set recesso_inicio='2026-12-28',recesso_fim='2026-12-28',recesso_mensagem='Fechado hoje.' where id=u(31); select ok(not atlas_empresa_aberta(u(1),'2026-12-28 10:00-03') and atlas_empresa_aberta(u(1),'2027-01-04 10:00-03'),'recesso de um dia');
update atendimento_whatsapp_canais set horario_semanal='{}',recesso_inicio=null,recesso_fim=null where id=u(31); -- fechada agora
select atlas_chat_escrever(u(11),u(12),'fora do horário',false); select envelhece(); select ok(prox(u(41)) is null,'fica para a abertura'); update whatsapp_pessoas set esperar_abertura=false where usuario_id=u(12); select ok(prox(u(41))->>'texto' like 'fora do horário%','quem pediu recebe na hora');
-- Histórico do principal
select ok(atlas_zap_historico(u(1),u(31),jsonb_build_array(jsonb_build_object('id','a3','telefone','5517922220011','jid','5517922220011@s.whatsapp.net','fromMe',false,'tipo','text','texto','ATLAS 11111111','em',now()),jsonb_build_object('id','cli','telefone','5517911110001','jid','5517911110001@s.whatsapp.net','fromMe',false,'tipo','text','texto','Bom dia','em',now())))=array['a3'],'histórico separa a equipe do cliente');

\if :{?SEM_PLANTAO}
\else
-- Plantão
insert into atendimento_conversas (id,empresa_id,canal,telefone,contato_nome,status,responsavel_id,whatsapp_canal_id,whatsapp_chat_tipo) values (u(51),u(1),'whatsapp','5517911110001','Cliente A','aguardando',u(11),u(31),'contato'),(u(52),u(1),'whatsapp','5517911110002','Cliente B','aguardando',u(11),u(31),'contato'),(u(53),u(1),'whatsapp','5517911110003','Grupo','aguardando',u(11),u(31),'grupo'),(u(54),u(1),'whatsapp','5517911110004','Da Keila','aguardando',u(12),u(31),'contato');
insert into atendimento_mensagens (id,empresa_id,conversa_id,direcao,tipo,texto) select u(60+n),u(1),u(50+n),'entrada','texto','Mensagem '||n from generate_series(1,4) n;
insert into atendimento_sessoes (id,empresa_id,conversa_id,status,queued_at) values (u(71),u(1),u(51),'aguardando',now());
select ok(atlas_plantao_avisar(u(1),u(31),u(11))=0,'desligado até ele ligar'); update whatsapp_pessoas set receber_plantao=true where usuario_id=u(11);
select ok(atlas_plantao_avisar(u(1),u(31),u(11))=2,'só os clientes que estão com ele'); select ok(atlas_plantao_avisar(u(1),u(31),u(11))=0,'um aviso por mensagem');
truncate s; insert into s select prox(u(31)); select ok((select j->>'texto' like '*Cliente A*%Mensagem 1%' and j->>'telefone'='5517922220011' from s),'texto do cliente no particular'); select atlas_envio_confirmar(u(1),u(31),(select (j->>'id')::uuid from s),true,'P1',null);
truncate s; insert into s select prox(u(31)); select atlas_envio_confirmar(u(1),u(31),(select (j->>'id')::uuid from s),true,'P2',null);
select ok(zap('5517922220011','e1','Já te atendo','P1')='respondida','resposta citando'); select ok((select texto=E'Dono diz:\nJá te atendo' and telefone='5517911110001' and whatsapp_canal_id=u(31) from atendimento_fila_saida),'sai ao cliente pelo principal'); select ok((select status='em_atendimento' and nao_lidas=0 from atendimento_conversas where id=u(51)),'conversa atualizada'); select ok((select usuario_id=u(11) and sessao_id=u(71) from atendimento_mensagens where texto='Já te atendo'),'registrada em nome dele');
select ok(zap('5517922220011','e1','Já te atendo','P1')='duplicada','não responde duas vezes'); select ok(zap('5517922220011','e2','qual o valor?')='aviso','sem citar não vai a ninguém'); select ok(zap('5517922220011','e3','🎤','P2','audio')='aviso','áudio não vai'); select ok(zap('5517922220011','e4','👍','P2','reaction')='ignorada','reação'); select ok(zap('5517911110001','e5','resposta','P1') is null,'cliente citando não é da equipe'); select ok(zap('5517922220012','e6','oi','P2') is null,'quem não é do plantão');
update atendimento_conversas set responsavel_id=u(12),responsavel_nome='Keila' where id=u(52); select ok(zap('5517922220011','e7','tarde','P2')='aviso','conversa já é de outra pessoa'); select ok((select count(*)=1 from atendimento_fila_saida),'só uma resposta saiu');
insert into atendimento_recessos (empresa_id,inicio,fim,mensagem) values (u(1),'2027-02-16','2027-02-16','Fechado no Carnaval.'),(u(1),'2027-04-02','2027-04-03','Fechado na Páscoa.'); update atendimento_whatsapp_canais set horario_atendimento_ativo=false where id=u(31);
select ok(not atlas_empresa_aberta(u(1),'2027-02-16 10:00-03') and not atlas_empresa_aberta(u(1),'2027-04-03 10:00-03') and atlas_empresa_aberta(u(1),'2027-02-17 10:00-03'),'vários dias programados');
select ok(zap('5517922220011','e8','mensagem comum') is null,'aberta: segue como hoje');
\endif
-- Isolamento e limpeza
update whatsapp_envios set created_at=now()-interval '3 days',enviado_em=now()-interval '3 days' where status='enviado'; select prox(u(31)); select ok(not exists(select 1 from whatsapp_envios where status='enviado' and texto<>''),'texto apagado no dia seguinte');
set role authenticated;
do $$ declare t text; begin foreach t in array array['whatsapp_canais_envio','whatsapp_pessoas','whatsapp_envios','whatsapp_entradas','whatsapp_envio_config'] loop begin execute 'select 1 from public.'||t; raise exception 'abriu %',t; exception when insufficient_privilege then null; end; end loop; begin perform public.atlas_zap_resposta(null,null,null,null,null,null); raise exception 'abriu função'; exception when insufficient_privilege then null; end; end $$;
reset role; select 'ok: WhatsApp particular';
