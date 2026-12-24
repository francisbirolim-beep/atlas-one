-- Arquivos do chat interno deixam de abrir por link público.
-- Publicar o código que gera link temporário ANTES de aplicar esta migration.
-- Volta: update storage.buckets set public=true where id='chat-anexos';
-- Quem lê: só quem pode ler uma mensagem com aquele arquivo (a RLS de chat_mensagens já filtra por conversa e empresa)
-- ou quem enviou o arquivo.
drop policy if exists "chat_anexos_select" on storage.objects;
create policy "chat_anexos_select" on storage.objects for select to authenticated
using (
  bucket_id = 'chat-anexos'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1 from public.chat_mensagens m
      where right(m.anexo_url, length(objects.name) + 13) = '/chat-anexos/' || objects.name
    )
  )
);

update storage.buckets set public = false where id = 'chat-anexos';
