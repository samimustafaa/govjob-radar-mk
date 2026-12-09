import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

/* PDF.js is large, so it loads only when a PDF is actually read. */
let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null

function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((module) => {
      module.GlobalWorkerOptions.workerSrc = workerUrl
      return module
    })
  }
  return pdfjsPromise
}

const MAX_BYTES = 8 * 1024 * 1024
const MAX_PAGES = 4

export type PdfTextResult = { ok: true; text: string; pages: number } | { ok: false; error: string; needsOcr: boolean }

/** Reads a public PDF in the browser. No upload, no server. */
export async function extractPdfText(url: string, signal?: AbortSignal): Promise<PdfTextResult> {
  try {
    const response = await fetch(url, { mode: 'cors', credentials: 'omit', signal })
    if (!response.ok) return { ok: false, error: `HTTP ${response.status}`, needsOcr: false }
    const buffer = await response.arrayBuffer()
    if (buffer.byteLength > MAX_BYTES) return { ok: false, error: 'File is too large to read in the browser.', needsOcr: false }
    const pdfjs = await loadPdfjs()
    const task = pdfjs.getDocument({ data: new Uint8Array(buffer), disableFontFace: true })
    const doc = await task.promise
    const pages = Math.min(doc.numPages, MAX_PAGES)
    let text = ''
    for (let i = 1; i <= pages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
      text += `${pageText}\n`
    }
    await doc.destroy()
    const clean = text.trim()
    if (clean.length < 40) return { ok: false, error: 'The PDF has no text layer (scanned document).', needsOcr: true }
    return { ok: true, text: clean.slice(0, 20_000), pages: doc.numPages }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The PDF could not be read.'
    return { ok: false, error: message, needsOcr: false }
  }
}

/*
  Optional local OCR. Tesseract.js is loaded on demand from a public CDN and
  runs in this browser: the document is never uploaded. If it cannot load
  (offline, blocked), the caller keeps the original PDF link.
*/
let tesseractLoader: Promise<TesseractLike> | null = null

type TesseractLike = {
  recognize: (
    image: Blob,
    lang: string,
    options?: { logger?: (m: unknown) => void },
  ) => Promise<{ data: { text?: string; pdf?: { numPages?: number } } }>
}

async function loadTesseract(): Promise<TesseractLike> {
  if (!tesseractLoader) {
    const specifier = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js'
    tesseractLoader = import(/* @vite-ignore */ specifier) as Promise<TesseractLike>
  }
  return tesseractLoader
}

export async function ocrPdf(url: string, lang = 'mkd+sqi'): Promise<PdfTextResult> {
  try {
    const response = await fetch(url, { mode: 'cors', credentials: 'omit' })
    if (!response.ok) return { ok: false, error: `HTTP ${response.status}`, needsOcr: false }
    const blob = await response.blob()
    const tesseract = await loadTesseract()
    const result = await tesseract.recognize(blob, lang, { logger: () => undefined })
    const text = (result.data.text ?? '').replace(/\s+/g, ' ').trim()
    if (!text) return { ok: false, error: 'OCR found no text.', needsOcr: true }
    return { ok: true, text: text.slice(0, 20_000), pages: result.data.pdf?.numPages ?? 1 }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Local OCR could not run.',
      needsOcr: true,
    }
  }
}
