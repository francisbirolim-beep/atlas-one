'use client'
import { useState } from 'react'

// Campo de valor em reais: mostra "R$ 1.234,56" já ao digitar. Envia no formulário o número decimal ("1234.56") em `name`.
// Regra do Atlas: todo campo de valor usa este componente.
export function formatarMoeda(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

// Lê "1234.56", "1234,56" ou "1.234,56".
function lerNumero(v: number | string) {
  const t = String(v).trim()
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
}

type Props = { name?: string; defaultValue?: number | string | null; value?: string; onValue?: (decimal: string) => void; disabled?: boolean; readOnly?: boolean; ariaLabel?: string; formato?: 'ponto' | 'br'; required?: boolean; className?: string; onChange?: (reais: number | null) => void; placeholder?: string }

export default function CampoMoeda({ name, defaultValue, value, onValue, disabled, readOnly, ariaLabel, formato = 'ponto', required, className = 'rounded border p-2', onChange, placeholder = 'R$ 0,00' }: Props) {
  const inicial = defaultValue === undefined || defaultValue === null || defaultValue === '' ? null : Math.round(lerNumero(defaultValue) * 100)
  const saida = (n: number) => formato === 'br' ? n.toFixed(2).replace('.', ',') : n.toFixed(2)
  const [centavos, setCentavos] = useState<number | null>(Number.isFinite(inicial as number) ? inicial : null)
  const controlado = value !== undefined
  const num = controlado && value !== '' ? Math.round(lerNumero(value) * 100) : null
  const atual = controlado ? (Number.isFinite(num as number) ? num : null) : centavos
  function digitar(texto: string) {
    const d = texto.replace(/\D/g, '').slice(0, 12)
    const n = d ? parseInt(d, 10) : null
    setCentavos(n)
    onChange?.(n === null ? null : n / 100)
    onValue?.(n === null ? '' : saida(n / 100))
  }
  return <>
    <input className={className} type="text" inputMode="numeric" autoComplete="off" required={required} placeholder={placeholder} disabled={disabled} readOnly={readOnly} aria-label={ariaLabel}
      value={atual === null ? '' : formatarMoeda(atual)} onChange={e => digitar(e.target.value)} />
    {name && <input type="hidden" name={name} value={atual === null ? '' : saida(atual / 100)} />}
  </>
}
