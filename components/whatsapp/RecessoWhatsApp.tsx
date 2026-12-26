'use client'
import { useCallback, useEffect, useState } from 'react'
import { tokenAtual } from '@/lib/auth'
import { MENSAGEM_RECESSO_PADRAO, montarMensagemRecesso, type HorarioSemanal, type Recesso } from '@/lib/whatsappAutomacao'

type Dados = { temCanal: boolean; conectado: boolean; quemRecebe: string | null; horario: HorarioSemanal | null; recesso: Recesso | null; outros?: (Recesso & { id: string })[] }
const URL = '/api/integracoes/whatsapp/recesso', br = (d: string) => d.split('-').reverse().join('/')
const campo = 'mt-1 w-full min-w-0 rounded-xl border bg-white px-3 py-2 font-normal'

/** Salva à parte da distribuição: ligar o recesso não mexe nas outras regras. */
export default function RecessoWhatsApp() {
  const [d, setD] = useState<Dados | null>(null), [f, setF] = useState<Recesso>({ inicio: '', fim: '', mensagem: MENSAGEM_RECESSO_PADRAO }), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [salvando, setSalvando] = useState(false), [dia, setDia] = useState({ inicio: '', fim: '', mensagem: 'Olá! Obrigado pela sua mensagem.\n\nHoje não temos atendimento e voltamos {{retorno}}.' })
  const chamar = useCallback(async (corpo?: unknown, metodo = 'PUT') => {
    const r = await fetch(URL, { method: corpo ? metodo : 'GET', cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await tokenAtual() || ''}` }, body: corpo ? JSON.stringify(corpo) : undefined }), j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || 'Não foi possível concluir.')
    return j
  }, [])
  const carregar = useCallback(async () => { const x = await chamar() as Dados; setD(x); if (x.recesso) setF(x.recesso) }, [chamar])
  useEffect(() => { carregar().catch(e => setErro(e.message)) }, [carregar])
  async function salvar(corpo: unknown, ok: string, metodo = 'PUT') {
    setErro(''); setAviso(''); setSalvando(true)
    try { await chamar(corpo, metodo); await carregar(); setAviso(ok) } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível salvar.') } finally { setSalvando(false) }
  }
  const pronto = f.inicio && f.fim && f.fim >= f.inicio && f.mensagem.trim()
  return <section className="rounded-2xl border border-amber-300 bg-amber-50/50 p-4">
    <h2 className="font-bold text-slate-900">Recesso e férias coletivas</h2>
    <p className="mt-1 text-xs text-slate-600">Nesses dias, quem escrever no número principal recebe a mensagem uma vez, e a conversa vai para {d?.quemRecebe ? <b>{d.quemRecebe}</b> : 'quem recebe fora do horário'}, com aviso no celular. Quem já estiver sendo respondido por uma pessoa não recebe a mensagem.</p>
    {d?.recesso && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Recesso ligado: {br(d.recesso.inicio)} a {br(d.recesso.fim)}.</p>}
    {d && !d.temCanal && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">Não há número principal ativo.</p>}
    {d?.temCanal && !d.conectado && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">O número principal está desconectado. A mensagem só sai com ele conectado.</p>}
    {d && !d.quemRecebe && <p className="mt-3 rounded-xl bg-white p-3 text-sm text-slate-800">Antes, ligue acima “Fora do horário e fim de semana”, escolha quem recebe as conversas e salve.</p>}
    <form onSubmit={e => { e.preventDefault(); void salvar(f, 'Recesso ligado.') }} className="mt-3 space-y-3">
      <div className="grid gap-3 min-[400px]:grid-cols-2"><label className="min-w-0 text-sm font-semibold text-slate-700">Primeiro dia fechado<input required type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} className={campo} /></label><label className="min-w-0 text-sm font-semibold text-slate-700">Último dia fechado<input required type="date" min={f.inicio || undefined} value={f.fim} onChange={e => setF({ ...f, fim: e.target.value })} className={campo} /></label></div>
      <label className="block text-sm font-semibold text-slate-700">Mensagem<textarea required rows={6} minLength={10} maxLength={1000} value={f.mensagem} onChange={e => setF({ ...f, mensagem: e.target.value })} className={campo} /></label>
      <p className="text-xs text-slate-600">Onde estiver {'{{retorno}}'}, o Atlas escreve o dia em que a empresa volta.</p>
      {pronto && <div className="rounded-xl border bg-white p-3 text-sm"><p className="text-xs font-bold text-slate-600">Como o cliente vai receber</p><p className="mt-1 whitespace-pre-wrap break-words">{montarMensagemRecesso(f, d?.horario)}</p></div>}
      <div className="flex flex-wrap gap-2"><button disabled={salvando || !d?.quemRecebe} className="min-h-11 rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{salvando ? 'Salvando...' : d?.recesso ? 'Salvar recesso' : 'Ligar recesso'}</button>{d?.recesso && <button type="button" disabled={salvando} onClick={() => void salvar({ desligar: true }, 'Recesso desligado.')} className="min-h-11 rounded-xl border bg-white px-4 py-2 text-sm font-bold">Desligar recesso</button>}</div>
    </form>
    <div className="mt-4 border-t border-amber-200 pt-4">
      <h3 className="text-sm font-bold text-slate-900">Outros dias sem atendimento</h3>
      <p className="mt-1 text-xs text-slate-600">Feriado, ponte ou um dia avulso. Funciona igual ao recesso.</p>
      {d?.outros?.map(o => <div key={o.id} className="mt-2 flex items-center justify-between gap-2 rounded-xl border bg-white px-3 py-1 text-sm"><span>{o.inicio === o.fim ? br(o.inicio) : `${br(o.inicio)} a ${br(o.fim)}`}</span><button type="button" disabled={salvando} onClick={() => void salvar({ apagar: o.id }, 'Dia retirado.', 'POST')} className="min-h-11 px-2 font-semibold text-red-700">Retirar</button></div>)}
      <form onSubmit={e => { e.preventDefault(); void salvar(dia, 'Dia programado.', 'POST').then(() => setDia(x => ({ ...x, inicio: '', fim: '' }))) }} className="mt-3 space-y-3">
        <div className="grid gap-3 min-[400px]:grid-cols-2"><label className="min-w-0 text-sm font-semibold text-slate-700">Dia sem atendimento<input required type="date" value={dia.inicio} onChange={e => setDia({ ...dia, inicio: e.target.value })} className={campo} /></label><label className="min-w-0 text-sm font-semibold text-slate-700">Até (opcional)<input type="date" min={dia.inicio || undefined} value={dia.fim} onChange={e => setDia({ ...dia, fim: e.target.value })} className={campo} /></label></div>
        <label className="block text-sm font-semibold text-slate-700">Mensagem ao cliente<textarea required rows={4} minLength={10} maxLength={1000} value={dia.mensagem} onChange={e => setDia({ ...dia, mensagem: e.target.value })} className={campo} /></label>
        <button disabled={salvando || !d?.quemRecebe} className="min-h-11 rounded-xl border border-blue-700 bg-white px-4 py-2 text-sm font-bold text-blue-800 disabled:opacity-50">Programar dia</button>
      </form>
    </div>
    {aviso && <p role="status" className="mt-2 text-sm font-semibold text-emerald-800">{aviso}</p>}{erro && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{erro}</p>}
  </section>
}
