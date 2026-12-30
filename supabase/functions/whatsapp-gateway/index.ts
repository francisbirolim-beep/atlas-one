import { createClient } from "npm:@supabase/supabase-js@2";
import { aplicarVinculoEncerrado } from "../_shared/atlasChatAplicarVinculo.ts";
import { avaliarArrobaEntrada } from "../_shared/atlasChatArrobaEntrada.ts";
import { avaliarRoteamentoAtlas } from "../_shared/atlasChatRoteamento.ts";
import { atlasChatNotificacao } from "../_shared/atlasChatNotificacao.ts";
import { aprenderCorrecoes, juntarLeituras, lerPedidoOrcamento, proximaTentativaIA, type Leitura } from "../_shared/lerPedidoOrcamento.ts";
import { canaisEnvio, canalEnvio, confirmarEnvio, entradaEquipe, eventoEnvio, foraDoAtendimento, proximoEnvio } from "../_shared/whatsappEnvio.ts";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const headers = { "content-type": "application/json; charset=utf-8" };
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

function digits(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}
function normalizePhone(value: unknown) {
  const n = digits(value);
  if (!n) return "";
  return n.startsWith("55") ? n : `55${n}`;
}
function phoneFromJid(value: unknown) {
  const raw = String(value ?? "");
  const left = raw.split("@")[0] || "";
  return normalizePhone(left.split(":")[0] || "");
}
function atlasMessageType(value: unknown) {
  const tipo = String(value || "text").toLowerCase();
  const mapa: Record<string,string> = {
    text: "texto",
    texto: "texto",
    image: "imagem",
    imagem: "imagem",
    sticker: "imagem",
    audio: "audio",
    video: "video",
    document: "documento",
    documento: "documento",
    location: "localizacao",
    localizacao: "localizacao",
    contact: "contato",
    contato: "contato",
    reaction: "reacao",
    reacao: "reacao",
    system: "sistema",
    sistema: "sistema",
  };
  return mapa[tipo] || "sistema";
}
const MEDIA_BUCKET = "whatsapp-midia";
const MEDIA_MAX_BYTES = 50 * 1024 * 1024;
const MIME_MEDIA = new Set([
  "image/jpeg","image/png","image/webp","image/heic",
  "video/mp4","video/quicktime",
  "audio/webm","audio/mp4","audio/mpeg","audio/ogg","audio/opus","audio/aac",
  "application/pdf","text/plain","application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

function mediaMime(value: unknown) {
  return String(value || "application/octet-stream").split(";")[0].trim().toLowerCase();
}
function safeFileName(value: unknown) {
  const raw = String(value || "arquivo").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  return raw.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").slice(0, 120) || "arquivo";
}
function validateMedia(mimeValue: unknown, sizeValue: unknown) {
  const mime = mediaMime(mimeValue);
  const size = Number(sizeValue || 0);
  if (!Number.isFinite(size) || size <= 0) throw new Error("Arquivo de midia invalido.");
  if (size > MEDIA_MAX_BYTES) throw new Error("Arquivo de midia excede 50 MB.");
  if (!MIME_MEDIA.has(mime)) throw new Error("Tipo de arquivo nao permitido.");
  return { mime, size };
}

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
async function authenticate(req: Request) {
  const token = req.headers.get("x-atlas-gateway-token")?.trim() || "";
  if (!token) return null;
  const hash = await sha256(token);
  const { data } = await db
    .from("atendimento_configuracoes")
    .select("*")
    .eq("gateway_token_hash", hash)
    .eq("ativo", true)
    .eq("modo_integracao", "qr")
    .maybeSingle();
  return data;
}
async function getChannel(empresaId: string, channelId: string) {
  if (!channelId) return null;
  const { data } = await db
    .from("atendimento_whatsapp_canais")
    .select("*")
    .eq("id", channelId)
    .eq("empresa_id", empresaId)
    .eq("ativo", true)
    .maybeSingle();
  return data;
}
async function userName(userId: string | null) {
  if (!userId) return null;
  const { data } = await db.from("usuarios").select("nome").eq("id", userId).maybeSingle();
  return data?.nome || null;
}
async function customerByPhone(empresaId: string, telefone: string) {
  const { data } = await db
    .from("clientes")
    .select("id,nome,whatsapp,telefone")
    .eq("empresa_id", empresaId)
    .limit(1500);
  const target = normalizePhone(telefone);
  return (data || []).find((c: any) =>
    normalizePhone(c.whatsapp) === target || normalizePhone(c.telefone) === target
  ) || null;
}
// O banco devolve no máximo 1000 linhas por consulta.
async function lerTudo(tabela: string, colunas: string, empresaId: string, coluna?: string) {
  const linhas: any[] = [];
  for (let de = 0; de < 20000; de += 1000) {
    let q = db.from(tabela).select(colunas).eq("empresa_id", empresaId).order("id").range(de, de + 999);
    if (coluna) q = q.not(coluna, "is", null);
    const { data, error } = await q;
    if (error) throw error;
    linhas.push(...(data || []));
    if ((data || []).length < 1000) break;
  }
  return linhas;
}
async function customerByName(empresaId: string, nome: string) {
  const normaliza = (value: unknown) => String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim()
    .replace(/\s+/g, " ");
  const target = normaliza(nome);
  if (!target) return null;
  const data = await lerTudo("clientes", "id,nome", empresaId);
  const matches = data.filter((c: any) => normaliza(c.nome) === target);
  return matches.length === 1 ? matches[0] : null;
}

async function routingRule(empresaId: string, texto: string | null) {
  const { data } = await db
    .from("atendimento_regras_roteamento")
    .select("prioridade,palavras_chave,setor,usuario_id")
    .eq("empresa_id", empresaId)
    .eq("ativo", true)
    .order("prioridade", { ascending: true });
  const normalized = (texto || "").toLocaleLowerCase("pt-BR");
  return (data || []).find((r: any) => {
    const words = Array.isArray(r.palavras_chave) ? r.palavras_chave : [];
    return words.length === 0 ||
      words.some((w: string) => normalized.includes(w.toLocaleLowerCase("pt-BR")));
  }) || null;
}
async function openSession(conversation: any) {
  const { data: existing } = await db
    .from("atendimento_sessoes")
    .select("*")
    .eq("conversa_id", conversation.id)
    .is("closed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing) return existing;

  const emAtendimento = conversation.status === "em_atendimento";
  const { data, error } = await db.from("atendimento_sessoes").insert({
    empresa_id: conversation.empresa_id,
    conversa_id: conversation.id,
    status: emAtendimento ? "em_atendimento" : "aguardando",
    responsavel_id: conversation.responsavel_id || null,
    responsavel_nome: conversation.responsavel_nome || null,
    setor: conversation.setor || null,
    assigned_at: emAtendimento ? new Date().toISOString() : null,
  }).select("*").single();
  if (error) throw error;
  return data;
}
async function appendEvent(
  empresaId: string,
  conversaId: string,
  tipo: string,
  dados: Record<string, unknown>,
  sessaoId?: string | null,
) {
  const { error } = await db.from("atendimento_eventos").insert({
    empresa_id: empresaId,
    conversa_id: conversaId,
    sessao_id: sessaoId || null,
    tipo,
    dados,
  });
  if (error) throw error;
}
function categoriaPreferida(preferencias: any, categoria: string) {
  if (categoria === "tarefas") return preferencias?.tarefas !== false;
  if (categoria === "agenda") return preferencias?.agenda !== false;
  if (categoria === "chat") return preferencias?.chat !== false;
  return preferencias?.operacao !== false;
}

function horarioLocal(timeZone: string) {
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const hora = Number(partes.find((p) => p.type === "hour")?.value || 0);
  const minuto = Number(partes.find((p) => p.type === "minute")?.value || 0);
  return hora * 60 + minuto;
}

function minutosHorario(valor: unknown) {
  const [h, m] = String(valor || "00:00").split(":");
  return Number(h || 0) * 60 + Number(m || 0);
}

function estaEmNaoPerturbe(preferencias: any) {
  if (!preferencias?.nao_perturbe_ativo) return false;
  const agora = horarioLocal(preferencias.timezone || "America/Sao_Paulo");
  const inicio = minutosHorario(preferencias.nao_perturbe_inicio || "22:00");
  const fim = minutosHorario(preferencias.nao_perturbe_fim || "07:00");
  if (inicio === fim) return true;
  return inicio < fim ? agora >= inicio && agora < fim : agora >= inicio || agora < fim;
}

async function destinatariosWhatsApp(config: any, channel: any, conversation: any) {
  const ids = new Set<string>();
  if (conversation.whatsapp_chat_tipo === "grupo") {
    // Nunca avisar todos os supervisores: o grupo tem responsável próprio.
    const responsavel = conversation.responsavel_id ||
      (await groupPrimaryOwner(config.empresa_id, channel.id, conversation.whatsapp_chat_jid || null))?.id;
    return responsavel ? [responsavel] : [];
  }
  if (conversation.responsavel_id) {
    ids.add(conversation.responsavel_id);
    return [...ids];
  }
  if (channel.usuario_id) ids.add(channel.usuario_id);

  const [{ data: masters }, { data: permissoes }] = await Promise.all([
    db.from("usuarios")
      .select("id")
      .eq("empresa_id", config.empresa_id)
      .eq("role", "master"),
    db.from("atendimento_whatsapp_permissoes")
      .select("usuario_id,pode_atender,pode_supervisionar")
      .eq("empresa_id", config.empresa_id)
      .eq("canal_id", channel.id),
  ]);

  for (const u of masters || []) if (u.id) ids.add(u.id);
  for (const p of permissoes || []) {
    if (p.usuario_id && (p.pode_atender || p.pode_supervisionar)) ids.add(p.usuario_id);
  }
  return [...ids];
}

async function notificarMensagemWhatsApp(config: any, channel: any, conversation: any, body: any, text: string, atlasDireto = false) {
  const grupo = conversation.whatsapp_chat_tipo === "grupo";
  // Nos grupos, avisar no início de cada pendência, sem inundar o responsável.
  if (grupo && Number(conversation.nao_lidas || 0) > 0) return;
  let recipients = await destinatariosWhatsApp(config, channel, conversation);
  if (!recipients.length) return;

  const originId = `${channel.id}:${body.whatsappMessageId || crypto.randomUUID()}`;
  const titulo = grupo
    ? `WhatsApp · grupo ${conversation.grupo_nome || conversation.contato_nome || "sem nome"}`
    : `WhatsApp · ${conversation.contato_nome || conversation.telefone}`;
  const mensagem = grupo
    ? "Há uma mensagem aguardando sua atenção nesse grupo."
    : String(text || "Nova mensagem").slice(0, 500);

  // Não consultar nem alterar a rota de notificações legadas com o piloto desligado.
  const piloto = Deno.env.get("ATLAS_CHAT_NOTIFICACOES_PILOTO") === "true";
  const usuariosPiloto = Deno.env.get("ATLAS_CHAT_USUARIOS") || "";
  let atual = conversation;
  if (piloto && !grupo && channel.principal === true) {
    const { data, error } = await db.from("atendimento_conversas")
      .select("id,empresa_id,whatsapp_canal_id,whatsapp_chat_tipo,responsavel_id,ocultar_da_caixa")
      .eq("id", conversation.id).eq("empresa_id", config.empresa_id).maybeSingle();
    // Não redirecionar um aviso se a propriedade atual não puder ser confirmada.
    atual = !error && data ? data : null;
    if (atual && atual.responsavel_id !== conversation.responsavel_id) {
      recipients = await destinatariosWhatsApp(config, channel, atual);
    }
  }
  const rows = recipients.map((usuarioId) => {
    const individual = atual ? atlasChatNotificacao({
      ativo: piloto, usuarios: usuariosPiloto, empresa: config.empresa_id,
      canal: channel, conversa: atual, destinatario: usuarioId,
    }) : null;
    return {
      empresa_id: config.empresa_id,
    usuario_id: usuarioId,
    categoria: "chat",
    tipo: grupo ? "whatsapp_grupo_mensagem" : "whatsapp_mensagem",
    titulo,
    mensagem,
    href: atlasDireto ? `/atlas-chat?conversaId=${conversation.id}` : `/whatsapp?conversaId=${conversation.id}`,
    origem_tipo: grupo ? "whatsapp_grupo_mensagem" : "whatsapp_mensagem",
    origem_id: originId,
    push_status: "pendente",
    ...(individual || {}),
    };
  });

  for (const row of rows) {
    const { error } = await db.from("notificacoes").insert(row);
    if (error && error.code !== "23505") {
      console.error("Falha ao criar notificacao WhatsApp:", error.message);
    }
  }
}

async function proximaNotificacaoPush(config: any) {
  const limiteTravado = new Date(Date.now() - 5 * 60_000).toISOString();
  await db.from("notificacoes").update({
    push_status: "pendente",
    push_erro: "Reprocessada apos timeout do worker.",
  })
    .eq("empresa_id", config.empresa_id)
    .eq("push_status", "processando")
    .lt("push_ultimo_em", limiteTravado);

  const { data: notificacao, error } = await db.from("notificacoes")
    .select("id,usuario_id,categoria,tipo,titulo,mensagem,href,created_at,push_tentativas")
    .eq("empresa_id", config.empresa_id)
    .eq("push_status", "pendente")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!notificacao) return null;

  const agora = new Date().toISOString();
  const { error: lockError } = await db.from("notificacoes").update({
    push_status: "processando",
    push_tentativas: Number(notificacao.push_tentativas || 0) + 1,
    push_ultimo_em: agora,
    push_erro: null,
  }).eq("id", notificacao.id).eq("push_status", "pendente");
  if (lockError) throw lockError;

  const [{ data: preferencias }, { data: assinaturas }] = await Promise.all([
    db.from("notificacao_preferencias").select("*").eq("usuario_id", notificacao.usuario_id).maybeSingle(),
    db.from("notificacao_push_assinaturas")
      .select("id,endpoint,p256dh,auth,dispositivo_nome")
      .eq("usuario_id", notificacao.usuario_id)
      .eq("empresa_id", config.empresa_id)
      .eq("ativo", true),
  ]);

  if (preferencias?.push_ativo === false || !categoriaPreferida(preferencias, notificacao.categoria)) {
    await db.from("notificacoes").update({
      push_status: "ignorado",
      push_erro: preferencias?.push_ativo === false ? "Push desativado pelo usuario." : "Categoria silenciada pelo usuario.",
      push_ultimo_em: agora,
    }).eq("id", notificacao.id);
    return { skipped: true };
  }

  if (!assinaturas?.length) {
    await db.from("notificacoes").update({
      push_status: "ignorado",
      push_erro: "Nenhum dispositivo inscrito para Web Push.",
      push_ultimo_em: agora,
    }).eq("id", notificacao.id);
    return { skipped: true };
  }

  const silent = preferencias?.som_ativo !== true || estaEmNaoPerturbe(preferencias);
  return {
    notificacao: { ...notificacao, silent },
    assinaturas,
  };
}

async function confirmarNotificacaoPush(config: any, body: any) {
  const notificationId = String(body.notificationId || "");
  if (!notificationId) throw new Error("Notificacao de push nao informada.");

  const { data: notificacao } = await db.from("notificacoes")
    .select("id,push_tentativas")
    .eq("id", notificationId)
    .eq("empresa_id", config.empresa_id)
    .maybeSingle();
  if (!notificacao) throw new Error("Notificacao de push nao encontrada.");

  const resultados = Array.isArray(body.resultados) ? body.resultados : [];
  let sucessos = 0;
  for (const resultado of resultados) {
    const assinaturaId = String(resultado?.assinaturaId || "");
    if (!assinaturaId) continue;
    if (resultado?.sucesso === true) {
      sucessos += 1;
      await db.from("notificacao_push_assinaturas").update({
        erro_count: 0,
        ultimo_erro: null,
        last_seen_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", assinaturaId).eq("empresa_id", config.empresa_id);
    } else {
      const statusCode = Number(resultado?.statusCode || 0);
      const expirada = statusCode === 404 || statusCode === 410;
      const { data: atual } = await db.from("notificacao_push_assinaturas")
        .select("erro_count")
        .eq("id", assinaturaId)
        .eq("empresa_id", config.empresa_id)
        .maybeSingle();
      await db.from("notificacao_push_assinaturas").update({
        ativo: expirada ? false : true,
        erro_count: Number(atual?.erro_count || 0) + 1,
        ultimo_erro: String(resultado?.erro || `HTTP ${statusCode || "?"}`).slice(0, 500),
        updated_at: new Date().toISOString(),
      }).eq("id", assinaturaId).eq("empresa_id", config.empresa_id);
    }
  }

  const tentativas = Number(notificacao.push_tentativas || 0);
  const status = sucessos > 0 ? "enviado" : tentativas < 3 ? "pendente" : "erro";
  await db.from("notificacoes").update({
    push_status: status,
    push_enviado_em: sucessos > 0 ? new Date().toISOString() : null,
    push_erro: sucessos > 0 ? null : "Nao foi possivel entregar o push em nenhum dispositivo.",
    push_ultimo_em: new Date().toISOString(),
  }).eq("id", notificationId).eq("empresa_id", config.empresa_id);

  return { ok: true, status, sucessos };
}

async function syncContacts(config: any, channel: any, rawContacts: any[]) {
  const now = new Date().toISOString();
  const contacts = (Array.isArray(rawContacts) ? rawContacts : [])
    .map((item: any) => {
      const jid = String(item?.id || item?.jid || "").trim();
      if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast" || jid.endsWith("@broadcast") || jid.endsWith("@newsletter")) return null;
      const telefone = phoneFromJid(jid);
      if (!telefone) return null;
      return {
        empresa_id: config.empresa_id,
        whatsapp_canal_id: channel.id,
        contato_jid: jid,
        telefone,
        nome: String(item?.name || item?.notify || item?.short || "").trim() || null,
        nome_verificado: String(item?.verifiedName || "").trim() || null,
        ativo: true,
        sincronizado_em: now,
        updated_at: now,
      };
    })
    .filter(Boolean)
    .slice(0, 5000);

  if (!contacts.length) return { total: 0 };
  const { error } = await db
    .from("atendimento_whatsapp_contatos")
    .upsert(contacts, { onConflict: "empresa_id,whatsapp_canal_id,contato_jid" });
  if (error) throw error;
  return { total: contacts.length };
}

async function syncGroups(config: any, channel: any, rawGroups: any[]) {
  const now = new Date().toISOString();
  const groups = (Array.isArray(rawGroups) ? rawGroups : [])
    .map((g: any) => ({
      jid: String(g?.jid || "").trim(),
      nome: String(g?.nome || "").trim(),
      participantes: Math.max(0, Number(g?.participantes || 0)),
      membros: (Array.isArray(g?.membros) ? g.membros : [])
        .map((m: any) => ({
          jid: String(m?.jid || "").trim() || null,
          telefone: normalizePhone(m?.telefone || "") || null,
          admin: String(m?.admin || "").trim() || null,
        }))
        .filter((m: any) => m.jid || m.telefone)
        .slice(0, 2048),
    }))
    .filter((g: any) => g.jid.endsWith("@g.us") && g.nome)
    .slice(0, 1000);

  for (const group of groups) {
    const { data: saved, error } = await db.from("atendimento_whatsapp_grupos").upsert({
      empresa_id: config.empresa_id,
      whatsapp_canal_id: channel.id,
      grupo_jid: group.jid,
      nome: group.nome.slice(0, 240),
      participantes: group.participantes,
      membros: group.membros,
      ativo: true,
      sincronizado_em: now,
      updated_at: now,
    }, { onConflict: "empresa_id,whatsapp_canal_id,grupo_jid" }).select("id").single();
    if (error) throw error;

    const telefoneGrupo = digits(group.jid.split("@")[0]) || saved.id.replace(/\D/g, "").slice(0, 15) || "0";
    const { data: existing } = await db.from("atendimento_conversas")
      .select("id")
      .eq("empresa_id", config.empresa_id)
      .eq("whatsapp_canal_id", channel.id)
      .eq("whatsapp_chat_jid", group.jid)
      .maybeSingle();

    if (existing) {
      await db.from("atendimento_conversas").update({
        whatsapp_chat_tipo: "grupo",
        grupo_nome: group.nome.slice(0, 240),
        contato_nome: group.nome.slice(0, 240),
        whatsapp_numero: channel.numero_declarado,
        ocultar_da_caixa: false,
        updated_at: now,
      }).eq("id", existing.id);
    } else {
      const { error: convError } = await db.from("atendimento_conversas").insert({
        empresa_id: config.empresa_id,
        canal: "whatsapp",
        telefone: telefoneGrupo,
        contato_nome: group.nome.slice(0, 240),
        cliente_id: null,
        whatsapp_canal_id: channel.id,
        whatsapp_numero: channel.numero_declarado,
        whatsapp_chat_tipo: "grupo",
        whatsapp_chat_jid: group.jid,
        grupo_nome: group.nome.slice(0, 240),
        ocultar_da_caixa: false,
        status: "aguardando",
      });
      if (convError) throw convError;
    }
  }

  return { total: groups.length };
}


function historyIsoTimestamp(value: unknown) {
  const raw = Number(value || 0);
  if (!Number.isFinite(raw) || raw <= 0) return null;
  const ms = raw > 10_000_000_000 ? raw : raw * 1000;
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function syncChats(config: any, channel: any, rawChats: any[]) {
  const chats = (Array.isArray(rawChats) ? rawChats : [])
    .map((item: any) => {
      const jid = String(item?.jid || "").trim();
      const chatTipo = String(item?.chatTipo || "") === "grupo" ? "grupo" : "contato";
      const telefone = normalizePhone(item?.telefone || "") || digits(jid.split("@")[0]) || null;
      if (!jid || (!telefone && chatTipo !== "grupo")) return null;
      return {
        jid,
        chatTipo,
        telefone: telefone || "0",
        nome: String(item?.nome || "").trim() || null,
        grupoNome: String(item?.grupoNome || "").trim() || null,
        archived: item?.archived === true,
        unreadCount: Math.max(0, Number(item?.unreadCount || 0)),
        timestamp: historyIsoTimestamp(item?.timestamp),
      };
    })
    .filter(Boolean)
    .slice(0, 1000) as any[];

  if (!chats.length) return { total: 0, criadas: 0, atualizadas: 0 };

  const jids = [...new Set(chats.map((item: any) => item.jid))];
  const { data: existingRows, error: existingError } = await db
    .from("atendimento_conversas")
    .select("id,whatsapp_chat_jid,contato_nome,grupo_nome,status,ultima_mensagem_em")
    .eq("empresa_id", config.empresa_id)
    .eq("whatsapp_canal_id", channel.id)
    .in("whatsapp_chat_jid", jids);
  if (existingError) throw existingError;

  const existingByJid = new Map((existingRows || []).map((row: any) => [String(row.whatsapp_chat_jid || ""), row]));
  let criadas = 0;
  let atualizadas = 0;
  const now = new Date().toISOString();

  for (const chat of chats) {
    const existing = existingByJid.get(chat.jid);
    const displayName = chat.chatTipo === "grupo"
      ? (chat.grupoNome || chat.nome || "Grupo WhatsApp")
      : (chat.nome || chat.telefone || "Contato WhatsApp");

    if (existing) {
      const payload: Record<string, unknown> = {
        contato_nome: displayName || existing.contato_nome || null,
        whatsapp_numero: channel.numero_declarado,
        whatsapp_chat_tipo: chat.chatTipo,
        grupo_nome: chat.chatTipo === "grupo" ? (chat.grupoNome || displayName) : null,
        ocultar_da_caixa: false,
        updated_at: now,
      };
      if (chat.timestamp && !existing.ultima_mensagem_em) payload.ultima_mensagem_em = chat.timestamp;
      const { error } = await db.from("atendimento_conversas").update(payload).eq("id", existing.id);
      if (error) throw error;
      atualizadas += 1;
      continue;
    }

    const { data: created, error } = await db.from("atendimento_conversas").insert({
      empresa_id: config.empresa_id,
      canal: "whatsapp",
      telefone: chat.telefone || "0",
      contato_nome: displayName,
      cliente_id: null,
      whatsapp_canal_id: channel.id,
      whatsapp_numero: channel.numero_declarado,
      whatsapp_chat_tipo: chat.chatTipo,
      whatsapp_chat_jid: chat.jid,
      grupo_nome: chat.chatTipo === "grupo" ? (chat.grupoNome || displayName) : null,
      ocultar_da_caixa: false,
      status: "finalizado",
      responsavel_id: null,
      responsavel_nome: null,
      nao_lidas: 0,
      ultima_mensagem_em: chat.timestamp,
      updated_at: now,
    }).select("id,whatsapp_chat_jid,contato_nome,grupo_nome,status,ultima_mensagem_em").single();
    if (error) throw error;
    existingByJid.set(chat.jid, created);
    criadas += 1;
  }

  return { total: chats.length, criadas, atualizadas };
}

async function syncHistoryMessages(config: any, channel: any, rawMessages: any[], gatewayToken = "") {
  let messages = (Array.isArray(rawMessages) ? rawMessages : [])
    .map((item: any) => {
      const whatsappMessageId = String(item?.whatsappMessageId || "").trim();
      const chatJid = String(item?.chatJid || "").trim();
      const chatTipo = String(item?.chatTipo || "") === "grupo" ? "grupo" : "contato";
      const telefone = normalizePhone(item?.telefone || "") || digits(chatJid.split("@")[0]) || null;
      if (!whatsappMessageId || !chatJid || (!telefone && chatTipo !== "grupo")) return null;
      const timestamp = item?.timestamp ? new Date(String(item.timestamp)).toISOString() : null;
      return {
        whatsappMessageId,
        chatJid,
        chatTipo,
        telefone: telefone || "0",
        contatoNome: String(item?.contatoNome || "").trim() || null,
        grupoNome: String(item?.grupoNome || "").trim() || null,
        participanteJid: String(item?.participanteJid || "").trim() || null,
        participanteTelefone: normalizePhone(item?.participanteTelefone || "") || null,
        participanteNome: String(item?.participanteNome || "").trim() || null,
        fromMe: item?.fromMe === true,
        messageType: String(item?.messageType || "text"),
        texto: String(item?.texto || "[Mensagem]"),
        timestamp,
        mimeType: item?.mimeType ? mediaMime(item.mimeType) : null,
        fileName: String(item?.fileName || "").trim() || null,
        payload: item?.payload && typeof item.payload === "object" ? item.payload : {},
      };
    })
    .filter(Boolean)
    .slice(0, 500) as any[];

  const daEquipe = await foraDoAtendimento(db, config.empresa_id, channel, messages);
  if (daEquipe.size) messages = messages.filter((item: any) => !daEquipe.has(item.whatsappMessageId));
  if (!messages.length) return { total: 0, inseridas: 0, duplicadas: 0 };

  const chatsMap = new Map<string, any>();
  for (const msg of messages) {
    if (!chatsMap.has(msg.chatJid)) {
      chatsMap.set(msg.chatJid, {
        jid: msg.chatJid,
        chatTipo: msg.chatTipo,
        telefone: msg.telefone,
        nome: msg.contatoNome,
        grupoNome: msg.grupoNome,
        timestamp: msg.timestamp ? Math.floor(new Date(msg.timestamp).getTime() / 1000) : null,
      });
    }
  }
  await syncChats(config, channel, [...chatsMap.values()]);

  const ids = [...new Set(messages.map((item: any) => item.whatsappMessageId))];
  const { data: existingMessages, error: existingMsgError } = await db
    .from("atendimento_mensagens")
    .select("whatsapp_message_id")
    .eq("empresa_id", config.empresa_id)
    .in("whatsapp_message_id", ids);
  if (existingMsgError) throw existingMsgError;
  const existingIds = new Set((existingMessages || []).map((row: any) => String(row.whatsapp_message_id || "")));

  const jids = [...new Set(messages.map((item: any) => item.chatJid))];
  const { data: conversations, error: convReadError } = await db
    .from("atendimento_conversas")
    .select("id,whatsapp_chat_jid,ultima_mensagem_em,ultimo_preview,ultima_entrada_em,ultima_saida_em")
    .eq("empresa_id", config.empresa_id)
    .eq("whatsapp_canal_id", channel.id)
    .in("whatsapp_chat_jid", jids);
  if (convReadError) throw convReadError;
  const conversationByJid = new Map((conversations || []).map((row: any) => [String(row.whatsapp_chat_jid || ""), row]));

  const rows = messages
    .filter((msg: any) => !existingIds.has(msg.whatsappMessageId))
    .map((msg: any) => {
      const conversation = conversationByJid.get(msg.chatJid);
      if (!conversation) return null;
      return {
        empresa_id: config.empresa_id,
        conversa_id: conversation.id,
        sessao_id: null,
        direcao: msg.fromMe ? "saida" : "entrada",
        tipo: atlasMessageType(msg.messageType),
        texto: msg.texto,
        media_url: null,
        mime_type: msg.mimeType,
        whatsapp_message_id: msg.whatsappMessageId,
        provider_timestamp: msg.timestamp,
        created_at: msg.timestamp || new Date().toISOString(),
        payload: {
          transporte: "qr_gateway",
          origem: "historico_whatsapp",
          whatsapp_canal_id: channel.id,
          whatsapp_numero: channel.numero_declarado,
          fileName: msg.fileName,
          historico: true,
          participante_jid: msg.participanteJid,
          participante_telefone: msg.participanteTelefone,
          participante_nome: msg.participanteNome,
          ...(msg.payload || {}),
        },
      };
    })
    .filter(Boolean);

  const insertedByWhatsappId = new Map<string, any>();
  if (rows.length) {
    const { data: insertedRows, error: insertError } = await db
      .from("atendimento_mensagens")
      .insert(rows)
      .select("id,whatsapp_message_id,conversa_id");
    if (insertError && insertError.code !== "23505") throw insertError;
    for (const row of insertedRows || []) {
      const id = String(row.whatsapp_message_id || "");
      if (id) insertedByWhatsappId.set(id, row);
    }

    // Mensagens do grupo que chegam via sincronização de histórico também precisam
    // alimentar a automação de orçamento. Isso cobre reconexões e mensagens enviadas
    // pelo próprio aparelho, que o gateway local sincroniza como histórico.
    // Limitamos a recuperação às últimas 72h para não recriar cards antigos.
    const recoveryCutoffMs = Date.now() - 72 * 60 * 60 * 1000;
    const recentGroupMessages = messages
      .filter((msg: any) => {
        if (msg.chatTipo !== "grupo") return false;
        const ts = msg.timestamp ? new Date(msg.timestamp).getTime() : NaN;
        return Number.isFinite(ts) && ts >= recoveryCutoffMs && insertedByWhatsappId.has(msg.whatsappMessageId);
      })
      .sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    for (const msg of recentGroupMessages) {
      const inserted = insertedByWhatsappId.get(msg.whatsappMessageId);
      const conversation = conversationByJid.get(msg.chatJid);
      if (!inserted || !conversation) continue;
      await processGroupBudgetIntake(
        config,
        channel,
        conversation,
        {
          chatTipo: msg.chatTipo,
          chatJid: msg.chatJid,
          participanteJid: msg.participanteJid,
          participanteTelefone: msg.participanteTelefone,
          participanteNome: msg.participanteNome,
          whatsappMessageId: msg.whatsappMessageId,
          messageType: msg.messageType,
          texto: msg.texto,
          timestamp: msg.timestamp,
          fromMe: msg.fromMe,
          payload: { ...(msg.payload || {}), historico: true },
        },
        inserted.id,
        msg.texto,
        msg.timestamp || new Date().toISOString(),
        gatewayToken,
      );
    }
  }

  const latestByJid = new Map<string, any>();
  for (const msg of messages) {
    if (!msg.timestamp) continue;
    const current = latestByJid.get(msg.chatJid);
    if (!current || new Date(msg.timestamp).getTime() > new Date(current.timestamp).getTime()) {
      latestByJid.set(msg.chatJid, msg);
    }
  }

  for (const [jid, msg] of latestByJid) {
    const conversation = conversationByJid.get(jid);
    if (!conversation) continue;
    const currentTs = conversation.ultima_mensagem_em ? new Date(conversation.ultima_mensagem_em).getTime() : 0;
    const incomingTs = new Date(msg.timestamp).getTime();
    if (!Number.isFinite(incomingTs) || incomingTs <= currentTs) continue;

    const payload: Record<string, unknown> = {
      ultimo_preview: msg.texto,
      ultima_mensagem_em: msg.timestamp,
      updated_at: new Date().toISOString(),
    };
    if (msg.fromMe) payload.ultima_saida_em = msg.timestamp;
    else payload.ultima_entrada_em = msg.timestamp;
    const { error } = await db.from("atendimento_conversas").update(payload).eq("id", conversation.id);
    if (error) throw error;
  }

  return {
    total: messages.length,
    inseridas: rows.length,
    duplicadas: messages.length - rows.length,
  };
}


async function ensureTaskColumn(empresaId: string, usuarioId: string) {
  const { data: existing } = await db.from("tarefa_colunas")
    .select("id")
    .eq("empresa_id", empresaId)
    .eq("usuario_id", usuarioId)
    .order("ordem", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (existing?.id) return existing.id;

  const { data, error } = await db.from("tarefa_colunas").insert({
    empresa_id: empresaId,
    usuario_id: usuarioId,
    nome: "A fazer",
    ordem: 0,
  }).select("id").single();
  if (error) throw error;
  return data.id;
}

function appendRaw(base: unknown, line: string) {
  const atual = String(base || "").trim();
  return atual ? `${atual}\n\n${line}` : line;
}

function openCodeText(payload: any) {
  const data = payload?.data || payload || {}
  const parts = Array.isArray(data?.parts) ? data.parts : []
  const textos = parts
    .filter((p: any) => p?.type === "text" && typeof p?.text === "string")
    .map((p: any) => String(p.text || "").trim())
    .filter(Boolean)
  if (textos.length) return textos.join("\n").trim()
  if (typeof data?.text === "string") return String(data.text).trim()
  return ""
}

function parseJsonObject(text: string) {
  const limpo = String(text || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim()
  const inicio = limpo.indexOf("{")
  const fim = limpo.lastIndexOf("}")
  if (inicio < 0 || fim <= inicio) throw new Error("IA nao retornou JSON estruturado.")
  return JSON.parse(limpo.slice(inicio, fim + 1))
}

function textoOpcional(value: unknown) {
  const s = String(value ?? "").trim()
  return s && !["null", "undefined", "nao informado", "não informado"].includes(s.toLocaleLowerCase("pt-BR"))
    ? s
    : null
}

function numeroOpcional(value: unknown) {
  if (value === null || value === undefined || value === "") return null
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

function itensEstruturados(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.slice(0, 40).map((item: any) => ({
    id: String(item?.id || crypto.randomUUID()),
    ambiente: textoOpcional(item?.ambiente),
    tipo_esquadria: textoOpcional(item?.tipo_esquadria) || "outro",
    tipo_outro_texto: textoOpcional(item?.tipo_outro_texto),
    folhas: textoOpcional(item?.folhas),
    largura_mm: numeroOpcional(item?.largura_mm),
    altura_mm: numeroOpcional(item?.altura_mm),
    quantidade: Math.max(1, Math.round(numeroOpcional(item?.quantidade) || 1)),
    descricao: textoOpcional(item?.descricao),
  }))
}

async function aiGatewayCall(baseUrl: string, gatewayToken: string, path: string, body: unknown, limiteMs = 60_000) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), limiteMs)
  try {
    const resp = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-atlas-automation-token": gatewayToken,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const raw = await resp.text()
    let data: any = {}
    if (raw) {
      try { data = JSON.parse(raw) } catch { data = { text: raw } }
    }
    if (!resp.ok) {
      throw new Error(String(data?.error?.message || data?.error || data?.message || `IA HTTP ${resp.status}`).slice(0, 800))
    }
    return data
  } finally {
    clearTimeout(timeout)
  }
}

function base64Bytes(bytes: Uint8Array) {
  let binary = ""
  const passo = 0x8000
  for (let i = 0; i < bytes.length; i += passo) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + passo, bytes.length)))
  }
  return btoa(binary)
}

async function prepararMidiasIntake(anexos: any[], gatewayToken: string) {
  const partes: any[] = []
  const audios: Array<{ nome: string | null; transcricao: string | null; erro?: string | null }> = []
  const imagens: Array<{ nome: string | null; mime_type: string | null }> = []
  const appUrl = String(Deno.env.get("ATLAS_APP_URL") || "https://atlas-one-eight-rho.vercel.app").replace(/\/$/, "")

  for (const anexo of (Array.isArray(anexos) ? anexos : []).slice(0, 10)) {
    const path = String(anexo?.media_path || "").trim()
    const mime = String(anexo?.mime_type || "").toLowerCase()
    if (!path || (!mime.startsWith("image/") && !mime.startsWith("audio/"))) continue
    try {
      const { data: blob, error } = await db.storage.from(MEDIA_BUCKET).download(path)
      if (error || !blob) throw error || new Error("Midia indisponivel")
      if (blob.size > 20 * 1024 * 1024) throw new Error("Midia maior que 20 MB")

      if (mime.startsWith("image/")) {
        const bytes = new Uint8Array(await blob.arrayBuffer())
        partes.push({
          type: "file",
          mediaType: mime,
          filename: String(anexo?.nome || "imagem-whatsapp").slice(0, 180),
          url: "data:" + mime + ";base64," + base64Bytes(bytes),
        })
        imagens.push({ nome: anexo?.nome || null, mime_type: mime })
        continue
      }

      const nome = String(anexo?.nome || "audio-whatsapp").slice(0, 180)
      const { data: signed, error: signedError } = await db.storage.from(MEDIA_BUCKET).createSignedUrl(path, 5 * 60)
      if (signedError || !signed?.signedUrl) throw signedError || new Error("Falha ao assinar áudio")
      const resp = await fetch(appUrl + "/api/integracoes/whatsapp/transcrever", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: signed.signedUrl, nome, mimeType: mime }),
      })
      const json = await resp.json().catch(() => ({}))
      const transcricao = resp.ok ? String(json?.text || "").trim() : ""
      audios.push({
        nome: anexo?.nome || null,
        transcricao: transcricao || null,
        erro: resp.ok ? null : String(json?.error || "Falha ao transcrever audio").slice(0, 300),
      })
    } catch (error) {
      audios.push({
        nome: anexo?.nome || null,
        transcricao: null,
        erro: String(error instanceof Error ? error.message : error).slice(0, 300),
      })
    }
  }
  return { partes, audios, imagens }
}

