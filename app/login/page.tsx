'use client'

import { parametrosAtlasChat } from '@/supabase/functions/_shared/atlasChatNotificacao'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Eye, EyeOff, LogIn, Mail, KeyRound } from 'lucide-react'
import { login, logout, situacaoDoTeste, solicitarRedefinicaoSenha } from '@/lib/auth'
import AvisoTesteEncerrado from '@/components/AvisoTesteEncerrado'

export default function Login() {
  const [identificador, setIdentificador] = useState('')
  const [senha, setSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [modoRecuperar, setModoRecuperar] = useState(false)
  const router = useRouter()
  const [saiuSozinho, setSaiuSozinho] = useState(false)

  useEffect(() => {
    setSaiuSozinho(new URLSearchParams(window.location.search).get('motivo') === 'inatividade')
  }, [])

  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    if (!identificador.trim() || !senha.trim()) {
      setErro('Preencha usuário/e-mail e senha')
      return
    }
    setErro('')
    setSucesso('')
    setCarregando(true)
    const { error } = await login(identificador.trim(), senha)
    setCarregando(false)
    if (error) {
      const status = Number((error as any)?.status || 0)
      const nome = String((error as any)?.name || '').toLowerCase()
      const mensagem = String(error.message || '').toLowerCase()
      const indisponivel = status >= 500
        || status === 0
        || nome.includes('retryable')
        || nome.includes('fetch')
        || mensagem.includes('failed to fetch')
        || mensagem.includes('network')
        || mensagem.includes('timeout')

      setErro(
        indisponivel
          ? 'O Atlas está temporariamente sem conexão com o servidor. Sua senha não foi considerada errada. Tente novamente em instantes.'
          : 'Usuário ou senha incorretos'
      )
      return
    }
    // Login de teste vencido: avisa aqui mesmo, sem abrir o Atlas.
    const teste = await situacaoDoTeste()
    if (teste?.situacao === 'encerrado') {
      await logout()
      setErro('Seu período de teste acabou. Para continuar, fale com quem criou o seu acesso.')
      return
    }
    const params = new URLSearchParams(window.location.search)
    const destinoChat = parametrosAtlasChat(params)
    router.replace(params.get('destino') === 'atlas-chat'
      ? '/atlas-chat' + (destinoChat ? '?'+destinoChat : '')
      : params.get('destino') === 'atlas-chat-app' ? '/atlas-chat/app' : params.get('destino') === 'ponto' ? '/ponto' : '/entrada')
  }

  async function enviarRecuperacao(e: React.FormEvent) {
    e.preventDefault()
    if (!identificador.trim()) {
      setErro('Informe seu usuário ou e-mail')
      return
    }

    setErro('')
    setSucesso('')
    setCarregando(true)
    const { error } = await solicitarRedefinicaoSenha(identificador.trim())
    setCarregando(false)

    if (error) {
      setErro(error.message || 'Não foi possível enviar o e-mail. Tente novamente.')
      return
    }

    setSucesso('Enviamos um link para o e-mail cadastrado. Abra o e-mail e escolha uma nova senha.')
  }

  function abrirRecuperacao() {
    setModoRecuperar(true)
    setErro('')
    setSucesso('')
    setSenha('')
    setMostrarSenha(false)
  }

  function voltarLogin() {
    setModoRecuperar(false)
    setErro('')
    setSucesso('')
    setMostrarSenha(false)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-brand-navyLight flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm">
        <div className="text-center mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Esquadrifácio" className="h-14 w-auto mx-auto mb-3" />
          <p className="text-sm text-slate-500">
            {modoRecuperar ? 'Recuperar acesso ao Atlas One' : 'Atlas One — entrar no sistema'}
          </p>
        </div>

        {modoRecuperar ? (
          <form onSubmit={enviarRecuperacao} className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              Informe seu usuário ou e-mail. O Atlas enviará um link para o e-mail cadastrado para você criar uma nova senha.
            </div>

            <div className="relative">
              <Mail size={17} className="absolute left-3 top-3.5 text-slate-400" />
              <input
                type="text"
                value={identificador}
                onChange={e => setIdentificador(e.target.value)}
                placeholder="Usuário ou e-mail"
                autoComplete="username"
                className="w-full border border-slate-300 rounded-xl py-3 pl-10 pr-3 text-sm"
              />
            </div>

            {erro && <p className="text-red-500 text-sm text-center">{erro}</p>}
            {sucesso && <p className="text-emerald-600 text-sm text-center leading-relaxed">{sucesso}</p>}

            <button
              type="submit"
              disabled={carregando || Boolean(sucesso)}
              className="w-full py-3 bg-brand-navy text-white rounded-xl font-medium hover:bg-brand-navyDark transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <KeyRound size={18} />
              {carregando ? 'Enviando...' : sucesso ? 'Link enviado' : 'Enviar link por e-mail'}
            </button>

            <button
              type="button"
              onClick={voltarLogin}
              className="w-full py-2.5 text-sm text-slate-600 hover:text-brand-navy flex items-center justify-center gap-2"
            >
              <ArrowLeft size={16} /> Voltar para entrar
            </button>
          </form>
        ) : (
          <form onSubmit={entrar} className="space-y-3">
            {saiuSozinho && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">O Atlas fechou sozinho por falta de uso. Entre de novo para continuar.</p>}
            {!erro && <AvisoTesteEncerrado />}
            <input
              type="text"
              value={identificador}
              onChange={e => setIdentificador(e.target.value)}
              placeholder="Usuário ou e-mail"
              autoComplete="username"
              className="w-full border border-slate-300 rounded-xl p-3 text-sm"
            />
            <div className="relative">
              <input
                type={mostrarSenha ? 'text' : 'password'}
                value={senha}
                onChange={e => setSenha(e.target.value)}
                placeholder="Senha"
                autoComplete="current-password"
                className="w-full border border-slate-300 rounded-xl py-3 pl-3 pr-12 text-sm"
              />
              <button
                type="button"
                onClick={() => setMostrarSenha(valor => !valor)}
                aria-label={mostrarSenha ? 'Ocultar senha' : 'Visualizar senha'}
                title={mostrarSenha ? 'Ocultar senha' : 'Visualizar senha'}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-400 transition hover:text-brand-navy focus:outline-none focus:ring-2 focus:ring-inset focus:ring-brand-navy"
              >
                {mostrarSenha ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={abrirRecuperacao}
                className="text-xs font-medium text-brand-navy hover:underline"
              >
                Esqueci minha senha
              </button>
            </div>

            {erro && <p className="text-red-500 text-sm text-center">{erro}</p>}

            <button
              type="submit"
              disabled={carregando}
              className="w-full py-3 bg-brand-navy text-white rounded-xl font-medium hover:bg-brand-navyDark transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <LogIn size={18} />
              {carregando ? 'Entrando...' : 'Entrar'}
            </button>
          </form>
        )}

        {!modoRecuperar && (
          <p className="text-xs text-slate-400 text-center mt-5">
            Não tem uma conta? Peça para o responsável cadastrar você em Configurações.
          </p>
        )}
        {!modoRecuperar && (
          <p className="text-center"><a href="/deu-problema.html" className="inline-flex min-h-11 items-center text-sm font-medium text-brand-navy underline">O Atlas não abre? Veja o que fazer</a></p>
        )}
      </div>
    </div>
  )
}
