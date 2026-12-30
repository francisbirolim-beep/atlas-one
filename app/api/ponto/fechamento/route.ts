import { NextRequest } from 'next/server'
import { ehMaster } from '@/lib/perfilAcesso'
import { codigoDaFolha, faltaParaFechar } from '@/lib/rhFechamento'
import { fecharFolha, noMes } from '@/lib/rhFechamentoServer'
import { bancoNaFolha } from '@/lib/rhBancoHorasServer'
import { hojeBrasil } from '@/lib/rhJornada'
import { EXTENSAO_ARQUIVO } from '@/lib/rhJustificativa'
import { limitesMes, mesValido } from '@/lib/rhPonto'
import { autenticarPonto, autorizarAprovador, COLUNAS_FOLHA, cpfVisivel, folhaDaPessoa, folhaDaTela, pessoasDoPonto, podeAprovarPonto } from '@/lib/rhPontoServer'
import { BUCKET_RH, erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const buscar = async (empresa: string, id: string, colunas = COLUNAS_FOLHA) => {
  const r = await supabaseAdmin.from('rh_ponto_folhas').select(colunas).eq('empresa_id', empresa).eq('id', id).maybeSingle()
  if (r.error) throw r.error
  return r.data as any
}

// ?folha= abre a cópia fechada; ?arquivo= abre a folha assinada; ?mes= é a lista do RH.
export async function GET(req: NextRequest) {
  const a = await autenticarPonto(req); if (a.negado) return a.negado
  const q = req.nextUrl.searchParams, id = q.get('folha') || q.get('arquivo')
  try {
    const aprova = await podeAprovarPonto(a.u)
    if (id) {
      const f = uuidRH(id) ? await buscar(a.u.empresa_id, id, COLUNAS_FOLHA + ',conteudo') : null
      if (!f || (f.usuario_id !== a.u.id && !aprova)) return erroRH('Folha não encontrada.', 404)
      if (q.get('arquivo')) {
        if (!f.assinada_path) return erroRH('A folha assinada ainda não foi guardada.', 404)
        const s = await supabaseAdmin.storage.from(BUCKET_RH).createSignedUrl(f.assinada_path, 60)
        if (s.error) throw s.error
        return okRH({ url: s.data.signedUrl })
      }
      const { conteudo, ...dados } = f
      return okRH({ ...conteudo, banco: await bancoNaFolha(a.u.empresa_id, f.rh_pessoa_id, f.mes), trabalhador: { ...conteudo.trabalhador, cpf: cpfVisivel(conteudo.trabalhador.cpf, f.usuario_id === a.u.id || ehMaster(a.u.role)) }, fechada: folhaDaTela(dados) })
    }
    if (!aprova) return erroRH('Sem autorização para o fechamento.', 403)
    const mes = q.get('mes') || ''
    if (!mesValido(mes)) return erroRH('Mês inválido.')
    const l = await supabaseAdmin.from('rh_ponto_folhas').select(COLUNAS_FOLHA).eq('empresa_id', a.u.empresa_id).eq('mes', mes).eq('situacao', 'fechada').limit(1000)
    if (l.error) throw l.error
    const pessoas = []
    for (const p of (await pessoasDoPonto(a.u.empresa_id)).filter(x => noMes(x, mes))) {
      const atual = await folhaDaPessoa(a.u.empresa_id, p, mes), f = (l.data || []).find((x: any) => x.rh_pessoa_id === p.rh_pessoa_id) as any
      if (!atual.dias.length && !f) continue
      pessoas.push({ rh_pessoa_id: p.rh_pessoa_id, nome: p.nome, falta: f ? [] : faltaParaFechar(atual), folha: f ? folhaDaTela(f) : null, mudou: Boolean(f && f.codigo !== codigoDaFolha(atual)) })
    }
    return okRH({ mes, terminou: limitesMes(mes).fim < hojeBrasil(), pessoas })
  } catch (e) { console.error('Ponto fechamento GET', e); return erroRH('Não foi possível carregar o fechamento.', 500) }
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({})), propria = b?.acao === 'conferir' || b?.acao === 'contestar'
  const a = propria ? await autenticarPonto(req, true) : await autorizarAprovador(req, true); if (a.negado) return a.negado
  try {
    if (b.acao === 'fechar') {
      if (!mesValido(String(b.mes)) || limitesMes(b.mes).fim >= hojeBrasil()) return erroRH('O mês só fecha depois do último dia.')
      const alvo = (await pessoasDoPonto(a.u.empresa_id)).filter(p => noMes(p, b.mes) && (!b.pessoa || p.rh_pessoa_id === b.pessoa))
      if (!alvo.length) return erroRH('Colaborador não encontrado.', 404)
      let fechadas = 0; const falta: string[] = []
      for (const p of alvo) { const r = await fecharFolha(a.u.empresa_id, p, b.mes, { id: a.u.id, nome: a.u.nome }); if (r.ok) fechadas++; else falta.push(...r.falta) }
      return b.pessoa && !fechadas ? erroRH('Ainda falta resolver: ' + falta.join('; ') + '.', 409) : okRH({ fechadas })
    }
    const f = uuidRH(b?.id) ? await buscar(a.u.empresa_id, b.id) : null
    if (!f || (propria && f.usuario_id !== a.u.id)) return erroRH('Folha não encontrada.', 404)
    if (f.situacao !== 'fechada') return erroRH('Esta folha foi reaberta. Atualize a tela.', 409)
    const agora = new Date().toISOString(), gravar = async (d: object) => {
      const r = await supabaseAdmin.from('rh_ponto_folhas').update(d).eq('empresa_id', a.u.empresa_id).eq('id', f.id).eq('situacao', 'fechada').select('id').maybeSingle()
      if (r.error) throw r.error
      return r.data ? okRH({}) : erroRH('Esta folha mudou. Atualize a tela.', 409)
    }
    if (b.acao === 'conferir') return f.assinada_em ? erroRH('A folha assinada já está guardada.', 409) : gravar({ conferida_em: agora, contestada_em: null, contestacao: null })
    if (b.acao === 'contestar') {
      const texto = textoRH(b.texto, 500)
      if (f.assinada_em) return erroRH('A folha assinada já está guardada. Fale com o RH.', 409)
      return texto.length < 5 ? erroRH('Escreva o que precisa corrigir.') : gravar({ contestada_em: agora, contestacao: texto, conferida_em: null })
    }
    if (b.acao === 'reabrir') {
      const motivo = textoRH(b.motivo, 300)
      return motivo.length < 5 ? erroRH('Escreva o motivo.') : gravar({ situacao: 'reaberta', reaberta_em: agora, reaberta_por_id: a.u.id, reaberta_por_nome: a.u.nome, reaberta_motivo: motivo })
    }
    const pasta = `${a.u.empresa_id}/${f.rh_pessoa_id}`
    if (b.acao === 'preparar') {
      const ext = EXTENSAO_ARQUIVO[String(b.mime)]
      if (!ext) return erroRH('Envie uma foto ou um PDF.')
      const s = await supabaseAdmin.storage.from(BUCKET_RH).createSignedUploadUrl(`${pasta}/${crypto.randomUUID()}.${ext}`)
      if (s.error) throw s.error
      return okRH({ path: s.data.path, token: s.data.token })
    }
    if (b.acao !== 'assinada') return erroRH('Ação inválida.')
    const path = String(b.path ?? ''), arquivo = path.slice(pasta.length + 1)
    if (!path.startsWith(pasta + '/') || !/^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/.test(arquivo)) return erroRH('Arquivo inválido.')
    const l = await supabaseAdmin.storage.from(BUCKET_RH).list(pasta, { search: arquivo, limit: 1 })
    if (l.error) throw l.error
    if (!l.data?.some(x => x.name === arquivo)) return erroRH('O arquivo não chegou. Envie de novo.', 409)
    // Entra nos documentos da pessoa. Trocar a foto guarda a nova e mantém a anterior.
    const d = await supabaseAdmin.from('rh_documentos').insert({ empresa_id: a.u.empresa_id, rh_pessoa_id: f.rh_pessoa_id, tipo: 'folha_ponto', titulo: `Folha de ponto assinada ${f.mes.slice(5)}/${f.mes.slice(0, 4)}`, data_documento: limitesMes(f.mes).fim, arquivo_path: path, arquivo_nome: textoRH(b.arquivo_nome, 200) || null, criado_por_id: a.u.id, criado_por_nome: a.u.nome })
    if (d.error && d.error.code !== '23505') throw d.error
    return gravar({ assinada_em: agora, assinada_por_nome: a.u.nome, assinada_path: path })
  } catch (e) { console.error('Ponto fechamento POST', e); return erroRH('Não foi possível gravar.', 500) }
}
