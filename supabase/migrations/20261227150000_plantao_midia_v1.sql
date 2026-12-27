-- Plantão com arquivos: foto, vídeo, áudio e documento do cliente chegam no WhatsApp particular de quem está de plantão,
-- e a pessoa responde dali também com foto, vídeo, áudio e documento.
alter table public.whatsapp_envios drop constraint if exists whatsapp_envios_tipo_check;
alter table public.whatsapp_envios add constraint whatsapp_envios_tipo_check check (tipo in ('text', 'document', 'audio', 'image', 'video'));

create or replace function public.atlas_plantao_avisar(p_empresa uuid, p_canal uuid, p_usuario uuid) returns integer
language plpgsql security definer set search_path to '' as $function$
declare n int;
begin
  with novas as (
    select w.usuario_id, w.telefone as para, c.id as conversa, m.id as mensagem, m.texto, m.tipo, m.media_url, m.mime_type, m.payload,
      row_number() over (order by m.created_at, m.id) as ordem, -- mantém a ordem em que o cliente escreveu
      '*' || replace(coalesce(nullif(c.contato_nome, ''), c.telefone), '*', '') || '* (' || c.telefone || ') ' as quem,
      case when m.media_url is null or m.texto like '%Figurinha' then 'text' when m.mime_type in ('image/jpeg', 'image/png') then 'image' when m.mime_type = 'video/mp4' then 'video'
        when m.mime_type like 'audio/%' then 'audio' else 'document' end as envio
    from public.whatsapp_pessoas w
    join public.usuarios u on u.id = w.usuario_id and u.empresa_id = p_empresa
    join public.atendimento_conversas c on c.empresa_id = p_empresa and c.whatsapp_canal_id = p_canal and c.responsavel_id = u.id and c.status <> 'finalizado' and c.whatsapp_chat_tipo is distinct from 'grupo' and not public.atlas_mesmo_telefone(c.telefone, w.telefone)
    join public.atendimento_mensagens m on m.conversa_id = c.id and m.direcao = 'entrada' and m.tipo not in ('reacao', 'sistema') and m.created_at > now() - interval '2 hours' and m.created_at > coalesce(c.ultima_saida_em, '-infinity')
    where w.usuario_id = p_usuario and w.empresa_id = p_empresa and w.receber_plantao and public.atlas_login_valido(u.id)
      and not exists (select 1 from public.whatsapp_envios e where e.atendimento_mensagem_id = m.id and e.usuario_id = u.id)
    order by m.created_at, m.id limit 20
  ), postas as (
    insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, tipo, texto, payload, atendimento_conversa_id, atendimento_mensagem_id, created_at)
    select p_empresa, p_canal, 'plantao', usuario_id, para, envio,
      case envio when 'audio' then '🎤 Áudio' else quem || case envio
          when 'text' then E'escreveu para a empresa:\n' || left(coalesce(texto, '[Mensagem]'), 3000) || case when tipo in ('texto', 'contato', 'localizacao') or texto like '%Figurinha' then '' else ' (abra no Atlas)' end
          when 'document' then E'enviou um arquivo:\n' || left(coalesce(texto, 'Documento'), 300)
          else case envio when 'image' then 'enviou uma foto' else 'enviou um vídeo' end || case when coalesce(texto, '') in ('', '📷 Imagem', '🎥 Vídeo') then '.' else E':\n' || left(texto, 700) end end
        || E'\n\n_Use "Responder" nesta mensagem: a resposta vai para o cliente pelo número da empresa._' end,
      case envio when 'text' then '{}'::jsonb else jsonb_build_object('mediaPath', media_url, 'mimeType', mime_type, 'fileName', coalesce(payload->>'fileName', 'arquivo'), 'ptt', envio = 'audio') end,
      conversa, mensagem, now() + ordem * 2 * interval '1 microsecond'
    from novas on conflict (atendimento_mensagem_id, usuario_id) do nothing returning atendimento_mensagem_id
  ), nomes as (
    -- Áudio não leva legenda: um texto antes diz de quem é.
    insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, texto, atendimento_conversa_id, created_at)
    select p_empresa, p_canal, 'plantao', usuario_id, para, quem || E'enviou um áudio, logo abaixo.\n\n_Use "Responder" no áudio ou nesta mensagem: a resposta vai para o cliente pelo número da empresa._', conversa, now() + (ordem * 2 - 1) * interval '1 microsecond'
    from novas where envio = 'audio' and mensagem in (select atendimento_mensagem_id from postas) returning 1
  ) select count(*) into n from postas;
  return n;
