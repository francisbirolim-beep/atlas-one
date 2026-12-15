'use client'
import { useState } from 'react'

// Campo de valor em reais: mostra "R$ 1.234,56" já ao digitar. Envia no formulário o número decimal ("1234.56") em `name`.
// Regra do Atlas: todo campo de valor usa este componente.
export function formatarMoeda(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

type Props = { name?: string; defaultValue?: number | string | null; required?: boolean; className?: string; onChange?: (reais: number | null) => void; placeholder?: string }

export default function CampoMoeda({ name, defaultValue, required, className = 'rounded border p-2', onChange, placeholder = 'R$ 0,00' }: Props) {
  const inicial = defaultValue === undefined || defaultValue === null || defaultValue === '' ? null : Math.round(Number(defaultValue) * 100)
  const [centavos, setCentavos] = useState<number | null>(Number.isFinite(inicial as number) ? inicial : null)
  function digitar(texto: string) {
    const d = texto.replace(/\D/g, '').slice(0, 12)
    const n = d ? parseInt(d, 10) : null
    setCentavos(n)
    onChange?.(n === null ? null : n / 100)
  }
  return <>
    <input className={className} type="text" inputMode="numeric" autoComplete="off" required={required} placeholder={placeholder}
      value={centavos === null ? '' : formatarMoeda(centavos)} onChange={e => digitar(e.target.value)} />
    {name && <input type="hidden" name={name} value={centavos === null ? '' : (centavos / 100).toFixed(2)} />}
  </>
}
