'use client'
import { useCallback, useEffect, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { hojeBrasil, jornadaNaData, resumoJornada, semanaPadrao, type DiaJornada, type Jornada, type Turno } from '@/lib/rhJornada'
import AfastamentosPessoa from './AfastamentosPessoa'
import LocalPonto from './LocalPonto'
import AcessosPessoa from './AcessosPessoa'
import EditorSemana, { RodapeHorario, campoRH } from './EditorSemana'
import AvisoPendencias from './AvisoPendencias'
import type { ItemPendente } from '@/lib/rhPendencias'
import { apiRH, dataBR, mensagemErro } from './apiRH'

type Documento = { id: string; tipo: 'contrato' | 'aditivo' | 'atestado' | 'folha_ponto' | 'outro'; titulo: string; data_documento: string | null; observacoes: string | null; arquivo_nome: string | null; criado_por_nome: string | null; created_at: string }
const TIPOS = { contrato: 'Contrato', aditivo: 'Aditivo', atestado: 'Atestado ou justificativa', folha_ponto: 'Folha de ponto assinada', outro: 'Outro' }
// No banco são três tipos; os documentos pessoais entram como "outro", com o nome já preenchido.
const PESSOAIS = ['RG', 'CPF', 'CNH', 'Carteira de trabalho', 'Comprovante de endereço', 'Título de eleitor', 'Certidão de nascimento ou casamento', 'Certificado de reservista', 'Comprovante de escolaridade', 'Exame admissional', 'Certificado de curso']
const docVazio = { tipo: 'contrato' as Documento['tipo'], titulo: '', data_documento: '', observacoes: '' }

export default function PainelColaborador({ pessoa, turnos, podeEditar, aoMudar, fechar, pendencias = [], inicioSugerido = '', aoCompletarCadastro, definirHorario = false, dataMudanca = '', acessos = false }: { pessoa: { id: string; nome: string; tipo: string; ativo: boolean }; turnos: Turno[]; podeEditar: boolean; aoMudar: () => Promise<void>; fechar: () => void; pendencias?: ItemPendente[]; inicioSugerido?: string; aoCompletarCadastro?: () => void; definirHorario?: boolean; dataMudanca?: string; acessos?: boolean }) {
  const [jornadas, setJornadas] = useState<Jornada[]>([]), [docs, setDocs] = useState<Documento[]>([])
  const [carregando, setCarregando] = useState(true), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [ocupado, setOcupado] = useState(false)
  const [novo, setNovo] = useState(false), [usarTurno, setUsarTurno] = useState(false), [turnoId, setTurnoId] = useState(''), [desde, setDesde] = useState(hojeBrasil()), [motivo, setMotivo] = useState('')
  const [dias, setDias] = useState<DiaJornada[]>(semanaPadrao()), [tolerancia, setTolerancia] = useState('5')
  const [doc, setDoc] = useState(docVazio), [arquivo, setArquivo] = useState<File | null>(null), [chaveArquivo, setChaveArquivo] = useState(0)
  const [confirmar, setConfirmar] = useState('')

  const carregar = useCallback(async () => {
    const [j, d] = await Promise.all([apiRH<{ jornadas: Jornada[] }>('jornadas?pessoa=' + pessoa.id), apiRH<{ documentos: Documento[] }>('documentos?pessoa=' + pessoa.id)])
    setJornadas(j.jornadas); setDocs(d.documentos)
  }, [pessoa.id])
  useEffect(() => { carregar().catch(e => setErro(mensagemErro(e))).finally(() => setCarregando(false)) }, [carregar])

  const hoje = hojeBrasil(), atual = jornadaNaData(jornadas, hoje)
  async function executar(f: () => Promise<void>, ok: string) {
    setErro(''); setAviso(''); setOcupado(true)
    try { await f(); await carregar(); await aoMudar(); setAviso(ok) } catch (e) { setErro(mensagemErro(e)) } finally { setOcupado(false); setConfirmar('') }
  }
  function abrirNovo() {
    const ativos = turnos.filter(t => t.ativo), t = ativos.find(x => x.id === atual?.turno_id)
    setUsarTurno(!!t); setTurnoId(t?.id || ''); setDesde((definirHorario && dataMudanca) || (jornadas.length ? hoje : inicioSugerido)); setMotivo(''); setDias(t?.dias || atual?.dias || semanaPadrao()); setTolerancia(String(t?.tolerancia_min ?? atual?.tolerancia_min ?? 5)); setNovo(true)
  }
  // Cadastro novo ou alerta de mudança: já abre no preenchimento do horário.
  const [abriu, setAbriu] = useState(false)
  useEffect(() => { if (definirHorario && !carregando && !abriu && podeEditar) { setAbriu(true); abrirNovo() } })
  function escolherTurno(id: string) {
    setTurnoId(id)
    const t = turnos.find(x => x.id === id)
    if (t) { setDias(t.dias); setTolerancia(String(t.tolerancia_min)) }
  }
  const salvarHorario = (e: React.FormEvent) => { e.preventDefault(); void executar(async () => {
    await apiRH('jornadas', 'POST', { rh_pessoa_id: pessoa.id, vigente_desde: desde, turno_id: turnoId || null, dias, tolerancia_min: tolerancia, motivo })
    setNovo(false)
  }, 'Horário salvo.') }
  const enviarDocumento = (e: React.FormEvent) => { e.preventDefault(); void executar(async () => {
    if (!arquivo) throw new Error('Escolha o arquivo.')
    if (arquivo.size > 20 * 1024 * 1024) throw new Error('Arquivo maior que 20 MB.')
    const p = await apiRH<{ path: string; token: string }>('documentos', 'POST', { acao: 'preparar', rh_pessoa_id: pessoa.id, mime: arquivo.type })
    const { error } = await supabase.storage.from('rh-documentos').uploadToSignedUrl(p.path, p.token, arquivo, { contentType: arquivo.type, upsert: false })
    if (error) throw new Error('Não foi possível enviar o arquivo. Tente de novo.')
    await apiRH('documentos', 'POST', { ...doc, acao: 'registrar', rh_pessoa_id: pessoa.id, path: p.path, arquivo_nome: arquivo.name })
    setDoc(docVazio); setArquivo(null); setChaveArquivo(c => c + 1)
  }, 'Documento guardado.') }
  async function abrir(id: string) {
    setErro('')
    // A janela abre já no toque; depois da espera o Safari bloquearia.
    const janela = window.open('', '_blank')
    try { const { url } = await apiRH<{ url: string }>('documentos?abrir=' + id); if (janela) { janela.opener = null; janela.location.href = url } else window.location.href = url } catch (e) { janela?.close(); setErro(mensagemErro(e)) }
  }
  const botaoConfirmar = (chave: string, rotulo: string, acao: () => void) => confirmar === chave
    ? <span className="flex gap-2"><button disabled={ocupado} onClick={acao} className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white">Confirmar</button><button onClick={() => setConfirmar('')} className="rounded-lg border px-3 py-2 text-xs">Voltar</button></span>
    : <button onClick={() => setConfirmar(chave)} className="rounded-lg border px-3 py-2 text-xs">{rotulo}</button>

  return <div role="dialog" aria-modal="true" aria-label={'Horário e documentos de ' + pessoa.nome} className="fixed inset-0 z-[90] overflow-y-auto bg-slate-950/60 p-3 sm:p-8"><section className="mx-auto max-w-3xl space-y-5 rounded-2xl border bg-white p-4 shadow-xl sm:p-5">
    <header className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="break-words text-xl font-bold">{pessoa.nome}</h2><p className="text-sm text-slate-600">Horário e documentos</p></div><button onClick={fechar} title="Fechar" className="rounded-lg border p-2"><X size={18} /></button></header>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {aviso && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{aviso}</p>}
    <AvisoPendencias itens={pendencias}>{podeEditar && aoCompletarCadastro && pendencias.some(p => p.onde === 'cadastro') && <button onClick={aoCompletarCadastro} className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-bold text-white">Completar cadastro</button>}</AvisoPendencias>
    {carregando ? <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="animate-spin" size={17} />Carregando...</p> : <>
      {pessoa.tipo === 'funcionario' && <section className="space-y-3"><h3 className="font-bold">Horário de trabalho</h3>
        <p className="rounded-xl bg-slate-50 p-3 text-sm">{atual ? <><strong>{atual.turno_nome || 'Horário próprio'}</strong><br />{resumoJornada(atual.dias)}<br /><span className="text-xs text-slate-600">Desde {dataBR(atual.vigente_desde)} · tolerância de {atual.tolerancia_min} min por batida</span></> : 'Nenhum horário valendo hoje.'}</p>
        {podeEditar && !novo && <button onClick={abrirNovo} className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-bold text-white">{jornadas.length ? 'Mudar horário' : 'Definir horário'}</button>}
        {novo && <form onSubmit={salvarHorario} className="space-y-3 rounded-xl border p-3">
          <div role="group" aria-label="Tipo de horário" className="flex flex-wrap gap-2">{([[false, 'Horário só desta pessoa'], [true, 'Usar um turno']] as const).map(([v, t]) => <button key={t} type="button" aria-pressed={usarTurno === v} onClick={() => { setUsarTurno(v); setTurnoId('') }} className={'min-h-10 rounded-lg border px-3 py-2 text-sm font-bold ' + (usarTurno === v ? 'border-blue-900 bg-blue-900 text-white' : 'bg-white')}>{t}</button>)}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            {usarTurno && <label className="text-xs font-semibold">Turno<select required value={turnoId} onChange={e => escolherTurno(e.target.value)} className={campoRH}><option value="">Escolha o turno</option>{turnos.filter(t => t.ativo).map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></label>}
            <label className="text-xs font-semibold">Começa a valer em<input required type="date" value={desde} onChange={e => setDesde(e.target.value)} className={campoRH} /></label>
          </div>
          {usarTurno && !turnos.some(t => t.ativo) && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Nenhum turno cadastrado. Crie em Turnos, no alto da tela de cadastro, ou use o horário só desta pessoa.</p>}
          {usarTurno && turnoId && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm"><p>{resumoJornada(dias)}</p><button type="button" onClick={() => { setUsarTurno(false); setTurnoId('') }} className="rounded-lg border bg-white px-3 py-2 text-xs font-bold">Ajustar só para esta pessoa</button></div>}
          {!usarTurno && <EditorSemana dias={dias} tolerancia={tolerancia} desde={desde || hoje} onDias={setDias} onTolerancia={setTolerancia} />}
          <label className="block text-xs font-semibold">Motivo (opcional)<input maxLength={300} value={motivo} onChange={e => setMotivo(e.target.value)} className={campoRH} /></label>
          <RodapeHorario dias={usarTurno && !turnoId ? [] : dias}><button type="button" onClick={() => setNovo(false)} className="rounded-lg border px-4 py-2 text-sm">Voltar</button><button disabled={ocupado} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{ocupado ? 'Salvando...' : 'Salvar horário'}</button></RodapeHorario>
        </form>}
        {jornadas.length > 0 && <div><h4 className="text-xs font-bold text-slate-600">Histórico</h4><ul className="divide-y">{jornadas.map(j => <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><div className="min-w-0"><p className="font-semibold">A partir de {dataBR(j.vigente_desde)}{j.vigente_desde > hoje && ' (ainda não começou)'}</p><p className="text-xs text-slate-600">{j.turno_nome ? j.turno_nome + ' · ' : ''}{resumoJornada(j.dias)}{j.motivo ? ' · ' + j.motivo : ''}{j.criado_por_nome ? ' · lançado por ' + j.criado_por_nome : ''}</p></div>{podeEditar && botaoConfirmar('j' + j.id, 'Cancelar lançamento', () => void executar(() => apiRH('jornadas?id=' + j.id, 'DELETE'), 'Lançamento cancelado.'))}</li>)}</ul></div>}
      </section>}
      {pessoa.tipo === 'funcionario' && <AfastamentosPessoa pessoaId={pessoa.id} podeEditar={podeEditar} aoMudar={aoMudar} />}
      {pessoa.tipo === 'funcionario' && <LocalPonto pessoaId={pessoa.id} podeEditar={podeEditar} />}
      {acessos && pessoa.tipo !== 'fornecedor' && <AcessosPessoa pessoa={pessoa} aoMudar={aoMudar} />}
      <section className="space-y-3"><h3 className="font-bold">Contrato e documentos</h3>
        {docs.length ? <ul className="divide-y rounded-xl border">{docs.map(d => <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"><div className="min-w-0"><p className="break-words font-semibold">{d.titulo}</p><p className="text-xs text-slate-600">{d.tipo === 'outro' && PESSOAIS.includes(d.titulo) ? 'Documento pessoal' : TIPOS[d.tipo]}{d.data_documento ? ' de ' + dataBR(d.data_documento) : ''}{d.criado_por_nome ? ' · enviado por ' + d.criado_por_nome : ''}</p>{d.observacoes && <p className="mt-1 whitespace-pre-wrap break-words text-xs">{d.observacoes}</p>}</div><div className="flex flex-wrap gap-2"><button onClick={() => void abrir(d.id)} className="rounded-lg border px-3 py-2 text-xs font-bold">Abrir</button>{podeEditar && botaoConfirmar('d' + d.id, 'Remover', () => void executar(() => apiRH('documentos?id=' + d.id, 'DELETE'), 'Documento removido da lista.'))}</div></li>)}</ul> : <p className="text-sm text-slate-600">Nenhum documento guardado.</p>}
        {podeEditar && <form onSubmit={enviarDocumento} className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
          <label className="text-xs font-semibold">Tipo<select value={doc.tipo === 'outro' && PESSOAIS.includes(doc.titulo) ? doc.titulo : doc.tipo} onChange={e => { const v = e.target.value, pessoal = PESSOAIS.includes(v); setDoc({ ...doc, tipo: pessoal ? 'outro' : v as Documento['tipo'], titulo: pessoal ? v : PESSOAIS.includes(doc.titulo) ? '' : doc.titulo }) }} className={campoRH}><optgroup label="Contrato"><option value="contrato">Contrato</option><option value="aditivo">Aditivo</option></optgroup><optgroup label="Documentos pessoais">{PESSOAIS.map(t => <option key={t} value={t}>{t}</option>)}</optgroup><option value="atestado">Atestado ou justificativa</option><option value="folha_ponto">Folha de ponto assinada</option><option value="outro">Outro documento</option></select></label>
          <label className="text-xs font-semibold">Data do documento<input type="date" value={doc.data_documento} onChange={e => setDoc({ ...doc, data_documento: e.target.value })} className={campoRH} /></label>
          <label className="text-xs font-semibold sm:col-span-2">Nome do documento<input required minLength={2} maxLength={160} value={doc.titulo} onChange={e => setDoc({ ...doc, titulo: e.target.value })} className={campoRH} /></label>
          <label className="text-xs font-semibold sm:col-span-2">Observações<textarea rows={2} maxLength={1000} value={doc.observacoes} onChange={e => setDoc({ ...doc, observacoes: e.target.value })} className={campoRH} /></label>
          <label className="min-w-0 text-xs font-semibold sm:col-span-2">Arquivo (PDF ou foto, até 20 MB)<input key={chaveArquivo} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setArquivo(e.target.files?.[0] || null)} className={campoRH} /></label>
          <div className="flex justify-end sm:col-span-2"><button disabled={ocupado} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{ocupado ? 'Enviando...' : 'Guardar documento'}</button></div>
        </form>}
      </section>
    </>}
  </section></div>
}
