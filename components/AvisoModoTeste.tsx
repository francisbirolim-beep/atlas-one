'use client'
// Faixa para quem entrou com um login marcado como de teste: lembra que tudo será desfeito.
import { useEffect, useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { supabase } from '@/lib/supabase'

export default function AvisoModoTeste() {
  const [ativo, setAtivo] = useState(false)
  useEffect(() => {
    let vivo = true, quem = ''
    const conferir = async (id?: string) => {
      if (!id) { quem = ''; setAtivo(false); return }
      if (id === quem) return
      quem = id
      const { data } = await supabase.rpc('modo_teste_ativo')
      if (vivo && quem === id) setAtivo(data === true)
    }
    // Fora do retorno da sessão: consultar o banco dentro dele trava o cliente.
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setTimeout(() => void conferir(s?.user?.id), 0) })
    return () => { vivo = false; data.subscription.unsubscribe() }
  }, [])
  if (!ativo) return null
  return <p className="pointer-events-none fixed left-1/2 top-1 z-[70] inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 shadow"><FlaskConical size={13} aria-hidden="true" />Modo teste: será desfeito</p>
}
