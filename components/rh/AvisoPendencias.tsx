import type { ReactNode } from 'react'
import type { ItemPendente } from '@/lib/rhPendencias'

export default function AvisoPendencias({ itens, children }: { itens: ItemPendente[]; children?: ReactNode }) {
  if (!itens.length) return null
  return <div role="status" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
    <p className="font-bold">{itens.length === 1 ? 'Falta 1 item' : `Faltam ${itens.length} itens`}</p>
    <ul className="flex flex-wrap gap-2">{itens.map(i => <li key={i.chave} className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-semibold">{i.rotulo}</li>)}</ul>
    {children}
  </div>
}
