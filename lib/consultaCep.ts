import { fetchAutenticado } from '@/lib/fetchAutenticado'
import { separarTipo } from '@/lib/rhEndereco'

export type AchadoCep = { via: { tipo: string; rua: string } | null; bairro: string; cidade: string; uf: string; mensagem: string; ok: boolean }
/** Nunca trava o formulário: sem CEP ou sem internet, devolve o aviso para preencher à mão. */
export async function consultarCep(cep: string): Promise<AchadoCep> {
  const nada = { via: null, bairro: '', cidade: '', uf: '', ok: false }
  try {
    const r = await fetchAutenticado('/api/geocodificacao/cep?cep=' + encodeURIComponent(cep), { cache: 'no-store' })
    const j = await r.json()
    if (!r.ok) return { ...nada, mensagem: (j.error || 'CEP não encontrado.') + ' Você pode preencher à mão.' }
    const via = j.rua ? separarTipo(j.rua) : null
    return { via, bairro: j.bairro || '', cidade: j.cidade || '', uf: j.uf || '', ok: true, mensagem: via ? 'Endereço preenchido. Falta conferir o número.' : 'Este CEP é da cidade toda. Preencha a rua à mão.' }
  } catch { return { ...nada, mensagem: 'Não foi possível consultar o CEP. Você pode preencher à mão.' } }
}
