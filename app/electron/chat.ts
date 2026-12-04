import fs from 'node:fs'
import { jsonSchema, streamText, tool, type CoreMessage, type FilePart, type TextPart, type ToolSet } from 'ai'
import { createOpenAI } from '@ai-sdk/openai'
import {
  promptTextForModel,
  type ChatMessage,
  type ChatMode,
  type ChatQuote,
  type DocumentSources,
  type NoteBlock,
} from '../shared/types'
import {
  assistantTextForCreatedNote,
  blocksIncludeTable,
  noteBlocksFromMarkdown,
  titleFromBlocks,
  isWholePdfAttachment,
  userAskedForNote,
  userAskedForTable,
} from '../shared/chatNote'
import { pdfPromptCharBudget, STATIC_MODELS } from '../shared/models'
import { usageBillingFields } from '../shared/conversationCost'
import { foundDocumentsReply, mergeFoundDocuments, type FoundDocument } from '../shared/documents'
import {
  applySuggestionEdits,
  resolveSuggestableNote,
  suggestableNotesFromPayload,
  suggestionNotesPrompt,
  userAllowsNoteSuggestions,
  type SuggestableNote,
} from '../shared/suggestionEdits'
import { anthropicModel } from './anthropic'
import { documentContextForChat, type WorkspacePdf } from './chatSources'
import { searchOnlineDocuments, cleanQuery, type DocumentSearchOutcome } from './documentSearch'
import { readEnvFile } from './env'

const CREATE_NOTE_INSTRUCTIONS = `You can create a note in the user's workspace with the create_note tool.

When the user asks you to create, make, write, or save a note, page, or table, call create_note in this turn. Put a short confirmation in the message field, such as "Here is a note with the table you requested." Put the note itself in markdown. Do not paste the table or the rest of the note into the chat.

Write the note in markdown. For a table, use a GitHub-flavored markdown table: a header row, a separator row, then one row per item. Do not wrap the table in a code fence. Keep Unicode text, including Sanskrit, as it appears in the source.

Document text below, and any passage already in the user message, is the source. Copy wording that is already there. If the user asks for a language the document does not contain, translate from the source into that language. Include every item they named, such as each verse in a numbered range. If the document has no selectable text for what they asked, say that in the message and do not invent the missing source text. Do not call create_note for an ordinary question that does not ask for a note. This tool creates a new note. It does not edit an existing one.`

const SUGGEST_NOTE_INSTRUCTIONS = `You can suggest edits to a note the user attached or has open, with the suggest_note_edits tool.

Call it only when the user asks you to edit, revise, rewrite, improve, fix, or suggest changes, or when the user explicitly allows you to change that note. Do not call it for an ordinary question. Do not call create_note to replace a note that already exists.

Each edit's find is an exact passage copied from the note text in the prompt, long enough to appear once. replace is the suggested wording. Use an empty replace to suggest removing the passage. A blank line in find or replace is a paragraph break. The note shows removed words in red and new words in green. The user accepts or rejects each suggestion in the editor. Nothing is changed until then.

Put a short confirmation in message, such as "Suggestions are in the note. Accept or reject them there." Do not paste the rewritten note into the chat.`

type SuggestEditsArgs = {
  note: string
  message: string
  edits: { find: string; replace: string }[]
}

type CreateNoteArgs = {
  title: string
  message: string
  markdown: string
}

const FIND_DOCUMENTS_INSTRUCTIONS = `You can find PDFs online with the find_documents tool.

When the user asks you to find, locate, list, or get documents, books, papers, or PDFs online, call find_documents in this turn. Put the subject in query, without the word PDF, written the way a catalog holds it: "Advaita Vedanta classics" rather than "the main advaita books". One call covers the whole request; call it again only when the user names a clearly separate second subject.

After the tool returns, reply in one or two short sentences, such as "Here are free PDF copies of the main Advaita classics." You may name the documents in prose. Do not paste the links or the URLs into your reply, because the app shows them on a card under it. If the tool found nothing, say so plainly and suggest a shorter or wider query. Do not call this tool for an ordinary question that does not ask for documents.`

type FindDocumentsArgs = {
  query: string
  limit?: number
}

/**
 * Document Search mode (§3.4). The app has already searched, once, for this
 * prompt; the model answers from that result list and does not search again.
 */
