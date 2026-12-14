# Plano seguro: fechar a leitura aberta de financeiro_contas_receber (14/12/2026)

## Situação medida no banco (somente leitura, 14/12)
- A tabela tem RLS ligada, mas a única política de SELECT é `financeiro_contas_receber_authenticated_select` com `using ((select auth.uid()) is not null)`: **qualquer usuário logado lê todos os títulos**, de qualquer empresa. (`financeiro_recebimentos`, ao contrário, já é limitada por `empresa_id`.)
- Hoje: 1 empresa, 100 títulos, nenhum sem `empresa_id`, 4 masters, 4 funcionários, 0 gerentes.
- Quem lê a tabela direto do navegador: detalhe da obra (`app/obras/[id]`), Cliente 360 (`VendasCliente360`, `VendaObraCentral`, `Cliente360Andamento`, `lib/cliente360.ts`), recibo (`app/clientes/[id]/vendas/.../recibo`) e `lib/agente.ts`. Obras (lista) e painel inicial já passam pela API `/api/financeiro/saldo-obras` (#1230).

## Fase A — isolar por empresa (recomendada agora, não bloqueia ninguém)
Troca a condição "qualquer logado" por "logado da mesma empresa do título":
```sql
begin;
drop policy financeiro_contas_receber_authenticated_select on public.financeiro_contas_receber;
create policy financeiro_contas_receber_authenticated_select on public.financeiro_contas_receber
  for select to authenticated
  using (empresa_id = (select private.current_empresa_id()));
commit;
```
- Teste antes (feito, somente leitura): com a condição nova, os 4 masters e os 4 funcionários continuam vendo os 100 títulos (mesma contagem de hoje). Ninguém perde acesso hoje; só impede leitura entre empresas se houver uma segunda.
- Backup: a política original está registrada acima; os dados não são tocados.
- Rollback (imediato, mesma sessão do Supabase):
```sql
drop policy financeiro_contas_receber_authenticated_select on public.financeiro_contas_receber;
create policy financeiro_contas_receber_authenticated_select on public.financeiro_contas_receber
  for select to authenticated using ((select auth.uid()) is not null);
```
- Verificação depois: rodar a consulta de contagem por perfil (acima) e abrir detalhe da obra, Cliente 360 e um recibo com um funcionário.
- Como é migration, entra no repositório no mesmo PR com a versão e o texto exatos aplicados (por isso não está em supabase/migrations/ até ser aprovada).

## Fase B — limitar por perfil (só depois da A, exige decisão e trabalho maior)
Objetivo: funcionário sem permissão não ler títulos direto. As permissões vivem em `permissoes` + `usuario_acessos_etapas` (JSON), difíceis de espelhar em SQL, e Cliente 360/obra precisam continuar funcionando para quem trabalha com vendas. Caminho:
1. Mover as leituras acima para APIs de servidor que conferem a permissão (como `saldo-obras`), uma tela por PR, com teste.
2. Só então trocar a política por `empresa_id = current_empresa_id() and (private.is_master_atlas() or private.is_acesso_total_atlas())` (service role das APIs não passa por RLS).
3. Antes de cada passo: backup da política, rollback pronto, teste com um funcionário real.
Estimativa: ~5 PRs pequenos. Risco: bloquear telas que ainda leiam direto; por isso a A vem sozinha e a B só em etapas.

## Decisão pedida
Aprovar a Fase A (aplicar a política por empresa) e, separadamente, se quer que eu comece a Fase B.

## Fase A aplicada (14/12/2026, aprovada pelo usuário)
- Aplicada com `alter policy ... using (empresa_id = (select private.current_empresa_id()))` (mesmo efeito do drop+create, sem remover a política). Versão 20261214170000, arquivo em supabase/migrations com o texto exato.
- Verificação: política nova ativa; os 8 usuários (4 masters, 4 funcionários) continuam vendo os 100 títulos da empresa.
- Rollback: `alter policy financeiro_contas_receber_authenticated_select on public.financeiro_contas_receber using ((select auth.uid()) is not null);`
- Fase B (limitar por perfil) continua pendente e não aprovada.
