-- Card do grupo de orçamento: nova tentativa da IA, conversa separada de pedido e quem assumiu o card.
-- Só acrescenta colunas e, uma única vez, desliga automações que já não criavam card. Não mexe em card nem em mensagem.
-- Volta: voltar a função whatsapp-gateway e o deployment; as colunas podem ficar. Para religar um grupo, WhatsApp › Configurações.
alter table public.atendimento_whatsapp_intakes
  add column if not exists ai_tentativas integer not null default 0,
  add column if not exists ai_proxima_tentativa_em timestamptz,
  add column if not exists leitura jsonb,
  add column if not exists forcar_card boolean not null default false;
alter table public.atendimento_whatsapp_intakes drop constraint if exists atendimento_whatsapp_intakes_status_check;
alter table public.atendimento_whatsapp_intakes add constraint atendimento_whatsapp_intakes_status_check
  check (status in ('aberto', 'rascunho_criado', 'processado', 'erro', 'conversa', 'dispensado'));
create index if not exists atendimento_whatsapp_intakes_ia_pendente_idx on public.atendimento_whatsapp_intakes (empresa_id, updated_at)
  where ai_proxima_tentativa_em is not null or ai_status = 'processando';

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'atendimento_whatsapp_grupo_automacoes' and column_name = 'separar_conversa') then
    alter table public.atendimento_whatsapp_grupo_automacoes add column separar_conversa boolean not null default true;
    -- Até aqui o código só aceitava um grupo, pelo nome. Agora vale o que está ligado na tela.
    -- Os outros grupos estavam marcados, mas nunca criavam card: ficam desligados para nada mudar sozinho.
    update public.atendimento_whatsapp_grupo_automacoes a set ativo = false, updated_at = now()
      from public.atendimento_whatsapp_grupos g
     where g.id = a.grupo_id and a.tipo = 'orcamento' and a.ativo
       and regexp_replace(btrim(translate(lower(g.nome), 'áàâãäéêíóôõúüç', 'aaaaaeeiooouuc')), '\s+', ' ', 'g') <> 'orcamento / assistencia';
  end if;
end $$;

alter table public.orcamentos
  add column if not exists assumido_por_id uuid references public.usuarios(id) on delete set null,
  add column if not exists assumido_por_nome text,
  add column if not exists assumido_em timestamptz;
