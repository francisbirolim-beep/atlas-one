'use client'
import { useRef, useState } from 'react'
import { EXPLICA_MOTIVO, erroJustificativa, MOTIVOS, type MotivoJustificativa } from '@/lib/rhJustificativa'
import { supabase } from '@/lib/supabase'
import { apiPonto, mensagem } from './apiPonto'

const campo = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base'
export default function FormJustificativa({ hoje, fechar, aoEnviar }: { hoje: string; fechar: () => void; aoEnviar: () => Promise<void> }) {
  const [motivo, setMotivo] = useState<MotivoJustificativa>('atestado'), [inicio, setInicio] = useState(hoje), [fim, setFim] = useState(hoje), [parte, setParte] = useState(false), [de, setDe] = useState(''), [ate, setAte] = useState(''), [detalhe, setDetalhe] = useState(''), [arquivo, setArquivo] = useState<File | null>(null), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false)
  // A mesma chave em toda tentativa: repetir depois de queda de sinal não cria duas justificativas.
  const id = useRef(''), enviado = useRef<{ arquivo: File; path: string } | null>(null)
  async function enviar() {
    const v = { motivo, inicio, fim: parte ? inicio : fim, hora_de: parte ? de : '', hora_ate: parte ? ate : '', detalhe }
    const e = parte && (!de || !ate) ? 'Informe as horas.' : arquivo && arquivo.size > 20 * 1024 * 1024 ? 'O arquivo passa de 20 MB.' : erroJustificativa({ ...v, temArquivo: !!arquivo }, hoje)
    if (e) { setErro(e); return }
    setErro(''); setSalvando(true); id.current ||= crypto.randomUUID()
    try {
      let path = ''
      if (arquivo) {
        if (enviado.current?.arquivo !== arquivo) {
          const p = await apiPonto<{ path: string; token: string }>('/justificativas', 'POST', { id: id.current, acao: 'preparar', mime: arquivo.type })
          const up = await supabase.storage.from('rh-documentos').uploadToSignedUrl(p.path, p.token, arquivo, { contentType: arquivo.type, upsert: false })
          if (up.error) throw new Error('O arquivo não foi enviado. Confira a internet e tente de novo.')
          enviado.current = { arquivo, path: p.path }
        }
        path = enviado.current!.path
      }
      await apiPonto('/justificativas', 'POST', { id: id.current, acao: 'enviar', ...v, path, arquivo_nome: arquivo?.name || '' })
      await aoEnviar()
    } catch (x) { setErro(mensagem(x)) } finally { setSalvando(false) }
  }
  return <div role="dialog" aria-modal="true" aria-label="Justificar falta" className="fixed inset-0 !m-0 z-[94] overflow-y-auto bg-slate-950/60 p-4"><form onSubmit={e => { e.preventDefault(); void enviar() }} className="mx-auto mt-4 max-w-md space-y-3 rounded-2xl bg-white p-4">
    <h2 className="text-lg font-bold text-slate-900">Justificar falta</h2>
    <div role="group" aria-label="Motivo" className="grid grid-cols-2 gap-2">{(Object.entries(MOTIVOS) as [MotivoJustificativa, string][]).map(([v, t]) => <button key={v} type="button" aria-pressed={motivo === v} onClick={() => setMotivo(v)} className={`min-h-12 rounded-lg border px-2 text-sm font-semibold ${motivo === v ? 'border-blue-900 bg-blue-900 text-white' : 'text-slate-800'}`}>{t}</button>)}</div>
    <p className="text-xs text-slate-600">{EXPLICA_MOTIVO[motivo]}</p>
    <div className="grid gap-3 min-[360px]:grid-cols-2"><label className="min-w-0 text-xs font-semibold">{parte ? 'Dia' : 'Primeiro dia'}<input required type="date" value={inicio} onChange={e => { setInicio(e.target.value); if (fim < e.target.value) setFim(e.target.value) }} className={campo} /></label>{!parte && <label className="min-w-0 text-xs font-semibold">Último dia<input required type="date" min={inicio} value={fim} onChange={e => setFim(e.target.value)} className={campo} /></label>}</div>
    <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={parte} onChange={e => setParte(e.target.checked)} />Foi só parte do dia</label>
    {parte && <div className="grid grid-cols-2 gap-3"><label className="min-w-0 text-xs font-semibold">Das<input required type="time" value={de} onChange={e => setDe(e.target.value)} className={campo} /></label><label className="min-w-0 text-xs font-semibold">Até<input required type="time" value={ate} onChange={e => setAte(e.target.value)} className={campo} /></label></div>}
    <label className="block min-w-0 text-xs font-semibold">Foto ou PDF do documento<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setArquivo(e.target.files?.[0] || null)} className={campo} /></label>
    <label className="block text-xs font-semibold">Quer explicar? <span className="font-normal">Não precisa contar a doença.</span><textarea rows={2} maxLength={300} value={detalhe} onChange={e => setDetalhe(e.target.value)} className={campo} /></label>
    <p className="text-xs text-slate-600">Só o RH e quem valida o ponto veem o documento. Leve também o papel original ao escritório.</p>
    {erro && <p role="alert" className="text-sm text-red-800">{erro}</p>}
    <div className="flex gap-2"><button type="button" disabled={salvando} onClick={fechar} className="min-h-12 flex-1 rounded-lg border text-sm font-bold">Voltar</button><button disabled={salvando} className="min-h-12 flex-1 rounded-lg bg-blue-900 text-sm font-bold text-white disabled:opacity-60">{salvando ? 'Enviando...' : 'Enviar ao RH'}</button></div>
  </form></div>
}