const DOCUMENT_SEARCH_INSTRUCTIONS = `You are in Document Search mode. The app searched the sources the user checked, and the results are below under "Documents found for this prompt".

Answer from those results in one or two short sentences: say what was found and name the documents that answer the prompt. Do not paste links or URLs, because the app shows every document on a card under your reply. If the results are empty, say plainly that nothing was found and suggest a shorter query. Do not call find_documents: this search already ran. You may still call create_note when the user asks for a note.`

export type StreamPush = (payload: {
  chatId: string
  chunk: string
  done?: boolean
  error?: string
  /** Rework label for the running reply, such as a search in progress. */
  status?: string
}) => void

export type CreatedNote = { id: string; name: string }

export type SuggestedNoteResult = { id: string; title: string; blocks: NoteBlock[] }

export type AgentCompletionResult = {
  noteId?: string
  suggestedNotes?: SuggestedNoteResult[]
}

export function saveChat(abs: string, body: Record<string, unknown>) {
  fs.writeFileSync(abs, JSON.stringify(body, null, 2) + '\n')
}

export function readChatBundle(abs: string) {
  return JSON.parse(fs.readFileSync(abs, 'utf8')) as Record<string, unknown>
}

const DEEPSEEK_MENU_IDS = new Set(
  STATIC_MODELS.filter((model) => model.providerId === 'deepseek').map((model) => model.id)
)

function modelFromId(modelId: string, env: Record<string, string>) {
  if (modelId.startsWith('anthropic/') && env.ANTHROPIC_API_KEY) {
    const apiModel = modelId.slice('anthropic/'.length)
    if (apiModel) return anthropicModel(env.ANTHROPIC_API_KEY, apiModel)
  }
  if (DEEPSEEK_MENU_IDS.has(modelId) && env.DEEPSEEK_API_KEY) {
    const deepseek = createOpenAI({
      apiKey: env.DEEPSEEK_API_KEY,
      baseURL: 'https://api.deepseek.com/v1',
    })
    return deepseek(modelId)
  }
  // `deepseek-chat` is retired; saved chats send its replacement.
  if (modelId === 'deepseek-chat' && env.DEEPSEEK_API_KEY) {
    const deepseek = createOpenAI({
      apiKey: env.DEEPSEEK_API_KEY,
      baseURL: 'https://api.deepseek.com/v1',
    })
    return deepseek('deepseek-flash')
  }
  return null
}

