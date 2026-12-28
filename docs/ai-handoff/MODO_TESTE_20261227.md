# Modo teste com reversão (27/12/2026)

Login marcado em Configurações › Testes grava no sistema real, mas cada linha criada, alterada ou excluída é anotada em `modo_teste_alteracoes`. O Master confere e reverte.

- Reconhecimento: `atlas_conferir_acesso` (começo de cada pedido) liga `atlas.modo_teste` na transação, pelo login ou pelo cabeçalho `x-atlas-usuario` do servidor. Os gatilhos `00_modo_teste` só disparam com isso ligado.
- Tabela nova: é coberta ao marcar um login (`modo_teste_cobrir_tabelas`). Em migration nova, chame essa função no fim.
- Reversão: uma transação, do fim para o começo, sem gatilhos, com conferência das ligações no fim. Saldo de estoque volta pela diferença. Campo que outra pessoa mudou depois fica como está e aparece na tela.
- Fora da reversão: o que outra pessoa faz sem ligação com o teste, cadastros feitos pelo Master, numeração (os números usados são pulados), `atlas_auditoria` (mantém o rastro) e avisos do Ponto já enviados pelo servidor.
- Teste: `npm run test:modo-teste` (inclui o fluxo inteiro revertido e comparado tabela por tabela).

## Volta
Reverta os testes abertos, volte o deploy e rode:
```sql
do $$ declare r record; begin
  for r in select c.relname, t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname in ('00_modo_teste', 'zz_modo_teste_nao_enviar') loop
    execute format('drop trigger %I on public.%I', r.tgname, r.relname);
  end loop;
end $$;
```
Emergência no acesso: `alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';` (também desliga a trava dos logins com prazo). A versão anterior de `atlas_conferir_acesso` está em `20261224230000_login_teste_prazo_v1.sql`.
