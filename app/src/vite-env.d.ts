/// <reference types="vite/client" />

declare module 'pdfjs-dist/build/pdf.worker.min.mjs?url' {
  const src: string;
  export default src;
}

import type { DaedalusApi } from '../electron/preload'

declare global {
  interface Window {
    daedalus: DaedalusApi
  }
}

export {}