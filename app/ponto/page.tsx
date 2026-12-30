'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Clock3, FileText, LayoutGrid, Loader2, LogOut } from 'lucide-react'
import { logout } from '@/lib/auth'
import { apiPonto, mensagem, SemEnvio } from '@/components/ponto/apiPonto'
import CartaoAjuste, { type Ajuste } from '@/components/ponto/CartaoAjuste'
import FormAjuste from '@/components/ponto/FormAjuste'
import MinhasHoras from '@/components/ponto/MinhasHoras'
import MinhasFolhas, { type FolhaFechada } from '@/components/ponto/MinhasFolhas'
import CartaoJustificativa from '@/components/ponto/CartaoJustificativa'
import FormJustificativa from '@/components/ponto/FormJustificativa'
import InstalarPonto from '@/components/ponto/InstalarPonto'
import LocalAgora from '@/components/ponto/LocalAgora'
import MinhaJornada from '@/components/ponto/MinhaJornada'
import CapturaPonto, { type Captura } from '@/components/ponto/CapturaPonto'
import FolhaPonto, { AvisoTeste, CartaoDia, EscolherMes, nomeMes } from '@/components/ponto/FolhaPonto'
import LembretePonto from '@/components/ponto/LembretePonto'
import ResumoMeuPonto from '@/components/ponto/ResumoMeuPonto'
import { afastamentoNaData, textoPeriodo, TIPOS_AFASTAMENTO, type Afastamento } from '@/lib/rhAfastamento'
import { foraDoHorario, juntarJustificativa, JUSTIFICATIVAS } from '@/lib/pontoAviso'
import { gravarUltimo, guardarBatida, lerUltimo, listarBatidas, tirarBatida, type BatidaGuardada } from '@/lib/pontoFila'
import { formatarMinutos, hojeBrasil, jornadaNaData, type Jornada } from '@/lib/rhJornada'
import type { Justificativa } from '@/lib/rhJustificativa'
import { horaMin, minutoLocal, SAIDA_MEIO, type FolhaMes } from '@/lib/rhPonto'

type Dados = { agora: string; hoje: string; mes: string; usuario_id: string; jornadas?: Pick<Jornada, 'vigente_desde' | 'dias' | 'tolerancia_min'>[]; nome: string; podeAprovar: boolean; soPonto: boolean; participa: boolean; avisoLido?: boolean; justificativas?: Justificativa[]; ajustes?: Ajuste[]; folhas?: FolhaFechada[]; parados?: Pick<Afastamento, 'tipo' | 'inicio' | 'fim'>[]; folha: FolhaMes | null }
const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit' })

