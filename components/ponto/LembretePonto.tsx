'use client'
import { useCallback, useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { precisaInstalarAtlasNoIOS } from '@/lib/notificacoes'
import { LEMBRETES_PADRAO, type ConfigLembretes } from '@/lib/pontoLembretes'
import { apiPonto, mensagem } from './apiPonto'

type Info = { publicKey: string; config: ConfigLembretes }
const temAviso = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
function chaveBytes(s: string) { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)) }
async function registro() {
  const r = await navigator.serviceWorker.register('/ponto-sw.js', { scope: '/ponto', updateViaCache: 'none' })
  for (let i = 0; !r.active && i < 50; i++) await new Promise(x => setTimeout(x, 100))
  if (!r.active) throw new Error('O celular não liberou o aviso. Feche e abra o Atlas e tente de novo.')
  return r
}

/** O funcionário liga o lembrete no próprio celular. O horário vem do cadastro dele no RH. */
export default function LembretePonto() {
  const [info, setInfo] = useState<Info | null>(null), [estado, setEstado] = useState<'carregando' | 'sem' | 'instalar' | 'desligado' | 'ligado'>('carregando'), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [ocupado, setOcupado] = useState(false)
  const conferir = useCallback(async () => {
    if (precisaInstalarAtlasNoIOS()) { setEstado('instalar'); return }
    if (!temAviso()) { setEstado('sem'); return }
    const s = Notification.permission === 'granted' ? await (await navigator.serviceWorker.getRegistration('/ponto'))?.pushManager.getSubscription() : null
    // Só o registro do ponto interessa: o do Atlas usa outra chave.
    const meu = s && new Uint8Array(s.options.applicationServerKey || new ArrayBuffer(0)), i = await apiPonto<Info>('/avisos'), certa = chaveBytes(i.publicKey)
    setInfo(i)
    if (!s || !meu || meu.length !== certa.length || !meu.every((x, k) => x === certa[k])) { setEstado('desligado'); return }
    setEstado((await apiPonto<{ ligado: boolean }>('/avisos', 'POST', { acao: 'status', endpoint: s.endpoint })).ligado ? 'ligado' : 'desligado')
  }, [])
  useEffect(() => { conferir().catch(() => setEstado('desligado')) }, [conferir])
  async function fazer(f: () => Promise<string>) {
    setErro(''); setAviso(''); setOcupado(true)
    try { setAviso(await f()) } catch (e) { setErro(mensagem(e)) } finally { setOcupado(false) }
  }
  const ligar = () => fazer(async () => {
    // A permissão vem primeiro: no iPhone ela só abre logo depois do toque.
    if (await Notification.requestPermission() !== 'granted') throw new Error('O celular está bloqueando os avisos do Atlas. Libere nas configurações de notificação e tente de novo.')
    const i = info || await apiPonto<Info>('/avisos'), r = await registro(), velha = await r.pushManager.getSubscription()
    if (velha) await velha.unsubscribe()
    const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes(i.publicKey) })
    await apiPonto('/avisos', 'POST', { acao: 'assinar', assinatura: s.toJSON() })
    setInfo(i); setEstado('ligado')
    await apiPonto('/avisos', 'POST', { acao: 'teste', endpoint: s.endpoint }).catch(() => {})
    return 'Lembrete ligado. Mandei um aviso de teste agora: confira se ele apareceu e tocou.'
  })
  const atual = async () => { const s = await (await navigator.serviceWorker.getRegistration('/ponto'))?.pushManager.getSubscription(); if (!s) throw new Error('O lembrete não está ligado neste aparelho.'); return s }
  const testar = () => fazer(async () => { await apiPonto('/avisos', 'POST', { acao: 'teste', endpoint: (await atual()).endpoint }); return 'Aviso de teste enviado.' })
  const desligar = () => fazer(async () => { const s = await atual(); await apiPonto('/avisos', 'POST', { acao: 'remover', endpoint: s.endpoint }); await s.unsubscribe().catch(() => false); setEstado('desligado'); return 'Lembrete desligado neste aparelho.' })
  if (estado === 'carregando') return null
  const c = info?.config || LEMBRETES_PADRAO
  return <section className="rounded-xl border bg-white p-4 text-sm"><h2 className="flex items-center gap-2 font-bold text-slate-900"><Bell size={17} />Lembrete para bater o ponto</h2>
    {estado === 'instalar' ? <p className="mt-1 text-slate-700">No iPhone, primeiro coloque o Atlas na tela de início: abra no Safari, toque em Compartilhar e em Adicionar à Tela de Início. Depois abra por esse ícone e ligue o lembrete aqui.</p>
      : estado === 'sem' ? <p className="mt-1 text-slate-700">Este navegador não recebe avisos. Use o Chrome no Android, ou o Atlas na tela de início do iPhone.</p>
      : <><p className="mt-1 text-slate-700">{!c.ativo ? 'A empresa desligou os lembretes no momento.' : `Chega ${c.antes ? `${c.antes} min antes` : 'na hora'} de cada batida${c.depois ? ` e de novo ${c.depois} min depois, se você ainda não bateu` : ''}.`}</p>
        <div className="mt-3 flex flex-wrap gap-2">{estado === 'ligado' ? <><button disabled={ocupado} onClick={() => void testar()} className="min-h-11 rounded-lg border px-4 font-bold disabled:opacity-60">Testar aviso</button><button disabled={ocupado} onClick={() => void desligar()} className="min-h-11 rounded-lg border px-4 disabled:opacity-60">Desligar</button></> : <button disabled={ocupado} onClick={() => void ligar()} className="min-h-11 w-full rounded-lg bg-blue-900 px-4 font-bold text-white disabled:opacity-60">{ocupado ? 'Ligando...' : 'Ligar lembrete neste celular'}</button>}</div></>}
    {aviso && <p role="status" className="mt-2 rounded-lg bg-emerald-50 p-2 text-emerald-900">{aviso}</p>}
    {erro && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-red-800">{erro}</p>}
  </section>
}
