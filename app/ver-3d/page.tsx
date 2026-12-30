'use client'
// Página aberta pelo QR Code da proposta. Pública: mostra só a peça, sem preço e sem dados do cliente.
import { Suspense, useMemo } from 'react'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { lerPeca } from '@/lib/porta3d'

const Porta3D = dynamic(() => import('@/components/Porta3D'), { ssr: false, loading: () => <p className="m-auto">Montando a peça…</p> })
function Conteudo() {
  const q = useSearchParams(), texto = q?.toString() || '', peca = useMemo(() => lerPeca(new URLSearchParams(texto)), [texto])
  if (!peca) return <p className="m-auto p-6 text-center">Este código não abriu. Leia de novo o QR Code da proposta.</p>
  return <><header className="px-4 pb-2 pt-4 text-center"><h1 className="text-lg font-bold">{peca.janela ? 'Janela' : 'Porta'} de correr {peca.folhas} {peca.folhas === 1 ? 'folha' : 'folhas'}</h1><p className="text-sm text-slate-700">{(peca.largura / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} m de largura por {(peca.altura / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} m de altura</p><p className="text-xs text-slate-600">Arraste para girar. Toque na peça para abrir e fechar.</p></header><Porta3D peca={peca} /><p className="px-4 pb-4 text-center text-xs text-slate-600">Ilustração feita pelas medidas. Cor e detalhes dos perfis podem variar. A pessoa ao lado tem 1,70 m.</p></>
}
export default function Ver3DPage() { return <main className="flex h-[100dvh] flex-col bg-[#e9eef1] text-slate-950"><Suspense fallback={<p className="m-auto">Abrindo…</p>}><Conteudo /></Suspense></main> }
