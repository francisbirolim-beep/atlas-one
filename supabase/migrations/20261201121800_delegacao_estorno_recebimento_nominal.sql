-- Delegação explícita e restrita do CANCELAMENTO de recebimentos.
-- Master continua podendo alterar e cancelar; funcionário só cancela quando autorizado nominalmente.
-- Não modifica lançamentos nem atribui papel Master. A liberação nominal é posterior ao deploy.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '45s';
DO $migracao$
DECLARE
  v_funcao regprocedure := 'public.ajustar_recebimento_venda_auditado(uuid,uuid,text,text,jsonb,numeric,date,text,text,numeric)'::regprocedure;
  v_def text;
  v_antigo text := $autorizacao_antiga$
  SELECT nome INTO v_nome
  FROM public.usuarios
  WHERE id=v_usuario AND empresa_id=v_empresa AND lower(role)='master';
  IF v_nome IS NULL THEN
    RAISE EXCEPTION 'Somente o Master pode alterar ou cancelar recebimentos.' USING ERRCODE='42501';
  END IF;
$autorizacao_antiga$;
  v_novo text := $autorizacao_nova$
  SELECT nome INTO v_nome
  FROM public.usuarios u
  WHERE u.id=v_usuario AND u.empresa_id=v_empresa
    AND (
      lower(u.role)='master'
      OR (
        p_acao='cancelar'
        AND EXISTS (
          SELECT 1
          FROM public.usuario_acessos_etapas a
          JOIN public.permissoes perm
            ON perm.usuario_id=a.usuario_id
           AND perm.empresa_id=a.empresa_id
           AND perm.setor_id='financeiro'
           AND perm.nivel='edicao'
          WHERE a.usuario_id=v_usuario AND a.empresa_id=v_empresa
            AND a.config->'acoes'->>'financeiro.recebimento.cancelar'='edicao'
        )
      )
    );
  IF v_nome IS NULL THEN
    RAISE EXCEPTION 'Sem permissão para cancelar ou alterar recebimentos.' USING ERRCODE='42501';
  END IF;
$autorizacao_nova$;
BEGIN
  SELECT pg_get_functiondef(v_funcao) INTO v_def;
  IF v_def IS NULL THEN
    RAISE EXCEPTION 'Rotina de recebimentos inexistente; migração cancelada.';
  ELSIF strpos(v_def,v_novo)>0 THEN
    RAISE NOTICE 'Delegação de estorno já está instalada.';
  ELSIF md5(v_def)<>'c17a149f3058669d4d588535c62b319c' OR strpos(v_def,v_antigo)=0 THEN
    RAISE EXCEPTION 'Definição da função foi modificada; revisar antes de aplicar.';
  ELSE
    -- A substituição conserva todos os cálculos, limites, histórico e privilégio existente.
    EXECUTE replace(v_def,v_antigo,v_novo);
  END IF;
END;
$migracao$;
COMMIT;
