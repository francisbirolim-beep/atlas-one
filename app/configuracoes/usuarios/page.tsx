'use client'

import { temAcessoTotal } from '@/lib/perfilAcesso'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Building2,
  Briefcase,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import {
  DASHBOARDS,
  HOME_MODULOS,
  homeConfigPadrao,
  lerHomeUsuarioConfig,
  salvarHomeUsuarioConfig,
  type DashboardId,
  type HomeModuloId,
  type HomeUsuarioConfig,
} from '@/lib/homeUsuario'
import type { NivelPermissao, Setor, Usuario } from '@/lib/tipos'
import { listarPermissoesUsuario, listarSetores, salvarPermissoesUsuario } from '@/lib/setores'
import { montarBlocosPermissao, type BlocoPermissaoId, type ItemPermissaoBloco, fallbackAcaoPermissao } from '@/lib/permissoesBlocos'
import { acessoUsuarioPadrao, lerAcessoUsuarioConfig, salvarAcessoUsuarioConfig, type AcessoUsuarioConfig } from '@/lib/acessoUsuario'
import {alterarAcessoKanbanGeral,nivelAcessoKanbanGeral} from '@/lib/painelGeralAcesso'
import {
  CADASTROS_360,
  cadastrosConfigPadrao,
  lerCadastrosUsuarioConfig,
  salvarCadastrosUsuarioConfig,
  type Cadastro360Id,
  type CadastrosUsuarioConfig,
} from '@/lib/cadastrosUsuario'
import IARelatoriosPermissoesEditor from '@/components/IARelatoriosPermissoesEditor'
import {IDS_IA_RELATORIOS} from '@/lib/iaRelatoriosAcoes'
import Cliente360PermissoesEditor from '@/components/Cliente360PermissoesEditor'
import { matrizCompletaCliente360 } from '@/lib/cliente360Permissoes'
import { acaoAutorizadaNoModulo, acaoExigeEdicao, opcoesSetorMaster } from '@/lib/permissoesModeloMaster'
import WhatsAppUsuarioPermissoes from '@/components/WhatsAppUsuarioPermissoes'
import { CamposTeste, GestaoTeste, NOVO_TESTE, SeloTeste, type NovoTeste, type TesteLinha } from '@/components/LoginTeste'
import { fetchTeste } from '@/lib/testeLoginApi'
import KanbanColunasPermissoesEditor from '@/components/KanbanColunasPermissoesEditor'

function normalizar(valor: string) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

