# Atlas One — Protocolo de controle de qualidade

Cada correção ou funcionalidade deve ter uma etapa explícita de revisão e testes,
separada da implementação. Não presumir a existência de agentes autônomos ou de
testes que não foram executados.

## Antes da publicação
- Identificar a versão efetivamente publicada e comparar a base do ajuste.
- Trabalhar em branch/worktree isolado; manter dados e fluxos existentes.
- Definir os critérios de aceitação e os cenários normais, de erro e de regressão.
- Testar com dados fictícios, incluindo permissões, isolamento por empresa,
  integridade de vínculos e persistência após reabrir a tela.
- Conferir desktop, tablet e celular quando houver mudança de interface.
- Conferir os PDFs e imagens reais dos perfis e acessórios quando aplicável;
  nunca inventar receita de corte ou imagem técnica.
- Executar testes automatizados, TypeScript e build.
- Registrar falhas preexistentes comparando com a base anterior; bloquear a
  publicação diante de regressão crítica ou evidência insuficiente no fluxo afetado.
- Preparar a publicação sem trocar o domínio em uso; promover somente a versão validada.

## Depois da publicação
- Confirmar o deployment ativo, resposta das rotas e logs de erro.
- Executar smoke test autenticado em ambiente controlado, sem modificar obras
  reais como teste. Registrar explicitamente se essa etapa não pôde ser feita.
- Manter referência da versão anterior para reversão segura, sem apagar dados.
- Registrar resultados como aprovado, reprovado, bloqueado ou não executado;
  distinguir teste simulado de teste ponta a ponta em produção.

## Contramarcos — auditoria de 01/12/2026
- Filtro 8 de 10, painel fixo CM200, override de perfil: teste automatizado passou.
- Rota de definição de perfil: 12 cenários com autenticação e banco simulados.
- Migrações anteriores: PostgreSQL isolado, teste aprovado.
- Testes de PDF e checklist: adaptadores de teste corrigidos; aprovados.
- Pendência preexistente: teste de cotas do croqui registra invasão do checklist
  no caso Baixo 3091 mm, também na versão anterior à correção de contramarcos.
- Pendências: teste visual autenticado completo; validação técnica da receita
  de corte de painel fixo. Não liberar fórmula por suposição.
