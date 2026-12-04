/** Filled page icon for a PDF. Rose at the call site, same glyph everywhere. */
export function PdfPageIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
      />
      <path fill="#fff" fillOpacity="0.45" d="M14 2.4V8h5.6" />
      <path fill="#fff" d="M7 13.6h10v1.5H7zm0 3h6.5v1.5H7z" />
    </svg>
  );
}

export function isPdfName(name: string, extension?: string): boolean {
  return extension?.toLowerCase() === '.pdf' || name.toLowerCase().endsWith('.pdf');
}
