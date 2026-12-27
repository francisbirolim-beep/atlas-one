-- O que a empresa já orçou, resumido por tipologia e tamanho, para sugerir a tipologia de um pedido novo. Só leitura.
create or replace function public.atlas_historico_tipologias(p_empresa uuid) returns table (tipologia text, folhas text, largura integer, altura integer, vezes bigint)
language sql stable security definer set search_path = '' as $f$
  select t.label, x ->> 'folhas', m.l, m.a, count(*)
  from public.orcamentos o
  cross join lateral jsonb_array_elements(case when jsonb_typeof(o.itens) = 'array' then o.itens else '[]'::jsonb end) x
  join public.tipologias t on t.id::text = x ->> 'tipologia_id'
  cross join lateral (select case when x ->> 'largura_mm' ~ '^[0-9]{2,5}(\.[0-9]+)?$' then round((x ->> 'largura_mm')::numeric, -2)::integer end l,
    case when x ->> 'altura_mm' ~ '^[0-9]{2,5}(\.[0-9]+)?$' then round((x ->> 'altura_mm')::numeric, -2)::integer end a) m
  where o.empresa_id = p_empresa
  group by 1, 2, 3, 4
  order by 5 desc
  limit 3000
$f$;
revoke all on function public.atlas_historico_tipologias(uuid) from public, anon, authenticated;
grant execute on function public.atlas_historico_tipologias(uuid) to service_role;
