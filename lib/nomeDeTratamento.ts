// Como chamar a pessoa numa mensagem automática. Na dúvida devolve vazio: melhor não usar nome do que errar.
const NOMES = new Set(`abner adailton adalberto adao adelia ademar ademir adilson adriana adriano adrieli agatha agnaldo ailton airton alan alana alberto alceu alessandra alessandro alex alexandra alexandre alice aline alisson altair alvaro amanda amauri ana anderson andre andrea andreia andressa angela angelica angelo anselmo antonia antonio aparecida ariane arnaldo artur arthur augusto aurelio barbara beatriz benedito bernardo bianca braulio brenda breno bruna bruno caio camila carina carla carlos carolina caroline cassia cassio catarina cecilia celia celio celso cesar cicero cintia clara clarice claudemir claudia claudinei claudio cleber cleide cleiton clovis cristiana cristiane cristiano cristina daiana daiane daniel daniela daniele danielle danilo davi david debora deise denis denise diana diego dirce diogo domingos donizete douglas edemilson eder edgar edilson edmar edmilson edna eduarda eduardo edson elaine elena eliana eliane elias elisa elisabete elisangela eloisa elton emanuel emerson emilia emilio enzo erica erick ester eunice evandro evelyn everton fabiana fabiano fabio fabiola fabricio felipe fernanda fernando flavia flavio francisca francisco franciele gabriel gabriela gabriele gabrielle geovana geraldo gerson gilberto gilmar gilson giovana giovanna giovani gisele giulia gleice graziela graziele guilherme gustavo heitor helena helio heloisa henrique hugo iara igor ingrid irene isabel isabela isabella isadora ismael israel ivan ivone jacqueline jaime jair jairo janaina jaqueline jean jeferson jefferson jessica joana joao joaquim joel joice jonas jonathan jorge jose josefa joselia josiane josue joyce juarez julia juliana juliano julio junior jussara kaique karen karina karine karla katia keila kelly kelvin laercio lais lara larissa laura lauro leandro leila leonardo leticia lidia lilian liliane livia lorena lourdes lourenco luan luana lucas lucelia lucia luciana luciano lucimara lucinda ludmila luis luisa luiz luiza maicon mairon manoel manuel manuela mara marcela marcelo marcia marcio marco marcos maria mariana marilia marilene marina mario marisa maristela marlene marli marta mateus matheus mauricio mauro maycon mayara meire melissa michel michele michelle miguel milena milton mirella miriam moacir moises monica monique murilo nadia nair natalia natasha nathalia nelson neusa neuza nicolas nicole nilson nilton nilza nivaldo odair olavo olga orlando osmar osvaldo otavio pablo paloma pamela patricia paula paulo pedro poliana priscila rafael rafaela raimundo raissa ramon raquel raul rebeca regiane regina reginaldo reinaldo renan renata renato ricardo rita roberta roberto robson rodolfo rodrigo rogerio romulo ronaldo rosa rosana rosangela rose roseli rosemeire rosimeire rubens ruth sabrina samara samuel sandra sandro sara sebastiao selma sergio sheila sidnei silmara silvana silvia silvio simone solange sonia sophia stefani stephanie suelen sueli suzana tabata tadeu taina tais talita tamires tania tatiana tatiane telma teresa tereza thais thaina thales thiago tiago ulisses umberto valdecir valdemar valdir valentina valeria valmir valter vanda vanderlei vanessa vania vera veronica victor victoria vilma vinicius vitor vitoria viviane wagner waldir walter wanderley washington wellington wesley willian william wilson yago yara yasmin yuri`.split(/\s+/))
// "Santa Rita" e "São José" são lugares ou empresas; "Silva Rosa" é sobrenome.
const ANTES = new Set(['santa', 'santo', 'sao', 'st', 'sta', 'dom', 'rua', 'av', 'avenida', 'vila', 'jardim', 'jd', 'residencial', 'condominio', 'edificio', 'ed', 'predio'])
const EMPRESA = /^(vidracaria|vidros?|serralheria|esquadrias?|aluminios?|construtora|construcoes|construcao|engenharia|arquitetura|imobiliaria|madeireira|marmoraria|moveis|loja|lojas|comercial|comercio|industria|distribuidora|transportadora|transportes|posto|padaria|mercado|supermercado|restaurante|farmacia|clinica|auto|oficina|escola|colegio|hotel|grupo|ltda|me|epp|eireli|sa|materiais|material|ferragens|perfis|borrachas|persianas|decoracoes|servicos|instalacoes|acabamentos|obras?)$/
const simples = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function nomeDeTratamento(nome?: string | null): string {
  const partes = String(nome || '').normalize('NFKC').replace(new RegExp('[^\\p{L}\\s]', 'gu'), ' ').split(/\s+/).filter(Boolean), s = partes.map(simples)
  const ehNome = (i: number) => NOMES.has(s[i]) && !ANTES.has(s[i - 1] || '')
  const empresa = s.some(p => EMPRESA.test(p))
  let i = -1
  if (!empresa) i = ehNome(0) ? 0 : -1
  else {
    // Empresa com o nome do contato: só vale se houver um nome só, no começo ou no fim ("Vidraçaria Modelo Marcela").
    const achados = s.map((_, k) => k).filter(ehNome)
    if (achados.length === 1 && (achados[0] === 0 || achados[0] === s.length - 1)) i = achados[0]
  }
  if (i < 0) return ''
  const p = partes[i].toLocaleLowerCase('pt-BR')
  return p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1)
}

/** Quem já conversou com a empresa é chamado pelo nome e não recebe a apresentação de primeiro contato. */
export function mensagemParaConhecido(texto: string, nome: string): string {
  let resto = texto.trim().replace(new RegExp('^(ol[áa]|oi)[\\s!,.]*[^\\p{L}\\p{N}{]*', 'iu'), '')
  resto = resto.replace(/^(tudo bem|como vai)\s*\??\s*/i, '').replace(/^[^.!?\n]*(entrou em contato|bem[- ]vind|(obrigad|agradece)[^.!?\n]*contato)[^.!?\n]*[.!?]+\s*/i, '')
  resto = resto.trim()
  return `Olá${nome ? `, ${nome}` : ''}, tudo bem?` + (resto ? `\n\n${resto.charAt(0).toLocaleUpperCase('pt-BR')}${resto.slice(1)}` : '')
}
