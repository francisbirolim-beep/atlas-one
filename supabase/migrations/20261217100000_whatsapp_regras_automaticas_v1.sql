-- Regras automáticas do número principal (v1). ADITIVA: só acrescenta colunas
-- com padrão desligado na configuração de distribuição já existente. Nada muda
-- até o Master ligar pela tela. Rollback: DROP das 3 colunas.
-- Tudo é por empresa (empresa_id), sem nomes fixos no código.
ALTER TABLE public.atendimento_whatsapp_distribuicao
  ADD COLUMN IF NOT EXISTS repasse_automatico boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fora_horario_ativo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS responsavel_fora_horario_id uuid REFERENCES public.usuarios(id);
COMMENT ON COLUMN public.atendimento_whatsapp_distribuicao.repasse_automatico IS
  'Se o principal não responder no prazo, a conversa passa sozinha para o primeiro secundário.';
COMMENT ON COLUMN public.atendimento_whatsapp_distribuicao.fora_horario_ativo IS
  'Fora do horário do canal principal: mensagem automática e conversa com o responsável de fora de hora.';
