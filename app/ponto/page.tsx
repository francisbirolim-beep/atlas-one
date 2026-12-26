'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Clock3, LayoutGrid, Loader2, LogOut } from 'lucide-react'
import { logout } from '@/lib/auth'
import { apiPonto, mensagem } from '@/components/ponto/apiPonto'
import CapturaPonto, { type Captura } from '@/components/ponto/CapturaPonto'
import FolhaPonto, { AvisoTeste, CartaoDia, EscolherMes, nomeMes } from '@/components/ponto/FolhaPonto'
import LembretePonto from '@/components/ponto/LembretePonto'
import ResumoMeuPonto from '@/components/ponto/ResumoMeuPonto'
import { afastamentoNaData, textoPeriodo, TIPOS_AFASTAMENTO, type Afastamento } from '@/lib/rhAfastamento'
import type { FolhaMes } from '@/lib/rhPonto'

type Dados = { agora: string; hoje: string; mes: string; nome: string; podeAprovar: boolean; soPonto: boolean; participa: boolean; avisoLido?: boolean; parados?: Pick<Afastamento, 'tipo' | 'inicio' | 'fim'>[]; folha: FolhaMes | null }
const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit' })

export default function MeuPonto() {
  const [dados, setDados] = useState<Dados | null>(null), [mes, setMes] = useState(''), [relogio, setRelogio] = useState(''), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [salvando, setSalvando] = useState(false), [aberta, setAberta] = useState(false), [erroBatida, setErroBatida] = useState('')
  const diferenca = useRef(0), chave = useRef(''), pedido = useRef(0)
  const carregar = useCallback(async (m: string) => {
    const n = ++pedido.current, saiu = Date.now()
    try {
      const d = await apiPonto<Dados>(m ? '?mes=' + m : '')
      if (n !== pedido.current) return
      diferenca.current = Date.parse(d.agora) - (saiu + Date.now()) / 2
      setDados(d); setErro('')
    } catch (e) { if (n === pedido.current) setErro(mensagem(e)) }
  }, [])
  useEffect(() => { void carregar(mes) }, [carregar, mes])
  useEffect(() => { const t = setInterval(() => setRelogio(hora.format(new Date(Date.now() + diferenca.current))), 500); return () => clearInterval(t) }, [])

  async function bater(c: Captura) {
    if (salvando) return
    setSalvando(true); setErroBatida(''); setAviso('')
    // A chave só troca depois da confirmação: repetir após queda de sinal não cria batida dobrada.
    if (!chave.current) chave.current = crypto.randomUUID()
    const f = new FormData()
    f.set('chave', chave.current)
    if (c.posicao) { f.set('lat', String(c.posicao.lat)); f.set('lng', String(c.posicao.lng)); f.set('precisao', String(c.posicao.precisao)) }
    if (c.foto) f.set('foto', c.foto, 'ponto.jpg')
    try {
      const { marcacao: m } = await apiPonto<{ marcacao: { nsr: number; marcado_em: string; foto: boolean; local: string } }>('', 'POST', f)
      chave.current = ''; setAberta(false)
      setAviso(`Batida de teste gravada às ${hora.format(new Date(m.marcado_em))} · nº ${m.nsr} · ${m.local}${m.foto ? '' : ' · sem foto'}`)
      if (mes) setMes(''); else await carregar('')
    } catch (e) { setErroBatida(mensagem(e)) } finally { setSalvando(false) }
  }
  async function entendi() {
    try { await apiPonto('/ciencia', 'POST', {}); setDados(d => d && { ...d, avisoLido: true }); setErro('') } catch (e) { setErro(mensagem(e)) }
  }
  const hoje = dados?.folha?.dias.find(d => d.data === dados.hoje)
  const proxima = hoje?.esperadas[hoje.itens.length], paradoHoje = dados ? afastamentoNaData((dados.parados || []).filter(x => x.tipo !== 'falta'), dados.hoje) : null, rotulo = proxima ? 'Bater: ' + proxima.toLowerCase() : paradoHoje ? 'Bater mesmo assim' : 'Bater ponto', proximos = (dados?.parados || []).filter(x => x !== paradoHoje && x.tipo !== 'falta')
  return <main className="min-h-screen bg-slate-50 p-4 pb-28 sm:p-6"><div className="mx-auto max-w-xl space-y-4">
    <header className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-slate-600">Atlas Ponto</p><h1 className="text-2xl font-bold text-slate-900">Meu ponto</h1></div>{dados?.podeAprovar && <Link href="/ponto/equipe" className="rounded-xl border bg-white px-4 py-2.5 text-sm font-bold">Equipe</Link>}</header>
    <nav aria-label="Atalhos" className="flex flex-wrap gap-2 text-sm">{dados && !dados.soPonto && <Link href="/entrada" className="inline-flex min-h-11 items-center gap-2 rounded-lg border bg-white px-3 font-semibold"><LayoutGrid size={16} />Outros aplicativos</Link>}<button onClick={() => void logout()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border bg-white px-3 font-semibold"><LogOut size={16} />Sair</button></nav>
    <AvisoTeste />
    {!dados && !erro && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="animate-spin" size={17} />Carregando seu ponto...</p>}
    {dados && !dados.participa && <p className="rounded-xl border bg-white p-5 text-sm text-slate-700">Você ainda não participa do teste. O Master inclui cada pessoa na tela Equipe.</p>}
    {dados?.participa && <section className="rounded-2xl border bg-white p-5 text-center">
      <p className="text-sm text-slate-600">{dados.nome}</p>
      <p className="my-2 text-5xl font-bold tabular-nums text-slate-900" aria-label="Hora do servidor">{relogio || '--:--:--'}</p>
      {paradoHoje && <div role="status" className="mb-3 rounded-xl bg-violet-50 p-3 text-violet-950"><p className="text-lg font-bold">{TIPOS_AFASTAMENTO[paradoHoje.tipo]}</p><p className="text-sm">{textoPeriodo(paradoHoje)}. Você não precisa bater ponto. Se bater, fica esperando o RH.</p></div>}
      {dados.avisoLido ? <button onClick={() => { setErroBatida(''); setAviso(''); setAberta(true) }} className="flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-blue-900 px-4 text-lg font-bold text-white"><Clock3 size={22} />{rotulo}</button> : <div className="rounded-xl bg-slate-50 p-4 text-left text-sm text-slate-700">
        <h2 className="font-bold text-slate-900">Foto e localização</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5"><li>Cada batida guarda uma foto sua, tirada na hora, e o lugar onde o celular está.</li><li>Serve para uma pessoa conferir quem bateu e onde. Não há reconhecimento facial.</li><li>A câmera e o GPS só ligam na tela da batida. Você não é acompanhado durante o dia.</li><li>Só você e quem aprova o ponto veem a foto.</li></ul>
        <button onClick={() => void entendi()} className="mt-3 min-h-12 w-full rounded-xl bg-blue-900 font-bold text-white">Li e entendi</button></div>}
      <p className="mt-2 text-xs text-slate-600">Vale a hora do servidor, não a do celular.</p>
    </section>}
    {aviso && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{aviso}</p>}
    {erro && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro} <button onClick={() => void carregar(mes)} className="font-bold underline">Atualizar</button></div>}
    {proximos.length > 0 && <section className="rounded-xl border bg-white p-4 text-sm"><h2 className="font-bold text-slate-900">Próximos dias parados</h2><ul>{proximos.map(x => <li key={x.inicio}>{TIPOS_AFASTAMENTO[x.tipo]}: {textoPeriodo(x)}</li>)}</ul></section>}
    {dados?.participa && dados.avisoLido && <LembretePonto />}
    {hoje && <section className="space-y-2"><h2 className="font-bold text-slate-900">Hoje</h2><CartaoDia dia={hoje} /></section>}
    {dados?.folha && <section className="space-y-3"><h2 className="font-bold text-slate-900">Folha de {nomeMes(dados.mes)}</h2><div className="flex flex-wrap items-end gap-2"><EscolherMes mes={mes || dados.mes} hoje={dados.hoje} mudar={setMes} /><Link href={`/ponto/espelho?mes=${dados.mes}`} className="inline-flex min-h-11 items-center rounded-lg border bg-white px-4 text-sm font-bold">Abrir para imprimir</Link></div><ResumoMeuPonto folha={dados.folha} /><FolhaPonto folha={dados.folha} /></section>}
    {aberta && <CapturaPonto titulo={rotulo} enviando={salvando} erro={erroBatida} confirmar={c => void bater(c)} fechar={() => setAberta(false)} />}
  </div></main>
}
