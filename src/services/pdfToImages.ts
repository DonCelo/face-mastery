import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** renders every page of a PDF to a PNG blob (used to show PDF slides on the stage) */
export async function pdfToPngPages(file: File, scale = 2): Promise<Blob[]> {
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const pages: Blob[] = []
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas indisponível')
      await page.render({ canvasContext: ctx, viewport, canvas }).promise
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
      if (!blob) throw new Error(`Falha ao renderizar a página ${n}`)
      pages.push(blob)
      canvas.width = canvas.height = 0
      page.cleanup()
    }
  } finally {
    await doc.destroy()
  }
  return pages
}