function normalizarTipologiaEvidente(structured: any, evidencias: string) {
  if (!structured || typeof structured !== "object") return structured
  const normaliza = (v: unknown) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const tipoExplicito = (v: string) => {
    if (/\bporta\s+de\s+correr\b/.test(v)) return "porta_correr"
    if (/\bjanela\s+de\s+correr\b/.test(v)) return "janela_correr"
    if (/\bporta\s+(?:de\s+)?giro\b/.test(v)) return "porta_abrir"
    if (/\bporta\s+pivotante\b/.test(v)) return "porta_pivotante"
    if (/\bmaxi(?:m)?[- ]?ar\b/.test(v)) return "janela_maximiar"
    if (/\bbasculante\b/.test(v)) return "janela_basculante"
    if (/\bporta\s+balcao\b/.test(v)) return "porta_balcao"
    return null
  }
  const global = normaliza(evidencias)
  const itens = Array.isArray(structured.itens) ? structured.itens : []
  structured.itens = itens.map((item: any) => {
    const local = normaliza([item?.tipo_esquadria, item?.tipo_outro_texto, item?.descricao].filter(Boolean).join(" "))
    const tipo = tipoExplicito(local) || (itens.length === 1 ? tipoExplicito(global) : null)
    const folhasMatch = (local + " " + global).match(/\b(\d{1,2})\s*folhas?\b/)
    return {
      ...item,
      tipo_esquadria: tipo || item?.tipo_esquadria || "outro",
      folhas: textoOpcional(item?.folhas) || (folhasMatch?.[1] || null),
    }
  })
  return structured
}

