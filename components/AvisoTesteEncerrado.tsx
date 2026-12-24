'use client'
import { useEffect, useState } from 'react'

export default function AvisoTesteEncerrado() {
  const [mostrar, setMostrar] = useState(false)
  useEffect(() => { setMostrar(new URLSearchParams(window.location.search).get('motivo') === 'teste') }, [])
  if (!mostrar) return null
  return <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Seu período de teste acabou. Para continuar, fale com quem criou o seu acesso.</p>
}