end $function$;

create or replace function public.atlas_envio_confirmar(p_empresa uuid, p_canal uuid, p_id uuid, p_ok boolean, p_whatsapp_id text, p_erro text) returns boolean
language sql security definer set search_path to '' as $function$
  with x as (update public.whatsapp_envios set status = case when p_ok then 'enviado' else 'erro' end, whatsapp_id = p_whatsapp_id, erro = case when p_ok then null else left(p_erro, 300) end, enviado_em = case when p_ok then now() end
    where id = p_id and empresa_id = p_empresa and (canal_envio_id = p_canal or canal_principal_id = p_canal) and status in ('processando', 'erro') returning *),
  -- O arquivo do cliente não passou: avisa em texto, para ninguém ficar sem saber.
  y as (insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, texto, atendimento_conversa_id)
    select x.empresa_id, x.canal_principal_id, 'plantao', x.usuario_id, x.telefone, '*' || replace(coalesce(nullif(c.contato_nome, ''), c.telefone), '*', '') || '* (' || c.telefone || E') enviou um arquivo que não consegui trazer para cá. Abra no Atlas para ver.\n\n_Se usar "Responder" aqui, a resposta vai para o cliente pelo número da empresa._', c.id
    from x join public.atendimento_conversas c on c.id = x.atendimento_conversa_id where x.origem = 'plantao' and x.tipo <> 'text' and p_ok is not true returning 1)
  select exists (select 1 from x);
$function$;