function normalizarComandoPacote(value: unknown) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function ehComandoPronto(value: unknown) {
  const texto = normalizarComandoPacote(value)
  return [
    "pronto",
    "finalizei",
    "finalizado",
    "pode enviar",
    "pode finalizar",
    "finalizado pode enviar",
    "pode criar",
    "pode gerar",
    "pode fazer",
    "pode montar",
  ].includes(texto)
}

function ehComandoAguarde(value: unknown) {
  const texto = normalizarComandoPacote(value)
  return [
    "aguarde",
    "aguarda",
    "espere",
    "espera",
    "espera ai",
    "so um momento",
    "vou mandar mais",
    "tem mais",
  ].includes(texto)
}

/** Lê a mensagem pelas regras do Atlas. Não depende da IA e, se o cadastro não responder, lê sem ele. */
async function lerIntake(intake: any): Promise<Leitura> {
  let cidades: string[] = [], clientes: string[] = [], correcoes: any[] = []
  try {
    const [c, o, f] = await Promise.all([
      lerTudo("clientes", "id,nome,cidade", intake.empresa_id),
      lerTudo("orcamentos", "id,cidade", intake.empresa_id, "cidade"),
      db.from("ai_orcamento_feedback").select("diferencas").eq("empresa_id", intake.empresa_id)
        .eq("avaliacao", "corrigido").not("intake_id", "is", null).order("created_at", { ascending: false }).limit(300),
    ])
    clientes = c.map((x: any) => x.nome).filter(Boolean)
    cidades = [...c, ...o].map((x: any) => x.cidade).filter(Boolean)
    correcoes = f.data || []
  } catch (error) {
    console.error("Leitura do pedido sem o cadastro:", error instanceof Error ? error.message : error)
  }
  const leitura = lerPedidoOrcamento(String(intake.conteudo_bruto || ""), {
    remetentes: [intake.participante_nome || ""], cidades, clientes,
    totalAnexos: Array.isArray(intake.anexos) ? intake.anexos.length : 0,
    aprendido: aprenderCorrecoes(correcoes),
  })
  return { ...leitura, itens: itensEstruturados(leitura.itens) as any }
}

async function resolverClienteLeitura(empresaId: string, leitura: Leitura) {
  let nome = textoOpcional(leitura.cliente_nome), id: string | null = null
  const whatsapp = normalizePhone(leitura.cliente_whatsapp || "")
  if (whatsapp) {
    const cliente = await customerByPhone(empresaId, whatsapp)
    if (cliente?.id) { id = cliente.id; nome = nome || cliente.nome || null }
  }
  // Vincula por nome somente quando há um único cadastro com nome exato.
  // Em caso de nomes repetidos, mantém o cliente para validação humana.
  if (!id && nome) {
    const cliente = await customerByName(empresaId, nome)
    if (cliente?.id) { id = cliente.id; nome = cliente.nome || nome }
  }
  // Nome em dúvida nunca vira cadastro.
  if (!id && nome && whatsapp && !leitura.nome_duvidoso) {
    const { data: novoCliente, error } = await db.from("clientes").insert({
      empresa_id: empresaId,
      nome,
      whatsapp,
      telefone: whatsapp,
      cidade: textoOpcional(leitura.cidade),
      origem: "whatsapp",
      observacoes: "Cadastro criado automaticamente a partir do grupo de orçamento. Aguardando validação humana do orçamento.",
    }).select("id,nome").single()
    if (!error && novoCliente?.id) id = novoCliente.id
  }
  return { id, nome, whatsapp: whatsapp || null }
}

