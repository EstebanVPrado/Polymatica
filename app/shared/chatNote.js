import { parseMarkdownToBlocks } from './markdown';
const MARKDOWN_FENCE = /^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/;
/** Turn a model-written note body into blocks the editor can save. */
export function noteBlocksFromMarkdown(markdown) {
    const trimmed = markdown.trim();
    if (!trimmed)
        return [];
    const fenced = trimmed.match(MARKDOWN_FENCE);
    const body = fenced ? fenced[1] : trimmed;
    return parseMarkdownToBlocks(body).map(padTable);
}
export function noteFileTitle(title) {
    const cleaned = title
        .replace(/\.md$/i, '')
        .replace(/[\\/:*?"<>|]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80)
        .trim();
    if (!cleaned || cleaned === '.' || cleaned === '..')
        return 'New note';
    return cleaned;
}
export function userAskedForTable(text) {
    return /\btable\b/i.test(text);
}
/** The user asked for a note to be written, rather than asking how notes work. */
export function userAskedForNote(text) {
    if (/\bhow (?:do|can|to|would)\b/i.test(text))
        return false;
    return /\b(?:create|make|write|save)\b/i.test(text) && /\bnote\b/i.test(text);
}
export function titleFromBlocks(blocks) {
    const heading = blocks.find((block) => block.type === 'h1' || block.type === 'h2');
    const title = heading?.content?.replace(/[#*_]/g, '').trim();
    return title || 'New note';
}
export function blocksIncludeTable(blocks) {
    return blocks.some((block) => block.type === 'table' && (block.tableCells?.length ?? 0) > 1);
}
/**
 * A full-document quote is already in the prompt. A single page is not enough
 * when the user asks about a range that may sit on other pages.
 */
export function quoteCoversPdf(quote) {
    if (!quote.fileContext || !quote.fileId)
        return false;
    const text = quote.text.trim();
    if (text.length < 800)
        return false;
    if (/^From .+, page \d+ of \d+:/.test(text))
        return false;
    return true;
}
export function pdfStemMentioned(userText, fileName) {
    if (!fileName.toLowerCase().endsWith('.pdf'))
        return false;
    const stem = fileName.replace(/\.pdf$/i, '').trim();
    if (stem.length < 3)
        return false;
    return userText.toLowerCase().includes(stem.toLowerCase());
}
/** Keep a short confirmation in the thread. The table lives in the note. */
export function assistantTextForCreatedNote(streamed, toolMessage) {
    const fallback = toolMessage.trim() || 'Here is the note you asked for.';
    const text = streamed.trim();
    if (!text)
        return fallback;
    const tableLines = text.split('\n').filter((line) => line.includes('|')).length;
    if (text.length > 500 || tableLines >= 3)
        return fallback;
    return text;
}
function padTable(block) {
    if (block.type !== 'table' || !block.tableCells?.length)
        return block;
    const width = Math.max(...block.tableCells.map((row) => row.length));
    return {
        ...block,
        tableCells: block.tableCells.map((row) => {
            const next = [...row];
            while (next.length < width)
                next.push('');
            return next;
        }),
    };
}
