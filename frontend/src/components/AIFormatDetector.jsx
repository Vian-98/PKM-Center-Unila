import { useEffect, useRef, useState } from 'react'
import { checkFormat } from '../lib/aiFormatCheckerData'

export function AIFormatDetector({ assignment, onJumpToPage, onApplyToScoring, isSplitView, onToggleSplitView, report, onReport }) {
  const [localReport, setLocalReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(null)
  const fileInput = useRef(null)
  const result = onReport ? report : localReport
  const update = onReport || setLocalReport
  useEffect(() => () => request.current?.abort(), [assignment.id])

  async function scan(file) {
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    update(null)
    try {
      const data = await checkFormat(assignment, Boolean(onJumpToPage), file, controller.signal)
      if (!controller.signal.aborted) update({ ...data, uploaded: Boolean(file) })
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  const unit = result?.pdf ? 'Halaman' : 'Paragraf'
  return (
    <section style={{ padding: '1.25rem', color: '#163153', background: 'white', overflowWrap: 'anywhere', lineHeight: 1.6 }}>
      <h3>Pemeriksaan format naskah</h3>
      <p>Teks naskah dikirim ke AI PKMATE untuk memeriksa struktur, penomoran, dan konsistensi penulisan. Margin, font, spasi, dan gambar perlu diperiksa manual.</p>
      <div className="card-actions-row" style={{ flexWrap: 'wrap', marginBlock: '1rem' }}>
        <button className="btn-action primary" disabled={loading} onClick={() => scan(null)}>Periksa naskah terkirim</button>
        <button className="btn-action secondary" disabled={loading} onClick={() => fileInput.current.click()}>Pilih PDF atau DOCX</button>
        <input hidden type="file" accept=".pdf,.docx" ref={fileInput} onChange={e => {
          const file = e.target.files[0]
          e.target.value = ''
          if (file) scan(file)
        }} />
        {onToggleSplitView && !loading && <button className="btn-action secondary" onClick={onToggleSplitView}>{isSplitView ? 'Perbesar hasil' : 'Bandingkan dengan naskah'}</button>}
      </div>
      {loading && <p role="status">Membaca naskah dan memeriksa format...</p>}
      {error && <p role="alert">{error}</p>}
      {result && <>
        <h4>{result.name}</h4>
        <p>{result.findings.length} temuan untuk ditinjau · {result.model}</p>
        {result.skipped > 0 && <p>{result.skipped} halaman tanpa teks terbaca dilewati.</p>}
        {result.unverified > 0 && <p>{result.unverified} temuan disembunyikan karena bukti tidak cocok atau tidak lengkap.</p>}
        {result.findings.map((finding, index) => (
          <article key={index} style={{ borderTop: '1px solid #dce5ee', paddingBlock: '1rem' }}>
            {onJumpToPage && result.pdf && !result.uploaded
              ? <button className="btn-action secondary" onClick={() => onJumpToPage(finding.location)}>Buka halaman {finding.location}</button>
              : <strong>{unit} {finding.location}</strong>}
            <blockquote style={{ background: '#f3f7fb', padding: '.75rem', margin: '.65rem 0' }}>{finding.quote}</blockquote>
            <p>{finding.issue}</p>
            <p><strong>Saran perbaikan</strong> {finding.fix}</p>
          </article>
        ))}
        {result.findings.length > 0 && <>
          <button className="btn-action secondary" onClick={() => window.print()}>Cetak</button>
          <button className="btn-action secondary" onClick={() => navigator.clipboard.writeText(formatNotes(result)).catch(() => setError('Gagal menyalin catatan.'))}>Salin catatan</button>
          {onApplyToScoring && !result.uploaded && assignment.status !== 'completed' &&
            <button className="btn-action primary" onClick={() => onApplyToScoring(formatNotes(result))}>Tambahkan ke draf penilaian</button>}
        </>}
      </>}
    </section>
  )
}

function formatNotes(report) {
  return report.findings.map(f => `${report.pdf ? 'Halaman' : 'Paragraf'} ${f.location}, “${f.quote}”. ${f.issue} ${f.fix}`).join('\n')
}