-- Igual à anterior; muda só o que acontece com foto, vídeo, áudio e documento.
create or replace FUNCTION public.atlas_zap_principal(p_empresa uuid, p_canal uuid, p_telefone text, p_jid text, p_whatsapp_id text, p_tipo text, p_texto text, p_citada text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_cmd text[]; v_usuario uuid; v_res text; v_p record; v_e record; v_a record; v_corpo text := btrim(coalesce(p_texto, ''), E' \t\r\n'); v_aviso text; v_msg uuid; v_sessao uuid; v_carga jsonb;
  v_caminho text; v_mime text; v_tamanho bigint; v_midia text; v_legenda text := ''; v_previa text;
begin
  if p_telefone !~ '^55[1-9][0-9]{9,10}$' or p_jid is distinct from p_telefone || '@s.whatsapp.net' or coalesce(p_whatsapp_id, '') = '' then return null; end if;
  if not exists (select 1 from public.atendimento_whatsapp_canais where id = p_canal and empresa_id = p_empresa and principal and ativo) then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_empresa::text || p_telefone, 26));
  select resultado into v_res from public.whatsapp_entradas where empresa_id = p_empresa and whatsapp_id = p_whatsapp_id;
  if found then return case when v_res = 'codigo_errado' then null else 'duplicada' end; end if;
  if exists (select 1 from public.atendimento_mensagens where empresa_id = p_empresa and whatsapp_message_id = p_whatsapp_id) then return null; end if;
  v_cmd := regexp_match(btrim(coalesce(p_texto, ''), E' \t\r\n'), '^atlas[[:space:]]+([0-9]{8})$', 'i');
  if p_tipo <> 'text' or v_cmd is null then
    select w.usuario_id, u.nome into v_p from public.whatsapp_pessoas w join public.usuarios u on u.id = w.usuario_id and u.empresa_id = p_empresa where w.empresa_id = p_empresa and w.telefone = p_telefone and w.receber_plantao;
    if not found or not public.atlas_login_valido(v_p.usuario_id) then return null; end if;
    select s.* into v_e from public.whatsapp_envios s where s.empresa_id = p_empresa and s.canal_principal_id = p_canal and s.origem = 'plantao' and s.usuario_id = v_p.usuario_id and s.whatsapp_id = p_citada and coalesce(p_citada, '') <> '';
    if not found then
      -- Sem "Responder" não dá para saber qual cliente. Só interfere se houver aviso recente e a empresa estiver fechada.
      if p_tipo = 'reaction' or public.atlas_atendendo_agora(p_empresa) or not exists (select 1 from public.whatsapp_envios s where s.usuario_id = v_p.usuario_id and s.origem = 'plantao' and s.status = 'enviado' and s.enviado_em > now() - interval '12 hours') then return null; end if;
      v_aviso := 'Não foi enviado a nenhum cliente. Para responder, use "Responder" em cima do aviso do cliente.';
    elsif p_tipo = 'reaction' then
      insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, usuario_id, resultado) values (p_empresa, p_whatsapp_id, p_telefone, v_p.usuario_id, 'ignorada'); return 'ignorada';
    else
      select * into v_a from public.atendimento_conversas where id = v_e.atendimento_conversa_id and empresa_id = p_empresa for update;
      if not found or v_a.status = 'finalizado' then v_aviso := 'Não foi enviado: essa conversa já foi encerrada. Abra no Atlas.';
      elsif v_a.responsavel_id is distinct from v_p.usuario_id then v_aviso := 'Não foi enviado: essa conversa agora está com ' || coalesce(v_a.responsavel_nome, 'outra pessoa') || '.';
      elsif p_tipo in ('image', 'video', 'audio', 'document') then
        -- O arquivo já foi guardado antes deste aviso, em uma pasta com o identificador da mensagem.
        if p_whatsapp_id ~ '^[A-Za-z0-9.-]+$' then
          select o.name as caminho, o.metadata->>'mimetype' as mime, (o.metadata->>'size')::bigint as tamanho into v_caminho, v_mime, v_tamanho from storage.objects o
            where o.bucket_id = 'whatsapp-midia' and (o.name like p_empresa::text || '/entrada/' || to_char(now() at time zone 'utc', 'YYYY-MM') || '/' || p_whatsapp_id || '/%'
              or o.name like p_empresa::text || '/entrada/' || to_char((now() - interval '1 day') at time zone 'utc', 'YYYY-MM') || '/' || p_whatsapp_id || '/%') order by o.created_at desc limit 1;
        end if;
        if v_caminho is null then v_aviso := 'Não foi enviado: o arquivo não chegou inteiro. Mande de novo ou abra a conversa no Atlas.';
        else
          v_midia := case when v_mime in ('image/jpeg', 'image/png') then 'image' when v_mime = 'video/mp4' then 'video' when v_mime like 'audio/%' then 'audio' else 'document' end;
          -- Sem legenda, o programa do WhatsApp manda um texto padrão; no documento, manda o nome do arquivo.
          v_legenda := case when p_tipo in ('image', 'video') and v_corpo not in ('📷 Imagem', '🎥 Vídeo') then left(v_corpo, 900) else '' end;
          v_previa := case when p_tipo = 'document' then '📎 ' || left(coalesce(nullif(v_corpo, ''), 'Documento'), 200) when v_legenda <> '' then v_legenda when p_tipo = 'video' then '🎥 Vídeo' when p_tipo = 'audio' then '🎤 Áudio' else '📷 Imagem' end;
        end if;
      elsif p_tipo <> 'text' then v_aviso := 'Não foi enviado: por aqui passam texto, foto, vídeo, áudio e documento. O resto, abra a conversa no Atlas.';
      elsif v_corpo = '' or length(v_corpo) > 4000 then v_aviso := 'Não foi enviado: a mensagem está vazia ou é muito longa.'; end if;
    end if;
    insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, usuario_id, resultado) values (p_empresa, p_whatsapp_id, p_telefone, v_p.usuario_id, case when v_aviso is null then 'respondida' else 'aviso' end);
    if v_aviso is not null then
      insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, texto) select p_empresa, p_canal, 'aviso', v_p.usuario_id, p_telefone, v_aviso
        where not exists (select 1 from public.whatsapp_envios s where s.usuario_id = v_p.usuario_id and s.origem = 'aviso' and s.texto = v_aviso and s.created_at > now() - interval '2 minutes');
      return 'aviso';
    end if;
    -- Igual a responder pela tela: fica na conversa, em nome da pessoa, e sai pelo número da empresa.
    select id into v_sessao from public.atendimento_sessoes where conversa_id = v_a.id and closed_at is null order by queued_at desc limit 1;
    v_carga := jsonb_build_object('transporte', 'qr_gateway', 'status', 'pendente', 'chatTipo', 'contato', 'chatJid', null, 'origem', 'plantao_whatsapp');
    if v_midia is not null then
      v_carga := v_carga || jsonb_build_object('mediaPath', v_caminho, 'mimeType', v_mime, 'mediaSize', v_tamanho, 'ptt', v_midia = 'audio',
        'fileName', case when p_tipo = 'document' and v_corpo <> '' then left(v_corpo, 200) else regexp_replace(v_caminho, '^.*/([0-9a-f-]{36}-)?', '') end);
    end if;
    insert into public.atendimento_mensagens (empresa_id, conversa_id, sessao_id, direcao, tipo, texto, media_url, mime_type, usuario_id, usuario_nome, provider_timestamp, payload) values (p_empresa, v_a.id, v_sessao, 'saida', case v_midia when 'image' then 'imagem' when 'video' then 'video' when 'audio' then 'audio' when 'document' then 'documento' else 'texto' end, coalesce(v_previa, v_corpo), case when v_midia is not null then v_caminho end, case when v_midia is not null then v_mime end, v_p.usuario_id, v_p.nome, now(), v_carga) returning id into v_msg;
    insert into public.atendimento_fila_saida (empresa_id, conversa_id, mensagem_id, telefone, tipo, texto, payload, status, whatsapp_canal_id) values (p_empresa, v_a.id, v_msg, v_a.telefone, coalesce(v_midia, 'text'), case when v_midia is null then v_p.nome || E' diz:\n' || v_corpo when v_legenda <> '' then v_p.nome || E' diz:\n' || v_legenda end, v_carga, 'pendente', p_canal);
    update public.atendimento_conversas set ultimo_preview = coalesce(v_previa, v_corpo), ultima_mensagem_em = now(), ultima_saida_em = now(), nao_lidas = 0, status = 'em_atendimento', updated_at = now() where id = v_a.id;
    update public.atendimento_sessoes set status = 'em_atendimento', responsavel_id = v_p.usuario_id, responsavel_nome = v_p.nome, assigned_at = coalesce(assigned_at, now()) where id = v_sessao;
    insert into public.atendimento_eventos (empresa_id, conversa_id, sessao_id, tipo, usuario_id, usuario_nome, dados) values (p_empresa, v_a.id, v_sessao, 'mensagem_enfileirada_qr', v_p.usuario_id, v_p.nome, jsonb_build_object('mensagem_id', v_msg, 'origem', 'plantao_whatsapp'));
    return 'respondida';
  end if;
  select p.usuario_id into v_usuario from public.whatsapp_pessoas p join public.usuarios u on u.id = p.usuario_id and u.empresa_id = p_empresa
    where p.empresa_id = p_empresa and p.codigo = v_cmd[1] and p.codigo_ate > now()
      and (select count(*) from public.whatsapp_entradas e where e.empresa_id = p_empresa and e.telefone = p_telefone and e.resultado = 'codigo_errado' and e.created_at > now() - interval '1 hour') < 5 limit 1;
  if v_usuario is null then
    insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, resultado) values (p_empresa, p_whatsapp_id, p_telefone, 'codigo_errado'); return null;
  end if;
  -- O aparelho é de quem confirmou por último.
  update public.whatsapp_pessoas set telefone = null, confirmado_em = null, receber_chat = false, receber_plantao = false, updated_at = now() where empresa_id = p_empresa and telefone = p_telefone and usuario_id <> v_usuario;
  update public.whatsapp_pessoas set telefone = p_telefone, confirmado_em = now(), codigo = null, codigo_ate = null, updated_at = now() where usuario_id = v_usuario;
  insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, usuario_id, resultado) values (p_empresa, p_whatsapp_id, p_telefone, v_usuario, 'confirmado');
  insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, texto) values (p_empresa, p_canal, 'aviso', v_usuario, p_telefone, 'Número confirmado no Atlas. Volte à tela para escolher o que quer receber aqui.');
  return 'confirmado';
end $function$;
