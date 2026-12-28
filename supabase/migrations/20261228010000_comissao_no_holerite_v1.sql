-- Comissão paga no holerite: quem escolhe isso no RH não gera conta a pagar separada. Só acrescenta campos.
alter table public.comercial_beneficiarios add column if not exists pagar_no_holerite boolean not null default false;
alter table public.comercial_apuracoes_comissao add column if not exists holerite_id uuid references public.rh_holerites(id);
create index if not exists comercial_apuracoes_comissao_holerite_idx on public.comercial_apuracoes_comissao (holerite_id) where holerite_id is not null;
alter table public.rh_holerites add column if not exists calculo jsonb;
notify pgrst, 'reload schema';