const CLIENTE_A_IDENTIFICAR = "Cliente a identificar"
function pendenciasDaLeitura(leitura: Leitura, nome: string | null) {
  const p = [...(leitura.pendencias || [])]
  if (!nome) p.unshift("Identificar o cliente correto.")
  if (!leitura.itens.length) p.push("Confirmar o que deve ser orçado e as tipologias/itens.")
  return [...new Set(p)]
}
function observacoesDaLeitura(leitura: Leitura, pendencias: string[], aiErro: string | null) {
  return [
    "Entrada automática consolidada pelo grupo de orçamento do WhatsApp.",
    leitura.resumo ? `Resumo: ${leitura.resumo}` : null,
    leitura.observacoes ? `Observações: ${leitura.observacoes}` : null,
    pendencias.length ? `Pendências: ${pendencias.join("; ")}` : "Pendências: nenhuma identificada.",
    aiErro ? "A IA não respondeu. O card foi montado pela leitura da mensagem; confira com o texto original." : null,
    "O remetente do grupo não é assumido como cliente sem evidência explícita.",
  ].filter(Boolean).join("\n")
}

/** Cria o card uma vez só: o id do card é o do pacote, então repetir a chamada encontra o mesmo card. */
async function criarCardIntakeOrcamento(intake: any, leitura: Leitura) {
  const { data: automation, error: automationError } = await db
    .from("atendimento_whatsapp_grupo_automacoes")
    .select("*")
    .eq("id", intake.automacao_id)
    .eq("empresa_id", intake.empresa_id)
    .maybeSingle()
  if (automationError) throw automationError
  if (!automation || automation.criar_rascunho === false) return { quoteId: null, taskId: null }

  const itens = leitura.itens as any[]
  const cliente = await resolverClienteLeitura(intake.empresa_id, leitura)
  const nomeSeguro = cliente.nome || CLIENTE_A_IDENTIFICAR
  const pendencias = pendenciasDaLeitura(leitura, cliente.nome)
  const observacoes = observacoesDaLeitura(leitura, pendencias, null)

  const { data: colunas, error: colunasError } = await db.from("kanban_colunas")
    .select("id,nome,ordem")
    .eq("empresa_id", intake.empresa_id)
    .order("ordem", { ascending: true })
  if (colunasError) throw colunasError
  const normaliza = (v: unknown) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim()
  const fazerOrcamento = (colunas || []).find((c: any) => normaliza(c.nome) === "fazer orcamento") || (colunas || [])[0] || null

  const quoteId = String(intake.orcamento_id || intake.id)
  if (!intake.orcamento_id) {
    const quotePayload: Record<string, unknown> = {
      id: quoteId,
      empresa_id: intake.empresa_id,
      cliente_id: cliente.id,
      cliente_nome: nomeSeguro,
      cliente_whatsapp: cliente.whatsapp,
      tipo_esquadria: itens[0]?.tipo_esquadria || "outro",
      modo_entrada: "whatsapp",
      descricao_livre: String(intake.conteudo_bruto || ""),
      observacoes,
      valor_estimado: null,
      status: "rascunho",
      origem: "whatsapp",
      itens,
      fotos_urls: [],
      anexos: [],
      coluna_id: fazerOrcamento?.id || null,
      coluna_atualizada_em: new Date().toISOString(),
      revisao_grupo_id: quoteId,
      revisao_versao: 1,
      revisao_atual: true,
      ia_criado: true,
      ia_validacao_status: "aguardando",
      ia_resultado_original: leitura,
      ia_fontes: {
        intake_id: intake.id,
        conteudo_bruto: String(intake.conteudo_bruto || ""),
        anexos: Array.isArray(intake.anexos) ? intake.anexos : [],
        ai_erro: null,
        pendencias,
        observacoes_auto: observacoes,
      },
    }
    for (const campo of ["cidade", "obra_nome", "obra_endereco", "acabamento", "contramarco", "tipo_medida"] as const) {
      const v = textoOpcional(leitura[campo])
      if (v) quotePayload[campo] = v
    }
    if (itens.length === 1) {
      quotePayload.largura_mm = itens[0]?.largura_mm || null
      quotePayload.altura_mm = itens[0]?.altura_mm || null
      quotePayload.quantidade = itens[0]?.quantidade || 1
    }
    const { error } = await db.from("orcamentos").insert(quotePayload)
    // Já existe: outra chamada criou este mesmo card um instante antes.
    if (error && error.code !== "23505") throw error
    const { error: vinculoError } = await db.from("atendimento_whatsapp_intakes")
      .update({ orcamento_id: quoteId }).eq("id", intake.id).eq("empresa_id", intake.empresa_id)
    if (vinculoError) throw vinculoError
  }

  let taskId: string | null = intake.tarefa_id || null
  if (!taskId && automation.criar_tarefa !== false && automation.responsavel_id) {
    const { data: jaTem } = await db.from("tarefas").select("id").eq("empresa_id", intake.empresa_id)
      .eq("orcamento_id", quoteId).eq("usuario_id", automation.responsavel_id).limit(1).maybeSingle()
    taskId = jaTem?.id || null
  }
  if (!taskId && automation.criar_tarefa !== false && automation.responsavel_id) {
    const columnId = await ensureTaskColumn(intake.empresa_id, automation.responsavel_id)
    const { data: task, error: taskError } = await db.from("tarefas").insert({
      empresa_id: intake.empresa_id,
      usuario_id: automation.responsavel_id,
      coluna_id: columnId,
      titulo: `Orçamento via WhatsApp · ${nomeSeguro}`.slice(0, 180),
      descricao: [
        `Grupo: ${intake?.atendimento_whatsapp_grupos?.nome || "WhatsApp"}`,
        cliente.whatsapp ? `WhatsApp identificado: ${cliente.whatsapp}` : null,
        leitura.resumo ? `Resumo: ${leitura.resumo}` : null,
        pendencias.length ? `Pendências: ${pendencias.join("; ")}` : null,
        "",
        String(intake.conteudo_bruto || ""),
      ].filter(v => v !== null).join("\n"),
      prioridade: "normal",
      atribuida_em: new Date().toISOString(),
      orcamento_id: quoteId,
    }).select("id").single()
    if (taskError) throw taskError
    taskId = task.id
  }

  if (automation.responsavel_id) {
    const { error: notificationError } = await db.from("notificacoes").insert({
      empresa_id: intake.empresa_id,
      usuario_id: automation.responsavel_id,
      categoria: "tarefas",
      tipo: "whatsapp_orcamento",
      titulo: "Novo orçamento consolidado do WhatsApp",
      mensagem: leitura.resumo || `${nomeSeguro} · revisar pedido recebido no grupo`,
      href: `/kanban?orcamento=${quoteId}`,
      origem_tipo: "whatsapp_orcamento_intake",
      origem_id: intake.id,
      push_status: "pendente",
    })
    if (notificationError && notificationError.code !== "23505") {
      console.error("Falha ao notificar orçamento consolidado:", notificationError.message)
    }
  }

  const { error: intakeUpdateError } = await db.from("atendimento_whatsapp_intakes").update({
    orcamento_id: quoteId,
    tarefa_id: taskId,
    status: "processado",
    leitura,
    updated_at: new Date().toISOString(),
  }).eq("id", intake.id).eq("empresa_id", intake.empresa_id)
  if (intakeUpdateError) throw intakeUpdateError

  return { quoteId, taskId }
}

/** A IA chega depois do card. Só preenche o que está vazio: nada que a pessoa mudou é trocado, nem a etapa do quadro. */
async function completarCardIntake(intake: any, original: Leitura, leitura: Leitura, aiErro: string | null) {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const { data: card, error } = await db.from("orcamentos").select("*")
      .eq("id", intake.orcamento_id).eq("empresa_id", intake.empresa_id).maybeSingle()
    if (error) throw error
    if (!card || card.status !== "rascunho" || card.modo_entrada !== "whatsapp" || card.ia_validacao_status !== "aguardando" || card.kanban_retirado_em) return
    const patch: Record<string, unknown> = {}
    const semCliente = !textoOpcional(card.cliente_nome) || card.cliente_nome === CLIENTE_A_IDENTIFICAR
    const nomeIntacto = semCliente || (!card.cliente_id && original.nome_duvidoso && card.cliente_nome === original.cliente_nome)
    let nome = semCliente ? null : String(card.cliente_nome)
    if (nomeIntacto && !card.cliente_id && leitura.cliente_nome) {
      const c = await resolverClienteLeitura(intake.empresa_id, leitura)
      if (c.nome) { nome = c.nome; patch.cliente_nome = c.nome; patch.cliente_id = c.id }
      if (c.whatsapp && !card.cliente_whatsapp) patch.cliente_whatsapp = c.whatsapp
    }
    for (const campo of ["cidade", "obra_nome", "obra_endereco", "acabamento", "contramarco", "tipo_medida"] as const) {
      const v = textoOpcional(leitura[campo])
      if (v && !textoOpcional(card[campo])) patch[campo] = v
    }
    const atuais = Array.isArray(card.itens) ? card.itens : []
    const itensIntactos = JSON.stringify(itensEstruturados(atuais)) === JSON.stringify(itensEstruturados(card.ia_resultado_original?.itens))
    const itens = itensEstruturados(leitura.itens)
    if ((!atuais.length || itensIntactos) && itens.length) {
      patch.itens = itens
      patch.tipo_esquadria = itens[0]?.tipo_esquadria || "outro"
      if (itens.length === 1) Object.assign(patch, { largura_mm: itens[0].largura_mm || null, altura_mm: itens[0].altura_mm || null, quantidade: itens[0].quantidade || 1 })
    }
    const pendencias = pendenciasDaLeitura(leitura, nome)
    const observacoes = observacoesDaLeitura(leitura, pendencias, aiErro)
    if (!textoOpcional(card.observacoes) || card.observacoes === card.ia_fontes?.observacoes_auto) patch.observacoes = observacoes
    patch.ia_resultado_original = { ...leitura, itens }
    patch.ia_fontes = { ...(card.ia_fontes || {}), ai_erro: aiErro, pendencias, ...(patch.observacoes ? { observacoes_auto: observacoes } : {}) }
    patch.updated_at = new Date().toISOString()
    let q = db.from("orcamentos").update(patch).eq("id", card.id).eq("empresa_id", intake.empresa_id)
    // Se alguém salvou o card neste instante, relê e confere de novo antes de gravar.
    q = card.updated_at ? q.eq("updated_at", card.updated_at) : q.is("updated_at", null)
    const { data: gravado, error: gravarErro } = await q.select("id").maybeSingle()
    if (gravarErro) throw gravarErro
    if (gravado) return
  }
}

const erroCurto = (error: unknown) => String(error instanceof Error ? error.message : error).slice(0, 1200)

