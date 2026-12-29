'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { apiPonto } from '@/components/ponto/apiPonto'
import { impedeLoginAtlas, temVinculo, type AcessosPessoa as Acessos } from '@/lib/rhAcessos'
import WhatsAppUsuarioPermissoes from '@/components/WhatsAppUsuarioPermissoes'
import { apiRH, mensagemErro } from './apiRH'
import { campoRH } from './EditorSemana'

const PERFIL: Record<string, string> = { master: 'Master', acesso_total: 'Acesso total', funcionario: 'Funcionário' }
const cartao = 'space-y-2 rounded-xl border p-3', titulo = 'flex flex-wrap items-center justify-between gap-2'
const principal = 'min-h-11 rounded-lg bg-blue-900 px-4 text-sm font-bold text-white disabled:opacity-60', secundario = 'min-h-11 rounded-lg border bg-white px-4 text-sm font-bold disabled:opacity-60'
const Selo = ({ sim }: { sim: boolean }) => <span className={'rounded-full px-2.5 py-1 text-xs font-bold ' + (sim ? 'bg-green-100 text-green-900' : 'bg-slate-100 text-slate-700')}>{sim ? 'Liberado' : 'Não liberado'}</span>

/** O que a pessoa pode usar: Atlas, ponto e chat. Só o Master vê. */
export default function AcessosPessoa({ pessoa, aoMudar }: { pessoa: { id: string; nome: string; tipo: string; ativo: boolean }; aoMudar: () => Promise<void> }) {
  const [d, setD] = useState<Acessos | null>(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [ocupado, setOcupado] = useState(false)
  const [form, setForm] = useState<'' | 'atlas' | 'ponto'>(''), [nome, setNome] = useState(''), [senha, setSenha] = useState(''), [tirar, setTirar] = useState(false)
  const carregar = useCallback(async () => setD(await apiRH<Acessos>('acessos?pessoa=' + pessoa.id)), [pessoa.id])
  useEffect(() => { carregar().catch(e => setErro(mensagemErro(e))) }, [carregar])
  async function fazer(f: () => Promise<unknown>, ok: string) {
    setErro(''); setAviso(''); setOcupado(true)
    try { await f(); setForm(''); setSenha(''); setTirar(false); setAviso(ok); await carregar(); await aoMudar() } catch (e) { setErro(mensagemErro(e)) } finally { setOcupado(false) }
  }
  function abrir(f: 'atlas' | 'ponto') {
    const partes = pessoa.nome.trim().split(/\s+/), curto = [partes[0], partes.length > 1 ? partes[partes.length - 1] : ''].filter(Boolean)
    setNome(f === 'atlas' ? curto.join(' ') : curto.join('.').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()); setSenha(''); setErro(''); setAviso(''); setForm(f)
  }
  const vinculo = temVinculo(pessoa.tipo), impede = impedeLoginAtlas({ ...pessoa, usuario_id: d?.login ? 'sim' : null })
  const campos = (tipo: 'atlas' | 'ponto') => <form onSubmit={e => { e.preventDefault(); void (tipo === 'atlas'
    ? fazer(() => apiRH('acessos', 'POST', { acao: 'criar_login', rh_pessoa_id: pessoa.id, nome, senha }), 'Login do Atlas criado. Agora escolha os setores que a pessoa vai usar.')
    : fazer(() => apiPonto('/logins', 'POST', { rh_pessoa_id: pessoa.id, login: nome, senha }), 'Ponto liberado. A pessoa entra com o login criado agora.')) }} className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
    <label className="text-xs font-semibold">Nome para entrar<input required minLength={3} maxLength={tipo === 'atlas' ? 60 : 40} autoCapitalize="none" autoComplete="off" data-preserve-case="true" value={nome} onChange={e => setNome(tipo === 'ponto' ? e.target.value.toLowerCase() : e.target.value)} className={campoRH} /></label>
    <label className="text-xs font-semibold">Senha, com 8 caracteres ou mais<input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={senha} onChange={e => setSenha(e.target.value)} className={campoRH} /></label>
    <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setForm('')} className={secundario}>Voltar</button><button disabled={ocupado} className={principal}>{ocupado ? 'Criando...' : 'Criar login'}</button></div>
  </form>

  return <section className="space-y-3"><h3 className="font-bold">O que esta pessoa pode usar</h3>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {aviso && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{aviso}</p>}
    {!vinculo && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><strong>Sem vínculo de funcionário.</strong> Não bate ponto e não entra na folha nem no holerite.</p>}
    {d && <>
      <div className={cartao}><div className={titulo}><p className="font-semibold">Atlas</p><Selo sim={!!d.login} /></div>
        {d.login ? <><p className="break-words text-sm text-slate-700">Entra como <strong>{d.login.nome}</strong> · {PERFIL[d.login.perfil] || d.login.perfil}{d.login.perfil === 'funcionario' && ` · ${d.login.setores === 0 ? 'nenhum setor liberado' : d.login.setores === 1 ? '1 setor liberado' : d.login.setores + ' setores liberados'}`}</p><Link href="/configuracoes/usuarios" className={secundario + ' inline-flex items-center'}>Escolher setores</Link></>
          : form === 'atlas' ? campos('atlas') : impede ? <p className="text-sm text-slate-700">{impede}</p> : <button onClick={() => abrir('atlas')} className={principal}>Criar login do Atlas</button>}
      </div>
      {vinculo && <div className={cartao}><div className={titulo}><p className="font-semibold">Bater ponto</p><Selo sim={!!d.ponto} /></div>
        {d.ponto ? <><p className="break-words text-sm text-slate-700">{d.ponto.login ? <>Usa o login só do ponto: <strong>{d.ponto.login}</strong></> : 'Usa o mesmo login do Atlas.'}</p>
          {tirar ? <div className="flex flex-wrap gap-2"><button onClick={() => setTirar(false)} className={secundario}>Voltar</button><button disabled={ocupado} onClick={() => void fazer(() => d.ponto!.login ? apiPonto('/logins', 'PATCH', { acao: 'desativar', usuario_id: d.ponto!.usuario_id }) : apiPonto('/participantes?id=' + d.ponto!.id, 'DELETE'), 'Ponto bloqueado. As batidas já feitas continuam guardadas.')} className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-bold text-white disabled:opacity-60">Confirmar</button></div> : <button onClick={() => setTirar(true)} className={secundario}>Bloquear o ponto</button>}</>
          : form === 'ponto' ? campos('ponto') : !pessoa.ativo ? <p className="text-sm text-slate-700">O cadastro está inativo.</p>
            : d.login ? <button disabled={ocupado} onClick={() => void fazer(() => apiRH('acessos', 'POST', { acao: 'liberar_ponto', rh_pessoa_id: pessoa.id }), 'Ponto liberado. A pessoa usa o mesmo login do Atlas.')} className={principal}>Liberar para bater ponto</button>
              : <><p className="text-sm text-slate-700">Se a pessoa também vai usar o Atlas, crie primeiro o login do Atlas.</p><button onClick={() => abrir('ponto')} className={secundario}>Criar login só do ponto</button></>}
      </div>}
      {d.login && d.login.perfil !== 'master' && <div className={cartao}><div className={titulo}><p className="font-semibold">Chat da equipe</p><Selo sim={d.chat} /></div>
        <p className="text-sm text-slate-700">Bloqueado, a pessoa não começa conversas novas. As conversas de que já participa continuam abertas.</p>
        <button disabled={ocupado} onClick={() => void fazer(() => apiRH('acessos', 'POST', { acao: 'chat', rh_pessoa_id: pessoa.id, liberado: !d.chat }), d.chat ? 'Chat bloqueado.' : 'Chat liberado.')} className={d.chat ? secundario : principal}>{d.chat ? 'Bloquear o chat' : 'Liberar o chat'}</button>
      </div>}
      {d.login && d.login.id && <WhatsAppUsuarioPermissoes usuarioId={d.login.id} usuarioNome={d.login.nome} usuarioRole={d.login.perfil} />}
    </>}
  </section>
}
