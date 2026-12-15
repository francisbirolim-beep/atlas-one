import { supabaseAdmin } from './supabaseAdmin'
import { gzipSync, gunzipSync } from 'zlib'
import { TABELAS_BACKUP } from './backup'

// Codigo de servidor (usa a chave admin, nunca importar em componentes 'use client').

async function buscarTodasLinhas(tabela: string): Promise<any[]> {
    const linhas: any[] = []
        let from = 0
    // Paginas pequenas nas tabelas largas (orcamentos tem ~20KB/linha): o Supabase
    // aplica statement_timeout de 8s e ler tudo de uma vez estourava o limite.
    const tamanhoPagina = tabela === 'orcamentos' ? 40 : 500
    while (true) {
          const { data, error } = await supabaseAdmin
            .from(tabela)
            .select('*')
            .order('id', { ascending: true })
            .range(from, from + tamanhoPagina - 1)
          if (error) throw new Error(`Erro ao ler ${tabela}: ${error.message}`)
          if (!data || data.length === 0) break
          linhas.push(...data)
          if (data.length < tamanhoPagina) break
          from += tamanhoPagina
    }
    return linhas
}

export async function capturarSnapshot(): Promise<{
    tabelas: Record<string, any[]>
    resumo: Record<string, number>
}> {
    const tabelas: Record<string, any[]> = {}
        const resumo: Record<string, number> = {}
            for (const tabela of TABELAS_BACKUP) {
                  const linhas = await buscarTodasLinhas(tabela)
                  tabelas[tabela] = linhas
                  resumo[tabela] = linhas.length
            }
    return { tabelas, resumo }
}

export async function salvarBackup(
    tipo: 'manual' | 'automatico' | 'pre_restauracao',
    criadoPorNome: string | null
  ) {
    const { tabelas, resumo } = await capturarSnapshot()
    // Snapshot compactado (gzip+base64) em tabelas_gz; tabelas fica '{}' (coluna NOT NULL).
    // Evita estourar o statement_timeout ao gravar jsonb grande.
    const tabelas_gz = gzipSync(Buffer.from(JSON.stringify(tabelas), 'utf-8')).toString('base64')
    const { data, error } = await supabaseAdmin
      .from('backups')
      .insert({ empresa_id: null, tipo, criado_por_nome: criadoPorNome, tabelas: {}, tabelas_gz, resumo })
      .select('id, created_at, tipo, resumo')
      .single()
    if (error) throw new Error(`Erro ao salvar backup: ${error.message}`)
    if (tipo === 'automatico') await podarBackupsAutomaticos(30)
    return data
}

// Retencao: mantem os N backups automaticos mais recentes. Manuais, de
// pre-restauracao e de recuperacao nunca sao apagados. Falha aqui nao invalida o backup.
async function podarBackupsAutomaticos(manter: number) {
    try {
          const { data } = await supabaseAdmin
            .from('backups')
            .select('id')
            .eq('tipo', 'automatico')
            .order('created_at', { ascending: false })
            .range(manter, manter + 200)
          const ids = (data || []).map((b: any) => b.id)
          if (ids.length) await supabaseAdmin.from('backups').delete().in('id', ids)
    } catch (e: any) {
          console.error('[backup] falha ao podar antigos:', e?.message || e)
    }
}

// Restaura os dados de um backup: apaga as linhas atuais (na ordem inversa,
// filhas antes das pais) e insere de volta os dados salvos (pais antes das filhas).
export async function restaurarSnapshot(tabelas: Record<string, any[]>) {
    const ordemExclusao = [...TABELAS_BACKUP].reverse()

  for (const tabela of ordemExclusao) {
        const { error } = await supabaseAdmin
          .from(tabela)
          .delete()
          .not('id', 'is', null) // condicao sempre verdadeira, necessaria pro Supabase aceitar delete em massa
      if (error) throw new Error(`Erro ao limpar ${tabela} antes de restaurar: ${error.message}`)
  }

  for (const tabela of TABELAS_BACKUP) {
        const linhas = tabelas[tabela] || []
              if (linhas.length === 0) continue
        const tamanhoLote = 500
        for (let i = 0; i < linhas.length; i += tamanhoLote) {
                const lote = linhas.slice(i, i + tamanhoLote)
                const { error } = await supabaseAdmin.from(tabela).insert(lote)
                if (error) throw new Error(`Erro ao restaurar ${tabela}: ${error.message}`)
        }
  }
}

// Le o snapshot de um registro de backup (formato novo gzip ou antigo jsonb).
export function lerTabelasDoBackup(backup: { tabelas?: any; tabelas_gz?: string | null }): Record<string, any[]> {
    if (backup.tabelas_gz) {
          return JSON.parse(gunzipSync(Buffer.from(backup.tabelas_gz, 'base64')).toString('utf-8'))
    }
    return (backup.tabelas || {}) as Record<string, any[]>
}
