import { unzipSync, strFromU8 } from 'fflate'
import { authFetch, resolveAssetUrl } from './studentApi'

async function readPdf(bytes) {
  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const task = pdf.getDocument({ data: bytes, isEvalSupported: false })
  try {
    const doc = await task.promise
    if (doc.numPages > 150) throw Error('Batas pemeriksaan 150 halaman.')
    const pages = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const { items } = await page.getTextContent()
      pages.push(items.map(item => item.str || '').join(' '))
      page.cleanup()
    }
    return pages
  } finally {
    await task.destroy()
  }
}

function readWord(bytes) {
  const path = 'word/document.xml'
  const xml = unzipSync(bytes, { filter: entry => entry.name === path && entry.originalSize <= 12000000 })[path]
  if (!xml) throw Error('Dokumen Word tidak terbaca. Simpan ulang sebagai DOCX atau PDF.')
  const doc = new DOMParser().parseFromString(strFromU8(xml), 'application/xml')
  return Array.from(doc.getElementsByTagNameNS('*', 'p'), paragraph =>
    Array.from(paragraph.getElementsByTagNameNS('*', 't'), node => node.textContent).join('')
  )
}

export async function checkFormat(assignment, reviewer, file, signal) {
  let url = assignment.documentUrl
  let name = file?.name
  if (!file && !reviewer && assignment.id) {
    const { data } = await authFetch('/student/proposals/' + assignment.id, { signal })
    const latest = data?.documents?.[0]
    url = latest?.fileUrl
    name = latest?.fileName
  }
  if (!file) {
    if (!url) throw Error('Belum ada naskah yang dikirim. Pilih berkas untuk memeriksa sendiri.')
    const response = await fetch(resolveAssetUrl(url), { signal })
    if (!response.ok) throw Error('Gagal membuka naskah yang dikirim.')
    file = await response.blob()
    name ||= url.split('/').pop()
  }
  if (file.size > 15000000) throw Error('Ukuran maksimum berkas 15 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const pdf = new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-'
  if (!pdf && !(bytes[0] === 80 && bytes[1] === 75)) throw Error('Gunakan PDF berisi teks atau DOCX.')
  const parts = pdf ? await readPdf(bytes) : readWord(bytes)
  const sections = parts.map((text, i) => ({ location: i + 1, text: text.replace(/\s+/g, ' ').trim() }))
    .filter(section => section.text)
  if (!sections.length) throw Error('Teks tidak terbaca. Gunakan DOCX atau PDF dengan teks yang dapat dipilih.')
  const body = JSON.stringify({ scheme: assignment.schemeCode || '', sections })
  if (sections.length > 3000 || new Blob([body]).size > 512 * 1024) throw Error('Naskah terlalu panjang untuk diperiksa sekaligus.')
  const endpoint = reviewer ? '/reviewer/assignments/' + assignment.id + '/ai-check' : '/ai/format'
  const { data } = await authFetch(endpoint, { method: 'POST', body, signal })
  if (!Array.isArray(data?.findings)) throw Error('Hasil pemeriksaan belum tersedia.')
  return { ...data, name, pdf, skipped: pdf ? parts.length - sections.length : 0 }
}
