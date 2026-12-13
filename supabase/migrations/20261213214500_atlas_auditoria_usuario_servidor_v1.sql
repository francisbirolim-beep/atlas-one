-- Auditoria: identifica o usuario real nas gravacoes feitas por rotas do servidor (service role), via cabecalho x-atlas-usuario.
-- Somente substitui a funcao do trigger (create or replace); nada mais muda. Rollback: reaplicar a funcao da migration 20261213210000.

create or replace function private.atlas_auditar()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_old jsonb; v_new jsonb; v_antes jsonb; v_depois jsonb; v_campos text[]; v_acao text;
  v_uid uuid := auth.uid(); v_nome text; v_perfil text := 'servidor'; v_emp uuid; v_reg text; v_setor text;
  v_ruido text[] := array['updated_at','atualizado_em','ultimo_acesso']; v_hdr text;
begin
  if tg_op = 'INSERT' then v_new := to_jsonb(new); v_acao := 'criou';
  elsif tg_op = 'DELETE' then v_old := to_jsonb(old); v_acao := 'excluiu';
  else
    v_old := to_jsonb(old); v_new := to_jsonb(new); v_acao := 'alterou';
    select array_agg(k order by k) into v_campos
      from jsonb_object_keys(v_new) k
      where k <> all(v_ruido) and (v_new->k) is distinct from (v_old->k);
    if v_campos is null then return null; end if;
    select jsonb_object_agg(k, v_old->k), jsonb_object_agg(k, v_new->k) into v_antes, v_depois
      from unnest(v_campos) k;
  end if;
  if tg_op = 'INSERT' then v_depois := v_new; elsif tg_op = 'DELETE' then v_antes := v_old; end if;
  v_reg := coalesce(v_new->>'id', v_old->>'id');
  v_emp := coalesce((v_new->>'empresa_id')::uuid, (v_old->>'empresa_id')::uuid);
  -- Rotas do servidor (service role) enviam o usuario autenticado no cabecalho x-atlas-usuario (lib/supabaseAdmin.ts).
  if v_uid is null then
    begin
      if coalesce(nullif(current_setting('request.jwt.claims', true),'')::json->>'role','') = 'service_role' then
        v_hdr := nullif(current_setting('request.headers', true),'')::json->>'x-atlas-usuario';
        if v_hdr ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
          select u.id into v_uid from public.usuarios u where u.id = v_hdr::uuid;
        end if;
      end if;
    exception when others then v_uid := null;
    end;
  end if;
  if v_uid is not null then
    select u.nome, u.role, coalesce(v_emp, u.empresa_id) into v_nome, v_perfil, v_emp from public.usuarios u where u.id = v_uid;
    v_perfil := coalesce(v_perfil, 'desconhecido');
  end if;
  v_setor := case
    when tg_table_name like 'financeiro\_%' then 'Financeiro'
    when tg_table_name like 'compras\_%' then 'Compras'
    when tg_table_name like 'metas\_%' or tg_table_name like 'comercial\_%' then 'Comercial'
    when tg_table_name in ('clientes') then 'Clientes'
    when tg_table_name in ('fornecedores') then 'Fornecedores'
    when tg_table_name in ('produtos') then 'Produtos'
    when tg_table_name like 'orcamentos%' or tg_table_name = 'balcao_vendas' then 'Orçamentos e vendas'
    when tg_table_name in ('obras','vendas_obras','medicoes_finais','kanban_obra_cards_manuais') then 'Obras'
    when tg_table_name in ('ordens_producao') then 'Produção'
    when tg_table_name in ('assistencias') then 'Assistência'
    when tg_table_name = 'prospeccoes' then 'Prospecção'
    when tg_table_name in ('usuarios','empresas') then 'Usuários e empresa'
    else tg_table_name end;
  insert into public.atlas_auditoria(empresa_id, usuario_id, usuario_nome, perfil, setor, tabela, registro_id, acao, campos_alterados, antes, depois)
  values (v_emp, v_uid, v_nome, v_perfil, v_setor, tg_table_name, v_reg, v_acao, v_campos, v_antes, v_depois);
  return null;
end $$;
