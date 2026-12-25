# Login de teste com prazo (24/12/2026)

## Publicar
1. Aplicar a migration `20261224230000_login_teste_prazo_v1.sql` (o texto exato, registrado em schema_migrations) fora do horário de uso: ela toca cada tabela por um instante e desiste sozinha se alguma estiver ocupada por 5 s.
2. Publicar o código. A ordem inversa também não quebra nada: só a criação de teste falha até a migration entrar.
3. Conferir com um login de teste de 1 hora só com Chat: não pode ler `clientes`; encerrar e ver o acesso parar.

Feito sobre a main com o PR 1302 (Ponto, entrada e saída automática).

## Volta
```sql
alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
do $$ declare r record; begin
  for r in select schemaname, tablename from pg_policies where policyname = 'teste_prazo' loop
    execute format('drop policy teste_prazo on %I.%I', r.schemaname, r.tablename);
  end loop;
end $$;
```
Antes de voltar, encerre ou exclua os logins de teste: sem a trava, eles viram funcionários sem prazo. Se der erro geral de acesso logo após aplicar, a primeira linha sozinha já resolve.

## O que falta para a empresa de demonstração
Hoje não dá para pôr o testador numa empresa separada com segurança:
- `configuracoes_gerais` aceita cada chave uma vez só no sistema inteiro: a segunda empresa gravaria por cima da primeira.
- Preço, planos de corte e automações só abrem para a empresa de slug fixo (`private.is_bootstrap_company_member`).
- Produtos, perfis e acessórios pertencem a uma empresa; não há base técnica compartilhada nem cópia para empresa nova.
- 40 tabelas não têm `empresa_id`, e as rotas do servidor precisam de revisão uma a uma para garantir o filtro por empresa.
