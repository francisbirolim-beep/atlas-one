import assert from 'assert'
import { mensagemParaConhecido, nomeDeTratamento } from '../lib/nomeDeTratamento'
import fs from 'fs'
import { decidir, deveMandarForaHorario, soCortesia, dentroDoHorario, minutosDesdeAbertura, montarMensagemForaHorario, normalizarHorario, proximaAbertura, type ConfigAutomacao, type HorarioSemanal } from '../lib/whatsappAutomacao'

const semana = { inicio: '08:00', fim: '12:00' }, tarde = { inicio: '13:00', fim: '18:00' }
const H: HorarioSemanal = { dom: [], seg: [semana, tarde], ter: [semana, tarde], qua: [semana, tarde], qui: [semana, tarde], sex: [semana, tarde], sab: [] }
const SP = (iso: string) => new Date(iso + '-03:00') // horário de Brasília

// Horário: quinta 17/12/2026.
assert.equal(dentroDoHorario(H, SP('2026-12-17T09:00:00')), true)
assert.equal(dentroDoHorario(H, SP('2026-12-17T12:30:00')), false, 'almoço')
assert.equal(dentroDoHorario(H, SP('2026-12-17T18:00:00')), false, 'fecha às 18h')
assert.equal(dentroDoHorario(H, SP('2026-12-19T10:00:00')), false, 'sábado')
assert.equal(dentroDoHorario(null, SP('2026-12-19T10:00:00')), true, 'sem horário = sempre aberto')
assert.equal(minutosDesdeAbertura(H, SP('2026-12-17T08:07:00')), 7)
assert.equal(minutosDesdeAbertura(H, SP('2026-12-17T12:30:00')), null)
assert.equal(proximaAbertura(H, SP('2026-12-18T19:00:00')), 'segunda-feira às 08:00', 'sexta à noite')
assert.equal(proximaAbertura(H, SP('2026-12-17T06:00:00')), 'hoje às 08:00')
assert.equal(proximaAbertura(H, SP('2026-12-17T20:00:00')), 'amanhã (sexta-feira) às 08:00')
assert.match(montarMensagemForaHorario('Próximo atendimento: {{proximo_atendimento}}.', H, SP('2026-12-19T10:00:00')), /segunda-feira às 08:00/)

const cfg = (x: Partial<ConfigAutomacao> = {}): ConfigAutomacao => ({ aberto: true, minutosAberto: 120, principalId: 'K', reservaId: 'D', prazoMinutos: 5, repasseAutomatico: true, foraHorarioAtivo: true, foraHorarioId: 'F', ...x })
const agora = Date.parse('2026-12-17T13:00:00Z')
const conv = (min: number, x = {}) => ({ responsavel_id: 'K', ultima_entrada_em: new Date(agora - min * 60000).toISOString(), respondida: false, respondidaRecente: false, movidaForaHorario: false, ...x })

// Repasse: 5 min sem resposta com o principal → reserva.
assert.deepEqual(decidir(conv(6), cfg(), agora), { acao: 'repasse', para: 'D' })
assert.deepEqual(decidir(conv(4), cfg(), agora), { acao: 'nada' })
assert.deepEqual(decidir(conv(6, { respondida: true }), cfg(), agora), { acao: 'nada' }, 'já respondida')
assert.deepEqual(decidir(conv(6, { respondidaRecente: true }), cfg(), agora), { acao: 'nada' }, 'conversa em andamento não é repassada')
assert.deepEqual(decidir(conv(6, { responsavel_id: 'D' }), cfg(), agora), { acao: 'nada' }, 'já com o reserva')
assert.deepEqual(decidir(conv(6), cfg({ repasseAutomatico: false }), agora), { acao: 'nada' }, 'regra desligada')
// Mensagem da madrugada: prazo conta a partir da abertura.
assert.deepEqual(decidir(conv(600), cfg({ minutosAberto: 3 }), agora), { acao: 'nada' })
assert.deepEqual(decidir(conv(600), cfg({ minutosAberto: 5 }), agora), { acao: 'repasse', para: 'D' })
// Fora do horário → responsável de fora de hora; desligado → nada.
assert.deepEqual(decidir(conv(1), cfg({ aberto: false }), agora), { acao: 'fora_horario', para: 'F' })
assert.deepEqual(decidir(conv(1, { responsavel_id: 'F' }), cfg({ aberto: false }), agora), { acao: 'nada' })
assert.deepEqual(decidir(conv(1), cfg({ aberto: false, foraHorarioAtivo: false }), agora), { acao: 'nada' })
// Abriu: volta para o principal só o que a regra mandou para fora de hora.
assert.deepEqual(decidir(conv(600, { responsavel_id: 'F', movidaForaHorario: true }), cfg(), agora), { acao: 'devolver_principal', para: 'K' })
assert.deepEqual(decidir(conv(600, { responsavel_id: 'F', movidaForaHorario: false }), cfg(), agora), { acao: 'nada' }, 'transferida à mão fica')

