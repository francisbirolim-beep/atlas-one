'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'

type Canal = { id: string; usuario_id: string; nome: string; dono: string; meu: boolean; numero_conectado: string | null; gateway_status: string; conexao_pausada: boolean; qr: string | null }
type Voz = { metas: boolean; leis: boolean; outro: string | null; limite: number; gasto: number }
type Dados = { master: boolean; chatAtivo: boolean; plantao: boolean; numeroEmpresa: string | null; empresaConectada: boolean; eu: { telefone: string | null; receber_chat: boolean; esperar_abertura: boolean; receber_plantao: boolean; receber_demora: boolean }; demora: { ativo: boolean; prazo: number }; pessoas: { id: string; nome: string; apelido: string | null; recebe: boolean }[]; canais: Canal[]; usuarios?: { id: string; nome: string }[]; metasCanal?: string | null; tributarioCanal?: string | null; voz?: Voz | null }
const botao = 'inline-flex min-h-11 items-center justify-center rounded-xl border bg-white px-4 text-sm font-semibold text-slate-800 disabled:opacity-50', forte = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white disabled:opacity-50', campo = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border bg-white px-3 font-normal'
const fone = (n: string | null) => { const m = /^55(\d\d)(\d{4,5})(\d{4})$/.exec(n || ''); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : n || '' }
const estado = (c: Canal) => c.conexao_pausada ? 'Desconectado por você' : ({ connected: 'Conectado', qr: 'Esperando a leitura do QR', connecting: 'Conectando', disconnected: 'Conectando', mismatch: 'Número diferente do esperado' } as Record<string, string>)[c.gateway_status] || 'Desconectado'
function Chave({ t, d, v, muda, off }: { t: string; d?: string; v: boolean; muda: (v: boolean) => void; off?: boolean }) {
  return <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-blue-700" checked={v} disabled={off} onChange={e => muda(e.target.checked)} /><span className="min-w-0 text-sm"><span className="font-semibold text-slate-900">{t}</span>{d && <span className="block text-slate-600">{d}</span>}</span></label>
}

const dolar = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'USD' })
function RelatoriosEmAudio({ v, ocupado, mandar }: { v: Voz; ocupado: boolean; mandar: (c: any, ok?: string) => Promise<any> }) {
  const [limite, setLimite] = useState(String(v.limite || 1)), n = Number(limite.replace(',', '.')), valido = Number.isFinite(n) && n >= 1 && n <= 50
  const salvar = (m: Partial<Voz>) => void mandar({ acao: 'voz', metas: v.metas, leis: v.leis, limite: valido ? n : v.limite || 1, ...m })
  return <div className="mt-5"><h3 className="text-sm font-bold">Relatórios em áudio</h3><p className="mt-1 text-sm text-slate-600">Além do PDF, um áudio com voz natural chega no seu particular. É pago, com crédito da Vercel. O texto falado passa pelo serviço de voz.</p>
    {v.outro && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Hoje quem recebe é {v.outro}. Se você ligar, passa a ser você.</p>}
    <Chave t="Metas e vendas" d="Junto do relatório semanal da empresa." v={v.metas} muda={x => salvar({ metas: x })} off={ocupado} />
    <Chave t="Mudanças de lei" d="Junto dos avisos de Jurídico e Fiscal." v={v.leis} muda={x => salvar({ leis: x })} off={ocupado} />
    <div className="flex flex-wrap items-end gap-2"><label className="min-w-[12rem] flex-1 text-sm font-semibold">Limite por mês, em dólar<input className={campo} inputMode="decimal" value={limite} aria-invalid={!valido} onChange={e => setLimite(e.target.value)} /></label><button type="button" className={botao} disabled={ocupado || !valido || n === v.limite} onClick={() => salvar({ limite: n })}>Salvar limite</button></div>
    <p className="mt-2 text-sm text-slate-600">{valido ? `Usado neste mês: ${dolar(v.gasto)}. Ao chegar no limite, o áudio para e o PDF continua.` : 'Escolha de 1 a 50.'}</p></div>
}

