// Live check of the online PDF search behind the chat's find_documents tool.
// Reads the search keys from .polymatica/.env in the current workspace, if present.
// Usage: cd app && npm run build:electron && node scripts/document-search.mjs "advaita vedanta"
// Narrow the sources with SOURCES, e.g. SOURCES=papers or SOURCES=archive,web.
import { readFileSync } from 'node:fs';
import { searchOnlineDocuments } from '../dist-electron/electron/documentSearch.js';

const query = process.argv.slice(2).join(' ') || 'advaita vedanta';

function envFromWorkspace() {
  const candidates = ['.polymatica/.env', '.daedalus/.env'];
  const envPath = candidates.find((candidate) => {
    try {
      readFileSync(candidate);
      return true;
    } catch {
      return false;
    }
  });
  if (!envPath) return {};
  try {
    const text = readFileSync(envPath, 'utf8');
    const env = {};
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const at = trimmed.indexOf('=');
      if (at < 0) continue;
      env[trimmed.slice(0, at).trim()] = trimmed.slice(at + 1);
    }
    return env;
  } catch {
    return {};
  }
}

/** SOURCES=archive,papers,web checks only the named ones. Absent means all. */
function sourcesFromEnv() {
  const only = (process.env.SOURCES ?? '').trim();
  if (!only) return undefined;
  const named = only.split(',').map((entry) => entry.trim().toLowerCase());
  return {
    internetArchive: named.includes('archive'),
    scientificPapers: named.includes('papers'),
    internetSearch: named.includes('web'),
  };
}

const sources = sourcesFromEnv();
const outcome = await searchOnlineDocuments({ query, env: envFromWorkspace(), sources });
console.log(`query: ${query}`);
console.log(`sources: ${sources ? Object.entries(sources).filter(([, on]) => on).map(([id]) => id).join(', ') || '(none)' : 'all'}`);
console.log(`providers: ${outcome.providers.join(', ') || '(none)'}`);
console.log(`documents: ${outcome.documents.length}`);
for (const doc of outcome.documents) {
  console.log(`- ${doc.title} [${doc.source}] ${doc.url}`);
}
if (outcome.note) console.log(`note: ${outcome.note}`);