// Mensagem de fechado: só para o que chegou com a empresa fechada, e sem repetir se o cliente não escreveu de novo.
const h = (n: number) => agora - n * 3600000, fora = (entrada: number, automaticas: number[], chegouFechada = true) => deveMandarForaHorario({ entrada: h(entrada), chegouFechada, automaticas: automaticas.map(h), agora })
assert.equal(fora(3, [], false), false, 'escreveu com a empresa aberta: não recebe à noite')
assert.equal(fora(0.1, []), true, 'escreveu com a empresa fechada: recebe uma')
assert.equal(fora(13, [12.9]), false, 'passaram 12 h sem escrever de novo: não repete')
assert.equal(fora(60, [59.9, 47.9, 35.9]), false, 'dias parada: não repete')
assert.equal(fora(0.1, [5]), false, 'escreveu de novo na mesma noite: não repete')
assert.equal(fora(0.1, [24]), true, 'escreveu na noite seguinte: recebe uma')

for (const t of ['Por nada', 'Por nada aa', 'Obrigada!', '👍', 'Ok, muito obrigado 🙏', 'boa noite, até amanhã', 'kkkk valeu']) assert.equal(soCortesia([t]), true, t)
for (const t of ['Bom dia', 'Bom dia, consegue me mandar o orçamento', 'ok?', 'são 2', '📷 Imagem', '🎤 Áudio', 'Obrigada, e o prazo', '']) assert.equal(soCortesia([t]), false, t)
assert.equal(soCortesia(['Obrigada', 'preciso de outra porta']), false); assert.equal(soCortesia([]), false)

// Cliente conhecido é chamado pelo nome da pessoa; na dúvida, sem nome.
for (const [n, e] of [['Vidraçaria Modelo MARCELA', 'Marcela'], ['João da Silva', 'João'], ['♛ 𝐌𝐀𝐑𝐈𝐀 ♛', 'Maria'], ['Vidraçaria Santa Rita', ''], ['Construtora Silva', ''], ['Santa Rita', ''], ['Marmoraria Paulo e Pedro', ''], ['5517999990000', ''], ['Obra Centro', ''], [null, '']] as const) assert.equal(nomeDeTratamento(n), e, String(n))
const padrao = 'Olá! 👋 Você entrou em contato com a Empresa.\n\nNo momento estamos fora do nosso horário.'
assert.equal(mensagemParaConhecido(padrao, 'Marcela'), 'Olá, Marcela, tudo bem?\n\nNo momento estamos fora do nosso horário.')
assert.equal(mensagemParaConhecido(padrao, ''), 'Olá, tudo bem?\n\nNo momento estamos fora do nosso horário.')
assert.equal(mensagemParaConhecido('Olá! Estamos em recesso e voltamos dia 7.', 'Ana'), 'Olá, Ana, tudo bem?\n\nEstamos em recesso e voltamos dia 7.')
assert.equal(mensagemParaConhecido('Estamos fechados.', 'Ana'), 'Olá, Ana, tudo bem?\n\nEstamos fechados.')

// Horário vindo da tela.
assert.ok(normalizarHorario({ seg: [{ inicio: '08:00', fim: '12:00' }] }))
assert.equal(normalizarHorario({ seg: [{ inicio: '12:00', fim: '08:00' }] }), null)
assert.equal(normalizarHorario({ seg: [semana, tarde, semana, tarde] }), null)

// Sem nomes fixos de pessoas ou empresa no código das regras (pronto para vender).
for (const f of ['lib/whatsappAutomacao.ts', 'lib/whatsappAutomacaoServer.ts', 'app/api/integracoes/whatsapp/automacao/route.ts'])
  assert.ok(!/keila|daiane|francis|esquadrif/i.test(fs.readFileSync(f, 'utf8')), f)
const sql = fs.readFileSync('supabase/migrations/20261217100000_whatsapp_regras_automaticas_v1.sql', 'utf8').replace(/--.*$/gm, '')
assert.ok(/DEFAULT false/.test(sql) && !/\bdrop\b|\bdelete\b|\bupdate\b/i.test(sql), 'migration aditiva e desligada')
console.log('ok automação whatsapp')
