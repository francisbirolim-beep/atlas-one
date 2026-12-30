import { redirect } from 'next/navigation'

// Margem e sobra agora ficam na Precificação final. Mantém os links antigos funcionando.
export default function MargemSobraPage({ params }: { params: { id: string } }) {
  redirect(`/orcamento/${params.id}/precificacao-final`)
}