export async function runAgentCompletion(opts: {
  envPath: string
  chatAbs: string
  chatId: string
  modelId: string
  userText: string
  contextSummary: string
  contextNoteIds?: string[]
  attachments?: ChatMessage['attachments']
  quotes?: ChatQuote[]
  pdfs?: WorkspacePdf[]
  /** Agent, or Document Search, which searches before the model answers (§3.4). */
  chatMode?: ChatMode
  /** Repositories a Document Search prompt may search. */
  documentSources?: DocumentSources
  /** Selectable text of a workspace PDF, capped at the prompt's budget (§4.5). */
  readPdfText?: (fileId: string, maxChars?: number) => Promise<string>
  /** Bytes of a workspace PDF. A PDF card sends this file to Claude. */
  readPdfBytes?: (fileId: string) => Promise<Buffer>
  createNote?: (input: { title: string; markdown: string; project?: string }) => CreatedNote
  /** Notes attached to the chat, or open on the canvas. Edits land as suggestions. */
  suggestableNotes?: unknown
  suggestNote?: (input: { id: string; blocks: NoteBlock[] }) => void
  push: StreamPush
}): Promise<AgentCompletionResult> {
  const env = readEnvFile(opts.envPath)
  const model = modelFromId(opts.modelId, env)
  if (!model) {
    throw new Error('That model is not available. Add its provider key in Settings → Models.')
  }
  const bundle = readChatBundle(opts.chatAbs)
  const messages = (bundle.messages as ChatMessage[]) ?? []
  const project =
    typeof bundle.project === 'string' && bundle.project.trim() ? bundle.project.trim() : undefined

  const userMsg: ChatMessage = {
    id: `u-${Date.now()}`,
    role: 'user',
    content: opts.userText,
    timestamp: 'Just now',
    contextRefs: opts.contextNoteIds?.length ? opts.contextNoteIds : undefined,
    attachments: opts.attachments?.length ? opts.attachments : undefined,
    quotes: opts.quotes?.length ? opts.quotes : undefined,
  }
  messages.push(userMsg)

  if (!model) {
    const assistantMsg: ChatMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content:
        'No model is configured. Add a provider API key in **Settings → Models**.',
      timestamp: 'Just now',
    }
    messages.push(assistantMsg)
    bundle.messages = messages
    saveChat(opts.chatAbs, bundle)
    opts.push({ chatId: opts.chatId, chunk: assistantMsg.content, done: true })
    return {}
  }

  const sendPdfFiles = opts.modelId.startsWith('anthropic/') && Boolean(opts.readPdfBytes)
  const pdfCards = new Map<string, string>()
  if (sendPdfFiles) {
    for (const message of messages) {
      for (const attachment of message.attachments ?? []) {
        if (!isWholePdfAttachment(attachment) || !attachment.fileId) continue
        pdfCards.set(attachment.fileId, attachment.name)
      }
    }
  }

  // The window sets how much PDF text a prompt may carry (§4.5). It is asked
  // once per send, so a model switch changes the budget and nothing else.
  const documentBudget = pdfPromptCharBudget(opts.modelId)
  const documents =
    opts.readPdfText && opts.pdfs
      ? await documentContextForChat({
          messages,
          userText: opts.userText,
          pdfs: opts.pdfs,
          readPdfText: opts.readPdfText,
          skipFileIds: new Set(pdfCards.keys()),
          maxChars: documentBudget,
        })
      : ''

  const base = opts.contextSummary
    ? `You are Polymatica. The user attached context:\n${opts.contextSummary}`
    : 'You are Polymatica, a concise research assistant.'
  const source = documents.trim()
    ? `\n\nDocuments the user pointed at. Use this text as the source:\n${documents.trim()}`
    : ''
  const pdfNote =
    pdfCards.size > 0
      ? '\n\nA PDF card on a user message is the complete PDF file, attached to that message. Read that file. It is not an excerpt, and it was not cut off.'
      : ''
  const promptSearch = opts.chatMode === 'document-search' ? await searchForPrompt(opts, env) : null
  const suggestable = suggestableNotesFromPayload(opts.suggestableNotes)
  const noteBodies = new Map<string, NoteBlock[]>(
    suggestable.map((note) => [note.id, note.blocks])
  )
  const instructions = promptSearch
    ? `${CREATE_NOTE_INSTRUCTIONS}\n\n${DOCUMENT_SEARCH_INSTRUCTIONS}`
    : `${CREATE_NOTE_INSTRUCTIONS}\n\n${FIND_DOCUMENTS_INSTRUCTIONS}`
  const suggestInstructions = suggestable.length ? `\n\n${SUGGEST_NOTE_INSTRUCTIONS}` : ''
  const foundSection = promptSearch ? searchResultsSection(promptSearch) : ''
  const noteSection = suggestionNotesPrompt(suggestable)
  const system = `${base}\n\n${instructions}${suggestInstructions}${pdfNote}${source}${foundSection}${noteSection}`

  const createdNote: { current: CreatedNote | null } = { current: null }
  /** One entry per search, merged once the reply is done. */
  const foundBatches: FoundDocument[][] = []
  if (promptSearch) foundBatches.push(promptSearch.documents)
  let searchesRunning = 0
  let toolMessage = ''
  let suggestMessage = ''
  const suggestedNotes: SuggestedNoteResult[] = []
  const createNote = tool({
    description: suggestable.length
      ? 'Create a new markdown note in the workspace and show it as a card in the chat. Use this when the user asks for a note, page, or table to be created or saved. Do not use it to edit a note that already exists. Use suggest_note_edits for that.'
      : 'Create a new markdown note in the workspace and show it as a card in the chat. Use this when the user asks for a note, page, or table to be created or saved. Do not use it to edit a note that already exists.',
    parameters: jsonSchema<CreateNoteArgs>({
      type: 'object',
      additionalProperties: false,
      properties: {
        title: { type: 'string', description: 'Note title, without .md.' },
        message: {
          type: 'string',
          description:
            'Short confirmation shown above the note card. Do not include the table.',
        },
        markdown: {
          type: 'string',
          description:
            'Note body in markdown. A requested table is a GitHub-flavored markdown table, not a code fence.',
        },
      },
      required: ['title', 'message', 'markdown'],
    }),
    execute: async (args) => {
      const title = typeof args?.title === 'string' ? args.title.trim() : ''
      const message = typeof args?.message === 'string' ? args.message.trim() : ''
      const markdown = typeof args?.markdown === 'string' ? args.markdown : ''
      if (!title) return { created: false, error: 'Give the note a title.' }
      if (!markdown.trim()) return { created: false, error: 'The note body was empty.' }
      if (markdown.length > 120_000) return { created: false, error: 'The note is too long.' }
      const blocks = noteBlocksFromMarkdown(markdown)
      if (blocks.length === 0) {
        return { created: false, error: 'The note body did not contain any blocks.' }
      }
      if (userAskedForTable(opts.userText) && !blocksIncludeTable(blocks)) {
        return {
          created: false,
          error:
            'The user asked for a table. Include a GitHub-flavored markdown table with a header row, a separator, and one row per item, then call create_note again. Do not wrap the table in a code fence.',
        }
      }
      if (!opts.createNote) return { created: false, error: 'Notes cannot be created from this chat.' }
      try {
        const note = opts.createNote({ title, markdown, project })
        createdNote.current = note
        toolMessage = message
        return { created: true, title: note.name }
      } catch (error) {
        return { created: false, error: errorMessage(error) }
      }
    },
  })

  const suggestNoteEdits = tool({
    description:
      'Suggest edits in a note the user attached or has open. Removed words stay struck through in red and new words are green, until the user accepts or rejects them. Use this only when the user asked for edits or allowed them. Do not use it to create a new note.',
    parameters: jsonSchema<SuggestEditsArgs>({
      type: 'object',
      additionalProperties: false,
      properties: {
        note: {
          type: 'string',
          description: 'The note id from the prompt, or its title when only one note is open or attached.',
        },
        message: {
          type: 'string',
          description:
            'Short confirmation. Say that the suggestions are in the note for the user to accept or reject. Do not include the rewritten passage.',
        },
        edits: {
          type: 'array',
          description: 'Passages to suggest, in order. Each find must appear once in the note text.',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              find: {
                type: 'string',
                description: 'Exact passage copied from the note text, long enough to appear once.',
              },
              replace: {
                type: 'string',
                description: 'Suggested wording. Empty to suggest removing the passage.',
              },
            },
            required: ['find', 'replace'],
          },
        },
      },
      required: ['note', 'message', 'edits'],
    }),
    execute: async (args) => {
      if (!userAllowsNoteSuggestions(opts.userText)) {
        return {
          suggested: false,
          error: 'The user has not asked for edits. Ask before suggesting changes to a note.',
        }
      }
      const requested = typeof args?.note === 'string' ? args.note : ''
      const resolved = resolveSuggestableNote(suggestable, requested)
      if ('error' in resolved) return { suggested: false, error: resolved.error }
      const note = resolved as SuggestableNote
      const message = typeof args?.message === 'string' ? args.message.trim() : ''
      const edits = Array.isArray(args?.edits) ? args.edits : []
      const blocks = noteBodies.get(note.id) ?? note.blocks
      opts.push({
        chatId: opts.chatId,
        chunk: '',
        status: `Suggesting edits in “${note.title}”…`,
      })
      try {
        const applied = applySuggestionEdits(blocks, edits)
        if (!applied.ok) return { suggested: false, error: applied.error }
        opts.suggestNote?.({ id: note.id, blocks: applied.blocks })
        noteBodies.set(note.id, applied.blocks)
        const existing = suggestedNotes.findIndex((item) => item.id === note.id)
        const saved = { id: note.id, title: note.title, blocks: applied.blocks }
        if (existing >= 0) suggestedNotes[existing] = saved
        else suggestedNotes.push(saved)
        suggestMessage = message
        return { suggested: true, title: note.title, edits: applied.applied }
      } catch (error) {
        return { suggested: false, error: errorMessage(error) }
      } finally {
        opts.push({ chatId: opts.chatId, chunk: '', status: '' })
      }
    },
  })

  const findDocuments = tool({
    description:
      'Search the web for free PDF copies of books, papers, or documents and show them as cards in the chat. Use this when the user asks to find, locate, list, or get documents, books, papers, or PDFs online, for example "find online documents of the main advaita books". After it returns, write one or two short sentences and leave the links to the cards.',
    parameters: jsonSchema<FindDocumentsArgs>({
      type: 'object',
      additionalProperties: false,
      properties: {
        query: {
          type: 'string',
          description:
            'What to search for, as a catalog would hold it, for example "Advaita Vedanta classics" or "Bhagavad Gita Shankara bhasya". Not a URL, and without the word PDF.',
        },
        limit: {
          type: 'number',
          description: 'How many documents to fetch. Default 8, at most 12.',
        },
      },
      required: ['query'],
    }),
    execute: async (args) => {
      const query = typeof args?.query === 'string' ? args.query.trim() : ''
      if (!query) return { found: 0, error: 'Give the search a query.' }
      const limit =
        typeof args?.limit === 'number' && Number.isFinite(args.limit)
          ? Math.round(args.limit)
          : undefined
      opts.push({ chatId: opts.chatId, chunk: '', status: `Searching the web for “${query}”…` })
      searchesRunning += 1
      try {
        const outcome = await searchOnlineDocuments({ query, limit, env })
        foundBatches.push(outcome.documents)
        return {
          found: outcome.documents.length,
          ...(outcome.documents.length > 0
            ? { documents: outcome.documents.map((doc) => ({
                title: doc.title,
                url: doc.url,
                source: doc.source,
              })) }
            : {}),
          ...(outcome.providers.length > 0 ? { searched: outcome.providers } : {}),
          ...(outcome.note ? { note: outcome.note } : {}),
        }
      } catch (error) {
        return { found: 0, error: errorMessage(error) }
      } finally {
        searchesRunning = Math.max(0, searchesRunning - 1)
        if (searchesRunning === 0) {
          opts.push({ chatId: opts.chatId, chunk: '', status: '' })
        }
      }
    },
  })

  let full = ''
  let failed: string | null = null
  const modelMessages: CoreMessage[] = []
  for (const message of messages) {
    if (message.role !== 'user' && message.role !== 'assistant') continue
    if (message.role === 'assistant') {
      modelMessages.push({
        role: 'assistant',
        content: promptTextForModel(message.content, message.quotes),
      })
      continue
    }
    modelMessages.push({
      role: 'user',
      content: await userContentForModel(message, pdfCards, opts.readPdfBytes),
    })
  }

  const tools: ToolSet = { create_note: createNote }
  if (!promptSearch) tools.find_documents = findDocuments
  if (suggestable.length > 0) tools.suggest_note_edits = suggestNoteEdits
  const result = streamText({
    model,
    system,
    tools,
    maxSteps: 4,
    messages: modelMessages,
  })

  try {
    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') {
        full += part.textDelta
        opts.push({ chatId: opts.chatId, chunk: part.textDelta })
      } else if (part.type === 'error') {
        failed = errorMessage(part.error)
      }
    }
  } catch (error) {
    failed = errorMessage(error)
  }

  const askedForEdits = suggestable.length > 0 && userAllowsNoteSuggestions(opts.userText)
  if (
    !createdNote.current &&
    suggestedNotes.length === 0 &&
    !askedForEdits &&
    opts.createNote &&
    userAskedForNote(opts.userText)
  ) {
    const blocks = noteBlocksFromMarkdown(full)
    const wantedTable = userAskedForTable(opts.userText)
    const usable = wantedTable ? blocksIncludeTable(blocks) : blocks.length > 0 && full.trim().length > 40
    if (usable) {
      try {
        createdNote.current = opts.createNote({
          title: titleFromBlocks(blocks),
          markdown: full,
          project,
        })
        if (!toolMessage) toolMessage = 'Here is the note you asked for.'
      } catch {
        /* Keep the text reply when the note cannot be written. */
      }
    }
  }

  const created = createdNote.current
  const found = foundBatches.reduce<FoundDocument[]>(
    (all, batch) => mergeFoundDocuments(all, batch),
    []
  )
  const suggested = suggestedNotes[suggestedNotes.length - 1]
  const content = created
    ? assistantTextForCreatedNote(full, toolMessage)
    : suggested
      ? assistantTextForCreatedNote(
          full,
          suggestMessage || `Suggestions are in ${suggested.title}. Accept or reject them in the note.`
        )
      : full.trim() ||
        (found.length > 0 ? foundDocumentsReply(found) : '') ||
        failed ||
        'The model returned an empty reply.'

  let billing: Pick<ChatMessage, 'usage' | 'tokens' | 'cost'> | null = null
  try {
    const usage = await result.usage
    billing = usageBillingFields(
      opts.modelId,
      usage.promptTokens ?? 0,
      usage.completionTokens ?? 0,
      usage.totalTokens
    )
  } catch {
    /* Usage unavailable. */
  }

  const assistantMsg: ChatMessage = {
    id: `a-${Date.now()}`,
    role: 'assistant',
    model: opts.modelId,
    content,
    timestamp: 'Just now',
    createdFileId: created?.id,
    ...(found.length > 0 ? { documents: found } : {}),
    ...(billing ?? {}),
  }
  messages.push(assistantMsg)
  bundle.messages = messages
  bundle.selectedModel = opts.modelId
  bundle.chatMode = opts.chatMode === 'document-search' ? 'document-search' : 'agent'
  if (opts.documentSources) bundle.documentSources = opts.documentSources
  saveChat(opts.chatAbs, bundle)
  opts.push({
    chatId: opts.chatId,
    chunk: '',
    done: true,
    error: created || suggestedNotes.length > 0 ? undefined : failed ?? undefined,
  })
  return {
    noteId: created?.id,
    suggestedNotes: suggestedNotes.length > 0 ? suggestedNotes : undefined,
  }
}

