import fs from 'node:fs'
import path from 'node:path'
import { LLM_PROVIDER_SEED, providerIsConfigured, type LLMProviderConfig } from '../shared/types'

const ENV_VARS = [
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'AZURE_OPENAI_API_KEY',
  'AZURE_OPENAI_ENDPOINT',
  'AZURE_OPENAI_DEPLOYMENT',
  'AZURE_OPENAI_API_VERSION',
  'GOOGLE_API_KEY',
  'DEEPSEEK_API_KEY',
] as const

export function readEnvFile(envPath: string): Record<string, string> {
  if (!fs.existsSync(envPath)) return {}
  const out: Record<string, string> = {}
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const i = t.indexOf('=')
    if (i < 0) continue
    out[t.slice(0, i).trim()] = t.slice(i + 1)
  }
  return out
}

export function writeEnvFile(envPath: string, patch: Record<string, string>) {
  const current = readEnvFile(envPath)
  const next = { ...current, ...patch }
  const lines = ENV_VARS.map((key) => `${key}=${next[key] ?? ''}`)
  fs.mkdirSync(path.dirname(envPath), { recursive: true })
  fs.writeFileSync(envPath, lines.join('\n') + '\n')
}

export function providersFromEnv(envPath: string): LLMProviderConfig[] {
  const values = readEnvFile(envPath)
  return LLM_PROVIDER_SEED.map((p) => {
    const apiKey = values[p.envVar] ?? ''
    const next: LLMProviderConfig = {
      ...p,
      apiKey,
      enabled: false,
    }
    if (p.kind === 'azure') {
      next.endpoint = values[p.endpointEnvVar ?? ''] ?? ''
      next.deployment = values[p.deploymentEnvVar ?? ''] ?? ''
      next.apiVersion = values[p.apiVersionEnvVar ?? ''] || '2024-10-21'
    }
    return { ...next, enabled: providerIsConfigured(next) }
  })
}

export function configuredProviderIds(envPath: string): string[] {
  return providersFromEnv(envPath)
    .filter((p) => p.enabled)
    .map((p) => p.id)
}