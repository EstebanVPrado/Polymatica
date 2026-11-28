import fs from 'node:fs'
import path from 'node:path'
import { modelSettingsFromEnv, type WorkspaceModelSettings } from '../shared/models'
import { LLM_PROVIDER_SEED, providerIsConfigured, type LLMProviderConfig } from '../shared/types'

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

/**
 * Updates the keys in `patch` and leaves every other line, including comments,
 * as it is. A null value removes the key.
 */
export function writeEnvFile(envPath: string, patch: Record<string, string | null>) {
  const source = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : ''
  const next: string[] = []
  const seen = new Set<string>()
  for (const line of source.split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) {
      next.push(line)
      continue
    }
    const i = t.indexOf('=')
    if (i < 0) {
      next.push(line)
      continue
    }
    const key = t.slice(0, i).trim()
    if (!(key in patch)) {
      next.push(line)
      continue
    }
    seen.add(key)
    const value = patch[key]
    if (value !== null) next.push(`${key}=${value}`)
  }
  for (const [key, value] of Object.entries(patch)) {
    if (seen.has(key) || value === null) continue
    next.push(`${key}=${value}`)
  }
  while (next.length > 0 && next[next.length - 1] === '') next.pop()
  fs.mkdirSync(path.dirname(envPath), { recursive: true })
  fs.writeFileSync(envPath, next.length > 0 ? next.join('\n') + '\n' : '')
}

export function readWorkspaceModelSettings(envPath: string): WorkspaceModelSettings {
  return modelSettingsFromEnv(readEnvFile(envPath))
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