/** The user's words, plus the PDF files named by cards on that message. */
async function userContentForModel(
  message: ChatMessage,
  pdfCards: Map<string, string>,
  readPdfBytes?: (fileId: string) => Promise<Buffer>
): Promise<string | Array<TextPart | FilePart>> {
  const attached: { fileId: string; name: string }[] = []
  const seen = new Set<string>()
  for (const attachment of message.attachments ?? []) {
    if (!isWholePdfAttachment(attachment) || !attachment.fileId) continue
    if (!pdfCards.has(attachment.fileId) || seen.has(attachment.fileId)) continue
    seen.add(attachment.fileId)
    attached.push({ fileId: attachment.fileId, name: attachment.name })
  }
  const quotes = (message.quotes ?? []).filter(
    (quote) => !(quote.fileContext && quote.fileId && seen.has(quote.fileId))
  )
  const text = promptTextForModel(message.content, quotes)
  if (attached.length === 0 || !readPdfBytes) return text

  const parts: Array<TextPart | FilePart> = []
  for (const pdf of attached) {
    try {
      parts.push({
        type: 'file',
        data: await readPdfBytes(pdf.fileId),
        mimeType: 'application/pdf',
        filename: pdf.name,
      })
    } catch {
      parts.push({ type: 'text', text: `(Could not read ${pdf.name}.)` })
    }
  }
  parts.push({
    type: 'text',
    text: text || 'The user attached this PDF.',
  })
  return parts
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return 'The model request failed.'
}