export default function UsuariosSenhasPage() {
  const selecaoRef=useRef(0)
  const [carregando, setCarregando] = useState(true)
  const [master, setMaster] = useState(false)
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [busca, setBusca] = useState('')
  const [usuarioId, setUsuarioId] = useState<string | null>(null)

  const [novaSenha, setNovaSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')

  const [homeConfig, setHomeConfig] = useState<HomeUsuarioConfig | null>(null)
  const [carregandoHome, setCarregandoHome] = useState(false)
  const [salvandoHome, setSalvandoHome] = useState(false)
  const [msgHome, setMsgHome] = useState('')
  const [cadastrosConfig, setCadastrosConfig] = useState<CadastrosUsuarioConfig | null>(null)
  const [msgCadastros, setMsgCadastros] = useState('')
  const [setores, setSetores] = useState<Setor[]>([])
  const [permissoesSetores, setPermissoesSetores] = useState<Record<string, NivelPermissao>>({})
  const [carregandoPermissoes, setCarregandoPermissoes] = useState(false)
  const [salvandoPermissoes, setSalvandoPermissoes] = useState(false)
  const [msgPermissoes, setMsgPermissoes] = useState('')
  const [acessoConfig, setAcessoConfig] = useState<AcessoUsuarioConfig>(() => acessoUsuarioPadrao('funcionario'))
  const [blocosAbertos, setBlocosAbertos] = useState<Record<string, boolean>>({ comercial:true })
  const [perfilEdit, setPerfilEdit] = useState({
    nome: '', email: '', whatsapp: '', cargo: '', setor_principal_id: '',
    role: 'funcionario' as Usuario['role'], observacoes_perfil: '',
  })
  const [salvandoPerfil, setSalvandoPerfil] = useState(false)
  const [msgPerfil, setMsgPerfil] = useState('')

  const [testes, setTestes] = useState<Record<string, TesteLinha>>({})
  const [novoTeste, setNovoTeste] = useState<NovoTeste | null>(null)
  const [novoAberto, setNovoAberto] = useState(false)
  const [novoNome, setNovoNome] = useState('')
  const [novoEmail, setNovoEmail] = useState('')
  const [novoWhatsapp, setNovoWhatsapp] = useState('')
  const [novoRole, setNovoRole] = useState<Usuario['role']>('funcionario')
  const [novoSenha, setNovoSenha] = useState('')
  const [novoConfirmacao, setNovoConfirmacao] = useState('')
  const [novaHome, setNovaHome] = useState<HomeUsuarioConfig>(() => homeConfigPadrao('funcionario'))
  const [novosCadastros, setNovosCadastros] = useState<CadastrosUsuarioConfig>(() => cadastrosConfigPadrao('funcionario'))
  const [criandoUsuario, setCriandoUsuario] = useState(false)
  const [erroNovo, setErroNovo] = useState('')
  const [sucessoNovo, setSucessoNovo] = useState('')

  // Falha aqui não atrapalha a lista de usuários.
  async function carregarTestes() {
    try {
      const { testes: lista } = await fetchTeste() as { testes: TesteLinha[] }
      setTestes(Object.fromEntries(lista.map(x => [x.usuario_id, x])))
    } catch (e) { console.error('Logins de teste', e) }
  }

  async function carregar() {
    setCarregando(true)
    const me = await usuarioAtual()
    const souMaster = me?.role === 'master'
    setMaster(souMaster)

    if (souMaster) {
      const [{ data }, setoresLista] = await Promise.all([
        supabase.from('usuarios').select('*').order('nome', { ascending: true }),
        listarSetores(),
      ])
      setUsuarios((data as Usuario[]) || [])
      setSetores(setoresLista)
      void carregarTestes()
    }

    setCarregando(false)
  }

  useEffect(() => { void carregar() }, [])

  const usuarioSelecionado = usuarios.find(u => u.id === usuarioId) || null
  const usuariosFiltrados = useMemo(() => {
    const q = normalizar(busca)
    if (!q) return usuarios
    return usuarios.filter(u => {
      const setor = setores.find(s => s.id === u.setor_principal_id)?.nome || ''
      return normalizar(`${u.nome || ''} ${u.email || ''} ${u.role || ''} ${u.cargo || ''} ${setor}`).includes(q)
    })
  }, [busca, usuarios, setores])

  const blocosPermissoes = useMemo(() => montarBlocosPermissao(setores), [setores])

  async function selecionarUsuario(id: string) {
    const sequencia=++selecaoRef.current
    setUsuarioId(id)
    setNovaSenha('')
    setConfirmacao('')
    setErro('')
    setSucesso('')
    setMsgHome('')
    setMsgCadastros('')
    setMsgPermissoes('')
    setMsgPerfil('')
    const usuario = usuarios.find(u => u.id === id)
    if (!usuario) return
    setPerfilEdit({
      nome: usuario.nome || '',
      email: usuario.email || '',
      whatsapp: usuario.whatsapp || '',
      cargo: usuario.cargo || '',
      setor_principal_id: usuario.setor_principal_id || '',
      role: usuario.role,
      observacoes_perfil: usuario.observacoes_perfil || '',
    })
    setCarregandoHome(true)
    setCarregandoPermissoes(true)
    try {
    const [home, cadastros, permissoes, acesso] = await Promise.all([
      lerHomeUsuarioConfig(usuario),
      lerCadastrosUsuarioConfig(usuario),
      listarPermissoesUsuario(usuario.id),
      lerAcessoUsuarioConfig(usuario),
    ])
    if(sequencia!==selecaoRef.current)return
    setHomeConfig(home)
    setCadastrosConfig(cadastros)
    const mapaSetores = Object.fromEntries(setores.map(s => [s.id, permissoes[s.id] || 'oculto'])) as Record<string, NivelPermissao>
    setPermissoesSetores(mapaSetores)
    // Não materializar acessos herdados ao carregar: gravar um fallback como
    // ação explícita pode liberar outro módulo acidentalmente.
    setAcessoConfig({ ...acesso, acoes: { ...acesso.acoes }, modulos: { ...acesso.modulos } })
    setCarregandoHome(false)
    setCarregandoPermissoes(false)
    } catch { if(sequencia!==selecaoRef.current)return; setMsgPermissoes('Não foi possível carregar os acessos. Selecione o usuário novamente.'); setCarregandoHome(false) }
  }

  function alternarModulo(config: HomeUsuarioConfig, setConfig: (valor: HomeUsuarioConfig) => void, modulo: HomeModuloId) {
    const existe = config.modulos.includes(modulo)
    setConfig({
      ...config,
      modulos: existe ? config.modulos.filter(id => id !== modulo) : [...config.modulos, modulo],
    })
  }

  function alternarDashboard(config: HomeUsuarioConfig, setConfig: (valor: HomeUsuarioConfig) => void, dashboard: DashboardId) {
    const atuais = config.dashboards || []
    const existe = atuais.includes(dashboard)
    if (existe && atuais.length === 1) return
    const dashboards = existe ? atuais.filter(id => id !== dashboard) : [...atuais, dashboard]
    const dashboardPrincipal = dashboards.includes(config.dashboardPrincipal as DashboardId)
      ? config.dashboardPrincipal
      : dashboards[0]
    setConfig({ ...config, dashboards, dashboardPrincipal })
  }

  function alternarCadastro(config: CadastrosUsuarioConfig, setConfig: (valor: CadastrosUsuarioConfig) => void, cadastro: Cadastro360Id) {
    const existe = config.visiveis.includes(cadastro)
    setConfig({
      visiveis: existe ? config.visiveis.filter(id => id !== cadastro) : [...config.visiveis, cadastro],
    })
  }

  async function salvarTelaUsuario() {
    if (!usuarioSelecionado || !homeConfig) return
    setSalvandoHome(true)
    setMsgHome('')
    const configFinal: HomeUsuarioConfig = temAcessoTotal(usuarioSelecionado.role)
      ? { ...homeConfig, assistenciasEscopo: 'todas' }
      : homeConfig
    const ok = await salvarHomeUsuarioConfig(usuarioSelecionado.id, configFinal)
    setSalvandoHome(false)
    setMsgHome(ok ? 'Tela inicial salva. Na próxima atualização esse usuário já verá a nova composição.' : 'Não foi possível salvar a tela inicial.')
  }

  async function salvarCadastrosUsuario() {
    if (!usuarioSelecionado || !cadastrosConfig) return
    setSalvandoHome(true)
    setMsgCadastros('')
    const ok = temAcessoTotal(usuarioSelecionado.role)
      ? true
      : await salvarCadastrosUsuarioConfig(usuarioSelecionado.id, cadastrosConfig)
    setSalvandoHome(false)
    setMsgCadastros(ok ? 'Cadastros 360 salvos. O usuário verá apenas as opções marcadas.' : 'Não foi possível salvar os Cadastros 360.')
  }

  async function salvarPerfilUsuario() {
    if (!usuarioSelecionado) return
    if (!perfilEdit.nome.trim() || !perfilEdit.email.trim()) {
      setMsgPerfil('Nome e e-mail são obrigatórios.')
      return
    }
    setSalvandoPerfil(true)
    setMsgPerfil('')
    const token = await tokenAtual()
    if (!token) {
      setSalvandoPerfil(false)
      setMsgPerfil('Sua sessão expirou. Entre novamente no Atlas.')
      return
    }
    const resp = await fetch('/api/atualizar-usuario', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id: usuarioSelecionado.id, ...perfilEdit }),
    })
    const json = await resp.json().catch(() => ({}))
    if (!resp.ok) {
      setSalvandoPerfil(false)
      setMsgPerfil(json.error || 'Não foi possível salvar o perfil.')
      return
    }
    const { data } = await supabase.from('usuarios').select('*').order('nome', { ascending: true })
    setUsuarios((data as Usuario[]) || [])
    setSalvandoPerfil(false)
    setMsgPerfil('Perfil funcional salvo com sucesso.')
  }

  const pesoNivel: Record<NivelPermissao, number> = { oculto: 0, consulta: 1, edicao: 2 }

  function nivelModulo(item: ItemPermissaoBloco): NivelPermissao {
    // Configuração estrutural do Atlas é uma autoridade reservada ao Master.
    if(item.id==='configuracoes')return 'oculto'
    const setor=permissoesSetores[item.setorId]||'oculto'
    if(setor==='oculto')return 'oculto'
    const modulo=acessoConfig.modulos?.[item.id]||setor
    return pesoNivel[modulo]<pesoNivel[setor]?modulo:setor
  }

  function nivelAcao(item: ItemPermissaoBloco, acaoId: string): NivelPermissao {
    const modulo=nivelModulo(item)
    if(modulo==='oculto')return 'oculto'
    const n=acessoConfig.acoes?.[acaoId]||fallbackAcaoPermissao(acaoId,modulo)
    return pesoNivel[n]<pesoNivel[modulo]?n:modulo
  }

  // Nível 1: setor fechado vence qualquer módulo ou ação.
  // Ao abrir setor antes oculto, iniciar seus módulos como ocultos por padrão.
  // Permissões antigas que já tinham setor aberto continuam herdando a regra.
  function mudarPermissaoSetor(setorId: string, nivel: NivelPermissao) {
    const anterior=permissoesSetores[setorId]||'oculto'
    if((anterior==='oculto'&&nivel!=='oculto')||(anterior==='consulta'&&nivel==='edicao')){
      setAcessoConfig(prev=>{
        const modulos={...prev.modulos}, acoes={...prev.acoes}
        for(const item of blocosPermissoes.flatMap(b=>b.itens).filter(m=>m.setorId===setorId)){
          // Se o setor estava oculto, a mudança para CONSULTA também deve
          // começar com os módulos fechados, sem reabrir ações antigas.
          // Consulta -> edição preserva o teto de consulta nos módulos.
          modulos[item.id]=anterior==='consulta'?'consulta':'oculto'
          if(anterior==='consulta')for(const acao of item.acoes){
            if(!(acao.id in acoes))acoes[acao.id]='consulta'
          }
        }
        return {...prev,modulos,acoes}
      })
    }
    setPermissoesSetores(prev=>({...prev,[setorId]:nivel}))
  }

  // Nível 2: liberar módulo não eleva automaticamente o setor nem seus irmãos.
  function aplicarNivelModulo(item: ItemPermissaoBloco, nivel: NivelPermissao) {
    if(item.id==='configuracoes')return
    const tetoSetor=permissoesSetores[item.setorId]||'oculto'
    if(tetoSetor==='oculto'||(tetoSetor==='consulta'&&nivel==='edicao'))return
    const anterior=nivelModulo(item)
    setAcessoConfig(prev=>{
      const acoes={...prev.acoes}
      if(anterior==='oculto'&&nivel!=='oculto'){
        // Módulo recém-aberto começa com ações bloqueadas; Master libera cada
        // ação individualmente. Não criar permissão de escrita por herança.
        for(const acao of item.acoes)acoes[acao.id]='oculto'
      }else if(anterior==='consulta'&&nivel==='edicao'){
        // Consulta legada não vira edição de todas as ações automaticamente.
        for(const acao of item.acoes)if(!(acao.id in acoes))acoes[acao.id]='consulta'
      }
      return {...prev,modulos:{...prev.modulos,[item.id]:nivel},acoes}
    })
  }

  // Nível 3: uma ação individual não modifica teto de setor/módulo.
  function mudarPermissaoAcao(item: ItemPermissaoBloco, acaoId: string, permitido: boolean) {
    if(item.id==='configuracoes'||nivelModulo(item)==='oculto')return
    setAcessoConfig(prev=>({...prev,acoes:{...prev.acoes,[acaoId]:permitido?'edicao':'oculto'}}))
  }

  // Uma área como Financeiro possui vários setores internos no cadastro;
  // o comando do bloco inteiro deve alterar TODOS eles, sem liberar ações.
  function mudarVisibilidadeBloco(blocoId: BlocoPermissaoId, liberar: boolean) {
    const bloco=blocosPermissoes.find(b=>b.id===blocoId)
    if(!bloco)return
    const nivel: NivelPermissao=liberar?'edicao':'oculto'
    for(const setorId of new Set(bloco.itens.map(item=>item.setorId)))mudarPermissaoSetor(setorId,nivel)
  }

  function aplicarNivelBloco(blocoId: BlocoPermissaoId, nivel: NivelPermissao) {
    const bloco = blocosPermissoes.find(item => item.id === blocoId)
    if (!bloco) return
    // Ação geral é uma escolha explícita do Master.
    const alteracoesAcoes=Object.fromEntries(bloco.itens.flatMap(item=>item.acoes.map(acao=>[acao.id,nivel]))) as Record<string,NivelPermissao>
    const modulos=Object.fromEntries(bloco.itens.map(item=>[item.id,nivel])) as Record<string,NivelPermissao>
    setAcessoConfig(prev=>({...prev,modulos:{...prev.modulos,...modulos},acoes:{...prev.acoes,...alteracoesAcoes}}))
    setPermissoesSetores(prev=>({...prev,...Object.fromEntries(bloco.itens.map(item=>[item.setorId,nivel]))}))
  }

  function aplicarNivelTodos(nivel: NivelPermissao) {
    const itens=blocosPermissoes.flatMap(b=>b.itens)
    const modulos=Object.fromEntries(itens.map(item=>[item.id,nivel])) as Record<string,NivelPermissao>
    const acoes=Object.fromEntries(itens.flatMap(item=>item.acoes.map(acao=>[acao.id,nivel]))) as Record<string,NivelPermissao>
    setAcessoConfig(prev=>({
      ...prev, cliente360:matrizCompletaCliente360(nivel,prev.cliente360),
      modulos:{...prev.modulos,...modulos},
      acoes:{...prev.acoes,...acoes,...Object.fromEntries(IDS_IA_RELATORIOS.map(id=>[id,nivel]))},
    }))
    setPermissoesSetores(prev=>({...prev,...Object.fromEntries(itens.map(item=>[item.setorId,nivel]))}))
  }

  function alternarBloco(blocoId: BlocoPermissaoId) {
    setBlocosAbertos(prev => ({ ...prev, [blocoId]: !prev[blocoId] }))
  }

  async function salvarAcessosSetores() {
    if(carregandoPermissoes||salvandoPermissoes)return
    if (!usuarioSelecionado) return
    setSalvandoPermissoes(true)
    setMsgPermissoes('')
    // Primeiro salva as restrições por ação; só depois altera o teto do setor.
    // Uma falha no armazenamento seguro não pode ampliar o acesso legado.
    const escoposOk=await salvarAcessoUsuarioConfig(usuarioSelecionado.id,acessoConfig)
    if(!escoposOk){setSalvandoPermissoes(false);setMsgPermissoes('Não foi possível salvar os acessos. Nenhum setor foi alterado.');return}
    const resultado=await salvarPermissoesUsuario(usuarioSelecionado.id,permissoesSetores)
    setSalvandoPermissoes(false)
    setMsgPermissoes(resultado.error ? 'As ações foram salvas, mas os setores não foram atualizados. Recarregue e confira antes de continuar.' : 'Setores, módulos e ações salvos. Acesso oculto prevalece sobre todas as autorizações internas.')
  }

  async function salvarSenha(e: React.FormEvent) {
    e.preventDefault()
    if (!usuarioSelecionado) return

    setErro('')
    setSucesso('')

    if (novaSenha.length < 6) {
      setErro('A nova senha precisa ter pelo menos 6 caracteres.')
      return
    }
    if (novaSenha !== confirmacao) {
      setErro('As duas senhas precisam ser iguais.')
      return
    }

    setSalvando(true)
    const token = await tokenAtual()
    if (!token) {
      setSalvando(false)
      setErro('Sua sessão expirou. Entre novamente no Atlas.')
      return
    }

    const resp = await fetch('/api/atualizar-usuario', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: usuarioSelecionado.id, novaSenha }),
    })
    const json = await resp.json()
    setSalvando(false)

    if (!resp.ok) {
      setErro(json.error || 'Não foi possível alterar a senha.')
      return
    }

    setNovaSenha('')
    setConfirmacao('')
    setSucesso(`Senha de ${usuarioSelecionado.nome} alterada com sucesso.`)
  }

  function mudarRoleNovo(role: Usuario['role']) {
    setNovoRole(role)
    setNovaHome(homeConfigPadrao(role))
    setNovosCadastros(cadastrosConfigPadrao(role))
  }

  function fecharNovo() {
    setNovoAberto(false)
    setErroNovo('')
    setSucessoNovo('')
  }

  async function criarUsuario(e: React.FormEvent) {
    e.preventDefault()
    setErroNovo('')
    setSucessoNovo('')

    if (!novoNome.trim() || !novoSenha.trim()) {
      setErroNovo('Preencha nome e senha.')
      return
    }
    if (novoSenha.length < 6) {
      setErroNovo('A senha precisa ter pelo menos 6 caracteres.')
      return
    }
    if (novoSenha !== novoConfirmacao) {
      setErroNovo('As duas senhas precisam ser iguais.')
      return
    }

    if (novoTeste) {
      if (!novoTeste.apps.length) { setErroNovo('Escolha o que a pessoa vai usar no teste.'); return }
      if (novoTeste.apps.some(a => a !== 'ponto') && !novoTeste.ciente) { setErroNovo('Marque que você entendeu que a pessoa verá dados reais desta empresa.'); return }
    }

    setCriandoUsuario(true)
    const token = await tokenAtual()
    if (!token) {
      setCriandoUsuario(false)
      setErroNovo('Sua sessão expirou. Entre novamente no Atlas.')
      return
    }

    const resp = await fetch('/api/criar-usuario', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        nome: novoNome,
        email: novoEmail,
        whatsapp: novoWhatsapp,
        senha: novoSenha,
        role: novoRole,
        ...(novoTeste ? { teste: { quantidade: Number(novoTeste.quantidade), unidade: novoTeste.unidade, apps: novoTeste.apps } } : {}),
      }),
    })
    const json = await resp.json()

    if (!resp.ok) {
      setCriandoUsuario(false)
      setErroNovo(json.error || 'Não foi possível criar o usuário.')
      return
    }

    const configFinal: HomeUsuarioConfig = temAcessoTotal(novoRole)
      ? { ...novaHome, assistenciasEscopo: 'todas' }
      : novaHome
    const [homeOk, cadastrosOk] = await Promise.all([
      salvarHomeUsuarioConfig(json.id, configFinal),
      temAcessoTotal(novoRole) ? Promise.resolve(true) : salvarCadastrosUsuarioConfig(json.id, novosCadastros),
    ])

    const { data } = await supabase.from('usuarios').select('*').order('nome', { ascending: true })
    const lista = (data as Usuario[]) || []
    setUsuarios(lista)
    if (novoTeste) await carregarTestes()
    setNovoTeste(null)
    setCriandoUsuario(false)
    setSucessoNovo(
      `${novoNome} criado com sucesso.${json.emailGerado ? ` Login gerado: ${json.email}.` : ''}${homeOk && cadastrosOk ? ' A tela inicial e os Cadastros 360 também foram configurados.' : ' O usuário foi criado, mas alguma configuração de acesso precisa ser salva novamente.'}`
    )

    setNovoNome('')
    setNovoEmail('')
    setNovoWhatsapp('')
    setNovoSenha('')
    setNovoConfirmacao('')
    setNovoRole('funcionario')
    setNovaHome(homeConfigPadrao('funcionario'))
    setNovosCadastros(cadastrosConfigPadrao('funcionario'))

    if (json.id) {
      setUsuarioId(json.id)
      const criado = lista.find(u => u.id === json.id)
      if (criado) {
        const [home, cadastros] = await Promise.all([lerHomeUsuarioConfig(criado), lerCadastrosUsuarioConfig(criado)])
        setHomeConfig(home)
        setCadastrosConfig(cadastros)
      }
    }
  }

  if (carregando) {
    return <div className="min-h-[60vh] grid place-items-center text-slate-400"><Loader2 className="animate-spin" /></div>
  }

  if (!master) {
    return (
      <div className="min-h-[70vh] grid place-items-center px-4">
        <div className="max-w-md text-center">
          <ShieldCheck className="mx-auto text-slate-300 mb-3" size={44} />
          <h1 className="font-semibold text-slate-800">Acesso restrito</h1>
          <p className="mt-2 text-sm text-slate-500">Somente o usuário Master pode criar usuários, redefinir senhas e configurar a tela inicial.</p>
          <Link href="/" className="mt-4 inline-block text-sm text-brand-navy hover:underline">Voltar ao início</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <Link href="/configuracoes" className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-800"><ArrowLeft size={20} /></Link>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-navy text-white"><Users size={20} /></div>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-slate-800">Usuários e acesso</h1>
            <p className="text-sm text-slate-500">Cadastre o perfil funcional e defina exatamente o que cada pessoa pode ver e editar.</p>
          </div>
          <button type="button" onClick={() => { setNovoAberto(true); setSucessoNovo(''); setErroNovo('') }} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"><UserPlus size={16}/> Novo usuário</button>
        </div>

        {novoAberto && (
          <section className="mb-5 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 font-semibold text-slate-900"><Plus size={17} className="text-emerald-600"/> Criar usuário</h2><p className="mt-1 text-xs text-slate-500">Já escolha o que vai aparecer na Home deste usuário.</p></div><button type="button" onClick={fecharNovo} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={17}/></button></div>
            <form onSubmit={criarUsuario} className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
              <div className="space-y-3">
                <fieldset><legend className="mb-2 text-xs font-semibold text-slate-600">Esse login é para quê?</legend>
                  <div className="grid gap-2">
                    <label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${novoTeste ? 'border-slate-300' : 'border-emerald-400 bg-emerald-50'}`}><input type="radio" name="tipo-login" checked={!novoTeste} onChange={() => { setNovoTeste(null); mudarRoleNovo(novoRole) }} /><span><b className={`block ${novoTeste ? 'text-slate-800' : 'text-emerald-900'}`}>Vai usar de verdade</b><span className={`text-xs ${novoTeste ? 'text-slate-500' : 'text-emerald-800'}`}>Colaborador, vendedor, gerente. Sem prazo.</span></span></label>
                    <label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${novoTeste ? 'border-amber-400 bg-amber-50' : 'border-slate-300'}`}><input type="radio" name="tipo-login" checked={Boolean(novoTeste)} onChange={() => { setNovoTeste(NOVO_TESTE); mudarRoleNovo('funcionario'); setNovaHome(h => ({ ...h, modulos: [], dashboards: ['pessoal'], dashboardPrincipal: 'pessoal' })); setNovosCadastros({ visiveis: [] }) }} /><span><b className={`block ${novoTeste ? 'text-amber-900' : 'text-slate-800'}`}>Teste</b><span className={`text-xs ${novoTeste ? 'text-amber-800' : 'text-slate-500'}`}>Por algumas horas ou dias. Depois o acesso para sozinho.</span></span></label>
                  </div>
                </fieldset>
                {novoTeste && <CamposTeste valor={novoTeste} mudar={setNovoTeste} />}
                <input value={novoNome} onChange={e => setNovoNome(e.target.value)} placeholder="Nome *" className="w-full rounded-xl border border-slate-300 p-3 text-sm" />
                <input type="email" value={novoEmail} onChange={e => setNovoEmail(e.target.value)} placeholder="E-mail (opcional; o Atlas pode gerar)" className="w-full rounded-xl border border-slate-300 p-3 text-sm" />
                <input value={novoWhatsapp} onChange={e => setNovoWhatsapp(e.target.value)} placeholder="WhatsApp (opcional)" className="w-full rounded-xl border border-slate-300 p-3 text-sm" />
                {!novoTeste && <select value={novoRole} onChange={e => mudarRoleNovo(e.target.value as Usuario['role'])} className="w-full rounded-xl border border-slate-300 p-3 text-sm"><option value="funcionario">Funcionário</option><option value="acesso_total">Acesso total (gerente, sem excluir)</option><option value="master">Master</option></select>}
                <input type="password" value={novoSenha} onChange={e => setNovoSenha(e.target.value)} placeholder="Senha *" autoComplete="new-password" className="w-full rounded-xl border border-slate-300 p-3 text-sm" />
                <input type="password" value={novoConfirmacao} onChange={e => setNovoConfirmacao(e.target.value)} placeholder="Confirmar senha *" autoComplete="new-password" className="w-full rounded-xl border border-slate-300 p-3 text-sm" />
              </div>

              <div>
                <div className={novoTeste && !novoTeste.apps.includes('sistema') ? 'hidden' : undefined}>
                <div className="mb-3 flex items-center gap-2"><LayoutDashboard size={17} className="text-emerald-600"/><div><p className="text-sm font-semibold text-slate-800">Tela inicial</p><p className="text-xs text-slate-500">Marque os módulos que essa pessoa deve enxergar na Home.</p></div></div>
                <label className="mb-3 block rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Página ao entrar no Atlas
                  <select aria-label="Página inicial do novo usuário" value={novaHome.paginaInicial||'padrao'} onChange={e=>setNovaHome({...novaHome,paginaInicial:e.target.value as HomeUsuarioConfig['paginaInicial']})} className="mt-2 block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-800">
                    <option value="padrao">Home tradicional — tarefas e agenda</option>
                    <option value="visao-geral-projetos">Visão Geral de Projetos</option>
                    <option value="relatorios-instalacoes">Relatório de Instalações</option>
                  </select>
                  <span className="mt-1 block text-[11px] font-normal">Para funcionários, libere a permissão de consulta ao painel após criar o usuário. Sem permissão, permanece na Home tradicional.</span>
                </label>
                <div className="mb-5 rounded-xl border border-violet-200 bg-violet-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Dashboards permitidos</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {DASHBOARDS.map(item => <label key={item.id} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm"><input type="checkbox" disabled={temAcessoTotal(novoRole)} checked={temAcessoTotal(novoRole) || (novaHome.dashboards || []).includes(item.id)} onChange={() => alternarDashboard(novaHome, setNovaHome, item.id)}/>{item.label}</label>)}
                  </div>
                  {(temAcessoTotal(novoRole) || (novaHome.dashboards || []).length > 0) && <label className="mt-3 block text-xs font-medium text-violet-800">Dashboard principal<select value={novaHome.dashboardPrincipal || 'geral'} onChange={e => setNovaHome({ ...novaHome, dashboardPrincipal: e.target.value as DashboardId })} className="mt-1 w-full rounded-lg border border-violet-200 bg-white p-2 text-sm text-slate-800">{(temAcessoTotal(novoRole) ? DASHBOARDS.map(d => d.id) : (novaHome.dashboards || [])).map(id => <option key={id} value={id}>{DASHBOARDS.find(d => d.id === id)?.label}</option>)}</select></label>}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {HOME_MODULOS.map(modulo => (
                    <label key={modulo.id} className={`cursor-pointer rounded-xl border p-3 transition ${novaHome.modulos.includes(modulo.id) ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'}`}>
                      <div className="flex items-start gap-2"><input type="checkbox" checked={novaHome.modulos.includes(modulo.id)} onChange={() => alternarModulo(novaHome, setNovaHome, modulo.id)} className="mt-0.5"/><span><span className="block text-sm font-medium text-slate-800">{modulo.label}</span><span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">{modulo.descricao}</span></span></div>
                    </label>
                  ))}
                </div>
                <div className="mb-3 mt-5 flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><ShieldCheck size={17} className="text-blue-600"/><div><p className="text-sm font-semibold text-slate-800">Cadastros 360</p><p className="text-xs text-slate-500">Marque somente os cadastros que esta pessoa poderá enxergar.</p></div></div>{!temAcessoTotal(novoRole) && <div className="flex gap-2"><button type="button" onClick={() => setNovosCadastros({ visiveis: CADASTROS_360.map(c => c.id) })} className="text-xs font-medium text-blue-700 hover:underline">Marcar todos</button><span className="text-slate-300">·</span><button type="button" onClick={() => setNovosCadastros({ visiveis: [] })} className="text-xs font-medium text-slate-500 hover:underline">Desmarcar todos</button></div>}</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CADASTROS_360.map(cadastro => (
                    <label key={cadastro.id} className={`cursor-pointer rounded-xl border p-3 transition ${novosCadastros.visiveis.includes(cadastro.id) ? 'border-blue-300 bg-blue-50' : 'border-slate-200 hover:border-slate-300'}`}>
                      <div className="flex items-start gap-2"><input type="checkbox" checked={novosCadastros.visiveis.includes(cadastro.id)} disabled={temAcessoTotal(novoRole)} onChange={() => alternarCadastro(novosCadastros, setNovosCadastros, cadastro.id)} className="mt-0.5"/><span><span className="block text-sm font-medium text-slate-800">{cadastro.label}</span><span className="mt-0.5 block text-[11px] text-slate-500">{cadastro.grupo}</span></span></div>
                    </label>
                  ))}
                </div>
                {temAcessoTotal(novoRole) && <p className="mt-2 text-xs text-blue-700">Usuário Master sempre possui acesso completo.</p>}
                {novaHome.modulos.includes('assistencias') && !temAcessoTotal(novoRole) && (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="text-xs font-semibold text-amber-900">Assistências que o usuário poderá acompanhar</p><div className="mt-2 flex flex-wrap gap-4 text-sm text-amber-900"><label className="flex items-center gap-2"><input type="radio" checked={novaHome.assistenciasEscopo === 'proprias'} onChange={() => setNovaHome({ ...novaHome, assistenciasEscopo: 'proprias' })}/>Somente as que ele abriu</label><label className="flex items-center gap-2"><input type="radio" checked={novaHome.assistenciasEscopo === 'todas'} onChange={() => setNovaHome({ ...novaHome, assistenciasEscopo: 'todas' })}/>Todas as assistências</label></div></div>
                )}
                </div>
                {erroNovo && <p className="mt-3 text-sm text-red-600">{erroNovo}</p>}
                {sucessoNovo && <p className="mt-3 text-sm text-emerald-700">{sucessoNovo}</p>}
                <button type="submit" disabled={criandoUsuario} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-navy py-3 text-sm font-semibold text-white transition hover:bg-brand-navyDark disabled:opacity-50">{criandoUsuario ? <Loader2 size={17} className="animate-spin"/> : <UserPlus size={17}/>} {criandoUsuario ? 'Criando...' : novoTeste ? 'Criar login de teste' : 'Criar usuário com esta tela'}</button>
              </div>
            </form>
          </section>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_560px]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="relative mb-4"><Search className="absolute left-3 top-3 text-slate-400" size={17} /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar usuário por nome ou e-mail" className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm" /></div>
            <div className="space-y-2">
              {usuariosFiltrados.map(usuario => {
                const ativo = usuario.id === usuarioId
                return (
                  <button key={usuario.id} type="button" onClick={() => void selecionarUsuario(usuario.id)} className={`w-full rounded-xl border p-4 text-left transition ${ativo ? 'border-brand-navy bg-brand-navyLight/50 ring-2 ring-brand-navy/10' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}>
                    <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold text-slate-800">{usuario.nome}</p><p className="truncate text-xs text-slate-500">{usuario.email}</p><SeloTeste teste={testes[usuario.id]} /></div><span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{usuario.role}</span></div>
                  </button>
                )
              })}
              {usuariosFiltrados.length === 0 && <p className="py-8 text-center text-sm text-slate-400">Nenhum usuário encontrado.</p>}
            </div>
          </section>

          <aside className="space-y-5 lg:sticky lg:top-24 lg:h-fit">
            {!usuarioSelecionado ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 py-10 text-center"><KeyRound className="mx-auto mb-3 text-slate-300" size={38} /><p className="font-medium text-slate-700">Selecione um usuário</p><p className="mt-1 text-xs leading-relaxed text-slate-500">Depois você poderá editar dados, setor, função, permissões, senha e tela inicial.</p></div>
            ) : (
              <>
                {testes[usuarioSelecionado.id] && <GestaoTeste key={usuarioSelecionado.id} teste={testes[usuarioSelecionado.id]} nome={usuarioSelecionado.nome.split(' ')[0]} aoMudar={carregarTestes} />}
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="mb-4 flex items-start gap-2"><Briefcase size={18} className="mt-0.5 text-brand-navy"/><div><h2 className="font-semibold text-slate-900">Perfil de {usuarioSelecionado.nome.split(' ')[0]}</h2><p className="text-xs text-slate-500">Quem é esta pessoa dentro da empresa.</p></div></div>
                  <div className="space-y-3">
                    <label className="block text-xs font-medium text-slate-600">Nome completo<input value={perfilEdit.nome} onChange={e=>setPerfilEdit({...perfilEdit,nome:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"/></label>
                    <label className="block text-xs font-medium text-slate-600">E-mail / login<input type="email" value={perfilEdit.email} onChange={e=>setPerfilEdit({...perfilEdit,email:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"/></label>
                    <label className="block text-xs font-medium text-slate-600">WhatsApp<input value={perfilEdit.whatsapp} onChange={e=>setPerfilEdit({...perfilEdit,whatsapp:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"/></label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-medium text-slate-600">Cargo / função<input value={perfilEdit.cargo} onChange={e=>setPerfilEdit({...perfilEdit,cargo:e.target.value})} placeholder="Ex.: Financeiro, RH, Vendas" className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"/></label>
                      <label className="block text-xs font-medium text-slate-600">Setor principal<select value={perfilEdit.setor_principal_id} onChange={e=>setPerfilEdit({...perfilEdit,setor_principal_id:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm"><option value="">Não definido</option>{setores.map(s=><option key={s.id} value={s.id}>{s.nome}</option>)}</select></label>
                    </div>
                    <label className="block text-xs font-medium text-slate-600">Tipo de acesso<select value={perfilEdit.role} onChange={e=>setPerfilEdit({...perfilEdit,role:e.target.value as Usuario['role']})} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm"><option value="funcionario">Funcionário — acessos definidos abaixo</option><option value="acesso_total">Acesso total — gerente, vê e edita tudo, sem excluir</option><option value="master">Master — acesso total + excluir e configurar</option></select></label>
                    <label className="block text-xs font-medium text-slate-600">Observações do perfil<textarea value={perfilEdit.observacoes_perfil} onChange={e=>setPerfilEdit({...perfilEdit,observacoes_perfil:e.target.value})} rows={2} placeholder="Responsabilidades, observações internas..." className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"/></label>
                    {msgPerfil && <p className="text-xs text-slate-600">{msgPerfil}</p>}
                    <button type="button" onClick={()=>void salvarPerfilUsuario()} disabled={salvandoPerfil} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-navy py-3 text-sm font-semibold text-white disabled:opacity-50">{salvandoPerfil?<Loader2 size={17} className="animate-spin"/>:<Save size={17}/>}Salvar perfil</button>
                  </div>
                </section>

                <WhatsAppUsuarioPermissoes
                  usuarioId={usuarioSelecionado.id}
                  usuarioNome={usuarioSelecionado.nome}
                  usuarioRole={usuarioSelecionado.role}
                />

                <KanbanColunasPermissoesEditor
                  key={usuarioSelecionado.id}
                  usuarioId={usuarioSelecionado.id}
                  usuarioNome={usuarioSelecionado.nome}
                  usuarioRole={usuarioSelecionado.role}
                />

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="mb-4 flex items-start gap-2">
                    <Building2 size={18} className="mt-0.5 text-blue-600"/>
                    <div>
                      <h2 className="font-semibold text-slate-900">Acessos do Atlas por bloco</h2>
                      <p className="text-xs text-slate-500">Estas permissões são somente dos módulos do Atlas. O acesso ao WhatsApp é configurado separadamente acima.</p>
                    </div>
                  </div>

                  {temAcessoTotal(perfilEdit.role) ? (
                    <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-xs text-violet-700">Usuário Master tem acesso total a todos os blocos e escopo geral.</div>
                  ) : carregandoPermissoes ? (
                    <div className="grid place-items-center py-8 text-slate-400"><Loader2 className="animate-spin" size={20}/></div>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
                        <p className="text-xs font-semibold text-blue-900">Acesso administrado exclusivamente pelo Master</p>
                        <p className="mt-0.5 text-[11px] text-blue-700">O Master escolhe quais setores abrir. Cada módulo pode ficar oculto, em consulta ou em consulta e edição. Cada ação é liberada ou bloqueada individualmente; configuração de acessos continua exclusiva do Master.</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button type="button" onClick={()=>aplicarNivelTodos('oculto')} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600">Ocultar todos os setores e ações</button>
                        </div>
                      </div>

                      <Cliente360PermissoesEditor valor={acessoConfig.cliente360} onChange={cliente360=>setAcessoConfig(prev=>({...prev,cliente360}))}/>
                      <IARelatoriosPermissoesEditor acoes={acessoConfig.acoes} onChange={acoes=>setAcessoConfig(prev=>({...prev,acoes}))}/>
                      {blocosPermissoes.map(bloco => {
                        const aberto = !!blocosAbertos[bloco.id]
                        const acoesBloco = bloco.itens.flatMap(item => item.acoes.map(acao => nivelAcao(item, acao.id)))
                        const edicao = acoesBloco.filter(n => n === 'edicao').length
                        const consulta = acoesBloco.filter(n => n === 'consulta').length
                        const ocultos = acoesBloco.length - edicao - consulta
                        const setoresBloco=[...new Set(bloco.itens.map(item=>item.setorId))]
                        const estadosBloco=setoresBloco.map(id=>permissoesSetores[id]||'oculto')
                        const visibilidadeBloco=estadosBloco.every(n=>n==='oculto')?'oculto':
                          estadosBloco.every(n=>n==='edicao')?'edicao':'parcial'
                        return (
                          <div key={bloco.id} className="overflow-hidden rounded-xl border border-slate-200">
                            <div className="bg-slate-50 p-3">
                              <div className="flex items-start justify-between gap-3">
                                <button type="button" onClick={()=>alternarBloco(bloco.id)} className="min-w-0 flex-1 text-left">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-800">{bloco.label}</span>
                                    {aberto ? <ChevronUp size={15} className="text-slate-400"/> : <ChevronDown size={15} className="text-slate-400"/>}
                                  </div>
                                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{bloco.descricao}</p>
                                  <p className="mt-1 text-[10px] text-slate-400">{edicao} editar/executar · {consulta} consultar · {ocultos} sem acesso</p>
                                </button>
                                <label className="flex shrink-0 flex-col gap-1 text-[10px] font-semibold text-slate-600">
                                  Setor completo
                                  <select aria-label={'Setor completo '+bloco.label} value={visibilidadeBloco}
                                    onChange={e=>mudarVisibilidadeBloco(bloco.id,e.target.value==='edicao')}
                                    className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-800">
                                    <option value="oculto">Oculto</option>
                                    <option value="edicao">Liberado</option>
                                    {visibilidadeBloco==='parcial'&&<option value="parcial" disabled>Parcial — níveis diferentes</option>}
                                  </select>
                                </label>
                              </div>
                            </div>

                            {aberto && (
                              <div className="space-y-3 border-t border-slate-100 p-3">
                                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                                  <p className="text-xs font-bold text-blue-900">1. Detalhar os setores internos de {bloco.label}</p>
                                  <p className="mt-1 text-[11px] text-blue-800">Escolha Oculto, Somente consulta ou Consulta e edição para cada setor. Dentro dele, o Master define os módulos e libera cada ação. A consulta nunca autoriza gravar, excluir ou aprovar.</p>
                                  <div className="mt-2 space-y-2">
                                    {[...new Set(bloco.itens.map(item=>item.setorId))].map(setorId=>(
                                      <label key={setorId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2.5 text-xs">
                                        <span className="font-semibold">{setores.find(setor=>setor.id===setorId)?.nome||setorId}</span>
                                        <select aria-label={'Acesso ao setor '+setorId} value={permissoesSetores[setorId]||'oculto'}
                                          onChange={e=>mudarPermissaoSetor(setorId,e.target.value as NivelPermissao)}
                                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                                          {opcoesSetorMaster(permissoesSetores[setorId]||'oculto').map(op=><option key={op.valor} value={op.valor}>{op.label}</option>)}
                                        </select>
                                      </label>
                                    ))}
                                  </div>
                                </div>
                                {bloco.itens.map(item => {
                                  const setorBloqueado=(permissoesSetores[item.setorId]||'oculto')==='oculto'
                                  const moduloBloqueado=nivelModulo(item)==='oculto'
                                  const niveis = item.acoes.map(acao => nivelAcao(item, acao.id))
                                  const geralModulo = nivelModulo(item)
                                  return (
                                    <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                      <div className="border-b border-slate-100 bg-white p-3">
                                        <div className="flex items-start justify-between gap-3">
                                          <div className="min-w-0">
                                            <p className="text-xs font-bold text-slate-800">{item.label}</p>
                                            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{item.descricao}</p>
                                          </div>
                                          <label className="shrink-0 text-[9px] font-semibold uppercase tracking-wide text-slate-400">2. Módulo / etapa
                                            <select disabled={setorBloqueado||item.id==='configuracoes'} value={item.id==='configuracoes'?'oculto':geralModulo} onChange={e=>aplicarNivelModulo(item,e.target.value as NivelPermissao)} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs normal-case tracking-normal text-slate-700 disabled:opacity-50">
                                              <option value="oculto">Sem acesso</option>
                                              <option value="consulta">Somente consulta</option>
                                              <option value="edicao" disabled={(permissoesSetores[item.setorId]||'oculto')==='consulta'}>Consulta e edição</option>
                                            </select>
                                          </label>
                                        </div>
                                        {item.id==='configuracoes'&&<p className="mt-2 text-[11px] font-semibold text-violet-700">Exclusivo do Master — configurações, integrações e gerenciamento de acessos não podem ser delegados.</p>}

                                        {item.escopo === 'crm' && niveis.some(n => n !== 'oculto') && (
                                          <label className="mt-3 block rounded-lg bg-amber-50 p-2.5 text-[11px] font-medium text-amber-900">
                                            Escopo do CRM
                                            <select value={acessoConfig.crmEscopo} onChange={e=>setAcessoConfig({...acessoConfig,crmEscopo:e.target.value as AcessoUsuarioConfig['crmEscopo']})} className="mt-1 w-full rounded-lg border border-amber-200 bg-white p-2 text-xs text-slate-800">
                                              <option value="proprios">Somente a carteira própria</option>
                                              <option value="todos">Todos os clientes e oportunidades</option>
                                            </select>
                                          </label>
                                        )}
                                      </div>

                                      <div className="divide-y divide-slate-100">
                                        {item.acoes.map(acao => (
                                          <div key={acao.id} className="flex items-start justify-between gap-3 p-3">
                                            <div className="min-w-0 pr-2">
                                              <p className="text-[11px] font-semibold text-slate-700">{acao.label}</p>
                                              <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{acao.descricao}</p>
                                            </div>
                                            <label className="flex shrink-0 items-center gap-2 text-[11px] font-semibold text-slate-600">
                                              <input type="checkbox" aria-label={'Liberar ação '+acao.label}
                                                checked={acaoAutorizadaNoModulo(acao,nivelAcao(item,acao.id))}
                                                disabled={setorBloqueado||moduloBloqueado||item.id==='configuracoes'||(nivelModulo(item)==='consulta'&&acaoExigeEdicao(acao))}
                                                onChange={e=>mudarPermissaoAcao(item,acao.id,e.target.checked)}
                                                className="h-4 w-4 rounded border-slate-300 accent-blue-700 disabled:opacity-40" />
                                              {acaoAutorizadaNoModulo(acao,nivelAcao(item,acao.id))?'Liberada':'Bloqueada'}
                                            </label>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )
                      })}

                      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                        <p className="text-xs font-bold text-blue-900">Painéis consolidados — acesso individual</p>
                        <p className="mt-1 text-[11px] text-blue-800">Libere Somente consulta para visualizar o painel ou Visualizar e movimentar cards para permitir arrastar projetos com histórico. Nenhum outro setor é liberado; colunas, metas e programação continuam exclusivas do Master.</p>
                        {([['painel_visao_geral_projetos','Visão Geral de Projetos'],['painel_relatorio_instalacoes','Relatório de Instalações']] as const).map(([id,rotulo]) => (
                          <label key={id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2.5 text-xs">
                            <span className="font-semibold">{rotulo}</span>
                            <select aria-label={'Permissão de '+rotulo}
                              value={id==='painel_visao_geral_projetos' ? nivelAcessoKanbanGeral('funcionario',acessoConfig) : acessoConfig.acoes?.[id]==='consulta'||acessoConfig.acoes?.[id]==='edicao'?'consulta':'oculto'}
                              onChange={e=>setAcessoConfig(prev=>({...prev,acoes:id==='painel_visao_geral_projetos'
                                ? alterarAcessoKanbanGeral(prev.acoes,e.target.value as NivelPermissao)
                                : {...prev.acoes,[id]:e.target.value as NivelPermissao}}))}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                              <option value="oculto">Oculto</option>
                              <option value="consulta">Somente consulta</option>
                              {id==='painel_visao_geral_projetos'&&<option value="edicao">Visualizar e movimentar cards</option>}
                            </select>
                          </label>
                        ))}
                      </div>
                      {msgPermissoes && <p className="text-xs text-slate-600">{msgPermissoes}</p>}
                      <button type="button" onClick={()=>void salvarAcessosSetores()} disabled={salvandoPermissoes} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white disabled:opacity-50">{salvandoPermissoes?<Loader2 size={17} className="animate-spin"/>:<ShieldCheck size={17}/>}Salvar acessos por bloco</button>
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <form onSubmit={salvarSenha} className="space-y-4">
                    <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Alterar senha de</p><p className="mt-1 font-semibold text-slate-800">{usuarioSelecionado.nome}</p><p className="text-xs text-slate-500">{usuarioSelecionado.email}</p></div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">A alteração é imediata. Informe a nova senha ao usuário por um canal seguro.</div>
                    <input type="password" value={novaSenha} onChange={e => setNovaSenha(e.target.value)} placeholder="Nova senha — mínimo 6 caracteres" autoComplete="new-password" className="w-full rounded-xl border border-slate-300 p-3 text-sm" />
                    <input type="password" value={confirmacao} onChange={e => setConfirmacao(e.target.value)} placeholder="Confirmar nova senha" autoComplete="new-password" className="w-full rounded-xl border border-slate-300 p-3 text-sm" />
                    {erro && <p className="text-sm text-red-600">{erro}</p>}
                    {sucesso && <p className="flex items-start gap-2 text-sm text-emerald-700"><CheckCircle2 className="mt-0.5 shrink-0" size={16} />{sucesso}</p>}
                    <button type="submit" disabled={salvando} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-navy py-3 font-medium text-white transition hover:bg-brand-navyDark disabled:opacity-50">{salvando ? <Loader2 className="animate-spin" size={18} /> : <KeyRound size={18} />}{salvando ? 'Alterando...' : 'Salvar nova senha'}</button>
                  </form>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="mb-4 flex items-start gap-2"><LayoutDashboard size={18} className="mt-0.5 text-emerald-600"/><div><h2 className="font-semibold text-slate-900">Tela inicial de {usuarioSelecionado.nome.split(' ')[0]}</h2><p className="text-xs text-slate-500">Escolha os blocos que vão aparecer quando este usuário entrar no Atlas.</p></div></div>
                  {carregandoHome || !homeConfig ? <div className="grid place-items-center py-8 text-slate-400"><Loader2 size={20} className="animate-spin"/></div> : (
                    <div className="space-y-2">
                      <label className="block rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Página ao entrar no Atlas
                        <select aria-label="Página inicial deste usuário" value={homeConfig.paginaInicial||'padrao'} onChange={e=>setHomeConfig({...homeConfig,paginaInicial:e.target.value as HomeUsuarioConfig['paginaInicial']})} className="mt-2 block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-800">
                          <option value="padrao">Home tradicional — tarefas e agenda</option>
                          <option value="visao-geral-projetos">Visão Geral de Projetos</option>
                          <option value="relatorios-instalacoes">Relatório de Instalações</option>
                        </select>
                        <span className="mt-1 block text-[11px] font-normal">A nova página só abrirá quando a permissão de consulta correspondente estiver liberada. Caso contrário, permanece na Home atual.</span>
                      </label>
                      <div className="mb-4 rounded-xl border border-violet-200 bg-violet-50 p-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Dashboards permitidos</p>
                        <div className="mt-2 flex flex-wrap gap-2">{DASHBOARDS.map(item => <label key={item.id} className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-2 text-xs"><input type="checkbox" disabled={temAcessoTotal(usuarioSelecionado.role)} checked={temAcessoTotal(usuarioSelecionado.role) || (homeConfig.dashboards || []).includes(item.id)} onChange={() => alternarDashboard(homeConfig, setHomeConfig, item.id)}/>{item.label}</label>)}</div>
                        {(temAcessoTotal(usuarioSelecionado.role) || (homeConfig.dashboards || []).length > 0) && <label className="mt-3 block text-xs font-medium text-violet-800">Abre primeiro<select value={homeConfig.dashboardPrincipal || ''} onChange={e => setHomeConfig({ ...homeConfig, dashboardPrincipal: e.target.value as DashboardId })} className="mt-1 w-full rounded-lg border border-violet-200 bg-white p-2 text-sm text-slate-800">{(temAcessoTotal(usuarioSelecionado.role) ? DASHBOARDS.map(d => d.id) : (homeConfig.dashboards || [])).map(id => <option key={id} value={id}>{DASHBOARDS.find(d => d.id === id)?.label}</option>)}</select></label>}
                        {temAcessoTotal(usuarioSelecionado.role) && <p className="mt-2 text-xs text-violet-700">Master tem acesso a todos os dashboards.</p>}
                      </div>
                      {HOME_MODULOS.map(modulo => (
                        <label key={modulo.id} className={`block cursor-pointer rounded-xl border p-3 transition ${homeConfig.modulos.includes(modulo.id) ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'}`}>
                          <div className="flex items-start gap-2"><input type="checkbox" checked={homeConfig.modulos.includes(modulo.id)} onChange={() => alternarModulo(homeConfig, setHomeConfig, modulo.id)} className="mt-0.5"/><span><span className="block text-sm font-medium text-slate-800">{modulo.label}</span><span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">{modulo.descricao}</span></span></div>
                        </label>
                      ))}

                      {homeConfig.modulos.includes('assistencias') && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="text-xs font-semibold text-amber-900">Assistências visíveis</p>{temAcessoTotal(usuarioSelecionado.role) ? <p className="mt-1 text-xs text-amber-800">Usuário Master sempre visualiza todas as assistências.</p> : <div className="mt-2 space-y-2 text-sm text-amber-900"><label className="flex items-center gap-2"><input type="radio" checked={homeConfig.assistenciasEscopo === 'proprias'} onChange={() => setHomeConfig({ ...homeConfig, assistenciasEscopo: 'proprias' })}/>Somente as assistências abertas por ele</label><label className="flex items-center gap-2"><input type="radio" checked={homeConfig.assistenciasEscopo === 'todas'} onChange={() => setHomeConfig({ ...homeConfig, assistenciasEscopo: 'todas' })}/>Todas as assistências da empresa</label></div>}</div>
                      )}

                      {msgHome && <p className="pt-1 text-xs text-slate-600">{msgHome}</p>}
                      <button type="button" onClick={() => void salvarTelaUsuario()} disabled={salvandoHome} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50">{salvandoHome ? <Loader2 size={17} className="animate-spin"/> : <Save size={17}/>} {salvandoHome ? 'Salvando...' : 'Salvar tela do usuário'}</button>
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-2"><div className="flex items-start gap-2"><ShieldCheck size={18} className="mt-0.5 text-blue-600"/><div><h2 className="font-semibold text-slate-900">Cadastros 360 de {usuarioSelecionado.nome.split(' ')[0]}</h2><p className="text-xs text-slate-500">As opções desmarcadas não aparecem na central deste usuário.</p></div></div>{cadastrosConfig && !temAcessoTotal(usuarioSelecionado.role) && <div className="flex gap-2"><button type="button" onClick={() => setCadastrosConfig({ visiveis: CADASTROS_360.map(c => c.id) })} className="text-xs font-medium text-blue-700 hover:underline">Marcar todos</button><span className="text-slate-300">·</span><button type="button" onClick={() => setCadastrosConfig({ visiveis: [] })} className="text-xs font-medium text-slate-500 hover:underline">Desmarcar todos</button></div>}</div>
                  {!cadastrosConfig ? <div className="grid place-items-center py-8 text-slate-400"><Loader2 size={20} className="animate-spin"/></div> : (
                    <div className="space-y-2">
                      {CADASTROS_360.map(cadastro => (
                        <label key={cadastro.id} className={`block rounded-xl border p-3 transition ${cadastrosConfig.visiveis.includes(cadastro.id) ? 'border-blue-300 bg-blue-50' : 'border-slate-200'} ${temAcessoTotal(usuarioSelecionado.role) ? 'cursor-not-allowed opacity-75' : 'cursor-pointer hover:border-slate-300'}`}>
                          <div className="flex items-start gap-2"><input type="checkbox" checked={cadastrosConfig.visiveis.includes(cadastro.id)} disabled={temAcessoTotal(usuarioSelecionado.role)} onChange={() => alternarCadastro(cadastrosConfig, setCadastrosConfig, cadastro.id)} className="mt-0.5"/><span><span className="block text-sm font-medium text-slate-800">{cadastro.label}</span><span className="mt-0.5 block text-[11px] text-slate-500">{cadastro.grupo}</span></span></div>
                        </label>
                      ))}
                      {temAcessoTotal(usuarioSelecionado.role) ? <p className="pt-1 text-xs text-blue-700">Usuário Master sempre possui acesso completo aos Cadastros 360.</p> : <>
                        {msgCadastros && <p className="pt-1 text-xs text-slate-600">{msgCadastros}</p>}
                        <button type="button" onClick={() => void salvarCadastrosUsuario()} disabled={salvandoHome} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50">{salvandoHome ? <Loader2 size={17} className="animate-spin"/> : <Save size={17}/>} {salvandoHome ? 'Salvando...' : 'Salvar Cadastros 360'}</button>
                      </>}
                    </div>
                  )}
                </section>
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
