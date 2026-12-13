# Certificado A1 — protótipo técnico isolado

**Não habilitado.** Nenhuma rota, upload, gravação, migração, segredo, provedor de chaves ou integração fiscal foi configurada. Teste exclusivamente com PKCS#12 autofirmado fictício gerado em diretório temporário e removido ao final. Nenhum certificado ou credencial real acessado.

## Implementado e testado
- Abertura estrutural do PKCS#12 pelo TLS do Node, com limites de tamanho e senha; não certifica titular, confiança, validade, revogação, tipo ICP-Brasil ou autorização.
- Envelope AES-256-GCM, nonce aleatório de 96 bits, tag de 128 bits, versão e identificador de chave autenticados. AAD separa empresa e certificado; rejeita troca de contexto, chave, tag, nonce, ciphertext e algoritmo. Chave de 256 bits injetada; não existe chave fixa no código.
- Material somente devolvido ao chamador interno após autenticação completa. Buffers temporários limpos quando possível; a linguagem/runtime não garante eliminação de todas as cópias (inclusive passphrase e estado TLS). Nenhuma devolução de material a cliente HTTP prevista.
- Referências técnicas: https://nodejs.org/docs/latest-v24.x/api/crypto.html e https://nodejs.org/docs/latest-v24.x/api/tls.html.

## Gates obrigatórios antes de habilitar o upload real
1. Definir provedor de gerenciamento de chaves separado do Storage, com identidade do servidor e acesso mínimo, chaves por versão, rotação, recuperação e revogação. Preferir KMS com chave de dados por envelope; não reutilizar chave de recibos nem armazenar chave junto ao material cifrado. Não contratar serviço ou configurar chave real nesta etapa.
2. Definir armazenamento privado exclusivo, sem leitura/gravação direta por anon/authenticated; autorização servidor com tenant obtido da sessão validada. Política de retenção, exclusão, substituição, recuperação e revisão de backups.
3. Validar cadeia ICP-Brasil com âncoras oficiais, correspondência titular/CNPJ e chave privada, período de validade, usos, revogação, procuração e escopo. O teste local atual não substitui qualquer desses itens.
4. Exigir Master autorizado, reautenticação recente e confirmação de titular; limite de tentativas e tamanho, sem logs de corpo/senha, sem localStorage, sem anexos de chat/email, sem download ou devolução de PFX/senha. Auditoria apenas de metadados não sensíveis.
5. Testar isolamento no banco/Storage, chave ausente, revogada ou incorreta, concorrência, falhas, rotação, recuperação, revogação, navegação e segurança por especialista independente. Usar ambiente separado sem credenciais de produção.
6. Somente depois do aceite, criar formulário seguro e integrar consultas fiscais com endpoints oficiais homologados, exclusivamente leitura e autorização do representante legal. Não emitir NF, assinar documentos ou transmitir obrigações automaticamente.