export default function MeuPonto() {
  const [dados, setDados] = useState<Dados | null>(null), [mes, setMes] = useState(''), [relogio, setRelogio] = useState(''), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [salvando, setSalvando] = useState(false), [aberta, setAberta] = useState(false), [erroBatida, setErroBatida] = useState('')
  const diferenca = useRef(0), chave = useRef(''), pedido = useRef(0)
  const [justificar, setJustificar] = useState(false), [ajustar, setAjustar] = useState(false)
  const [fila, setFila] = useState<BatidaGuardada[]>([]), [semRede, setSemRede] = useState(false), [teste, setTeste] = useState(false), [fora, setFora] = useState(''), [motivo, setMotivo] = useState(''), [detalhe, setDetalhe] = useState(''), [prontoSemRede, setProntoSemRede] = useState(false), enviando = useRef(false)
  const carregar = useCallback(async (m: string) => {
    const n = ++pedido.current, saiu = Date.now()
    try {
      const d = await apiPonto<Dados>(m ? '?mes=' + m : '')
      if (n !== pedido.current) return
      diferenca.current = Date.parse(d.agora) - (saiu + Date.now()) / 2
      setDados(d); setErro(''); setSemRede(false)
      if (d.participa && d.mes === d.hoje.slice(0, 7)) gravarUltimo({ ...d, diferenca: diferenca.current })
    } catch (e) {
      if (n !== pedido.current) return
      const g = e instanceof SemEnvio ? lerUltimo<Dados & { diferenca: number }>() : null
      if (!g) { setErro(mensagem(e)); return }
      // Sem internet: abre com o que este celular já sabia, para a pessoa conseguir bater.
      diferenca.current = g.diferenca || 0; setSemRede(true); setErro(navigator.onLine && e instanceof Error && e.message !== 'Sem internet.' ? e.message : '')
      setDados({ ...g, hoje: hojeBrasil(new Date(Date.now() + diferenca.current)) })
    }
  }, [])
  const lerFila = useCallback(async () => { try { setFila(await listarBatidas()) } catch {} }, [])
  const mandar = (b: BatidaGuardada, offline: boolean) => {
    const f = new FormData(), agora = Date.now()
    f.set('chave', b.chave); if (b.justificativa) f.set('justificativa', b.justificativa); if (b.teste) f.set('teste', '1')
    if (b.lat !== null && b.lng !== null) { f.set('lat', String(b.lat)); f.set('lng', String(b.lng)); if (b.precisao !== null) f.set('precisao', String(b.precisao)) }
    if (b.foto) f.set('foto', b.foto, 'ponto.jpg')
    if (offline) { f.set('offline', '1'); f.set('feita_em', String(b.feita_em)); f.set('enviada_em', String(agora)) }
    return apiPonto<{ marcacao?: { nsr: number; marcado_em: string; foto: boolean; local: string; endereco?: string | null }; teste?: { marcado_em: string; foto: boolean; local: string; endereco?: string | null } }>('', 'POST', f)
  }
  // Envia o que ficou guardado, na ordem. Só as batidas de quem está logado agora.
  const enviarFila = useCallback(async (usuario: string) => {
    if (enviando.current || !navigator.onLine) return
    enviando.current = true; let foram = 0
    try {
      for (const b of await listarBatidas()) {
        if (b.usuario_id !== usuario || b.erro) continue
        try { await mandar(b, true); await tirarBatida(b.chave); foram++ }
        catch (e) {
          // Recusa definitiva fica na tela, com o motivo. Queda de sinal ou erro do servidor tenta de novo depois.
          if ([400, 403, 413, 422].includes((e as { status?: number }).status || 0)) await guardarBatida({ ...b, erro: mensagem(e) }); else break
        }
      }
      if (foram) setAviso(foram === 1 ? 'A batida guardada foi enviada, com a hora em que você bateu.' : `${foram} batidas guardadas foram enviadas, com a hora em que você bateu.`)
    } catch {} finally { enviando.current = false; await lerFila() }
    if (foram) await carregar('')
  }, [carregar, lerFila])
  useEffect(() => { void carregar(mes) }, [carregar, mes])
  useEffect(() => { const t = setInterval(() => setRelogio(hora.format(new Date(Date.now() + diferenca.current))), 500); return () => clearInterval(t) }, [])
  useEffect(() => { void lerFila() }, [lerFila])
  const quem = dados?.usuario_id, minhas = fila.filter(b => b.usuario_id === quem), temFila = minhas.some(b => !b.erro)
  useEffect(() => {
    if (!quem) return
    const tentar = () => { if (semRede && navigator.onLine) void carregar(''); if (temFila) void enviarFila(quem) }
    tentar()
    const t = temFila || semRede ? setInterval(tentar, 30_000) : undefined
    window.addEventListener('online', tentar); window.addEventListener('focus', tentar)
    return () => { clearInterval(t); window.removeEventListener('online', tentar); window.removeEventListener('focus', tentar) }
  }, [quem, temFila, semRede, enviarFila, carregar])
  // Prepara o celular para abrir esta tela sem internet.
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !dados?.participa || semRede) return
    const ouvir = (e: MessageEvent) => { if (e.data?.tipo === 'guardado') setProntoSemRede(e.data.pronto === true) }
    navigator.serviceWorker.addEventListener('message', ouvir)
    void navigator.storage?.persist?.().catch(() => false)
    void navigator.serviceWorker.register('/ponto-sw.js', { scope: '/ponto', updateViaCache: 'none' }).then(async r => {
      for (let i = 0; !r.active && i < 50; i++) await new Promise(x => setTimeout(x, 100))
      const arquivos = [...performance.getEntriesByType('resource').map(x => x.name), ...Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]')).map(x => x.src), ...Array.from(document.querySelectorAll<HTMLLinkElement>('link[href]')).map(x => x.href)]
      r.active?.postMessage({ tipo: 'guardar', arquivos: Array.from(new Set(arquivos)) })
    }).catch(() => {})
    return () => navigator.serviceWorker.removeEventListener('message', ouvir)
  }, [dados?.participa, semRede])

  function abrir(comoTeste: boolean) {
    setErroBatida(''); setAviso(''); setMotivo(''); setDetalhe(''); setTeste(comoTeste); chave.current = ''
    const agora = new Date(Date.now() + diferenca.current), data = hojeBrasil(agora), j = jornadaNaData((dados?.jornadas || []) as Jornada[], data), dia = j?.dias[new Date(data + 'T12:00:00Z').getUTCDay()]
    const batidas = [...(hoje?.itens || []).map(i => i.real), ...minhas.filter(b => !b.teste && hojeBrasil(new Date(b.feita_em + diferenca.current)) === data).map(b => minutoLocal(new Date(b.feita_em + diferenca.current).toISOString()))].sort((a, b) => a - b)
    const f = comoTeste ? null : foraDoHorario(dia, !!paradoHoje, batidas, minutoLocal(agora.toISOString()), j?.tolerancia_min ?? 0)
    if (f) setFora(f); else setAberta(true)
  }
  async function bater(c: Captura) {
    if (salvando || !dados) return
    setSalvando(true); setErroBatida(''); setAviso('')
    // A chave só troca depois da confirmação: repetir após queda de sinal não cria batida dobrada.
    if (!chave.current) chave.current = crypto.randomUUID()
    const b: BatidaGuardada = { chave: chave.current, usuario_id: dados.usuario_id, feita_em: Date.now(), lat: c.posicao?.lat ?? null, lng: c.posicao?.lng ?? null, precisao: c.posicao?.precisao ?? null, foto: c.foto, justificativa: teste ? '' : juntarJustificativa(motivo, detalhe), teste }
    const quando = hora.format(new Date(b.feita_em + diferenca.current))
    try {
      if (!navigator.onLine) throw new SemEnvio('Sem internet.')
      const { marcacao: m, teste: t } = await mandar(b, false)
      if (t) setAviso(`Teste recebido às ${hora.format(new Date(t.marcado_em))} · ${t.local}${t.endereco ? `, perto de ${t.endereco}` : ''} · ${t.foto ? 'foto chegou' : 'sem foto'}. Está funcionando, e não entra na folha.`)
      else if (m) setAviso(`Batida gravada às ${hora.format(new Date(m.marcado_em))} · nº ${m.nsr} · ${m.local}${m.endereco ? `, perto de ${m.endereco}` : ''}${m.foto ? '' : ' · sem foto'}`)
      chave.current = ''; setAberta(false)
      if (mes) setMes(''); else await carregar('')
    } catch (e) {
      if (!(e instanceof SemEnvio)) { setErroBatida(mensagem(e)); return }
      try {
        await guardarBatida(b); chave.current = ''; setAberta(false); await lerFila()
        setAviso(`${teste ? 'Teste guardado' : 'Batida guardada'} neste celular às ${quando}. ${e.message === 'Sem internet.' ? 'Quando a internet voltar, abra o Ponto Atlas e ela é enviada com essa hora.' : 'Entre de novo com o seu login para enviar.'}`)
      } catch { setErroBatida('Sem internet, e este celular não deixou guardar a batida. Anote a hora e avise o RH.') }
    } finally { setSalvando(false) }
  }
  async function entendi() {
    try { await apiPonto('/ciencia', 'POST', {}); setDados(d => d && { ...d, avisoLido: true }); setErro('') } catch (e) { setErro(mensagem(e)) }
  }
  const hoje = dados?.folha?.dias.find(d => d.data === dados.hoje)
  // Horas de hoje: pares de batidas fechados e, se a pessoa está trabalhando, o tempo até agora.
  const contam = (hoje?.itens || []).map(i => i.considerado).filter((x): x is number => x !== null), ultima = hoje?.itens[hoje.itens.length - 1], agoraMin = relogio ? Number(relogio.slice(0, 2)) * 60 + Number(relogio.slice(3, 5)) : 0
  const horasHoje = (hoje?.trabalhado || 0) + (contam.length % 2 ? Math.max(0, agoraMin - contam[contam.length - 1]) : 0)
  const jornadaHoje = dados ? jornadaNaData((dados.jornadas || []) as Jornada[], dados.hoje) : null
  const proxima = hoje?.esperadas[hoje.itens.length + minhas.filter(b => !b.teste && !b.erro).length], paradoHoje = dados ? afastamentoNaData((dados.parados || []).filter(x => x.tipo !== 'falta'), dados.hoje) : null, foraAgora = (hoje?.itens.length || 0) % 2 === 0 && !!hoje?.itens.length && !!hoje.itens[hoje.itens.length - 1].justificativa?.startsWith(SAIDA_MEIO), rotulo = foraAgora ? 'Bater: volta ao trabalho' : proxima ? 'Bater: ' + proxima.toLowerCase() : paradoHoje ? 'Bater mesmo assim' : 'Bater ponto', proximos = (dados?.parados || []).filter(x => x !== paradoHoje && x.tipo !== 'falta')
  const botaoJustificar = <button onClick={() => { setAviso(''); if (semRede) setErro('Para justificar falta é preciso internet, por causa do documento.'); else setJustificar(true) }} className="flex min-h-28 min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-blue-900 bg-white px-2 text-base font-bold text-blue-900"><FileText size={28} />Justificar falta</button>
  return <main className="min-h-screen bg-slate-50 p-4 pb-28 sm:p-6"><div className="mx-auto max-w-xl space-y-4">
    <header className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-slate-600">Atlas Ponto</p><h1 className="text-2xl font-bold text-slate-900">Meu ponto</h1></div>{dados?.podeAprovar && <Link href="/ponto/equipe" className="rounded-xl border bg-white px-4 py-2.5 text-sm font-bold">Equipe</Link>}</header>
    <nav aria-label="Atalhos" className="flex flex-wrap gap-2 text-sm">{dados && !dados.soPonto && <Link href="/entrada" className="inline-flex min-h-11 items-center gap-2 rounded-lg border bg-white px-3 font-semibold"><LayoutGrid size={16} />Outros aplicativos</Link>}<button onClick={() => { if (temFila) setErro('Há batida guardada sem enviar. Conecte à internet e toque em Enviar agora antes de sair.'); else { gravarUltimo(null); void logout() } }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border bg-white px-3 font-semibold"><LogOut size={16} />Sair</button></nav>
    <AvisoTeste />
    {!dados && !erro && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="animate-spin" size={17} />Carregando seu ponto...</p>}
    {dados && !dados.participa && <p className="rounded-xl border bg-white p-5 text-sm text-slate-700">Você ainda não participa do teste. O Master inclui cada pessoa na tela Equipe.</p>}
    {dados?.participa && <section className="rounded-2xl border bg-white p-5 text-center">
      <p className="text-sm text-slate-600">{dados.nome}</p>
      <p className="my-2 text-5xl font-bold tabular-nums text-slate-900" aria-label="Hora do servidor">{relogio || '--:--:--'}</p>
      {dados.avisoLido && !semRede && <LocalAgora />}
      <dl className="mb-3 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-2"><dt className="text-xs text-slate-600">Último ponto de hoje</dt><dd className="text-lg font-bold tabular-nums text-slate-900">{ultima ? horaMin(ultima.real) : '--:--'}</dd></div><div className="rounded-xl bg-slate-50 p-2"><dt className="text-xs text-slate-600">Horas de hoje</dt><dd className="text-lg font-bold tabular-nums text-slate-900">{formatarMinutos(horasHoje)}</dd></div></dl>
      {paradoHoje && <div role="status" className="mb-3 rounded-xl bg-violet-50 p-3 text-violet-950"><p className="text-lg font-bold">{TIPOS_AFASTAMENTO[paradoHoje.tipo]}</p><p className="text-sm">{textoPeriodo(paradoHoje)}. Você não precisa bater ponto. Se bater, fica esperando o RH.</p></div>}
      {dados.avisoLido ? <div className="grid grid-cols-2 gap-3"><button onClick={() => abrir(false)} className="flex min-h-28 min-w-0 flex-col items-center justify-center gap-2 rounded-2xl bg-blue-900 px-2 text-base font-bold text-white"><Clock3 size={28} />{rotulo}</button>{botaoJustificar}</div> : <div className="rounded-xl bg-slate-50 p-4 text-left text-sm text-slate-700">
        <h2 className="font-bold text-slate-900">Foto e localização</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5"><li>Cada batida guarda uma foto sua, tirada na hora, e o lugar onde o celular está.</li><li>Serve para uma pessoa conferir quem bateu e onde. Não há reconhecimento facial.</li><li>O GPS mostra a sua rua quando você abre o ponto, mas só a batida guarda o lugar. A câmera só liga na hora da batida. Você não é acompanhado durante o dia.</li><li>Só você e quem aprova o ponto veem a foto.</li></ul>
        <button onClick={() => void entendi()} className="mt-3 min-h-12 w-full rounded-xl bg-blue-900 font-bold text-white">Li e entendi</button><div className="mt-3 grid">{botaoJustificar}</div></div>}
      <p className="mt-2 text-xs text-slate-600">{semRede ? 'Sem internet agora. Pode bater: a hora, a foto e a localização ficam guardadas.' : 'Vale a hora do servidor, não a do celular.'}</p>
      {dados.avisoLido && <button onClick={() => abrir(true)} className="mt-3 min-h-11 w-full rounded-xl border px-4 text-sm font-bold text-slate-800">Fazer um teste, sem valer ponto</button>}
      {!semRede && <button onClick={() => { setAviso(''); setAjustar(true) }} className="mt-2 min-h-11 w-full rounded-xl border px-4 text-sm font-bold text-slate-800">Esqueci de bater</button>}
      {prontoSemRede && !semRede && <p className="mt-2 text-xs text-slate-600">Este celular já abre o ponto sem internet.</p>}
    </section>}
    {aviso && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{aviso}</p>}
    {erro && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro} {/sess[aã]o/i.test(erro) && <Link href="/login?destino=ponto" className="mr-3 font-bold underline">Entrar de novo</Link>}<button onClick={() => void carregar(mes)} className="font-bold underline">Atualizar</button></div>}
    {minhas.length > 0 && <section className="rounded-xl border bg-white p-4 text-sm"><h2 className="font-bold text-slate-900">Guardadas neste celular</h2><p className="text-xs text-slate-600">Ainda não chegaram ao Atlas. Não apague o aplicativo nem os dados do navegador antes de enviar.</p>
      <ul className="mt-1 divide-y">{minhas.map(b => <li key={b.chave} className="py-2"><strong className="tabular-nums">{new Date(b.feita_em + diferenca.current).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</strong>{b.teste ? ' · teste' : ''}{b.foto ? ' · com foto' : ' · sem foto'}{b.lat !== null ? ' · com localização' : ' · sem localização'}{b.erro && <span className="mt-1 block rounded-lg bg-red-50 px-2 py-1 text-red-800">{b.erro} <button onClick={() => void tirarBatida(b.chave).then(lerFila)} className="min-h-8 font-bold underline">Já resolvi, tirar da lista</button></span>}</li>)}</ul>
      {temFila && <button onClick={() => quem && void enviarFila(quem)} className="min-h-11 w-full rounded-lg border font-bold">Enviar agora</button>}</section>}
    {!!dados?.justificativas?.length && <section className="space-y-2"><h2 className="font-bold text-slate-900">Minhas justificativas</h2>{dados.justificativas.filter((j, i) => i < 3 || j.situacao === 'pendente').map(j => <CartaoJustificativa key={j.id} j={j} aoMudar={() => carregar(mes)} />)}</section>}
    {!!dados?.folhas?.length && !semRede && <MinhasFolhas folhas={dados.folhas} aoMudar={() => carregar(mes)} />}
    {!!dados?.ajustes?.length && <section className="space-y-2"><h2 className="font-bold text-slate-900">Meus pedidos de correção</h2>{dados.ajustes.filter((a, i) => i < 3 || a.situacao === 'pendente').map(a => <CartaoAjuste key={a.id} a={a} aoMudar={() => carregar(mes)} />)}</section>}
    {proximos.length > 0 && <section className="rounded-xl border bg-white p-4 text-sm"><h2 className="font-bold text-slate-900">Próximos dias parados</h2><ul>{proximos.map(x => <li key={x.inicio}>{TIPOS_AFASTAMENTO[x.tipo]}: {textoPeriodo(x)}</li>)}</ul></section>}
    {dados?.participa && <InstalarPonto />}
    {dados?.participa && dados.avisoLido && !semRede && <LembretePonto />}
    {dados?.participa && jornadaHoje && dados.folha && <MinhaJornada jornada={jornadaHoje} folha={dados.folha} hoje={dados.hoje} />}
    {dados?.participa && !semRede && <MinhasHoras versao={dados} />}
    {hoje && <section className="space-y-2"><h2 className="font-bold text-slate-900">Hoje</h2><CartaoDia dia={hoje} /></section>}
    {dados?.folha && <section className="space-y-3"><h2 className="font-bold text-slate-900">Folha de {nomeMes(dados.mes)}</h2><div className="flex flex-wrap items-end gap-2"><EscolherMes mes={mes || dados.mes} hoje={dados.hoje} mudar={setMes} /><Link href={`/ponto/espelho?mes=${dados.mes}`} className="inline-flex min-h-11 items-center rounded-lg border bg-white px-4 text-sm font-bold">Abrir para imprimir</Link></div><ResumoMeuPonto folha={dados.folha} /><FolhaPonto folha={dados.folha} /></section>}
    {fora && <div role="dialog" aria-modal="true" aria-label="Fora do horário" className="fixed inset-0 !m-0 z-[94] overflow-y-auto bg-slate-950/60 p-4"><div className="mx-auto mt-6 max-w-md space-y-3 rounded-2xl bg-white p-4">
      <h2 className="text-lg font-bold text-slate-900">Fora do horário</h2><p className="text-sm text-slate-700">{fora} Você pode bater mesmo assim. Conte o motivo para o RH. Saiu no meio do dia? Bata ao sair e bata de novo quando voltar.</p>
      <div role="group" aria-label="Motivo" className="flex flex-wrap gap-2">{JUSTIFICATIVAS.map(x => <button key={x} type="button" aria-pressed={motivo === x} onClick={() => setMotivo(m => m === x ? '' : x)} className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${motivo === x ? 'border-blue-900 bg-blue-900 text-white' : 'text-slate-800'}`}>{x}</button>)}</div>
      <label className="block text-xs font-semibold text-slate-700">Quer explicar melhor?<textarea rows={2} maxLength={250} value={detalhe} onChange={e => setDetalhe(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" /></label>
      {!motivo && !detalhe.trim() && <p className="text-xs text-slate-600">Sem justificativa, a batida vale do mesmo jeito e o RH confere com você.</p>}
      <div className="flex gap-2"><button type="button" onClick={() => setFora('')} className="min-h-12 flex-1 rounded-lg border text-sm font-bold">Voltar</button><button type="button" onClick={() => { setFora(''); setAberta(true) }} className="min-h-12 flex-1 rounded-lg bg-blue-900 text-sm font-bold text-white">Bater mesmo assim</button></div>
    </div></div>}
    {ajustar && dados && <FormAjuste hoje={dados.hoje} fechar={() => setAjustar(false)} aoEnviar={async () => { setAjustar(false); setAviso('Pedido enviado. O horário entra na folha quando o RH aceitar.'); await carregar(mes) }} />}
    {justificar && dados && <FormJustificativa hoje={dados.hoje} fechar={() => setJustificar(false)} aoEnviar={async () => { setJustificar(false); setAviso('Justificativa enviada. Fica a validar até o RH responder.'); await carregar(mes) }} />}
    {aberta && <CapturaPonto titulo={teste ? 'Teste do ponto' : rotulo} enviando={salvando} erro={erroBatida} confirmar={c => void bater(c)} fechar={() => setAberta(false)} />}
  </div></main>
}