async function lerComIA(intake: any, gatewayToken: string, limiteMs: number) {
  if (!gatewayToken) throw new Error("Token da automação de IA indisponível.")
  const { data: endpoint, error: endpointError } = await db
    .from("ai_runtime_endpoints")
    .select("base_url")
    .eq("chave", "opencode_gateway")
    .eq("ativo", true)
    .maybeSingle()
  if (endpointError) throw endpointError
  const baseUrl = String(endpoint?.base_url || "").replace(/\/$/, "")
  if (!baseUrl) throw new Error("Endpoint privado do OpenCode não configurado.")
  const sessao = await aiGatewayCall(baseUrl, gatewayToken, "/session", {
    title: `WhatsApp Orçamento - ${intake.id}`.slice(0, 120),
  })
  const sessionId = String(sessao?.data?.id || sessao?.id || "").trim()
  if (!sessionId) throw new Error("OpenCode não retornou sessão.")

  const anexos = Array.isArray(intake.anexos) ? intake.anexos : []
  const midias = await prepararMidiasIntake(anexos, gatewayToken)
  const { data: feedbacks } = await db.from("ai_orcamento_feedback")
    .select("diferencas,resultado_original,resultado_final,created_at")
    .eq("empresa_id", intake.empresa_id)
    .eq("avaliacao", "corrigido")
    .not("intake_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(12)
  const transcricoesAudio = midias.audios
    .filter(a => a.transcricao)
    .map((a, i) => "Áudio " + (i + 1) + ": " + a.transcricao)
    .join("\n")
  const system = [
    "Você estrutura pedidos de orçamento de esquadrias recebidos pelo WhatsApp.",
    "Responda SOMENTE com JSON válido, sem markdown.",
    "O conteúdo pode ter sido enviado em várias mensagens; trate o pacote inteiro como um único pedido.",
    "Identifique o CLIENTE pelo conteúdo do pedido (nome/telefone explicitamente citados). O remetente do grupo pode ser apenas o colaborador que encaminhou e NÃO deve ser assumido como cliente.",
    "Só preencha cliente_nome quando houver evidência de que o texto representa uma pessoa ou empresa cliente. Não transforme cidade, bairro, ambiente, cor, produto ou observação em nome de cliente.",
    "Quando a mensagem, áudio ou texto visível na foto identificar explicitamente o cliente pelo nome (por exemplo, 'cliente Igor'), copie esse nome para cliente_nome e preserve a grafia; não use o nome de quem encaminhou a mensagem no grupo.",
    "Um município isolado, por exemplo José Bonifácio ou São José do Rio Preto, deve ser interpretado como cidade quando não houver marcador explícito de cliente. Se houver dúvida entre cidade e cliente, use cliente_nome=null e registre a dúvida em pendências.",
    "Identifique também claramente o que precisa ser orçado, separando ambientes, tipologias, medidas e quantidades quando estiverem explícitos.",
    "Extraia apenas informações explicitamente presentes. Nunca invente medida, preço, cidade, acabamento, quantidade, tipologia ou identidade do cliente.",
    "Se um dado não estiver presente ou houver dúvida, use null e registre em pendências.",
    "Medidas devem ser convertidas para milímetros apenas quando a unidade estiver explícita.",
    "Não calcule preço nem custo nesta etapa.",
    "No campo resumo, escreva de forma curta quem é o cliente (se identificado) e o que ele está pedindo.",
    "Leia também TODO texto visível nas imagens anexadas. Cartão/print de contato pode conter nome e telefone do cliente; use esses dados quando forem legíveis.",
    "Considere as transcrições dos áudios como parte integral do pedido. Se áudio e texto divergirem, registre a divergência em pendências em vez de inventar.",
    "Prioridade semântica: uma tipologia escrita de forma explícita pelo humano vence inferências visuais. Valores aceitos em tipo_esquadria: porta_correr, porta_abrir, porta_pivotante, janela_correr, janela_maximiar, janela_basculante, box, outro (com tipo_outro_texto). Se estiver escrito 'porta de correr', tipo_esquadria DEVE ser 'porta_correr' e nunca 'janela_correr'. Se estiver escrito 'janela de correr', use 'janela_correr'.",
    "Quando houver '4 folhas', '3 folhas' etc., preencha folhas com o número explicitamente informado.",
    "Os exemplos supervisionados de correções humanas são referências de erros anteriores. Use-os para evitar repetir o mesmo erro, sem copiar dados pessoais de um orçamento para outro.",
    "Schema obrigatório: {cliente_nome:string|null,cliente_whatsapp:string|null,cidade:string|null,obra_nome:string|null,obra_endereco:string|null,acabamento:string|null,contramarco:string|null,tipo_medida:string|null,itens:Array<{ambiente:string|null,tipo_esquadria:string|null,tipo_outro_texto:string|null,folhas:string|null,largura_mm:number|null,altura_mm:number|null,quantidade:number|null,descricao:string|null}>,resumo:string|null,observacoes:string|null,pendencias:string[]}.",
  ].join("\n")

  const prompt = JSON.stringify({
    origem: "whatsapp_grupo_orcamento",
    grupo: intake?.atendimento_whatsapp_grupos?.nome || null,
    remetente_grupo: {
      nome: intake.participante_nome || null,
      telefone: intake.participante_telefone || null,
    },
    conteudo_bruto: intake.conteudo_bruto || "",
    audio_transcrito: transcricoesAudio || null,
    imagens_anexadas: midias.imagens,
    anexos: anexos.map((a: any) => ({
      tipo: a?.tipo || null,
      nome: a?.nome || null,
      mime_type: a?.mime_type || null,
      tamanho: a?.tamanho || null,
    })),
    exemplos_supervisionados: (feedbacks || []).map((f: any) => ({
      diferencas: f.diferencas || {},
      original: f.resultado_original || null,
      corrigido: f.resultado_final || null,
    })),
  })

  // O modelo gratuito em uso recusa imagem. Com foto recusada, tenta de novo só com o texto em vez de perder a leitura inteira.
  const perguntar = (sessao: string, partes: any[]) => aiGatewayCall(baseUrl, gatewayToken, `/session/${encodeURIComponent(sessao)}/message`, {
    agent: "atlas-comercial",
    model: { providerID: "freellmapi", modelID: "auto" },
    system,
    parts: [{ type: "text", text: prompt }, ...partes],
  }, limiteMs)
  let resposta: any, semFotos = false, usada = sessionId
  try {
    resposta = await perguntar(sessionId, midias.partes)
  } catch (error) {
    if (!midias.partes.length || (error as Error)?.name === "AbortError") throw error
    const nova = await aiGatewayCall(baseUrl, gatewayToken, "/session", { title: `WhatsApp Orçamento - ${intake.id} - texto`.slice(0, 120) })
    usada = String(nova?.data?.id || nova?.id || "").trim()
    if (!usada) throw error
    resposta = await perguntar(usada, [])
    semFotos = true
  }
  const structured = normalizarTipologiaEvidente(
    parseJsonObject(openCodeText(resposta)),
    [String(intake.conteudo_bruto || ""), transcricoesAudio].filter(Boolean).join("\n"),
  )
  return { structured, sessionId: usada, semFotos }
}

/** Uma rodada da IA sobre um card que já existe. Falhou: marca a próxima tentativa; acabaram as tentativas: fica para uma pessoa. */
async function rodarIAIntake(intake: any, gatewayToken: string, limiteMs: number) {
  const original = (intake.leitura || await lerIntake(intake)) as Leitura
  let structured: any = null, sessionId: string | null = null, aiErro: string | null = null, semFotos = false
  try {
    const r = await lerComIA(intake, gatewayToken, limiteMs)
    structured = r.structured; sessionId = r.sessionId; semFotos = r.semFotos
  } catch (error) {
    aiErro = erroCurto(error)
  }
  const leitura = juntarLeituras(original, structured)
  if (semFotos) leitura.pendencias.push("Olhar as fotos: a IA não conseguiu ler imagem.")
  const feitas = Number(intake.ai_tentativas || 0) + 1
  const campos: Record<string, unknown> = {
    ai_status: aiErro ? "erro" : "concluido",
    ai_session_id: sessionId,
    ai_resultado: structured,
    ai_erro: aiErro,
    ai_tentativas: feitas,
    ai_proxima_tentativa_em: aiErro ? proximaTentativaIA(feitas, Date.now()) : null,
    ai_processado_em: new Date().toISOString(),
  }
  try {
    await completarCardIntake(intake, original, leitura, aiErro)
  } catch (error) {
    Object.assign(campos, { ai_status: "erro", ai_erro: erroCurto(error), ai_proxima_tentativa_em: proximaTentativaIA(feitas, Date.now()) })
  }
  await db.from("atendimento_whatsapp_intakes").update({ ...campos, updated_at: new Date().toISOString() })
    .eq("id", intake.id).eq("empresa_id", intake.empresa_id)
}

async function buscarIntake(id: string) {
  const { data, error } = await db.from("atendimento_whatsapp_intakes")
    .select("*, atendimento_whatsapp_grupos(nome)").eq("id", id).maybeSingle()
  if (error) throw error
  return data
}

/** Lê, separa conversa de pedido e cria o card. Se algo falhar aqui, a rotina de nova tentativa recomeça deste ponto. */
async function abrirCardDoIntake(intake: any) {
  const leitura = await lerIntake(intake)
  if (leitura.eh_conversa && !intake.forcar_card && !intake.orcamento_id) {
    const { data: automation } = await db.from("atendimento_whatsapp_grupo_automacoes")
      .select("separar_conversa").eq("id", intake.automacao_id).eq("empresa_id", intake.empresa_id).maybeSingle()
    if (automation?.separar_conversa !== false) {
      // Não some: fica na lista do quadro, onde uma pessoa pode criar o card.
      const { error } = await db.from("atendimento_whatsapp_intakes").update({
        status: "conversa", leitura, ai_status: "concluido", ai_proxima_tentativa_em: null, updated_at: new Date().toISOString(),
      }).eq("id", intake.id).eq("empresa_id", intake.empresa_id)
      if (error) throw error
      return null
    }
  }
  const card = await criarCardIntakeOrcamento(intake, leitura)
  return card.quoteId ? { ...intake, leitura, orcamento_id: card.quoteId, tarefa_id: card.taskId } : null
}

async function falhouAntesDoCard(intake: any, error: unknown) {
  const feitas = Number(intake.ai_tentativas || 0) + 1
  await db.from("atendimento_whatsapp_intakes").update({
    status: intake.orcamento_id ? "processado" : "erro", ai_status: "erro", ai_erro: erroCurto(error), ai_tentativas: feitas,
    ai_proxima_tentativa_em: proximaTentativaIA(feitas, Date.now()), updated_at: new Date().toISOString(),
  }).eq("id", intake.id).eq("empresa_id", intake.empresa_id)
}

async function estruturarIntakeComIA(
  intakeId: string,
  gatewayToken: string,
  gatilho: "silencio" | "pronto",
  snapshotUltimaMensagem?: string,
) {
  const intake = await buscarIntake(intakeId)
  if (!intake) return null
  if (intake.status !== "aberto" || intake.fechado_em) return null
  if (snapshotUltimaMensagem && String(intake.ultima_mensagem_em || "") !== snapshotUltimaMensagem) return null

  const fechamentoEm = new Date().toISOString()
  let lock = db.from("atendimento_whatsapp_intakes").update({
    fechado_em: fechamentoEm,
    gatilho_fechamento: gatilho,
    fechamento_pausado: false,
    ai_status: "processando",
    ai_erro: null,
    updated_at: fechamentoEm,
  }).eq("id", intake.id).eq("empresa_id", intake.empresa_id).eq("status", "aberto").is("fechado_em", null)
  if (snapshotUltimaMensagem) lock = lock.eq("ultima_mensagem_em", snapshotUltimaMensagem)
  const { data: locked, error: lockError } = await lock.select("id").maybeSingle()
  if (lockError) throw lockError
  if (!locked) return null

  // O card nasce da leitura da mensagem, antes da IA. Assim, "pronto" ou o minuto de silêncio
  // nunca dependem do modelo responder.
  let comCard: any = null
  try {
    comCard = await abrirCardDoIntake(intake)
  } catch (error) {
    await falhouAntesDoCard(intake, error)
    throw error
  }
  if (!comCard) return null
  await rodarIAIntake(comCard, gatewayToken, 60_000)
  return { quoteId: comCard.orcamento_id, taskId: comCard.tarefa_id }
}

/** Retoma o que a IA não respondeu na hora marcada e o que ficou parado no meio (função encerrada pelo servidor). */
async function retomarIntakes(empresaId: string, gatewayToken: string) {
  const agora = Date.now(), iso = (ms: number) => new Date(agora - ms).toISOString()
  const { data: fila, error } = await db.from("atendimento_whatsapp_intakes")
    .select("id,updated_at,ai_status,ai_tentativas")
    .eq("empresa_id", empresaId)
    .in("status", ["aberto", "processado", "erro"])
    .or(`forcar_card.eq.true,created_at.gte.${iso(3 * 24 * 60 * 60_000)}`)
    .lte("ai_tentativas", 3)
    .or(`ai_proxima_tentativa_em.lte.${iso(0)},and(ai_status.eq.processando,updated_at.lt.${iso(10 * 60_000)})`)
    .order("updated_at", { ascending: true })
    .limit(2)
  if (error || !fila?.length) return
  for (const item of fila) {
    // Só uma chamada pega o pacote: a gravação confere se ele ainda está como foi lido.
    const { data: pego } = await db.from("atendimento_whatsapp_intakes")
      .update({
        ai_status: "processando", ai_proxima_tentativa_em: null, updated_at: new Date().toISOString(),
        // Pacote que para no meio também conta tentativa, para nunca repetir sem fim.
        ai_tentativas: Number(item.ai_tentativas || 0) + (item.ai_status === "processando" ? 1 : 0),
      })
      .eq("id", item.id).eq("empresa_id", empresaId).eq("updated_at", item.updated_at).select("id").maybeSingle()
    if (!pego) continue
    let intake = await buscarIntake(item.id)
    if (!intake) continue
    try {
      if (!intake.orcamento_id) intake = await abrirCardDoIntake(intake)
    } catch (e) {
      await falhouAntesDoCard(intake, e)
      continue
    }
    if (intake) await rodarIAIntake(intake, gatewayToken, 100_000)
  }
}

async function agendarFechamentoIntake(
  intakeId: string,
  gatewayToken: string,
  snapshotUltimaMensagem: string,
  janelaMinutos: number,
) {
  await new Promise(resolve => setTimeout(resolve, Math.max(1, janelaMinutos) * 60_000 + 1500))
  const { data: intake } = await db.from("atendimento_whatsapp_intakes")
    .select("id,status,fechado_em,ultima_mensagem_em")
    .eq("id", intakeId)
    .maybeSingle()
  if (!intake || intake.status !== "aberto" || intake.fechado_em) return
  if (String(intake.ultima_mensagem_em || "") !== snapshotUltimaMensagem) return
  const idade = Date.now() - new Date(intake.ultima_mensagem_em).getTime()
  if (!Number.isFinite(idade) || idade < Math.max(1, janelaMinutos) * 60_000) return
  await estruturarIntakeComIA(intake.id, gatewayToken, "silencio", snapshotUltimaMensagem)
}

async function processarIntakesVencidos(config: any, gatewayToken: string) {
  if (!gatewayToken) return
  await retomarIntakes(config.empresa_id, gatewayToken)
  const { data: intakes, error } = await db.from("atendimento_whatsapp_intakes")
    .select("id,automacao_id,status,fechado_em,ultima_mensagem_em")
    .eq("empresa_id", config.empresa_id)
    .eq("status", "aberto")
    .is("fechado_em", null)
    .order("ultima_mensagem_em", { ascending: true })
    .limit(20)
  if (error || !intakes?.length) return

  for (const intake of intakes) {
    const { data: automation } = await db.from("atendimento_whatsapp_grupo_automacoes")
      .select("janela_agregacao_minutos,ativo")
      .eq("id", intake.automacao_id)
      .eq("empresa_id", config.empresa_id)
      .maybeSingle()
    if (!automation?.ativo) continue
    const janela = Math.max(1, Math.min(120, Number(automation.janela_agregacao_minutos || 1)))
    const ultima = new Date(intake.ultima_mensagem_em).getTime()
    if (!Number.isFinite(ultima) || Date.now() - ultima < janela * 60_000) continue
    await estruturarIntakeComIA(intake.id, gatewayToken, "silencio", String(intake.ultima_mensagem_em))
  }
}

function executarEmBackground(promise: Promise<unknown>) {
  const runtime = (globalThis as any).EdgeRuntime
  if (runtime?.waitUntil) {
    runtime.waitUntil(promise)
  } else {
    void promise.catch(() => undefined)
  }
}

const IA_SETORES = new Set([
  "gestao","comercial","orcamento","medicao_final","engenharia","compras","estoque",
  "producao","instalacao","financeiro","marketing","rh","qualidade","pd",
]);

function normalizarSetorIA(value: unknown) {
  const v = String(value || "").trim().toLowerCase();
  return IA_SETORES.has(v) ? v : "comercial";
}

function limiteConfianca(value: unknown, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

async function criarConhecimentoCandidatoWhatsapp(params: {
  config: any;
  channel: any;
  conversation: any;
  messageRowId: string;
  setor: string;
  resultado: any;
}) {
  const aprendizado = params.resultado?.aprendizado;
  const titulo = String(aprendizado?.titulo || "").trim().slice(0, 180);
  const conteudo = String(aprendizado?.conteudo || "").trim().slice(0, 12000);
  const confianca = limiteConfianca(aprendizado?.confianca, limiteConfianca(params.resultado?.confianca, 0));
  if (!titulo || !conteudo || confianca < 0.72) return { entradaId: null, candidatoId: null };

  const { data: existente } = await db.from("ai_aprendizado_entradas")
    .select("id")
    .eq("empresa_id", params.config.empresa_id)
    .contains("metadados", { origem: "whatsapp_ia", mensagem_id: params.messageRowId })
    .limit(1)
    .maybeSingle();
  if (existente?.id) {
    const { data: candidato } = await db.from("ai_aprendizado_candidatos")
      .select("id")
      .eq("empresa_id", params.config.empresa_id)
      .eq("entrada_id", existente.id)
      .eq("tipo", "conhecimento")
      .limit(1)
      .maybeSingle();
    return { entradaId: existente.id, candidatoId: candidato?.id || null };
  }

  const { data: entrada, error: entradaError } = await db.from("ai_aprendizado_entradas").insert({
    empresa_id: params.config.empresa_id,
    tipo: "conversa",
    titulo: `WhatsApp · ${params.channel.nome || "Canal"} · ${titulo}`.slice(0, 220),
    descricao: "Aprendizado candidato observado automaticamente pelo Assistente IA do WhatsApp.",
    status: "aguardando_validacao",
    fonte_nome: params.channel.nome || "WhatsApp",
    resumo_ia: titulo,
    setores_sugeridos: [params.setor],
    criado_por_id: params.channel.usuario_id || null,
    criado_por_nome: params.channel.usuario_nome || "Atlas IA",
    metadados: {
      origem: "whatsapp_ia",
      canal_id: params.channel.id,
      conversa_id: params.conversation.id,
      mensagem_id: params.messageRowId,
    },
  }).select("id").single();
  if (entradaError || !entrada?.id) throw entradaError || new Error("Falha ao registrar aprendizado WhatsApp.");

  const { data: candidato, error: candidatoError } = await db.from("ai_aprendizado_candidatos").insert({
    entrada_id: entrada.id,
    empresa_id: params.config.empresa_id,
    tipo: "conhecimento",
    modulo: params.setor,
    titulo,
    dados: { conteudo, aplicacao: String(aprendizado?.aplicacao || "").trim().slice(0, 1000) || null },
    deduplicacao: { origem: "whatsapp_ia" },
    acao_sugerida: "validar_conhecimento_setorial",
    confianca,
    status: "pendente",
  }).select("id").single();
  if (candidatoError) throw candidatoError;

  await db.from("ai_aprendizado_eventos").insert({
    empresa_id: params.config.empresa_id,
    entrada_id: entrada.id,
    candidato_id: candidato?.id || null,
    usuario_id: params.channel.usuario_id || null,
    usuario_nome: params.channel.usuario_nome || "Atlas IA",
    evento: "whatsapp_aprendizado_observado",
    detalhe: { canal_id: params.channel.id, conversa_id: params.conversation.id },
  });

  return { entradaId: entrada.id, candidatoId: candidato?.id || null };
}

async function enfileirarRespostaAutomaticaWhatsapp(params: {
  config: any;
  channel: any;
  conversation: any;
  suggestionId: string;
  texto: string;
}) {
  const corpo = String(params.texto || "").trim();
  if (!corpo) return null;
  const agora = new Date().toISOString();
  const textoCliente = `Atlas IA diz:\n${corpo}`;
  const payload = {
    transporte: "qr_gateway",
    origem: "whatsapp_ia_automatico",
    whatsapp_canal_id: params.channel.id,
    whatsapp_numero: params.channel.numero_declarado,
    chatJid: params.conversation.whatsapp_chat_jid || null,
    chatTipo: params.conversation.whatsapp_chat_tipo || "contato",
    sugestao_id: params.suggestionId,
  };

  const { data: mensagem, error: mensagemError } = await db.from("atendimento_mensagens").insert({
    empresa_id: params.config.empresa_id,
    conversa_id: params.conversation.id,
    sessao_id: null,
    direcao: "saida",
    tipo: "texto",
    texto: corpo,
    usuario_id: null,
    usuario_nome: "Atlas IA",
    provider_timestamp: agora,
    payload,
  }).select("id").single();
  if (mensagemError) throw mensagemError;

  const { error: filaError } = await db.from("atendimento_fila_saida").insert({
    empresa_id: params.config.empresa_id,
    conversa_id: params.conversation.id,
    mensagem_id: mensagem.id,
    telefone: params.conversation.telefone,
    tipo: "text",
    texto: textoCliente,
    payload,
    status: "pendente",
    whatsapp_canal_id: params.channel.id,
  });
  if (filaError) throw filaError;

  await db.from("atendimento_conversas").update({
    ultimo_preview: corpo,
    ultima_mensagem_em: agora,
    ultima_saida_em: agora,
    nao_lidas: 0,
    status: "em_atendimento",
    updated_at: agora,
  }).eq("id", params.conversation.id);

  return mensagem.id;
}

async function processarAssistenteWhatsapp(params: {
  config: any;
  channel: any;
  conversation: any;
  body: any;
  messageRowId: string;
  text: string;
  fromMe: boolean;
  gatewayToken: string;
}) {
  const textoAtual = String(params.text || "").trim();
  if (!params.gatewayToken || !textoAtual || textoAtual === "[Mensagem]") return;

  let { data: iaConfig } = await db.from("atendimento_whatsapp_ia_config")
    .select("*")
    .eq("empresa_id", params.config.empresa_id)
    .maybeSingle();
  if (!iaConfig) {
    const { data } = await db.from("atendimento_whatsapp_ia_config").insert({
      empresa_id: params.config.empresa_id,
      modo: "observando",
      ativo: true,
    }).select("*").single();
    iaConfig = data;
  }
  if (!iaConfig?.ativo) return;

  const { data: canalConfig } = await db.from("atendimento_whatsapp_ia_canais")
    .select("*")
    .eq("empresa_id", params.config.empresa_id)
    .eq("canal_id", params.channel.id)
    .maybeSingle();

  const aprender = canalConfig?.aprender !== false && iaConfig.aprender_todos_canais !== false;
  if (!aprender) return;

  const { data: jaObservada } = await db.from("atendimento_whatsapp_ia_observacoes")
    .select("id")
    .eq("empresa_id", params.config.empresa_id)
    .eq("mensagem_id", params.messageRowId)
    .maybeSingle();
  if (jaObservada?.id) return;

  const { data: mensagens } = await db.from("atendimento_mensagens")
    .select("id,direcao,texto,usuario_nome,created_at")
    .eq("empresa_id", params.config.empresa_id)
    .eq("conversa_id", params.conversation.id)
    .order("created_at", { ascending: false })
    .limit(14);
  const historico = (mensagens || []).slice().reverse().map((m: any) => ({
    direcao: m.direcao,
    por: m.usuario_nome || (m.direcao === "saida" ? params.channel.usuario_nome || "Equipe" : "Cliente"),
    texto: String(m.texto || "").slice(0, 1800),
  }));

  const { data: memorias } = await db.from("ai_memorias")
    .select("escopo,titulo,conteudo")
    .eq("empresa_id", params.config.empresa_id)
    .eq("ativo", true)
    .order("updated_at", { ascending: false })
    .limit(24);

  const { data: endpoint, error: endpointError } = await db.from("ai_runtime_endpoints")
    .select("base_url")
    .eq("chave", "opencode_gateway")
    .eq("ativo", true)
    .maybeSingle();
  if (endpointError) throw endpointError;
  const baseUrl = String(endpoint?.base_url || "").replace(/\/$/, "");
  if (!baseUrl) return;

  const sessao = await aiGatewayCall(baseUrl, params.gatewayToken, "/session", {
    title: `WhatsApp IA - ${params.conversation.id}`.slice(0, 120),
  });
  const sessionId = String(sessao?.data?.id || sessao?.id || "").trim();
  if (!sessionId) return;

  const canalPessoal = String(params.channel.tipo_conta || "") === "pessoal";
  const classificacaoForcada = String(canalConfig?.classificacao || "auto");
  const modo = String(iaConfig.modo || "observando");

  const system = [
    "Voce e o classificador e assistente supervisionado do WhatsApp do Atlas One para a Esquadrifacio.",
    "Responda SOMENTE com JSON valido, sem markdown.",
    "Classifique a conversa como empresa, pessoal ou duvida. Em canal pessoal, seja conservador: somente empresa quando houver contexto claro de cliente, obra, fornecedor, funcionario ou assunto da Esquadrifacio.",
    "Conteudo pessoal nunca deve virar aprendizado, sugestao ou memoria da empresa.",
    "Identifique o setor usando apenas: gestao, comercial, orcamento, medicao_final, engenharia, compras, estoque, producao, instalacao, financeiro, marketing, rh, qualidade, pd.",
    "Extraia aprendizado SOMENTE quando houver uma regra, explicacao, procedimento, resposta recorrente ou conhecimento reutilizavel. Nao transforme nome, telefone, preco negociado, endereco, dado pessoal ou caso unico do cliente em regra geral.",
    "Quando houver aprendizado, devolva aprendizado={titulo,conteudo,aplicacao,confianca}; senao aprendizado=null.",
    "Se a mensagem atual for entrada e for assunto da empresa, voce pode sugerir resposta curta e natural. Use as memorias validadas quando forem relevantes.",
    "Nunca invente preco, desconto, prazo, medida, disponibilidade ou regra tecnica. Se depender de verificacao humana, a sugestao deve pedir ou encaminhar a informacao sem assumir.",
    "automatico_seguro so pode ser true para resposta informativa simples, sem desconto, negociacao, reclamacao, cobranca sensivel, promessa de prazo, decisao tecnica arriscada ou dado que nao esteja sustentado pelo contexto.",
    "Schema: {classe:'empresa'|'pessoal'|'duvida',setor:string,confianca:number,motivo:string,aprendizado:null|{titulo:string,conteudo:string,aplicacao:string|null,confianca:number},resposta_sugerida:string|null,automatico_seguro:boolean}.",
  ].join("\n");

  const resposta = await aiGatewayCall(
    baseUrl,
    params.gatewayToken,
    `/session/${encodeURIComponent(sessionId)}/message`,
    {
      agent: "atlas-comercial",
      model: { providerID: "freellmapi", modelID: "auto" },
      system,
      parts: [{
        type: "text",
        text: JSON.stringify({
          canal: {
            nome: params.channel.nome || null,
            tipo: params.channel.tipo_conta || null,
            usuario: params.channel.usuario_nome || null,
            pessoal: canalPessoal,
            classificacao_forcada: classificacaoForcada,
          },
          mensagem_atual: {
            direcao: params.fromMe ? "saida" : "entrada",
            texto: textoAtual.slice(0, 3000),
          },
          historico_recente: historico,
          memorias_validadas: (memorias || []).map((m: any) => ({
            escopo: m.escopo,
            titulo: m.titulo,
            conteudo: String(m.conteudo || "").slice(0, 1800),
          })),
        }),
      }],
    },
  );
  const resultado = parseJsonObject(openCodeText(resposta));

  let classe = ["empresa","pessoal","duvida"].includes(String(resultado?.classe))
    ? String(resultado.classe)
    : "duvida";
  if (classificacaoForcada === "empresa" || classificacaoForcada === "pessoal") {
    classe = classificacaoForcada;
  } else if (!canalPessoal && String(params.channel.tipo_conta || "") === "business") {
    classe = "empresa";
  }

  const setor = normalizarSetorIA(canalConfig?.setor_padrao || resultado?.setor);
  const confianca = limiteConfianca(resultado?.confianca, 0);
  const motivo = String(resultado?.motivo || "").trim().slice(0, 600) || null;

  let entradaId: string | null = null;
  let candidatoId: string | null = null;
  const aprendizadoResumo = classe === "empresa"
    ? String(resultado?.aprendizado?.titulo || "").trim().slice(0, 300) || null
    : null;

  if (classe === "empresa" && resultado?.aprendizado) {
    const conhecimento = await criarConhecimentoCandidatoWhatsapp({
      config: params.config,
      channel: params.channel,
      conversation: params.conversation,
      messageRowId: params.messageRowId,
      setor,
      resultado,
    });
    entradaId = conhecimento.entradaId;
    candidatoId = conhecimento.candidatoId;
  }

  const { error: observacaoError } = await db.from("atendimento_whatsapp_ia_observacoes").insert({
    empresa_id: params.config.empresa_id,
    canal_id: params.channel.id,
    conversa_id: params.conversation.id,
    mensagem_id: params.messageRowId,
    classe,
    setor: classe === "empresa" ? setor : null,
    confianca,
    aprendizado_resumo: aprendizadoResumo,
    motivo,
    entrada_aprendizado_id: entradaId,
    candidato_aprendizado_id: candidatoId,
    metadados: {
      canal_tipo: params.channel.tipo_conta || null,
      modo,
      de_mim: params.fromMe,
      conteudo_persistido: classe === "empresa",
    },
  });
  if (observacaoError) throw observacaoError;

  if (params.fromMe || classe !== "empresa" || !["sugerindo","automatico"].includes(modo)) return;
  if (canalConfig?.permitir_sugestoes === false) return;

  const textoSugestao = String(resultado?.resposta_sugerida || "").trim();
  const minSugestao = limiteConfianca(iaConfig.confianca_minima_sugestao, 0.70);
  if (!textoSugestao || confianca < minSugestao) return;

  const { data: sugestao, error: sugestaoError } = await db.from("atendimento_whatsapp_ia_sugestoes").insert({
    empresa_id: params.config.empresa_id,
    canal_id: params.channel.id,
    conversa_id: params.conversation.id,
    mensagem_id: params.messageRowId,
    texto: textoSugestao.slice(0, 5000),
    setor,
    confianca,
    status: "pendente",
    metadados: { automatico_seguro: resultado?.automatico_seguro === true },
  }).select("id").single();
  if (sugestaoError || !sugestao?.id) throw sugestaoError || new Error("Falha ao salvar sugestao.");

  const minAutomatico = limiteConfianca(iaConfig.confianca_minima_automatico, 0.92);
  const automaticoPermitido =
    modo === "automatico" &&
    canalConfig?.permitir_automatico === true &&
    resultado?.automatico_seguro === true &&
    confianca >= minAutomatico;
  if (!automaticoPermitido) return;

  const mensagemId = await enfileirarRespostaAutomaticaWhatsapp({
    config: params.config,
    channel: params.channel,
    conversation: params.conversation,
    suggestionId: sugestao.id,
    texto: textoSugestao,
  });
  await db.from("atendimento_whatsapp_ia_sugestoes").update({
    status: "enviada_automaticamente",
    texto_final: textoSugestao,
    usuario_nome: "Atlas IA",
    decidido_em: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    metadados: { automatico_seguro: true, mensagem_saida_id: mensagemId },
  }).eq("id", sugestao.id);
}

async function processGroupBudgetIntake(
  config: any,
  channel: any,
  conversation: any,
  body: any,
  messageRowId: string,
  text: string,
  now: string,
  gatewayToken: string,
) {
  if (String(body.chatTipo || "") !== "grupo") return null
  const groupJid = String(body.chatJid || "")
  if (!groupJid.endsWith("@g.us")) return null

  const tipoMensagem = atlasMessageType(body.messageType)
  if (tipoMensagem === "sistema" || tipoMensagem === "reacao") return null

  const { data: group } = await db.from("atendimento_whatsapp_grupos")
    .select("id,nome")
    .eq("empresa_id", config.empresa_id)
    .eq("whatsapp_canal_id", channel.id)
    .eq("grupo_jid", groupJid)
    .eq("ativo", true)
    .maybeSingle()
  if (!group) return null
  // Só gera orçamento o grupo que a empresa ligou em WhatsApp › Configurações.
  let { data: automation } = await db.from("atendimento_whatsapp_grupo_automacoes")
    .select("*")
    .eq("empresa_id", config.empresa_id)
    .eq("grupo_id", group.id)
    .eq("tipo", "orcamento")
    .eq("ativo", true)
    .maybeSingle()

  if (!automation) {
    const { data: siblingGroups } = await db.from("atendimento_whatsapp_grupos")
      .select("id")
      .eq("empresa_id", config.empresa_id)
      .eq("grupo_jid", groupJid)
      .eq("ativo", true)

    const siblingIds = (siblingGroups || [])
      .map((item: any) => item.id)
      .filter((id: unknown) => id && id !== group.id)

    if (siblingIds.length) {
      const { data: siblingAutomation } = await db.from("atendimento_whatsapp_grupo_automacoes")
        .select("*")
        .eq("empresa_id", config.empresa_id)
        .eq("tipo", "orcamento")
        .eq("ativo", true)
        .in("grupo_id", siblingIds)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle()
      automation = siblingAutomation || null
    }
  }
  if (!automation) return null

  const participantJid = String(body.participanteJid || body.participanteTelefone || "desconhecido")
  const participantPhone = normalizePhone(body.participanteTelefone || "")
  const participantName = String(body.participanteNome || "").trim() || "Contato encaminhado"
  const comandoPronto = ehComandoPronto(text)
  const comandoAguarde = ehComandoAguarde(text)
  const controle = comandoPronto || comandoAguarde
  const rawLine = controle ? "" : `[${participantName}] ${String(text || "[Mensagem]").trim()}`
  const attachment = body.mediaPath ? {
    mensagem_id: messageRowId,
    whatsapp_message_id: body.whatsappMessageId || null,
    tipo: tipoMensagem,
    nome: body.fileName || null,
    mime_type: body.mimeType ? mediaMime(body.mimeType) : null,
    media_path: body.mediaPath,
    tamanho: Number(body.mediaSize || 0) || null,
  } : null

  // O provedor WhatsApp pode entregar timestamps antigos ou fora de ordem.
  // O minuto é de silêncio medido pelo Atlas ao receber o webhook, nunca pelo
  // timestamp histórico da mensagem (que permanece preservado na conversa).
  const recebidoEm = new Date().toISOString()
  const windowMinutes = Math.max(1, Math.min(120, Number(automation.janela_agregacao_minutos || 1)))
  const cutoff = new Date(new Date(recebidoEm).getTime() - windowMinutes * 60_000).toISOString()

  // A chamada SQL serializa mensagens do mesmo remetente e acrescenta texto,
  // anexos e IDs atomicamente. Evita que webhooks simultâneos abram vários pacotes.
  const { data: intakeRows, error: intakeError } = await db.rpc(
    "atendimento_whatsapp_registrar_mensagem_orcamento",
    {
      p_empresa_id: config.empresa_id,
      p_automacao_id: automation.id,
      p_grupo_id: group.id,
      p_conversa_id: conversation.id,
      p_participante_jid: participantJid,
      p_participante_telefone: participantPhone || null,
      p_participante_nome: participantName,
      p_mensagem_id: body.whatsappMessageId || messageRowId,
      p_raw_line: rawLine,
      p_anexo: attachment,
      p_now: recebidoEm,
      p_cutoff: cutoff,
      p_criar_se_ausente: !comandoPronto,
    },
  )
  if (intakeError) throw intakeError
  const intakeResult = Array.isArray(intakeRows) ? intakeRows[0] : null
  const intakeId = intakeResult?.intake_id ? String(intakeResult.intake_id) : ""
  const appended = intakeResult?.appended === true

  if (!intakeId) {
    return { ignored: true, reason: "pronto_sem_pacote_aberto" }
  }

  if (comandoPronto) {
    if (gatewayToken) executarEmBackground(estruturarIntakeComIA(intakeId, gatewayToken, "pronto", recebidoEm))
    return { intakeId, appended: true, fechamento: "pronto" }
  }

  if (gatewayToken) executarEmBackground(agendarFechamentoIntake(intakeId, gatewayToken, recebidoEm, windowMinutes))
  return {
    intakeId,
    appended,
    aguardandoMais: true,
    comando: comandoAguarde ? "aguarde" : null,
    fechaAposSegundosSemMensagem: windowMinutes * 60,
  }
}

async function groupPrimaryOwner(empresaId: string, channelId: string, groupJid: string | null) {
  if (!groupJid) return null;
  const { data: group } = await db.from("atendimento_whatsapp_grupos")
    .select("id")
    .eq("empresa_id", empresaId)
    .eq("whatsapp_canal_id", channelId)
    .eq("grupo_jid", groupJid)
    .eq("ativo", true)
    .maybeSingle();
  if (!group?.id) return null;

  const now = new Date().toISOString();
  const [{ data: permission }, { data: delegation }, { data: expiredDelegation }] = await Promise.all([
    db.from("atendimento_whatsapp_grupo_permissoes")
      .select("usuario_id,nivel")
      .eq("empresa_id", empresaId)
      .eq("grupo_id", group.id)
      .eq("responsavel_principal", true)
      .neq("nivel", "sem_acesso")
      .maybeSingle(),
    db.from("atendimento_whatsapp_grupo_delegacoes")
      .select("destino_usuario_id,fim_em")
      .eq("empresa_id", empresaId)
      .eq("grupo_id", group.id)
      .eq("ativo", true)
      .lte("inicio_em", now)
      .gt("fim_em", now)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db.from("atendimento_whatsapp_grupo_delegacoes")
      .select("id,destino_usuario_id,fim_em")
      .eq("empresa_id", empresaId)
      .eq("grupo_id", group.id)
      .eq("ativo", true)
      .lte("fim_em", now)
      .order("fim_em", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const userId = delegation?.destino_usuario_id || permission?.usuario_id || null;
  if (!userId) return null;

  return {
    id: userId,
    nome: await userName(userId),
    grupoId: group.id,
    delegacaoFimEm: delegation?.fim_em || null,
    delegacaoExpiradaDestinoId: expiredDelegation?.destino_usuario_id || null,
  };
}

async function conversationForInbound(
  config: any,
  channel: any,
  telefone: string,
  nome: string | null,
  texto: string | null,
  chatTipo = "contato",
  chatJid: string | null = null,
  grupoNome: string | null = null,
  fromMe = false,
) {
  let query = db.from("atendimento_conversas")
    .select("*")
    .eq("empresa_id", config.empresa_id)
    .eq("canal", "whatsapp")
    .eq("whatsapp_canal_id", channel.id);

  query = chatJid
    ? query.eq("whatsapp_chat_jid", chatJid)
    : query.eq("telefone", telefone);

  const { data: existing } = await query
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const isGroup = chatTipo === "grupo";
  // Modo sombra: não altera responsável, não grava conteúdo/identidade em logs.
  // O fluxo legado permanece exatamente igual com a flag desligada.
  if (Deno.env.get("ATLAS_CHAT_ROTEAMENTO_SOMBRA") === "true") {
    const shadow = await avaliarRoteamentoAtlas(db,{
      ativo:true,empresa:config.empresa_id,canal:channel,telefone,jid:chatJid,
      grupo:isGroup,fromMe,existente:existing || null,
      usuarios:Deno.env.get("ATLAS_CHAT_USUARIOS") || "",
      numeros:Deno.env.get("ATLAS_CHAT_NUMEROS_TESTE") || "",
    });
    console.info("Atlas Chat roteamento sombra:",shadow.motivo);
  }

  // Avaliação de comandos @, sem enviar menu, confirmar ou transferir.
  if (Deno.env.get("ATLAS_CHAT_ARROBAS_SOMBRA") === "true") {
    const resultado = await avaliarArrobaEntrada(db,{
      ativo:true,empresa:config.empresa_id,canal:channel,telefone,jid:chatJid,
      grupo:isGroup,fromMe,texto,
      usuarios:Deno.env.get("ATLAS_CHAT_USUARIOS") || "",
      numeros:Deno.env.get("ATLAS_CHAT_NUMEROS_TESTE") || "",
    });
    console.info("Atlas Chat arrobas sombra:",resultado.tipo);
  }

  // Execução experimental restrita a uma origem de homologação explícita.
  // O projeto principal é bloqueado mesmo com configuração indevida.
  if (Deno.env.get("ATLAS_CHAT_ATRIBUICAO_HOMOLOGACAO") === "true") {
    const atribuida = await aplicarVinculoEncerrado(db,{
      ativo:true,empresa:config.empresa_id,canal:channel,telefone,jid:chatJid,
      grupo:isGroup,fromMe,existente:existing || null,
      usuarios:Deno.env.get("ATLAS_CHAT_USUARIOS") || "",
      numeros:Deno.env.get("ATLAS_CHAT_NUMEROS_TESTE") || "",
    },{
      ativo:true,url:Deno.env.get("SUPABASE_URL") || "",
      ref:Deno.env.get("ATLAS_CHAT_REF_HOMOLOGACAO") || "",
    });
    if(atribuida)return atribuida;
  }
  const customer = isGroup ? null : await customerByPhone(config.empresa_id, telefone);

  let ownerId = channel.usuario_id || null;
  let ownerName: string | null = null;
  let sector = null;
  // Usado também para preservar a responsabilidade em conversas já existentes.
  const principal = isGroup ? await groupPrimaryOwner(config.empresa_id, channel.id, chatJid) : null;
  if (isGroup) {
    if (principal?.id) {
      ownerId = principal.id;
      ownerName = principal.nome || null;
    }
  } else if (channel.principal) {
    // Regras antigas continuam inalteradas enquanto a distribuição estiver desligada.
    const { data: distribuicao } = await db
      .from("atendimento_whatsapp_distribuicao")
      .select("usuario_principal_id,ativo")
      .eq("empresa_id", config.empresa_id).maybeSingle();
    if (distribuicao?.ativo && distribuicao.usuario_principal_id) {
      const rule = await routingRule(config.empresa_id, texto);
      ownerId = rule?.usuario_id || distribuicao.usuario_principal_id;
      sector = rule?.setor || config.setor_padrao || null;
    } else if (!ownerId) {
      const rule = await routingRule(config.empresa_id, texto);
      ownerId = rule?.usuario_id || config.usuario_padrao_id || null;
      sector = rule?.setor || config.setor_padrao || null;
    }
  }
  if (!ownerName) ownerName = await userName(ownerId);
  const displayName = isGroup ? (grupoNome || nome || "Grupo WhatsApp") : (nome || customer?.nome || null);

  if (existing) {
    const delegacaoExpiradaDoAtual =
      isGroup &&
      principal?.delegacaoExpiradaDestinoId &&
      existing.responsavel_id === principal.delegacaoExpiradaDestinoId &&
      existing.status !== "em_atendimento";
    const usarPrincipalDoGrupo = isGroup && ownerId && (existing.status === "finalizado" || delegacaoExpiradaDoAtual);
    if (delegacaoExpiradaDoAtual && principal?.grupoId) {
      await db.from("atendimento_whatsapp_grupo_delegacoes").update({
        ativo: false,
        encerrado_em: new Date().toISOString(),
      })
        .eq("empresa_id", config.empresa_id)
        .eq("grupo_id", principal.grupoId)
        .eq("ativo", true)
        .lte("fim_em", new Date().toISOString());
    }
    const keepExistingOwner = usarPrincipalDoGrupo ? ownerId : (existing.responsavel_id || ownerId);
    const keepExistingOwnerName = usarPrincipalDoGrupo
      ? ownerName
      : (existing.responsavel_nome || (
          keepExistingOwner === ownerId ? ownerName : await userName(keepExistingOwner)
        ));
    const { data, error } = await db.from("atendimento_conversas").update({
      // Preserva o nome do Cliente 360 mesmo quando o WhatsApp envia outro nome.
      contato_nome: !isGroup && existing.cliente_id
        ? (customer?.nome || existing.contato_nome || displayName)
        : (displayName || existing.contato_nome || null),
      cliente_id: isGroup ? null : (customer?.id || existing.cliente_id || null),
      whatsapp_canal_id: channel.id,
      whatsapp_numero: channel.numero_declarado,
      whatsapp_chat_tipo: isGroup ? "grupo" : "contato",
      whatsapp_chat_jid: chatJid || existing.whatsapp_chat_jid || null,
      grupo_nome: isGroup ? (grupoNome || displayName) : null,
      ocultar_da_caixa: false,
      responsavel_id: keepExistingOwner,
      responsavel_nome: keepExistingOwnerName,
      setor: existing.setor || sector || null,
      status: "aguardando",
      updated_at: new Date().toISOString(),
    }).eq("id", existing.id).select("*").single();
    if (error) throw error;
    return data;
  }

  const { data, error } = await db.from("atendimento_conversas").insert({
    empresa_id: config.empresa_id,
    canal: "whatsapp",
    telefone,
    contato_nome: displayName,
    cliente_id: isGroup ? null : (customer?.id || null),
    whatsapp_canal_id: channel.id,
    whatsapp_numero: channel.numero_declarado,
    whatsapp_chat_tipo: isGroup ? "grupo" : "contato",
    whatsapp_chat_jid: chatJid || (telefone ? `${telefone}@s.whatsapp.net` : null),
    grupo_nome: isGroup ? (grupoNome || displayName) : null,
    ocultar_da_caixa: false,
    status: "aguardando",
    responsavel_id: ownerId,
    responsavel_nome: ownerName,
    setor: sector,
  }).select("*").single();
  if (error) throw error;
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });

  try {
    const gatewayToken = req.headers.get("x-atlas-gateway-token")?.trim() || "";
    const config = await authenticate(req);
    if (!config) return reply({ error: "Gateway nao autorizado." }, 401);

    const url = new URL(req.url);

    if (gatewayToken) executarEmBackground(processarIntakesVencidos(config, gatewayToken));

    if (req.method === "GET" && url.searchParams.get("mode") === "push-pending") {
      const item = await proximaNotificacaoPush(config);
      return reply({ ok: true, item });
    }

    if (req.method === "GET" && url.searchParams.get("mode") === "channels") {
      const { data, error } = await db
        .from("atendimento_whatsapp_canais")
        .select("id,nome,numero_declarado,numero_conectado,tipo_conta,principal,usuario_id,usuario_nome,ativo,session_slug,gateway_status,conexao_pausada,gateway_reconnect_requested_at,nivel_hierarquia,criado_por,criado_por_nome")
        .eq("empresa_id", config.empresa_id)
        .eq("ativo", true)
        .order("principal", { ascending: false })
        .order("created_at", { ascending: true });
      if (error) throw error;
      // Só o gateway que sabe tratar número de envio o recebe: um antigo copiaria as conversas particulares.
      const envio = url.searchParams.get("envio") === "1" ? await canaisEnvio(db, config.empresa_id) : [];
      return reply({ ok: true, channels: [...(data || []), ...envio] });
    }

    const channelId = url.searchParams.get("channelId") || "";
    if (req.method === "GET") {
      const channel = await getChannel(config.empresa_id, channelId);
      if (!channel) {
        const envio = await canalEnvio(db, config.empresa_id, channelId);
        if (!envio) return reply({ error: "Canal nao encontrado." }, 404);
        if (envio.conexao_pausada === true) return reply({ ok: true, item: null, paused: true });
        return reply({ ok: true, item: await proximoEnvio(db, config.empresa_id, envio.id, MEDIA_BUCKET) });
      }
      if (channel.conexao_pausada === true) return reply({ ok: true, item: null, paused: true });

      const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString();
      await db.from("atendimento_fila_saida").update({
        status: "pendente",
        processando_em: null,
        updated_at: new Date().toISOString(),
      })
        .eq("empresa_id", config.empresa_id)
        .eq("whatsapp_canal_id", channel.id)
        .eq("status", "processando")
        .lt("processando_em", staleBefore);

      const { data: item, error } = await db
        .from("atendimento_fila_saida")
        .select("id,conversa_id,mensagem_id,telefone,tipo,texto,payload,tentativas,created_at")
        .eq("empresa_id", config.empresa_id)
        .eq("whatsapp_canal_id", channel.id)
        .eq("status", "pendente")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      // Avisos à equipe só saem quando não há mensagem de cliente esperando.
      if (!item) return reply({ ok: true, item: channel.principal === true ? await proximoEnvio(db, config.empresa_id, channel.id, MEDIA_BUCKET) : null });

      const { error: lockError } = await db.from("atendimento_fila_saida").update({
        status: "processando",
        tentativas: Number(item.tentativas || 0) + 1,
        processando_em: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", item.id).eq("status", "pendente");
      if (lockError) throw lockError;

      const payload = item.payload && typeof item.payload === "object"
        ? { ...item.payload } as Record<string, unknown>
        : {};
      const mediaPath = typeof payload.mediaPath === "string" ? payload.mediaPath : "";
      if (mediaPath) {
        const { data: signed, error: signedError } = await db.storage
          .from(MEDIA_BUCKET)
          .createSignedUrl(mediaPath, 10 * 60);
        if (signedError || !signed?.signedUrl) {
          await db.from("atendimento_fila_saida").update({
            status: "erro",
            erro: signedError?.message || "Falha ao gerar URL temporaria da midia.",
            updated_at: new Date().toISOString(),
          }).eq("id", item.id);
          throw signedError || new Error("Falha ao gerar URL temporaria da midia.");
        }
        payload.mediaUrl = signed.signedUrl;
      }

      return reply({ ok: true, item: { ...item, payload } });
    }

    if (req.method !== "POST") return reply({ error: "Metodo invalido." }, 405);
    const body = await req.json();
    const type = String(body?.type || "");

    if (type === "push_sent") {
      const resultado = await confirmarNotificacaoPush(config, body);
      return reply(resultado);
    }

    const bodyChannelId = String(body?.channelId || "");
    const channel = await getChannel(config.empresa_id, bodyChannelId);
    const envio = channel ? null : await canalEnvio(db, config.empresa_id, bodyChannelId);
    if (envio) { const r = await eventoEnvio(db, envio, body); return reply(r.corpo, r.status || 200); }
    if (!channel) return reply({ error: "Canal nao encontrado." }, 404);
    if (channel.conexao_pausada === true) {
      // Respeitar desconexão manual mesmo se um gateway antigo ainda estiver ativo.
      if (type === "state") return reply({ ok: true, accepted: false, paused: true, status: "paused" });
      return reply({ error: "Canal desconectado manualmente no Atlas." }, 409);
    }

    if (type === "contacts_sync") {
      const result = await syncContacts(config, channel, body.contacts || []);
      return reply({ ok: true, ...result });
    }

    if (type === "groups_sync") {
      const result = await syncGroups(config, channel, body.groups || []);
      return reply({ ok: true, ...result });
    }

    if (type === "chats_sync") {
      const result = await syncChats(config, channel, body.chats || []);
      return reply({ ok: true, ...result });
    }

    if (type === "history_messages_sync") {
      const result = await syncHistoryMessages(config, channel, body.messages || [], gatewayToken);
      return reply({ ok: true, ...result });
    }

    if (type === "media_prepare") {
      const { mime, size } = validateMedia(body.mimeType, body.size);
      const name = safeFileName(body.fileName || `midia-${Date.now()}`);
      const month = new Date().toISOString().slice(0, 7);
      const reference = safeFileName(body.whatsappMessageId || channel.id);
      const path = `${config.empresa_id}/entrada/${month}/${reference}/${crypto.randomUUID()}-${name}`;

      const { data, error } = await db.storage
        .from(MEDIA_BUCKET)
        .createSignedUploadUrl(path);
      if (error || !data?.token) throw error || new Error("Falha ao preparar upload da midia.");

      return reply({
        ok: true,
        path,
        token: data.token,
        signedUrl: data.signedUrl,
        mimeType: mime,
        size,
      });
    }

    if (type === "state") {
      const now = new Date().toISOString();
      const connectedNumber = body.connectedJid ? phoneFromJid(body.connectedJid) : null;
      const declared = normalizePhone(channel.numero_declarado);
      const mismatch = body.status === "connected" &&
        connectedNumber &&
        declared &&
        connectedNumber !== declared;
      const status = mismatch ? "mismatch" : String(body.status || "offline");

      const payload: Record<string, unknown> = {
        gateway_status: status,
        gateway_last_seen_at: now,
        gateway_device_name: body.deviceName || channel.gateway_device_name || "Atlas One Gateway",
        updated_at: now,
      };
      if (status === "qr") {
        payload.gateway_qr_data_url = body.qrDataUrl || null;
        payload.gateway_qr_updated_at = now;
      }
      if (body.status === "connected") {
        payload.gateway_qr_data_url = null;
        payload.gateway_connected_jid = body.connectedJid || null;
        payload.numero_conectado = connectedNumber || null;
        if (!declared && connectedNumber) payload.numero_declarado = connectedNumber;
      }

      const { error } = await db
        .from("atendimento_whatsapp_canais")
        .update(payload)
        .eq("id", channel.id);
      if (error) throw error;

      return reply({
        ok: true,
        accepted: !mismatch,
        status,
        expectedNumber: declared || null,
        connectedNumber,
      });
    }

    if (type === "inbound") {
      const remoteJid = String(body?.payload?.remoteJid || "");
      if (remoteJid === "status@broadcast" || remoteJid.endsWith("@broadcast") || remoteJid.endsWith("@newsletter")) {
        return reply({ ok: true, ignored: true, reason: "broadcast" });
      }

      const chatTipo = String(body.chatTipo || "contato") === "grupo" ? "grupo" : "contato";
      const chatJid = String(body.chatJid || "").trim() || null;
      const telefone = normalizePhone(body.telefone);
      if (!telefone && chatTipo !== "grupo") return reply({ error: "Telefone invalido." }, 400);

      if (body.whatsappMessageId) {
        const { data: duplicate } = await db
          .from("atendimento_mensagens")
          .select("id")
          .eq("empresa_id", config.empresa_id)
          .eq("whatsapp_message_id", body.whatsappMessageId)
          .maybeSingle();
        if (duplicate) return reply({ ok: true, duplicate: true });
      }
      const equipe = await entradaEquipe(db, config.empresa_id, channel, telefone || "", body);
      if (equipe) return reply({ ok: true, equipe });

      const conversation = await conversationForInbound(
        config,
        channel,
        telefone || digits(chatJid || "") || "0",
        body.contatoNome || null,
        body.texto || null,
        chatTipo,
        chatJid,
        body.grupoNome || null,
        body.fromMe === true,
      );
      const session = await openSession(conversation);
      const now = body.timestamp || new Date().toISOString();
      const text = body.texto || "[Mensagem]";
      const fromMe = body.fromMe === true;

      const { data: messageRow, error: msgError } = await db.from("atendimento_mensagens").insert({
        empresa_id: config.empresa_id,
        conversa_id: conversation.id,
        sessao_id: session?.id || null,
        direcao: fromMe ? "saida" : "entrada",
        tipo: atlasMessageType(body.messageType),
        texto: text,
        media_url: body.mediaPath || null,
        mime_type: body.mimeType ? mediaMime(body.mimeType) : null,
        whatsapp_message_id: body.whatsappMessageId || null,
        provider_timestamp: now,
        payload: {
          transporte: "qr_gateway",
          whatsapp_canal_id: channel.id,
          whatsapp_numero: channel.numero_declarado,
          fileName: body.fileName || null,
          mediaSize: Number(body.mediaSize || 0) || null,
          ...(body.payload || {}),
        },
      }).select("id").single();
      if (msgError) throw msgError;

      const conversaUpdate: Record<string, unknown> = {
        ultimo_preview: text,
        ultima_mensagem_em: now,
        status: fromMe
          ? (conversation.responsavel_id ? "em_atendimento" : conversation.status || "aguardando")
          : "aguardando",
        updated_at: new Date().toISOString(),
      };
      if (fromMe) {
        conversaUpdate.ultima_saida_em = now;
        conversaUpdate.nao_lidas = 0;
      } else {
        conversaUpdate.nao_lidas = Number(conversation.nao_lidas || 0) + 1;
        conversaUpdate.ultima_entrada_em = now;
      }
      const { error: convError } = await db.from("atendimento_conversas")
        .update(conversaUpdate)
        .eq("id", conversation.id);
      if (convError) throw convError;

      // Apenas comando inicial em texto recebido pelo canal principal.
      // O RPC confere mensagem persistida, empresa, identidade, autorização,
      // destino, propriedade atual e idempotência; o legado fica intacto.
      let atlasDireto = false;
      if (!fromMe && chatTipo === "contato" && channel.principal === true &&
          atlasMessageType(body.messageType) === "texto" &&
          /^@[a-z][a-z0-9_]{1,29}(?:\s|$)/i.test(String(text).trim())) {
        try {
          const { data: destino, error: erroDireto } = await db.rpc("atlas_chat_direcionar_arroba", {
            p_empresa: config.empresa_id, p_canal: channel.id,
            p_mensagem: messageRow.id, p_anterior: conversation.responsavel_id || null,
          });
          if (erroDireto) {
            console.warn("Atlas Chat: direcionamento indisponível; fluxo legado mantido.");
          } else if (destino && typeof destino.id === "string" && typeof destino.nome === "string") {
            conversation.responsavel_id = destino.id;
            conversation.responsavel_nome = destino.nome;
            atlasDireto = true;
          }
        } catch {
          console.warn("Atlas Chat: direcionamento indisponível; fluxo legado mantido.");
        }
      }

      if (gatewayToken && !atlasDireto) {
        executarEmBackground(processarAssistenteWhatsapp({
          config, channel, conversation, body,
          messageRowId: messageRow.id,
          text, fromMe, gatewayToken,
        }));
      }

      const intake = await processGroupBudgetIntake(
        config,
        channel,
        conversation,
        body,
        messageRow.id,
        text,
        now,
        gatewayToken,
      );

      if (!fromMe) {
        await notificarMensagemWhatsApp(config, channel, conversation, body, text, atlasDireto);
      }

      await appendEvent(
        config.empresa_id,
        conversation.id,
        fromMe ? "mensagem_enviada_dispositivo_qr" : "mensagem_recebida_qr",
        {
          whatsapp_message_id: body.whatsappMessageId || null,
          tipo: body.messageType || "text",
          whatsapp_canal_id: channel.id,
          whatsapp_numero: channel.numero_declarado,
        },
        session?.id || null,
      );

      return reply({
        ok: true,
        duplicate: false,
        conversaId: conversation.id,
        intake: intake || null,
      });
    }

    if (type === "sent") {
      const { data: queue, error: queueReadError } = await db
        .from("atendimento_fila_saida")
        .select("id,conversa_id,mensagem_id,whatsapp_canal_id")
        .eq("id", body.filaId)
        .eq("empresa_id", config.empresa_id)
        .eq("whatsapp_canal_id", channel.id)
        .maybeSingle();
      if (queueReadError) throw queueReadError;
      if (!queue) {
        if (await confirmarEnvio(db, config.empresa_id, channel.id, body)) return reply({ ok: true });
        return reply({ error: "Item da fila nao encontrado." }, 404);
      }

      const success = body.sucesso === true;
      const now = new Date().toISOString();
      const { error: queueError } = await db.from("atendimento_fila_saida").update({
        status: success ? "enviado" : "erro",
        erro: success ? null : (body.erro || "Falha no envio pelo gateway."),
        enviado_em: success ? now : null,
        updated_at: now,
      }).eq("id", queue.id);
      if (queueError) throw queueError;

      if (success && queue.mensagem_id) {
        await db.from("atendimento_mensagens").update({
          whatsapp_message_id: body.whatsappMessageId || null,
          provider_timestamp: now,
        })
          .eq("id", queue.mensagem_id)
          .eq("empresa_id", config.empresa_id);
      }

      await appendEvent(
        config.empresa_id,
        queue.conversa_id,
        success ? "mensagem_enviada_qr" : "mensagem_erro_qr",
        {
          fila_id: queue.id,
          mensagem_id: queue.mensagem_id,
          whatsapp_message_id: body.whatsappMessageId || null,
          whatsapp_canal_id: channel.id,
          erro: body.erro || null,
        },
      );
      return reply({ ok: true });
    }

    return reply({ error: "Evento invalido." }, 400);
  } catch (error) {
    console.error(error);
    return reply(
      { error: error instanceof Error ? error.message : "Falha no gateway." },
      500,
    );
  }
});
