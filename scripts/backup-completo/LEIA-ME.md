# Backup completo do Atlas One

Esta pasta permite a qualquer programador remontar o Atlas sem depender de ninguém.
**Ela contém dados de clientes, valores e senhas embaralhadas. Não compartilhe o link com quem não precisa.**

| Pasta | O que é |
|---|---|
| `banco/AAAA-MM-DD/atlas-HHhMM.dump` | O banco inteiro naquele dia: estrutura, dados, regras de acesso e usuários |
| `arquivos/` | Fotos, PDFs, áudios e mídias do WhatsApp. `arquivos.json` liga cada arquivo ao nome original |
| `codigo/atlas-one.bundle` | O código com todo o histórico |
| `codigo/atlas-one-codigo-e-documentos.zip` | O código de hoje, para abrir sem ferramentas. A explicação do sistema está em `docs/ai-handoff` |
| `ULTIMO-BACKUP.txt` | Data e resultado do último backup |

## O que NÃO está aqui
As chaves e senhas (Vercel, WhatsApp, W.Vetro, inteligência artificial, certificado). Guarde-as em um cofre de senhas. Os nomes estão em `.env.example` e em `app`/`lib` (`process.env`).

## Como remontar
1. **Código:** `git clone atlas-one.bundle atlas-one`. É Next.js 14 com TypeScript.
2. **Banco:** criar um projeto Supabase com PostgreSQL 17 ou mais novo e ligar as extensões de `extensoes.txt`. Em projeto novo do Supabase os esquemas `auth` e `storage` já existem; por isso:
   - estrutura e dados do Atlas: `pg_restore --no-owner --schema=public --schema=private --schema=backup --schema=supabase_migrations -d "$URL" atlas-HHhMM.dump`
   - usuários e lista de arquivos: `pg_restore --no-owner --data-only --disable-triggers --schema=auth --schema=storage -d "$URL" atlas-HHhMM.dump` (ignorar conflitos das tabelas de versão do próprio Supabase)
   - restaurar os usuários (`auth`) antes de criar as chaves estrangeiras de `public`; se aparecer erro de referência, repetir a primeira etapa com `--section=post-data`
   - regras de acesso dos arquivos e a conferência do login de teste: reaplicar as migrations que tratam de `storage.objects` e a linha `alter role authenticator set pgrst.db_pre_request` da migration `20261224230000`
   - tarefas agendadas do banco: esquema `cron`
3. **Arquivos:** com os buckets já criados pela volta do banco, rodar `node scripts/backup-completo/restaurar-arquivos.mjs <config do projeto novo> <pasta arquivos>`. Ele envia cada item de `arquivos.json` com o nome original, baixa de volta e compara. `--amostra=60` testa só uma parte.
4. **Site:** publicar em Vercel ou outro servidor Node, com as variáveis de `.env.example`.
5. **WhatsApp:** função `supabase/functions/whatsapp-gateway` e o programa `scripts/whatsapp-gateway.mjs`. Será preciso ler o QR Code de novo.
6. Os endereços de foto gravados no banco apontam para o Supabase antigo; trocar pelo endereço novo.

Ensaie a volta em um projeto vazio pelo menos uma vez por semestre. Backup que nunca foi restaurado não é garantia.

## Como instalar a rotina (Mac ou Windows)
Precisa de Node 20 ou mais novo, Git com acesso ao repositório e PostgreSQL 17 (só `pg_dump`, `pg_restore` e `psql`).

Rodar `node scripts/backup-completo/configurar.mjs`. Ele pergunta cada item, sem mostrar as senhas, e grava `.atlas-backup.env` na pasta do usuário, **fora do OneDrive**. Quem digita é o dono do Atlas. O arquivo fica assim:

```
DESTINO=/caminho/do/OneDrive/Atlas/Backup
DB_HOST=
DB_PORT=5432
DB_USER=
DB_SENHA=
SUPABASE_URL=
SUPABASE_SECRET_KEY=
REPOSITORIO=https://github.com/francisbirolim-beep/atlas-one.git
MANTER_DIAS=30
```

Usar a conexão "Session pooler" do Supabase (porta 5432). Rodar: `node scripts/backup-completo/backup.mjs`.
Depois agendar duas vezes por dia (fica guardado o mais novo de cada dia) no Agendador de Tarefas (Windows) ou no launchd (Mac), com o computador ligado.
Ficam guardados os últimos 30 dias do banco e o primeiro backup de cada mês. Arquivo apagado no Atlas não é apagado do backup.
