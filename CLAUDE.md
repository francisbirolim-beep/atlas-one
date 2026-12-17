# CLAUDE.md — Atlas One

## Visao geral
Atlas One e um ERP interno para empresa de esquadrias (portas/janelas): orcamento, kanban de vendas, medicao final em obra, cadastro de clientes/produtos/fornecedores, CRM e um modulo de IA/agente.

## Arquitetura essencial
Next.js 14 (App Router) + TypeScript + Tailwind, backend em Supabase (Postgres + Storage), acessado direto do client via lib/*.ts (sem camada de API propria na maioria dos casos). Desenvolvimento e validacao sao locais; a integracao Git da Vercel fica desconectada e deployments sao manuais e deliberados. Detalhes em docs/ai-handoff/ARCHITECTURE.md.

## Regras para agentes de IA
- O Atlas One pode ser desenvolvido por diferentes agentes de IA. O repositorio e a UNICA fonte da verdade. Nenhum agente deve assumir que uma funcionalidade esta implementada apenas porque aparece em documentacao — antes de alterar codigo, verifique o estado real do repositorio.
- ANTES de implementar qualquer coisa, leia docs/ai-handoff/CURRENT_STATE.md e docs/ai-handoff/NEXT_TASK.md.
- Nunca commitar direto na branch main. Sempre: branch nova -> validar localmente com `npm run release:check` -> PR -> merge manual. Nao usar Preview Vercel como teste cotidiano; Preview so deve ser disparado manualmente quando houver um pacote candidato real.
- Ao finalizar uma implementacao relevante, atualize docs/ai-handoff/CURRENT_STATE.md, docs/ai-handoff/IMPLEMENTATIONS.md e docs/ai-handoff/NEXT_TASK.md.
- Decisoes tecnicas ja tomadas (que nao devem ser revertidas sem necessidade) estao em docs/ai-handoff/DECISIONS.md.
- REGRA GERAL DE RESPONSIVIDADE: qualquer tela nova ou alterada deve ser mobile-first e manter navegação, campos, listas, Kanbans, modais e ações funcionais em celulares Android/iPhone, tablets/iPad, notebooks, PCs e MacBooks, em retrato e paisagem. Validar larguras de 320, 360, 390, 768, 1024 e 1440 px, Safari/WebKit, Chrome/Chromium e Edge quando disponíveis. Evitar overflow horizontal da página; grids passam a coluna em telas estreitas, campos numéricos usam teclado adequado e botões devem permitir toque confortável. Não considerar verificação de código equivalente à homologação em aparelhos reais. Publicar somente após os testes aplicáveis, preservando os módulos atuais.
- REGRA DE PRESERVACAO FUNCIONAL: uma alteracao deve mexer somente no escopo solicitado. Nao remover, ocultar, substituir ou zerar campos, botoes, anexos, acoes ou fluxos que ja funcionavam, salvo pedido explicito. Mudancas devem ser aditivas por padrao e a validacao deve conferir regressao das funcoes vizinhas.
- REGRA PRONTO PARA VENDER (Francis, 17/12/2026): tudo que for criado ou corrigido daqui para frente deve funcionar para qualquer empresa que compre o Atlas, sem mexer em codigo. Nada de nomes de pessoas, empresa, telefone ou regras da Esquadrifacio fixos no codigo: isso vira configuracao por empresa (empresa_id), editada pelo Master na tela. Uma empresa nova comeca zerada nos dados dela (clientes, obras, financeiro, conversas), mas recebe pronta a base tecnica compartilhada (perfis, acessorios, formulas, tipologias e demais cadastros tecnicos) para fazer tudo que a Esquadrifacio faz. Ao corrigir algo antigo que fere esta regra, ajustar junto. Detalhes em docs/ai-handoff/DECISIONS.md.
- REGRA DE PUBLICACAO SEGURA (obrigatoria para Claude, ChatGPT e qualquer agente): (1) o que ja funciona nao muda; so mexer no escopo pedido. (2) TODA publicacao em producao faz backup antes: anotar o deployment anterior da Vercel (id/URL, para rollback) no PR e, se a mudanca tocar o banco, fazer backup/ponto de volta (copia das tabelas afetadas ou backup da aplicacao em /api/backup) e registrar o plano de rollback no PR. (3) Se a publicacao der errado, voltar imediatamente ao deployment anterior (Vercel rollback) e/ou restaurar o backup, antes de qualquer nova tentativa. (4) Toda migration aplicada no banco deve estar commitada no MESMO PR, com a mesma versao e texto exato. (5) Apos publicar, conferir a funcao alterada e as vizinhas.

## Comandos essenciais
`npm run dev:lan` para desenvolvimento local, `npm run typecheck`, `npm run validate`, `npm run release:check`, `npm run vercel:preview` e `npm run vercel:prod`. Os dois comandos Vercel sao manuais e protegidos por preflight. Detalhes em docs/ai-handoff/COMMANDS.md.

## Documentacao
Toda a documentacao de handoff entre agentes fica em docs/ai-handoff/:
- CURRENT_STATE.md — o que esta REALMENTE funcionando, parcial, ou nao implementado.
- NEXT_TASK.md — onde o desenvolvimento parou e proximo passo recomendado.
- ARCHITECTURE.md — estrutura do projeto.
- DECISIONS.md — decisoes tecnicas a preservar.
- IMPLEMENTATIONS.md — historico cronologico resumido.
- COMMANDS.md — comandos de desenvolvimento.
