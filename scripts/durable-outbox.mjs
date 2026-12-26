import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

// Fila duravel apenas para eventos de recebimento/sincronizacao.
// Nunca guarda tokens, cookies ou credenciais.
export function createDurableSender({ folder, deliver, logger = console, maxBatch = 40 }) {
  if (!folder || typeof deliver !== 'function') throw new Error('Configuracao incompleta da fila.')
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 })
  fs.chmodSync(folder, 0o700)
  const active = new Set()
  let draining = false
  let lastFailureLogAt = 0

  const queuePath = (query, options) => {
    const digest = crypto.createHash('sha256')
      .update(String(query || ''))
      .update('\0')
      .update(String(options.body || ''))
      .digest('hex')
    return path.join(folder, digest + '.json')
  }

  const preserve = (query, options) => {
    const file = queuePath(query, options)
    if (!fs.existsSync(file)) {
      const temporary = file + '.' + process.pid + '.' + crypto.randomBytes(5).toString('hex') + '.tmp'
      try {
        fs.writeFileSync(temporary, JSON.stringify({ query, options, savedAt: new Date().toISOString() }), {
          flag: 'wx', mode: 0o600,
        })
        fs.renameSync(temporary, file)
      } finally {
        if (fs.existsSync(temporary)) fs.unlinkSync(temporary)
      }
    }
    return file
  }

  async function send(query, options) {
    const file = preserve(query, options)
    if (active.has(file)) return { ok: true, queued: true }
    active.add(file)
    try {
      const result = await deliver(query, options)
      fs.rmSync(file, { force: true })
      return result
    } finally {
      active.delete(file)
    }
  }

  async function drain() {
    if (draining) return { delivered: 0, busy: true }
    draining = true
    let delivered = 0
    let failed = 0
    try {
      const files = fs.readdirSync(folder)
        .filter(name => name.endsWith('.json'))
        .map(name => {
          const file = path.join(folder, name)
          return { file, modified: fs.statSync(file).mtimeMs }
        })
        .sort((a, b) => a.modified - b.modified)
        .slice(0, maxBatch)
      for (const { file } of files) {
        if (active.has(file) || !fs.existsSync(file)) continue
        active.add(file)
        try {
          const item = JSON.parse(fs.readFileSync(file, 'utf8'))
          if (!item || !item.options || typeof item.options.body !== 'string') {
            throw new Error('Item de reenvio malformado.')
          }
          await deliver(item.query || '', item.options)
          fs.rmSync(file, { force: true })
          delivered++
        } catch (error) {
          failed++
          if (Date.now() - lastFailureLogAt > 60_000) {
            lastFailureLogAt = Date.now()
            logger.error('[gateway] reenvio pendente:', error instanceof Error ? error.message : String(error))
          }
          break // Sem inundar o backend quando ele estiver indisponivel.
        } finally {
          active.delete(file)
        }
      }
    } finally {
      draining = false
    }
    return { delivered, failed }
  }

  function pendingCount() {
    return fs.readdirSync(folder).filter(name => name.endsWith('.json')).length
  }

  return { send, drain, pendingCount }
}
