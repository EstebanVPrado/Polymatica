// Live check of the online PDF search behind the chat's find_documents tool.
// Reads the search keys from .daedalus/.env in the current workspace, if present.
// Usage: cd app && npm run build:electron && node scripts/document-search.mjs "advaita vedanta"
import { readFileSync } from 'node:fs';
import { searchOnlineDocuments } from '../dist-electron/electron/documentSearch.js';

const query = process.argv.slice(2).join(' ') || 'advaita vedanta';

function envFromWorkspace() {
  try {
    const text = readFileSync('.daedalus/.env', 'utf8');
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

const outcome = await searchOnlineDocuments({ query, env: envFromWorkspace() });
console.log(`query: ${query}`);
console.log(`providers: ${outcome.providers.join(', ') || '(none)'}`);
console.log(`documents: ${outcome.documents.length}`);
for (const doc of outcome.documents) {
  console.log(`- ${doc.title} [${doc.source}] ${doc.url}`);
}
if (outcome.note) console.log(`note: ${outcome.note}`);
