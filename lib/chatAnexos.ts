'use client'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { anexosParaAssinar, comLinksAssinados, VALIDADE_LINK_SEGUNDOS, type LinkAssinado } from './chatAnexosRegras'

/**
 * O banco guarda só o endereço fixo do arquivo, que não abre sozinho (bucket privado).
 * Aqui cada arquivo da conversa aberta recebe um link temporário, renovado enquanto a tela estiver aberta.
 * O banco só assina para quem pode ler uma mensagem com aquele arquivo.
 */
export function useAnexosAssinados<T extends { anexo_url?: string | null }>(mensagens: T[]): T[] {
  const [links, setLinks] = useState<Record<string, LinkAssinado>>({})
  const [relogio, setRelogio] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => setRelogio(n => n + 1), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const faltam = anexosParaAssinar(mensagens, links, Date.now()).join('\n')
  useEffect(() => {
    if (!faltam) return
    let ativo = true
    void supabase.storage.from('chat-anexos').createSignedUrls(faltam.split('\n'), VALIDADE_LINK_SEGUNDOS).then(({ data }) => {
      if (!ativo || !data) return
      const venceEm = Date.now() + VALIDADE_LINK_SEGUNDOS * 1000
      const novos: Record<string, LinkAssinado> = {}
      for (const item of data) if (item.path && item.signedUrl) novos[item.path] = { url: item.signedUrl, venceEm }
      if (Object.keys(novos).length) setLinks(atual => ({ ...atual, ...novos }))
    }).catch(() => {})
    return () => { ativo = false }
  }, [faltam, relogio])

  return useMemo(() => comLinksAssinados(mensagens, links), [mensagens, links])
}

