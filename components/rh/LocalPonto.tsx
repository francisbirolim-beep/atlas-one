'use client'
import { useCallback, useEffect, useState } from 'react'
import { apiRH, mensagemErro } from './apiRH'
import { campoRH } from './EditorSemana'

type Local = { id: string; nome: string; latitude: number; longitude: number; raio_m: number }
type Dados = { locais: Local[]; regra: { modo: 'empresa' | 'externo'; local_id: string | null } | null }
const vazio = { nome: '', latitude: '', longitude: '', raio_m: '150' }

// Carrega à parte: se falhar, horário e documentos continuam funcionando.
export default function LocalPonto({ pessoaId, podeEditar }: { pessoaId: string; podeEditar: boolean }) {
  const [d, setD] = useState<Dados | null>(null), [modo, setModo] = useState(''), [local, setLocal] = useState(''), [novo, setNovo] = useState<typeof vazio | null>(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [ocupado, setOcupado] = useState(false)
  const carregar = useCallback(async () => { const x = await apiRH<Dados>('ponto-local?pessoa=' + pessoaId); setD(x); setModo(x.regra?.modo || ''); setLocal(x.regra?.local_id || '') }, [pessoaId])
  useEffect(() => { carregar().catch(() => setErro('O local do ponto não carregou. O restante do cadastro continua funcionando.')) }, [carregar])
  async function fazer(f: () => Promise<void>, ok: string) { setErro(''); setAviso(''); setOcupado(true); try { await f(); setAviso(ok) } catch (e) { setErro(mensagemErro(e)) } finally { setOcupado(false) } }
  function usarPosicao() {
    setErro('')
    if (!navigator.geolocation) { setErro('Este aparelho não informa a localização.'); return }
    navigator.geolocation.getCurrentPosition(p => { setNovo(n => n && { ...n, latitude: p.coords.latitude.toFixed(6), longitude: p.coords.longitude.toFixed(6) }); setAviso(`Posição lida, com precisão de ${Math.round(p.coords.accuracy)} metros.`) }, () => setErro('Não foi possível ler a localização. Libere o GPS ou digite a posição.'), { enableHighAccuracy: true, timeout: 15000 })
  }
  const escolhido = d?.locais.find(l => l.id === local)
  return <section className="space-y-3"><h3 className="font-bold">Onde bate o ponto <span className="text-xs font-normal text-slate-600">(Atlas Ponto, em teste)</span></h3>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {aviso && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{aviso}</p>}
    {d && <form onSubmit={e => { e.preventDefault(); void fazer(async () => { await apiRH('ponto-local', 'POST', { rh_pessoa_id: pessoaId, modo, local_id: local }); await carregar() }, 'Local do ponto salvo.') }} className="space-y-3 rounded-xl border p-3"><fieldset disabled={!podeEditar || ocupado} className="min-w-0 space-y-3">
      <legend className="sr-only">Onde a pessoa pode bater o ponto</legend>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="modo-ponto" required checked={modo === 'empresa'} onChange={() => setModo('empresa')} />Só na empresa</label>
      {modo === 'empresa' && <label className="block text-xs font-semibold">Local<select required value={local} onChange={e => setLocal(e.target.value)} className={campoRH}><option value="">Escolha</option>{d.locais.map(l => <option key={l.id} value={l.id}>{l.nome} (raio de {l.raio_m} m)</option>)}</select></label>}
      {modo === 'empresa' && escolhido && <a className="inline-block text-xs font-bold underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${escolhido.latitude},${escolhido.longitude}`}>Conferir no mapa</a>}
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="modo-ponto" checked={modo === 'externo'} onChange={() => setModo('externo')} />Pode bater fora, como em obra</label>
      <p className="text-xs text-slate-600">Nos dois casos a batida pede foto e localização. Fora do local ela é gravada e fica pendente, sem bloqueio.</p>
      {podeEditar && <div className="flex flex-wrap justify-end gap-2">{!novo && <button type="button" onClick={() => setNovo(vazio)} className="rounded-lg border px-4 py-2 text-sm">Cadastrar local</button>}<button className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">Salvar local do ponto</button></div>}
    </fieldset></form>}
    {novo && <form onSubmit={e => { e.preventDefault(); void fazer(async () => { const r = await apiRH<{ id: string }>('ponto-local', 'POST', { ...novo, latitude: novo.latitude.replace(',', '.'), longitude: novo.longitude.replace(',', '.'), acao: 'local' }); const x = await apiRH<Dados>('ponto-local?pessoa=' + pessoaId); setD(x); setModo('empresa'); setLocal(r.id); setNovo(null) }, 'Local cadastrado. Agora salve o local do ponto.') }} className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
      <label className="text-xs font-semibold">Nome do local<input required minLength={2} maxLength={80} value={novo.nome} onChange={e => setNovo({ ...novo, nome: e.target.value })} className={campoRH} /></label>
      <label className="text-xs font-semibold">Raio em metros<input required type="number" inputMode="numeric" min={50} max={2000} value={novo.raio_m} onChange={e => setNovo({ ...novo, raio_m: e.target.value })} className={campoRH} /></label>
      <label className="text-xs font-semibold">Latitude<input required value={novo.latitude} onChange={e => setNovo({ ...novo, latitude: e.target.value })} className={campoRH} /></label>
      <label className="text-xs font-semibold">Longitude<input required value={novo.longitude} onChange={e => setNovo({ ...novo, longitude: e.target.value })} className={campoRH} /></label>
      <button type="button" onClick={usarPosicao} className="min-h-11 rounded-lg border px-4 text-sm font-bold">Estou no local: usar minha posição</button>
      <div className="flex justify-end gap-2"><button type="button" onClick={() => setNovo(null)} className="rounded-lg border px-4 py-2 text-sm">Voltar</button><button disabled={ocupado} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">Guardar local</button></div>
    </form>}
  </section>
}
