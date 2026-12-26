'use client'
import { useState } from 'react'
import { hojeBrasil } from '@/lib/rhJornada'
import { campoRH } from './EditorSemana'
import { apiRH, mensagemErro } from './apiRH'

/** Não usa form: aparece também dentro do formulário de edição do cadastro. */
export default function Desligamento({ pessoa, aoSalvar }: { pessoa: { id: string; nome: string }; aoSalvar: (texto: string) => Promise<void> }) {
  const [aberto, setAberto] = useState(false), [data, setData] = useState(hojeBrasil()), [motivo, setMotivo] = useState(''), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false)
  async function salvar() {
    setErro(''); setSalvando(true)
    try {
      const r = await apiRH<{ ponto: boolean; loginAtlas: string | null }>('desligamento', 'POST', { rh_pessoa_id: pessoa.id, data, motivo })
      await aoSalvar(['Saída registrada. O histórico continua guardado em Mostrar inativos.', r.ponto ? '' : 'Atenção: o acesso ao ponto não foi bloqueado. Desative em Atlas Ponto, Equipe.', r.loginAtlas ? `Atenção: o login ${r.loginAtlas} continua entrando no Atlas. Tire o acesso em Configurações, Usuários.` : ''].filter(Boolean).join(' '))
    } catch (e) { setErro(mensagemErro(e)) } finally { setSalvando(false) }
  }
  if (!aberto) return <button type="button" onClick={() => setAberto(true)} className="min-h-10 rounded-lg border border-red-300 px-4 py-2 text-sm font-bold text-red-800">Registrar saída da empresa</button>
  return <div className="space-y-3 rounded-xl border border-red-300 p-3"><h3 className="font-bold">Saída de {pessoa.nome}</h3>
    <div className="grid gap-3 sm:grid-cols-2"><label className="min-w-0 text-xs font-semibold">Último dia de trabalho<input type="date" max={hojeBrasil()} value={data} onChange={e => setData(e.target.value)} className={campoRH} /></label><label className="min-w-0 text-xs font-semibold">Motivo (opcional)<input maxLength={300} value={motivo} onChange={e => setMotivo(e.target.value)} className={campoRH} /></label></div>
    <p className="text-xs text-slate-600">Sai das listas de turno, férias e ponto. Nada é apagado, e dá para reativar depois em Editar.</p>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    <div className="flex justify-end gap-2"><button type="button" onClick={() => setAberto(false)} className="rounded-lg border px-4 py-2 text-sm">Voltar</button><button type="button" disabled={salvando || !data} onClick={() => void salvar()} className="rounded-lg bg-red-700 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{salvando ? 'Salvando...' : 'Confirmar saída'}</button></div>
  </div>
}
