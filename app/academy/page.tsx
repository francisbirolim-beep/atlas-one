'use client'
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, CheckCircle2, ChevronLeft, Circle, Download, GraduationCap, Lock, Pencil, Plus, Trash2, Video } from 'lucide-react'
import { usuarioAtual } from '@/lib/auth'
import { listarPermissoesUsuario, listarSetores } from '@/lib/setores'
import type { NivelPermissao, Setor, Usuario } from '@/lib/tipos'
import {
  type AcademyPasso, type AcademyProcesso, type AcademyProgresso, type AcademySetor, LIMITE_PASSOS,
  baixarPdfProcesso, carregarAcademy, excluirProcessoAcademy, excluirSetorAcademy, marcarAprendido,
  podeEditarAcademy, podeExcluirAcademy, salvarProcessoAcademy, salvarSetorAcademy, usuarioNaTrilha, videoValido,
} from '@/lib/academy'

const btn = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50'
const btnPrim = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50'
const campo = 'mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm'

type Rascunho = Omit<AcademyProcesso, 'id' | 'versao'> & { id?: string; versao?: number }

export default function AtlasAcademy() {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [permissoes, setPermissoes] = useState<Record<string, NivelPermissao>>({})
  const [setoresAtlas, setSetoresAtlas] = useState<Setor[]>([])
  const [setores, setSetores] = useState<AcademySetor[]>([])
  const [processos, setProcessos] = useState<AcademyProcesso[]>([])
  const [progresso, setProgresso] = useState<AcademyProgresso[]>([])
  const [setorId, setSetorId] = useState('')
  const [abertoId, setAbertoId] = useState('')
  const [editando, setEditando] = useState<Rascunho | null>(null)
  const [setorEdit, setSetorEdit] = useState<Partial<AcademySetor> | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [salvando, setSalvando] = useState(false)

  const editor = podeEditarAcademy(usuario)

  async function recarregar() {
    const dados = await carregarAcademy()
    setSetores(dados.setores); setProcessos(dados.processos); setProgresso(dados.progresso)
    return dados
  }

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const u = await usuarioAtual()
        if (!vivo) return
        setUsuario(u)
        const [perm, dados, catalogo] = await Promise.all([
          u ? listarPermissoesUsuario(u.id) : Promise.resolve({}),
          carregarAcademy(),
          podeEditarAcademy(u) ? listarSetores() : Promise.resolve([] as Setor[]),
        ])
        if (!vivo) return
        setPermissoes(perm); setSetoresAtlas(catalogo)
        setSetores(dados.setores); setProcessos(dados.processos); setProgresso(dados.progresso)
        const meu = dados.setores.find(s => s.ativo && usuarioNaTrilha(u, perm, s))
        setSetorId((meu || dados.setores.find(s => s.ativo) || dados.setores[0])?.id || '')
      } catch (e) {
        if (vivo) setErro(e instanceof Error ? e.message : 'Erro ao carregar a Academy.')
      } finally {
        if (vivo) setCarregando(false)
      }
    })()
    return () => { vivo = false }
  }, [])

  const setoresVisiveis = useMemo(() => setores.filter(s => s.ativo || editor), [setores, editor])
  const minhasTrilhas = useMemo(() => new Set(setores.filter(s => usuarioNaTrilha(usuario, permissoes, s)).map(s => s.id)), [setores, usuario, permissoes])
  const meusConcluidos = useMemo(() => new Set(progresso.filter(p => p.usuario_id === usuario?.id).map(p => p.processo_id)), [progresso, usuario])
  const setor = setores.find(s => s.id === setorId)
  const doSetor = processos.filter(p => p.setor_id === setorId)
  const aberto = processos.find(p => p.id === abertoId)

  function progressoSetor(id: string) {
    const lista = processos.filter(p => p.setor_id === id && p.status === 'publicado')
    return { feitos: lista.filter(p => meusConcluidos.has(p.id)).length, total: lista.length }
  }

  function avisar(texto: string) { setAviso(texto); window.setTimeout(() => setAviso(a => (a === texto ? '' : a)), 4000) }

  async function alternarAprendido(p: AcademyProcesso) {
    if (!usuario) return
    const marcar = !meusConcluidos.has(p.id)
    try {
      await marcarAprendido(p.id, usuario, marcar)
      setProgresso(lista => marcar
        ? [...lista, { usuario_id: usuario.id, processo_id: p.id, concluido_em: new Date().toISOString() }]
        : lista.filter(x => !(x.usuario_id === usuario.id && x.processo_id === p.id)))
    } catch (e) { avisar(e instanceof Error ? e.message : 'Erro ao salvar.') }
  }

  function novoProcesso() {
    if (!usuario?.empresa_id || !setor) return
    setEditando({
      empresa_id: usuario.empresa_id, setor_id: setor.id, titulo: '', resumo: '', video_url: null, restrito: false,
      status: 'rascunho', ordem: (doSetor[doSetor.length - 1]?.ordem || 0) + 10,
      passos: [{ titulo: '', descricao: '', responsavel: '' }],
    })
  }

  async function salvarProcesso() {
    if (!editando || !usuario) return
    if (!editando.titulo.trim()) return avisar('Informe o título do processo.')
    if (!videoValido(editando.video_url || '')) return avisar('O link do vídeo precisa começar com https://')
    setSalvando(true)
    try {
      const salvo = await salvarProcessoAcademy({ ...editando, passos: editando.passos.filter(p => p.titulo.trim() || p.descricao.trim()) }, usuario.id)
      setProcessos(lista => (lista.some(p => p.id === salvo.id) ? lista.map(p => (p.id === salvo.id ? salvo : p)) : [...lista, salvo]))
      setEditando(null); setAbertoId(salvo.id); setSetorId(salvo.setor_id)
      avisar(salvo.status === 'publicado' ? 'Processo publicado.' : 'Rascunho salvo. Só Master e gestores veem até publicar.')
    } catch (e) { avisar(e instanceof Error ? e.message : 'Erro ao salvar.') } finally { setSalvando(false) }
  }

  async function removerProcesso(p: AcademyProcesso) {
    if (!window.confirm(`Excluir o processo "${p.titulo}"? Esta ação não pode ser desfeita.`)) return
    try { await excluirProcessoAcademy(p.id); setProcessos(l => l.filter(x => x.id !== p.id)); setAbertoId(''); avisar('Processo excluído.') }
    catch (e) { avisar(e instanceof Error ? e.message : 'Erro ao excluir.') }
  }

  async function salvarSetor() {
    if (!setorEdit || !usuario?.empresa_id) return
    if (!setorEdit.nome?.trim()) return avisar('Informe o nome do setor.')
    setSalvando(true)
    try {
      const salvo = await salvarSetorAcademy({ ...setorEdit, empresa_id: usuario.empresa_id, nome: setorEdit.nome, ordem: setorEdit.ordem ?? (setores[setores.length - 1]?.ordem || 0) + 10 })
      setSetores(l => (l.some(s => s.id === salvo.id) ? l.map(s => (s.id === salvo.id ? salvo : s)) : [...l, salvo]))
      setSetorId(salvo.id); setSetorEdit(null); avisar('Setor salvo.')
    } catch (e) { avisar(e instanceof Error ? e.message : 'Erro ao salvar.') } finally { setSalvando(false) }
  }

  async function removerSetor(s: AcademySetor) {
    if (!window.confirm(`Excluir o setor "${s.nome}" da Academy?`)) return
    try { await excluirSetorAcademy(s.id); await recarregar(); setSetorId(''); setSetorEdit(null); avisar('Setor excluído.') }
    catch (e) { avisar(e instanceof Error ? e.message : 'Erro ao excluir.') }
  }

  function mudarPasso(i: number, campoP: keyof AcademyPasso, valor: string) {
    setEditando(d => d && ({ ...d, passos: d.passos.map((p, j) => (j === i ? { ...p, [campoP]: valor } : p)) }))
  }
  function moverPasso(i: number, dir: -1 | 1) {
    setEditando(d => {
      if (!d) return d
      const passos = [...d.passos]; const j = i + dir
      if (j < 0 || j >= passos.length) return d
      ;[passos[i], passos[j]] = [passos[j], passos[i]]
      return { ...d, passos }
    })
  }

  if (carregando) return <p className="p-8 text-center text-slate-500">Carregando Atlas Academy...</p>
  if (erro) return <div className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-rose-800">{erro}</div>

  return (
    <main className="min-h-screen space-y-4 bg-slate-50 p-3 md:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-blue-700 p-2.5 text-white"><GraduationCap className="h-6 w-6" /></span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Atlas Academy</h1>
            <p className="text-xs text-slate-500">Aprenda o passo a passo de cada setor</p>
          </div>
        </div>
        {editor && <div className="flex flex-wrap gap-2">
          <button className={btn} onClick={() => setSetorEdit({ nome: '', descricao: '', setores_atlas: [], ativo: true })}><Plus className="h-4 w-4" />Setor</button>
          {setor && <button className={btnPrim} onClick={novoProcesso}><Plus className="h-4 w-4" />Novo processo</button>}
        </div>}
      </header>

      {aviso && <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">{aviso}</div>}

      {setoresVisiveis.length === 0
        ? <div className="rounded-xl border bg-white p-8 text-center text-slate-500">Nenhum setor cadastrado na Academy ainda.</div>
        : <nav className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 md:mx-0 md:flex-wrap md:px-0" aria-label="Setores">
          {setoresVisiveis.map(s => {
            const pr = progressoSetor(s.id); const meu = minhasTrilhas.has(s.id); const ativo = s.id === setorId
            return <button key={s.id} onClick={() => { setSetorId(s.id); setAbertoId(''); setEditando(null) }}
              className={'flex min-w-[150px] shrink-0 flex-col rounded-xl border px-3 py-2 text-left ' + (ativo ? 'border-blue-600 bg-blue-700 text-white' : 'border-slate-200 bg-white text-slate-800 hover:border-blue-300')}>
              <span className="flex items-center gap-1.5 text-sm font-semibold">{s.nome}{!s.ativo && <span className="text-[10px] font-normal opacity-80">(oculto)</span>}</span>
              <span className={'text-[11px] ' + (ativo ? 'text-blue-100' : 'text-slate-500')}>{meu ? 'Minha trilha • ' : ''}{pr.feitos}/{pr.total} aprendidos</span>
            </button>
          })}
        </nav>}

      {setorEdit && <section className="space-y-3 rounded-xl border border-blue-200 bg-white p-4">
        <h2 className="font-bold">{setorEdit.id ? 'Editar setor' : 'Novo setor da Academy'}</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-xs font-semibold">Nome<input className={campo} maxLength={80} value={setorEdit.nome || ''} onChange={e => setSetorEdit({ ...setorEdit, nome: e.target.value })} placeholder="Ex.: Comercial" /></label>
          <label className="block text-xs font-semibold">Descrição<input className={campo} maxLength={2000} value={setorEdit.descricao || ''} onChange={e => setSetorEdit({ ...setorEdit, descricao: e.target.value })} /></label>
        </div>
        <fieldset>
          <legend className="text-xs font-semibold">Quem é deste setor (setores do Atlas)</legend>
          <p className="mb-2 text-xs text-slate-500">Quem tiver um destes setores como principal ou com permissão vê a trilha como &quot;Minha trilha&quot; e os processos restritos.</p>
          <div className="grid max-h-56 gap-1 overflow-auto rounded-lg border p-2 sm:grid-cols-2 lg:grid-cols-3">
            {setoresAtlas.map(sa => <label key={sa.id} className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-slate-50">
              <input type="checkbox" className="h-4 w-4" checked={(setorEdit.setores_atlas || []).includes(sa.id)}
                onChange={e => setSetorEdit({ ...setorEdit, setores_atlas: e.target.checked ? [...(setorEdit.setores_atlas || []), sa.id] : (setorEdit.setores_atlas || []).filter(x => x !== sa.id) })} />
              {sa.nome}
            </label>)}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={setorEdit.ativo ?? true} onChange={e => setSetorEdit({ ...setorEdit, ativo: e.target.checked })} />Visível para a equipe</label>
        <div className="flex flex-wrap justify-between gap-2">
          {setorEdit.id && podeExcluirAcademy(usuario) ? <button className={btn + ' text-rose-700'} onClick={() => removerSetor(setorEdit as AcademySetor)}><Trash2 className="h-4 w-4" />Excluir setor</button> : <span />}
          <div className="flex gap-2"><button className={btn} onClick={() => setSetorEdit(null)}>Cancelar</button><button className={btnPrim} disabled={salvando} onClick={salvarSetor}>Salvar setor</button></div>
        </div>
      </section>}

      {editando ? <EditorProcesso rascunho={editando} setores={setores} salvando={salvando} setRascunho={setEditando}
        mudarPasso={mudarPasso} moverPasso={moverPasso} onCancelar={() => setEditando(null)} onSalvar={salvarProcesso} />
        : aberto ? <VerProcesso processo={aberto} setorNome={setores.find(s => s.id === aberto.setor_id)?.nome || ''}
          aprendido={meusConcluidos.has(aberto.id)} pessoas={progresso.filter(p => p.processo_id === aberto.id).length}
          editor={editor} excluir={podeExcluirAcademy(usuario)} onVoltar={() => setAbertoId('')}
          onAprendido={() => alternarAprendido(aberto)} onEditar={() => setEditando({ ...aberto })} onExcluir={() => removerProcesso(aberto)} />
          : setor && <section className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><h2 className="text-lg font-bold text-slate-900">{setor.nome}</h2>{setor.descricao && <p className="text-sm text-slate-500">{setor.descricao}</p>}</div>
              {editor && <button className={btn} onClick={() => setSetorEdit({ ...setor })}><Pencil className="h-4 w-4" />Editar setor</button>}
            </div>
            {doSetor.length === 0 && <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-slate-500">Nenhum processo neste setor ainda.</div>}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {doSetor.map(p => <button key={p.id} onClick={() => setAbertoId(p.id)} className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-blue-300">
                <div className="flex items-start justify-between gap-2">
                  <b className="text-slate-900">{p.titulo}</b>
                  {meusConcluidos.has(p.id) ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /> : <Circle className="h-5 w-5 shrink-0 text-slate-300" />}
                </div>
                {p.resumo && <p className="line-clamp-2 text-sm text-slate-600">{p.resumo}</p>}
                <div className="mt-auto flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">{p.passos.length} passos</span>
                  {p.video_url && <span className="rounded bg-violet-50 px-2 py-0.5 text-violet-700">Vídeo</span>}
                  {p.restrito && <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-800">Restrito ao setor</span>}
                  {p.status === 'rascunho' && <span className="rounded bg-slate-800 px-2 py-0.5 text-white">Rascunho</span>}
                </div>
              </button>)}
            </div>
          </section>}
    </main>
  )
}

