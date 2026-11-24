# Features
- Tabs can show the above UI Screens
- Split screen

# Backend:
- AI conversations and notes are stored locally as .md .json files.
- LLM Router: OpenRouter

# Frontend:
- Local electron app with react/shadn-ui/next.js/ for mac.

UI Screens: 
    1. Notion like note-editor (BlockNote) — includes `paperCard` blocks in literature reviews
    2. AI chatbot — **Agent** | **Literature Research** mode (reusable chat thread)
    3. File system sidebar (`.chats`, `.notes`)
    4. **References** note — `/.notes/references.md` is a normal note with a references table block

## Literature Research (chat mode)
- User asks a question; optional local + URL/DOI source chips
- If no sources: mock suggested papers → user approves → mock search
- Split: review note (left, `.notes/`) + chat (right)
- Paper cards: Chat with paper (new chat), Save claim → References store

## References (note)
- A normal note at `/.notes/references.md` (title, prose, and a `referencesTable` block)
- Table rows: claim, paper_title, authors, year, url, doi, venue, quote, tags, lit_review_note_id, created_at
- The block serializes to a Markdown table inside the note