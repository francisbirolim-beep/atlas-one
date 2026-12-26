// Número "só para enviar" e WhatsApp particular da equipe. As regras ficam no banco (atlas_envio_* e atlas_zap_*).
// O que chega a esse número nunca é gravado nem registrado em log aqui: só passa a resposta a algo que o Atlas mandou.
const CAMPOS = "id,empresa_id,nome,usuario_id,ativo,conexao_pausada,session_slug,numero_conectado,gateway_status,gateway_reconnect_requested_at";
const so = (v: unknown) => String(v || "").replace(/\D/g, "");

export async function canaisEnvio(db: any, empresa: string) {
  const { data, error } = await db.from("whatsapp_canais_envio").select(CAMPOS).eq("empresa_id", empresa).eq("ativo", true);
  // Site ou banco ainda sem a mudança: o atendimento segue normal.
  return error ? [] : (data || []).map((c: any) => ({ ...c, somente_envio: true, principal: false, numero_declarado: c.numero_conectado }));
}
export async function canalEnvio(db: any, empresa: string, id: string) {
  if (!id) return null;
  const { data, error } = await db.from("whatsapp_canais_envio").select(CAMPOS).eq("empresa_id", empresa).eq("id", id).eq("ativo", true).maybeSingle();
  return error ? null : data;
}
export async function proximoEnvio(db: any, empresa: string, canal: string, bucket: string) {
  const { data: item, error } = await db.rpc("atlas_envio_proximo", { p_empresa: empresa, p_canal: canal });
  if (error || !item) return null;
  if (!item.payload?.mediaPath) return item;
  const { data: url } = await db.storage.from(bucket).createSignedUrl(item.payload.mediaPath, 600);
  if (url?.signedUrl) return { ...item, payload: { ...item.payload, mediaUrl: url.signedUrl } };
  await confirmarEnvio(db, empresa, canal, { filaId: item.id, sucesso: false, erro: "Arquivo indisponível." });
  return null;
}
export async function confirmarEnvio(db: any, empresa: string, canal: string, b: any) {
  const { data } = await db.rpc("atlas_envio_confirmar", { p_empresa: empresa, p_canal: canal, p_id: b.filaId, p_ok: b.sucesso === true, p_whatsapp_id: b.whatsappMessageId || null, p_erro: b.erro || null });
  return data === true;
}
/** Eventos aceitos de um número só de envio. O resto é recusado sem ler o conteúdo. */
export async function eventoEnvio(db: any, canal: any, b: any): Promise<{ status?: number; corpo: Record<string, unknown> }> {
  const E = canal.empresa_id, tipo = String(b?.type || "");
  if (canal.conexao_pausada === true) return tipo === "state" ? { corpo: { ok: true, accepted: false, paused: true, status: "paused" } } : { status: 409, corpo: { error: "Canal desconectado manualmente no Atlas." } };
  if (tipo === "state") {
    const agora = new Date().toISOString(), numero = b.status === "connected" ? so(String(b.connectedJid || "").split(/[:@]/)[0]) : "";
    let errado = false;
    if (numero) {
      // Um número de atendimento não pode virar número de envio: as conversas sumiriam da central.
      const { data } = await db.from("atendimento_whatsapp_canais").select("numero_declarado,numero_conectado").eq("empresa_id", E).eq("ativo", true);
      errado = (data || []).some((c: any) => [c.numero_declarado, c.numero_conectado].some((n) => n && so(n).slice(-8) === numero.slice(-8)))
        || !!canal.numero_conectado && canal.numero_conectado !== numero;
    }
    const status = errado ? "mismatch" : String(b.status || "offline");
    const { error } = await db.from("whatsapp_canais_envio").update({
      gateway_status: status, gateway_last_seen_at: agora, updated_at: agora,
      ...(status === "qr" ? { gateway_qr_data_url: b.qrDataUrl || null, gateway_qr_updated_at: agora } : { gateway_qr_data_url: null }),
      ...(numero && !errado ? { numero_conectado: numero } : {}),
    }).eq("id", canal.id);
    if (error) throw error;
    return { corpo: { ok: true, accepted: !errado, status, expectedNumber: canal.numero_conectado || null, connectedNumber: numero || null } };
  }
  if (tipo === "sent") return await confirmarEnvio(db, E, canal.id, b) ? { corpo: { ok: true } } : { status: 404, corpo: { error: "Item da fila nao encontrado." } };
  if (tipo === "envio_proprio" || tipo === "envio_resposta") {
    const { data, error } = tipo === "envio_proprio"
      ? await db.rpc("atlas_zap_proprio", { p_empresa: E, p_canal: canal.id, p_whatsapp_id: String(b.whatsappMessageId || ""), p_texto: String(b.texto || "") })
      : await db.rpc("atlas_zap_resposta", { p_empresa: E, p_canal: canal.id, p_telefone: so(b.telefone), p_whatsapp_id: String(b.whatsappMessageId || ""), p_citada: String(b.citada || ""), p_texto: String(b.texto || "") });
    return { corpo: { ok: true, resultado: error ? "indisponivel" : data } };
  }
  return { corpo: { ok: true, ignored: true, reason: "somente_envio" } };
}

const naoAplicada = (e: any) => e?.code === "PGRST202" || e?.code === "42883";
/** Mensagem que chegou ao número principal e é da equipe, não de cliente. null = segue para o atendimento. */
export async function entradaEquipe(db: any, empresa: string, canal: any, telefone: string, b: any): Promise<string | null> {
  if (canal.principal !== true || b.fromMe === true || b.chatTipo === "grupo" || !b.whatsappMessageId) return null;
  const { data, error } = await db.rpc("atlas_zap_principal", { p_empresa: empresa, p_canal: canal.id, p_telefone: telefone, p_jid: b.chatJid || null, p_whatsapp_id: b.whatsappMessageId, p_tipo: String(b.messageType || "text"), p_texto: b.texto || "", p_citada: b.payload?.citada || b.payload?.reactionKey?.id || null });
  if (error && !naoAplicada(error)) console.warn("atlas_zap_principal indisponível; segue para o atendimento.");
  return error ? null : data;
}
/** Do histórico do número principal, o que não deve virar conversa de cliente. */
export async function foraDoAtendimento(db: any, empresa: string, canal: any, msgs: any[]): Promise<Set<string>> {
  const itens = msgs.filter((m) => m.chatTipo !== "grupo").map((m) => ({ id: m.whatsappMessageId, telefone: m.telefone, jid: m.chatJid, fromMe: m.fromMe, tipo: m.messageType, texto: m.texto, citada: m.payload?.citada || m.payload?.reactionKey?.id || null, em: m.timestamp }));
  if (canal.principal !== true || !itens.length) return new Set();
  const { data, error } = await db.rpc("atlas_zap_historico", { p_empresa: empresa, p_canal: canal.id, p_itens: itens });
  return new Set(error ? [] : data || []);
}