function VerProcesso({ processo, setorNome, aprendido, pessoas, editor, excluir, onVoltar, onAprendido, onEditar, onExcluir }: {
  processo: AcademyProcesso; setorNome: string; aprendido: boolean; pessoas: number; editor: boolean; excluir: boolean
  onVoltar: () => void; onAprendido: () => void; onEditar: () => void; onExcluir: () => void
}) {
  return <section className="space-y-4 rounded-xl border bg-white p-4 md:p-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button className={btn} onClick={onVoltar}><ChevronLeft className="h-4 w-4" />{setorNome}</button>
      <div className="flex flex-wrap gap-2">
        <button className={btn} onClick={() => baixarPdfProcesso(processo, setorNome)}><Download className="h-4 w-4" />PDF</button>
        {editor && <button className={btn} onClick={onEditar}><Pencil className="h-4 w-4" />Editar</button>}
        {excluir && <button className={btn + ' text-rose-700'} onClick={onExcluir}><Trash2 className="h-4 w-4" /></button>}
      </div>
    </div>
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-bold text-slate-900">{processo.titulo}</h2>
        {processo.restrito && <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800"><Lock className="h-3 w-3" />Restrito ao setor</span>}
        {processo.status === 'rascunho' && <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-white">Rascunho</span>}
      </div>
      {processo.resumo && <p className="mt-1 text-slate-600">{processo.resumo}</p>}
      {editor && <p className="mt-1 text-xs text-slate-500">Versão {processo.versao} • {pessoas} pessoa(s) marcaram como aprendido</p>}
    </div>
    {processo.video_url && <a href={processo.video_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-sm font-medium text-violet-800 hover:bg-violet-100"><Video className="h-4 w-4" />Assistir ao vídeo</a>}
    <ol className="space-y-0">
      {processo.passos.map((p, i) => <li key={i} className="relative flex gap-3 pb-5">
        {i < processo.passos.length - 1 && <span className="absolute left-[15px] top-9 h-[calc(100%-2.25rem)] w-0.5 bg-blue-100" aria-hidden />}
        <span className="z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-700 text-sm font-bold text-white">{i + 1}</span>
        <div className="min-w-0 flex-1 rounded-xl border border-slate-200 p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><b className="text-slate-900">{p.titulo || `Passo ${i + 1}`}</b>{p.responsavel && <span className="text-xs text-slate-500">{p.responsavel}</span>}</div>
          {p.descricao && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{p.descricao}</p>}
          {p.decisao && <div className="mt-2 rounded-lg bg-amber-50 p-2 text-sm">
            <p className="font-semibold text-amber-900">{p.decisao}</p>
            {p.sim && <p className="mt-1 text-emerald-800"><b>Sim:</b> {p.sim}</p>}
            {p.nao && <p className="mt-0.5 text-rose-800"><b>Não:</b> {p.nao}</p>}
          </div>}
        </div>
      </li>)}
    </ol>
    {processo.status === 'publicado' && <button onClick={onAprendido} className={aprendido ? btn + ' border-emerald-300 bg-emerald-50 text-emerald-800' : btnPrim}>
      <CheckCircle2 className="h-4 w-4" />{aprendido ? 'Aprendido (desmarcar)' : 'Marcar como aprendido'}
    </button>}
  </section>
}

function EditorProcesso({ rascunho, setores, salvando, setRascunho, mudarPasso, moverPasso, onCancelar, onSalvar }: {
  rascunho: Rascunho; setores: AcademySetor[]; salvando: boolean
  setRascunho: (f: (d: Rascunho | null) => Rascunho | null) => void
  mudarPasso: (i: number, c: keyof AcademyPasso, v: string) => void; moverPasso: (i: number, d: -1 | 1) => void
  onCancelar: () => void; onSalvar: () => void
}) {
  const set = (dados: Partial<Rascunho>) => setRascunho(d => d && ({ ...d, ...dados }))
  return <section className="space-y-4 rounded-xl border border-blue-200 bg-white p-4 md:p-6">
    <h2 className="text-lg font-bold">{rascunho.id ? 'Editar processo' : 'Novo processo'}</h2>
    <div className="grid gap-3 md:grid-cols-2">
      <label className="block text-xs font-semibold">Título<input className={campo} maxLength={160} value={rascunho.titulo} onChange={e => set({ titulo: e.target.value })} placeholder="Ex.: Como fazer um pedido de orçamento" /></label>
      <label className="block text-xs font-semibold">Setor<select className={campo} value={rascunho.setor_id} onChange={e => set({ setor_id: e.target.value })}>{setores.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label>
    </div>
    <label className="block text-xs font-semibold">Resumo<textarea className={campo + ' min-h-20'} maxLength={4000} value={rascunho.resumo} onChange={e => set({ resumo: e.target.value })} /></label>
    <label className="block text-xs font-semibold">Link do vídeo (opcional)<input className={campo} type="url" inputMode="url" maxLength={600} value={rascunho.video_url || ''} onChange={e => set({ video_url: e.target.value })} placeholder="https://..." /></label>

    <div className="space-y-3">
      <h3 className="text-sm font-bold">Passo a passo</h3>
      {rascunho.passos.map((p, i) => <div key={i} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">{i + 1}</span>
          <div className="flex gap-1">
            <button className={btn + ' px-2'} aria-label="Subir passo" disabled={i === 0} onClick={() => moverPasso(i, -1)}><ArrowUp className="h-4 w-4" /></button>
            <button className={btn + ' px-2'} aria-label="Descer passo" disabled={i === rascunho.passos.length - 1} onClick={() => moverPasso(i, 1)}><ArrowDown className="h-4 w-4" /></button>
            <button className={btn + ' px-2 text-rose-700'} aria-label="Remover passo" onClick={() => setRascunho(d => d && ({ ...d, passos: d.passos.filter((_, j) => j !== i) }))}><Trash2 className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="grid gap-2 md:grid-cols-[1fr_200px]">
          <input className={campo + ' mt-0 bg-white'} maxLength={200} value={p.titulo} onChange={e => mudarPasso(i, 'titulo', e.target.value)} placeholder="O que fazer neste passo" aria-label={`Título do passo ${i + 1}`} />
          <input className={campo + ' mt-0 bg-white'} maxLength={120} value={p.responsavel} onChange={e => mudarPasso(i, 'responsavel', e.target.value)} placeholder="Quem faz" aria-label={`Responsável do passo ${i + 1}`} />
        </div>
        <textarea className={campo + ' mt-0 min-h-16 bg-white'} maxLength={4000} value={p.descricao} onChange={e => mudarPasso(i, 'descricao', e.target.value)} placeholder="Explique como fazer (onde clicar, o que preencher)" aria-label={`Descrição do passo ${i + 1}`} />
        {p.decisao !== undefined
          ? <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2">
            <input className={campo + ' mt-0 bg-white'} maxLength={300} value={p.decisao} onChange={e => mudarPasso(i, 'decisao', e.target.value)} placeholder="Pergunta. Ex.: O cliente já está cadastrado?" aria-label="Pergunta da decisão" />
            <div className="grid gap-2 md:grid-cols-2">
              <input className={campo + ' mt-0 bg-white'} maxLength={1000} value={p.sim || ''} onChange={e => mudarPasso(i, 'sim', e.target.value)} placeholder="Se SIM, o que fazer" aria-label="Se sim" />
              <input className={campo + ' mt-0 bg-white'} maxLength={1000} value={p.nao || ''} onChange={e => mudarPasso(i, 'nao', e.target.value)} placeholder="Se NÃO, o que fazer" aria-label="Se não" />
            </div>
            <button className="text-xs text-rose-700 underline" onClick={() => setRascunho(d => d && ({ ...d, passos: d.passos.map((x, j) => (j === i ? { titulo: x.titulo, descricao: x.descricao, responsavel: x.responsavel } : x)) }))}>Remover decisão</button>
          </div>
          : <button className="text-xs font-medium text-amber-800 underline" onClick={() => mudarPasso(i, 'decisao', '')}>+ Adicionar decisão (Sim/Não)</button>}
      </div>)}
      <button className={btn} disabled={rascunho.passos.length >= LIMITE_PASSOS} onClick={() => setRascunho(d => d && ({ ...d, passos: [...d.passos, { titulo: '', descricao: '', responsavel: '' }] }))}><Plus className="h-4 w-4" />Adicionar passo</button>
    </div>

    <div className="space-y-2 rounded-xl border border-slate-200 p-3">
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={rascunho.restrito} onChange={e => set({ restrito: e.target.checked })} /><span><b>Restrito ao setor</b><br /><span className="text-xs text-slate-500">Só quem é do setor (e Master/gestores) vê. Use para folha, salários, conciliação bancária etc.</span></span></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={rascunho.status === 'publicado'} onChange={e => set({ status: e.target.checked ? 'publicado' : 'rascunho' })} /><span><b>Publicado</b><br /><span className="text-xs text-slate-500">Desmarcado = rascunho, visível só para Master e gestores.</span></span></label>
    </div>

    <div className="flex flex-wrap justify-end gap-2">
      <button className={btn} onClick={onCancelar}>Cancelar</button>
      <button className={btnPrim} disabled={salvando} onClick={onSalvar}>{salvando ? 'Salvando...' : 'Salvar'}</button>
    </div>
  </section>
}
