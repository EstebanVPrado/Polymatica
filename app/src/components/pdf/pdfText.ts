import type { PDFDocumentProxy } from 'pdfjs-dist';

export type PdfChatScope = {
  scope: 'page' | 'document';
  pageNumber: number;
  pageCount: number;
  text: string;
  truncated: boolean;
};

function cleanPdfText(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function readPageText(pdf: PDFDocumentProxy, pageNumber: number): Promise<string> {
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent();
  let raw = '';
  for (const item of content.items) {
    if (!('str' in item) || typeof item.str !== 'string') continue;
    raw += item.str;
    raw += 'hasEOL' in item && item.hasEOL ? '\n' : ' ';
  }
  return cleanPdfText(raw);
}

function pdfScopeHeader(name: string, pageNumber: number, pageCount: number): string {
  return `From ${name}, page ${pageNumber} of ${pageCount}:`;
}

export async function readPdfForChat(
  pdf: PDFDocumentProxy,
  name: string,
  scope: 'page' | 'document',
  pageNumber: number
): Promise<PdfChatScope> {
  const pageCount = pdf.numPages;
  const page = Math.min(Math.max(pageNumber, 1), pageCount);
  if (scope === 'document') {
    return {
      scope,
      pageNumber: page,
      pageCount,
      truncated: false,
      text: '',
    };
  }

  const body = await readPageText(pdf, page);
  return {
    scope,
    pageNumber: page,
    pageCount,
    truncated: false,
    text: `${pdfScopeHeader(name, page, pageCount)}\n\n${
      body || '(No selectable text on this page.)'
    }`,
  };
}