/**
 * "Internet Archive, OpenAlex and the web", for the running search line. Three
 * sources read better as a list than as `a and b and c`.
 */
function listPhrase(items: string[]): string {
  if (items.length === 0) return ''
  if (items.length === 1) return items[0]
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/**
 * Document Search mode runs its one search before the model is called, so the
 * reply answers a list the app already holds and the card is on screen with it.
 */
async function searchForPrompt(
  opts: {
    chatId: string
    userText: string
    documentSources?: DocumentSources
    push: StreamPush
  },
  env: Record<string, string>
): Promise<DocumentSearchOutcome> {
  const where = listPhrase([
    ...(opts.documentSources?.internetArchive === false ? [] : ['Internet Archive']),
    ...(opts.documentSources?.scientificPapers === false ? [] : ['OpenAlex']),
    ...(opts.documentSources?.internetSearch === false ? [] : ['the web']),
  ])
  const query = cleanQuery(opts.userText) || opts.userText.trim()
  opts.push({ chatId: opts.chatId, chunk: '', status: `Searching ${where || 'the sources'} for “${query}”…` })
  try {
    return await searchOnlineDocuments({
      query: opts.userText,
      env,
      sources: opts.documentSources,
    })
  } catch (error) {
    return {
      documents: [],
      providers: [],
      note: `The document search failed: ${errorMessage(error)}.`,
    }
  } finally {
    opts.push({ chatId: opts.chatId, chunk: '', status: '' })
  }
}

/** The result list the Document Search reply answers from, one line per document. */
function searchResultsSection(outcome: DocumentSearchOutcome): string {
  if (outcome.documents.length === 0) {
    return `\n\nDocuments found for this prompt: none. ${outcome.note ?? 'The search returned nothing.'}`
  }
  const lines = outcome.documents.map((doc, index) => {
    const detail = [doc.author, doc.year].filter(Boolean).join(', ')
    return `${index + 1}. ${doc.title}${detail ? ` — ${detail}` : ''} (${doc.source}). ${doc.url}`
  })
  return `\n\nDocuments found for this prompt, ${outcome.documents.length} in all:\n${lines.join('\n')}`
}