export default function WhatsAppParticular() {
  const [d, setD] = useState<Dados | null>(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [codigo, setCodigo] = useState(''), [ocupado, setOcupado] = useState(false), [dono, setDono] = useState(''), [retirar, setRetirar] = useState(''), [qr, setQr] = useState('')
  const chamar = useCallback(async (corpo?: unknown) => {
    const r = await fetch('/api/comunicacao/chat/whatsapp', { method: corpo ? 'POST' : 'GET', cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await tokenAtual() || ''}` }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) }), j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || 'Não foi possível concluir.'); return j
  }, [])
  const carregar = useCallback(async () => setD(await chamar()), [chamar])
  useEffect(() => { carregar().catch(e => setErro(e.message)) }, [carregar])
  const esperando = !!codigo || !!d?.canais.some(c => !c.conexao_pausada && c.gateway_status !== 'connected')
  useEffect(() => { if (!esperando) return; const t = setInterval(() => document.visibilityState === 'visible' && void carregar().catch(() => {}), 4000); return () => clearInterval(t) }, [esperando, carregar])
  useEffect(() => { if (codigo && d?.eu.telefone) { setCodigo(''); setAviso('Número confirmado.') } }, [codigo, d?.eu.telefone])
  const abrir = codigo && d?.numeroEmpresa ? `https://wa.me/${d.numeroEmpresa}?text=${encodeURIComponent('ATLAS ' + codigo)}` : ''
  // O QR só abre o WhatsApp do celular com o código pronto: não liga o aparelho ao Atlas.
  useEffect(() => { setQr(''); if (!abrir) return; let vale = true; import('qrcode').then(m => m.toDataURL(abrir, { width: 448, margin: 2 })).then(x => vale && setQr(x)).catch(() => {}); return () => { vale = false } }, [abrir])
  async function mandar(corpo: any, ok = 'Salvo.') { setErro(''); setAviso(''); setOcupado(true); try { const j = await chamar(corpo); await carregar(); if (ok) setAviso(ok); return j } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível concluir.') } finally { setOcupado(false) } }
  const pref = (c: string) => (valor: boolean) => void mandar({ acao: 'preferencia', campo: c, valor }), meu = d?.canais.find(c => c.meu), conectado = meu?.gateway_status === 'connected' && !meu.conexao_pausada
  return <main className="mx-auto max-w-2xl px-4 pb-24 pt-4 text-slate-900">
    <div className="mb-4 flex items-center gap-2"><Link href="/chat" aria-label="Voltar ao chat" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-slate-100"><ArrowLeft size={19} /></Link><h1 className="text-lg font-bold">WhatsApp particular</h1></div>
    {erro && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}{aviso && <p role="status" className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{aviso}</p>}
    {!d ? !erro && <p className="text-sm text-slate-600">Carregando…</p> : <div className="space-y-4">
      <section className="rounded-2xl border bg-white p-4"><h2 className="font-bold">Seu celular particular</h2>
        {d.eu.telefone ? <><p className="mt-1 text-sm text-slate-700">{fone(d.eu.telefone)}, confirmado. Só você vê este número aqui.</p>
          <div className="mt-2 divide-y">
            <Chave t="Receber o chat interno no WhatsApp" d={d.chatAtivo ? 'Só conversas diretas com você. A mensagem chega do número particular de quem escreveu.' : 'O Master ainda não ligou isso para a empresa.'} v={d.eu.receber_chat} muda={pref('receber_chat')} off={ocupado} />
            {d.eu.receber_chat && <Chave t="Fora do horário, esperar a empresa abrir" d="Noite, fim de semana e recesso. Desligado, a mensagem chega na hora." v={d.eu.esperar_abertura} muda={pref('esperar_abertura')} off={ocupado} />}
            {(d.demora.ativo || d.eu.receber_demora) && <Chave t="Receber clientes quando eu demorar" d={`Cliente que está com você e fica ${d.demora.prazo} min sem resposta (ou o prazo do seu setor), ou escreve no almoço, chega aqui pelo número da empresa. Use "Responder" em cima da mensagem para a resposta ir ao cliente.${d.demora.ativo ? '' : ' O Master desligou para a empresa.'}`} v={d.eu.receber_demora} muda={pref('receber_demora')} off={ocupado} />}
            {(d.plantao || d.eu.receber_plantao) && <Chave t="Receber clientes fora do horário" d={'Quando a empresa está fechada, a mensagem do cliente chega aqui pelo número da empresa. Use "Responder" em cima dela para a resposta ir ao cliente.'} v={d.eu.receber_plantao} muda={pref('receber_plantao')} off={ocupado} />}
          </div><button type="button" disabled={ocupado} onClick={() => void mandar({ acao: 'esquecer' }, 'Número retirado.')} className="mt-2 min-h-11 text-sm font-semibold text-red-700">Retirar meu número</button></>
          : <><p className="mt-1 text-sm text-slate-700">Suas conversas particulares não aparecem no Atlas. Depois de conectar, você escolhe o que quer receber.</p>
            {!d.empresaConectada || !d.numeroEmpresa ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">O número da empresa está desconectado. A confirmação passa por ele.</p>
              : codigo ? <div className="mt-3 space-y-2">{qr && <div className="hidden rounded-xl border p-3 md:block"><img src={qr} alt="QR para abrir o WhatsApp do celular com o código pronto" className="mx-auto h-56 w-56" /><p className="mt-1 text-center text-sm text-slate-700">Aponte a <b>câmera</b> do celular particular e toque em enviar no WhatsApp que abrir.</p></div>}<a className={(qr ? 'md:hidden ' : '') + forte + ' w-full'} target="_blank" rel="noopener noreferrer" href={abrir}>Abrir o WhatsApp e enviar</a><p className="text-sm text-slate-700">Ou, do celular particular, envie <b className="tabular-nums">ATLAS {codigo}</b> para {fone(d.numeroEmpresa)}. Vale por 15 minutos. Esta tela muda sozinha quando chegar.</p></div>
                : <button type="button" disabled={ocupado} className={forte + ' mt-3'} onClick={() => void mandar({ acao: 'codigo' }, '').then(j => j && setCodigo(j.codigo))}>Conectar celular particular</button>}</>}
      </section>
      {(meu || d.master) && <section className="rounded-2xl border bg-white p-4"><h2 className="font-bold">Mandar recado pelo seu WhatsApp</h2>
        {conectado && d.chatAtivo ? <><p className="mt-1 text-sm text-slate-700">No WhatsApp, abra a conversa com você mesmo e escreva, por exemplo, <b>@{d.pessoas.find(p => p.apelido)?.apelido || 'nome'} me liga quando puder</b>. O recado entra no chat interno e segue para o particular da pessoa, saindo do seu número.</p>
          <ul className="mt-3 divide-y text-sm">{d.pessoas.map(p => <li key={p.id} className="flex flex-wrap justify-between gap-x-3 py-2"><span className="font-semibold">{p.apelido ? '@' + p.apelido : p.nome}</span><span className="text-slate-600">{!p.apelido ? 'primeiro nome repetido: precisa de apelido' : p.recebe ? 'recebe no WhatsApp' : 'só no chat do Atlas'}</span></li>)}</ul></>
          : <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{!d.chatAtivo ? 'Desligado para a empresa.' : 'Seu número só para enviar não está conectado.'} Enquanto isso, suas mensagens ficam só no chat do Atlas. Elas nunca saem pelo número da empresa.</p>}
      </section>}
      {d.master && <section className="rounded-2xl border bg-white p-4"><h2 className="font-bold">Para a empresa</h2>
        <Chave t="Ligar o chat interno no WhatsApp" d="Cada pessoa ainda escolhe se quer receber." v={d.chatAtivo} muda={v => void mandar({ acao: 'empresa', chatAtivo: v })} off={ocupado} />
        <h3 className="mt-4 text-sm font-bold">Números só para enviar</h3><p className="mt-1 text-sm text-slate-600">As conversas desse celular não vão para o Atlas e não aparecem no atendimento.</p>
        {d.canais.map(c => <div key={c.id} className="mt-3 rounded-xl border p-3 text-sm"><p className="font-semibold">{c.dono}{c.numero_conectado && ` · ${fone(c.numero_conectado)}`}</p><p role="status" className="text-slate-600">{estado(c)}</p>{c.qr && <><img src={c.qr} alt={'QR para conectar o número de ' + c.dono} className="mt-2 h-56 w-56 max-w-full" /><p className="text-slate-700">No celular de {c.dono}: Aparelhos conectados, Conectar um aparelho.</p></>}
          <div className="mt-2 flex flex-wrap gap-2">{c.conexao_pausada ? <button type="button" className={botao} disabled={ocupado} onClick={() => void mandar({ acao: 'canal_conectar', id: c.id }, 'Conexão pedida.')}>Conectar</button> : <button type="button" className={botao} disabled={ocupado} onClick={() => void mandar({ acao: 'canal_desconectar', id: c.id }, 'Desconectado.')}>Desconectar</button>}{retirar === c.id ? <><button type="button" className={botao + ' !text-red-700'} disabled={ocupado} onClick={() => void mandar({ acao: 'canal_retirar', id: c.id }, 'Número retirado.')}>Confirmar retirada</button><button type="button" className={botao} onClick={() => setRetirar('')}>Manter</button></> : <button type="button" className={botao} onClick={() => setRetirar(c.id)}>Retirar</button>}</div></div>)}
        <div className="mt-3 flex flex-wrap items-end gap-2"><label className="min-w-[12rem] flex-1 text-sm font-semibold">De quem é o número<select className={campo} value={dono} onChange={e => setDono(e.target.value)}><option value="">Escolha</option>{d.usuarios?.filter(x => !d.canais.some(c => c.usuario_id === x.id)).map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label><button type="button" className={forte} disabled={ocupado || !dono} onClick={() => void mandar({ acao: 'canal_criar', usuarioId: dono }, 'Número criado. O QR aparece aqui em instantes.').then(() => setDono(''))}>Adicionar número</button></div>
        <h3 className="mt-5 text-sm font-bold">Por qual número saem os relatórios</h3>
        {([['metasCanal', 'Metas e vendas'], ['tributarioCanal', 'Resumo tributário']] as const).map(([k, t]) => <label key={k} className="mt-2 block text-sm font-semibold">{t}<select className={campo} value={d[k] || ''} disabled={ocupado} onChange={e => void mandar({ acao: 'empresa', [k]: e.target.value || null })}><option value="">Número da empresa</option>{d.canais.map(c => <option key={c.id} value={c.id}>Particular de {c.dono}</option>)}</select></label>)}
        <p className="mt-2 text-sm text-slate-600">Pelo número da empresa, quem abrir aquele celular vê o relatório. Escolhido um particular desconectado, o relatório não sai.</p>
        {d.voz && <RelatoriosEmAudio key={d.voz.limite} v={d.voz} ocupado={ocupado} mandar={mandar} />}
      </section>}
    </div>}
  </main>
}
