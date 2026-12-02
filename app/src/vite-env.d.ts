/// <reference types="vite/client" />

declare module 'pdfjs-dist/build/pdf.worker.min.mjs?url' {
  const src: string;
  export default src;
}

import type { PolymaticaApi } from '../electron/preload'

declare global {
  interface Window {
    polymatica: PolymaticaApi
  }
}

export {}