import { NextRequest } from 'next/server'
import { ehMaster } from '@/lib/perfilAcesso'
import { EXTENSAO_ARQUIVO } from '@/lib/rhJustificativa'
import { resumoPeriodo, saldoBanco } from '@/lib/rhBancoHoras'
import { bancoDaPessoa, lancamentosBanco, mesesBanco } from '@/lib/rhBancoHorasServer'
import { dataValida, hojeBrasil } from '@/lib/rhJornada'
import { limitesMes, mesValido } from '@/lib/rhPonto'
import { autenticarPonto, autorizarAprovador, cpfVisivel, pessoasDoPonto, podeAprovarPonto, type UsuarioPonto } from '@/lib/rhPontoServer'
import { BUCKET_RH, erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const ERROS: Record<string, string> = {
  BANCO_SALDO: 'Passa do saldo confirmado desta pessoa. Atualize a tela e confira.', BANCO_JA_USADO: 'Estas horas já foram usadas. Estorne antes o que usou.', BANCO_SEM_FOLGA: 'Lance primeiro a folga deste dia no RH, em Férias e folgas. Sem ela a hora sairia duas vezes.',
  BANCO_FOLGA_REPETIDA: 'A folga deste dia já foi baixada.', BANCO_CHAVE: 'Este pedido já foi usado. Atualize a tela.', BANCO_PESSOA: 'Colaborador não encontrado.',
  BANCO_NAO_ENCONTRADO: 'Lançamento não encontrado.', BANCO_MOTIVO: 'Escreva o motivo do estorno.', BANCO_HOLERITE: 'Confirme que o holerite foi assinado e pago.', BANCO_INVALIDO: 'Confira as horas.',
}
const textoErro = (e: unknown) => { const m = String((e as { message?: string })?.message || ''), k = Object.keys(ERROS).find(x => m.includes(x)); return k ? ERROS[k] : null }

// ?recibo= e ?arquivo= são da própria pessoa ou de quem aprova. Sem parâmetro: o próprio banco. ?pessoa=, ?equipe= e ?inicio=&fim= são de quem aprova o ponto.
export async function GET(req: NextRequest) {
  const a = await autenticarPonto(req); if (a.negado) return a.negado
  const q = req.nextUrl.searchParams, pessoa = q.get('pessoa'), inicio = q.get('inicio') || '', fim = q.get('fim') || '', E = a.u.empresa_id
  try {
    const id = q.get('recibo') || q.get('arquivo')
    if (id) {
      const l = uuidRH(id) ? await supabaseAdmin.from('rh_banco_horas_lancamentos').select('id,rh_pessoa_id,tipo,extra_min,banco_min,extra_antes,banco_antes,competencia,data_folga,observacao,estorno_de,criado_por_nome,created_at').eq('empresa_id', E).eq('id', id).maybeSingle() : null
      if (l?.error) throw l.error
      const dono = l?.data && (await pessoasDoPonto(E)).find(x => x.rh_pessoa_id === l.data!.rh_pessoa_id), meu = dono?.usuario_id === a.u.id
      if (!l?.data || !dono || (!meu && !await podeAprovarPonto(a.u))) return erroRH('Recibo não encontrado.', 404)
      if (q.get('arquivo')) {
        const r = await supabaseAdmin.from('rh_banco_horas_recibos').select('arquivo_path').eq('empresa_id', E).eq('lancamento_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle()
        if (r.error) throw r.error
        if (!r.data) return erroRH('O recibo assinado ainda não foi guardado.', 404)
        const s = await supabaseAdmin.storage.from(BUCKET_RH).createSignedUrl(r.data.arquivo_path, 60)
        if (s.error) throw s.error
        return okRH({ url: s.data.signedUrl })
      }
      const [t, e] = await Promise.all([supabaseAdmin.from('rh_pessoas').select('nome,cpf_cnpj,cargo').eq('empresa_id', E).eq('id', dono.rh_pessoa_id).maybeSingle(), supabaseAdmin.from('empresas').select('nome').eq('id', E).maybeSingle()])
      if (t.error || e.error || !t.data) throw t.error || e.error || new Error('Cadastro ausente')
      const { rh_pessoa_id: _, ...lancamento } = l.data
      return okRH({ lancamento, empresa: e.data?.nome || '', trabalhador: { nome: t.data.nome, cargo: t.data.cargo, cpf: cpfVisivel(t.data.cpf_cnpj, meu || ehMaster(a.u.role)) } })
    }
    if ((pessoa || q.get('equipe') || inicio) && !await podeAprovarPonto(a.u)) return erroRH('Sem autorização para ver o banco de horas da equipe.', 403)
    if (inicio) {
      if (!dataValida(inicio) || !dataValida(fim) || fim < inicio || Date.parse(fim) - Date.parse(inicio) > 366 * 864e5) return erroRH('Escolha um período de até um ano.')
      const [pessoas, baixas, e] = await Promise.all([pessoasDoPonto(E), lancamentosBanco(E), supabaseAdmin.from('empresas').select('nome').eq('id', E).maybeSingle()])
      if (e.error) throw e.error
      const linhas = []
      for (const p of pessoas) {
        const [{ dias }, tudo] = [await mesesBanco(E, p, inicio.slice(0, 7), fim.slice(0, 7)), await mesesBanco(E, p)]
        const r = resumoPeriodo(dias, inicio, fim), l = baixas.get(p.rh_pessoa_id) || [], doPeriodo = l.filter(x => x.competencia >= inicio.slice(0, 7) && x.competencia <= fim.slice(0, 7))
        const s = saldoBanco([], doPeriodo), total = saldoBanco(tudo.meses, l)
        if (dias.some(d => d.data >= inicio && d.data <= fim)) linhas.push({ rh_pessoa_id: p.rh_pessoa_id, nome: p.nome, ...r, pago: s.pago, folga: s.folga, extra: total.extra, banco: total.banco })
      }
      return okRH({ inicio, fim, emitido_em: new Date().toISOString(), empresa: e.data?.nome || '', linhas })
    }
    const pessoas = await pessoasDoPonto(E)
    if (q.get('equipe')) {
      const baixas = await lancamentosBanco(E), equipe = []
      for (const p of pessoas) equipe.push({ rh_pessoa_id: p.rh_pessoa_id, nome: p.nome, ativo: p.ativo, proprio: p.usuario_id === a.u.id, saldo: saldoBanco((await mesesBanco(E, p)).meses, baixas.get(p.rh_pessoa_id) || []) })
      return okRH({ hoje: hojeBrasil(), equipe })
    }
    const p = pessoas.find(x => pessoa ? x.rh_pessoa_id === pessoa : x.usuario_id === a.u.id)
    return p ? okRH({ ...await bancoDaPessoa(E, p) }) : pessoa ? erroRH('Colaborador não encontrado.', 404) : okRH({ saldo: null, meses: [], lancamentos: [] })
  } catch (e) { console.error('Banco de horas GET', e); return erroRH('Não foi possível carregar o banco de horas.', 500) }
}

export async function POST(req: NextRequest) {
  const a = await autorizarAprovador(req, true); if (a.negado) return a.negado
  const b = await req.json().catch(() => ({})), E = a.u.empresa_id
  try {
    const pessoas = await pessoasDoPonto(E)
    if (['estornar', 'preparar', 'assinado'].includes(b.acao)) {
      if (!uuidRH(b.lancamento) || b.acao === 'estornar' && !uuidRH(b.id)) return erroRH('Pedido inválido.')
      const l = await supabaseAdmin.from('rh_banco_horas_lancamentos').select('rh_pessoa_id,tipo,competencia').eq('empresa_id', E).eq('id', b.lancamento).maybeSingle()
      if (l.error) throw l.error
      const p = pessoas.find(x => x.rh_pessoa_id === l.data?.rh_pessoa_id)
      if (!p) return erroRH(ERROS.BANCO_NAO_ENCONTRADO, 404)
      if (proprioSemMaster(p, a.u)) return erroRH('Este lançamento é seu. Outra pessoa precisa cuidar dele.', 403)
      if (b.acao !== 'estornar') {
        const pasta = `${E}/${p.rh_pessoa_id}`
        if (l.data!.tipo === 'estorno') return erroRH('Estorno não tem recibo.')
        if (b.acao === 'preparar') {
          const ext = EXTENSAO_ARQUIVO[String(b.mime)]
          if (!ext) return erroRH('Envie uma foto ou um PDF.')
          const s = await supabaseAdmin.storage.from(BUCKET_RH).createSignedUploadUrl(`${pasta}/${crypto.randomUUID()}.${ext}`)
          if (s.error) throw s.error
          return okRH({ path: s.data.path, token: s.data.token })
        }
        const path = String(b.path ?? ''), arquivo = path.slice(pasta.length + 1)
        if (!path.startsWith(pasta + '/') || !/^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/.test(arquivo)) return erroRH('Arquivo inválido.')
        const s = await supabaseAdmin.storage.from(BUCKET_RH).list(pasta, { search: arquivo, limit: 1 })
        if (s.error) throw s.error
        if (!s.data?.some(x => x.name === arquivo)) return erroRH('O arquivo não chegou. Envie de novo.', 409)
        // Fica também nos documentos da pessoa.
        const d = await supabaseAdmin.from('rh_documentos').insert({ empresa_id: E, rh_pessoa_id: p.rh_pessoa_id, tipo: 'outro', titulo: `Recibo de horas assinado ${l.data!.competencia.split('-').reverse().join('/')}`, data_documento: limitesMes(l.data!.competencia).fim, arquivo_path: path, arquivo_nome: textoRH(b.arquivo_nome, 200) || null, criado_por_id: a.u.id, criado_por_nome: a.u.nome })
        if (d.error && d.error.code !== '23505') throw d.error
        const g = await supabaseAdmin.from('rh_banco_horas_recibos').insert({ empresa_id: E, lancamento_id: b.lancamento, arquivo_path: path, guardado_por_id: a.u.id, guardado_por_nome: a.u.nome })
        if (g.error && g.error.code !== '23505') throw g.error
        return okRH({})
      }
      const r = await supabaseAdmin.rpc('rh_banco_horas_estornar', { p_empresa_id: E, p_id: b.id, p_lancamento: b.lancamento, p_motivo: textoRH(b.motivo, 300), p_saldo_ponto: await confirmado(E, p), p_usuario_id: a.u.id, p_nome: a.u.nome })
      if (r.error) throw r.error
      return okRH({})
    }
    const tipo = b.acao === 'pagar' ? 'pagamento' : ['folga', 'para_banco', 'para_extra'].includes(b.acao) ? b.acao as string : ''
    const lista = Array.isArray(b.pessoas) ? b.pessoas.slice(0, 300) as { id: unknown; pessoa: unknown; minutos: unknown }[] : []
    if (!tipo || !lista.length) return erroRH('Escolha pelo menos uma pessoa.')
    if (tipo === 'pagamento' && b.holerite !== true) return erroRH(ERROS.BANCO_HOLERITE)
    if (tipo === 'pagamento' && (!mesValido(String(b.competencia)) || b.competencia > hojeBrasil().slice(0, 7))) return erroRH('Escolha o mês do holerite.')
    if (tipo === 'folga' && !dataValida(String(b.data))) return erroRH('Escolha o dia da folga.')
    if (new Set(lista.map(x => x.pessoa)).size !== lista.length) return erroRH('A mesma pessoa aparece duas vezes.')
    // Cada pessoa é gravada inteira ou não é gravada. Uma recusada não atrapalha as outras.
    const resultado = []
    for (const x of lista) {
      const p = pessoas.find(y => y.rh_pessoa_id === x.pessoa), nome = p?.nome || 'Colaborador', falhou = (erro: string) => resultado.push({ pessoa: x.pessoa, nome, ok: false, erro })
      if (!p) { falhou(ERROS.BANCO_PESSOA); continue }
      if (!uuidRH(x.id) || !Number.isInteger(x.minutos) || (x.minutos as number) < 1 || (x.minutos as number) > 60000) { falhou(ERROS.BANCO_INVALIDO); continue }
      if (proprioSemMaster(p, a.u)) { falhou('São as suas horas. Outra pessoa precisa lançar.'); continue }
      try {
        const r = await supabaseAdmin.rpc('rh_banco_horas_lancar', { p_empresa_id: E, p_id: x.id, p_rh_pessoa_id: p.rh_pessoa_id, p_tipo: tipo, p_minutos: x.minutos, p_competencia: tipo === 'pagamento' ? b.competencia : hojeBrasil().slice(0, 7), p_data_folga: tipo === 'folga' ? b.data : null, p_observacao: textoRH(b.observacao, 300) || null, p_saldo_ponto: await confirmado(E, p), p_holerite: tipo === 'pagamento', p_usuario_id: a.u.id, p_nome: a.u.nome })
        if (r.error) throw r.error
        resultado.push({ pessoa: p.rh_pessoa_id, nome, ok: true, id: x.id, minutos: x.minutos })
      } catch (e) { const t = textoErro(e); if (!t) console.error('Banco de horas baixa', e); falhou(t || 'Não foi gravado. Tente de novo.') }
    }
    return okRH({ resultado })
  } catch (e) { const t = textoErro(e); if (t) return erroRH(t, 409); console.error('Banco de horas POST', e); return erroRH('Não foi possível gravar.', 500) }
}
const proprioSemMaster = (p: { usuario_id: string }, u: UsuarioPonto) => p.usuario_id === u.id && !ehMaster(u.role)
const confirmado = async (empresaId: string, p: Parameters<typeof mesesBanco>[1]) => (await mesesBanco(empresaId, p)).meses.reduce((t, m) => t + m.confirmado, 0)
