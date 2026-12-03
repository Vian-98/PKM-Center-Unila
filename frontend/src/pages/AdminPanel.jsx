import { useEffect, useMemo, useRef, useState } from 'react'
import { PageIntro } from '../components/PageIntro'
import { api, schemeNames } from '../lib/content'
import { getAuthToken } from '../lib/authSession'

const blankContent = { type: 'news', title: '', category: '', description: '', body: '', mediaUrl: '', thumbnailUrl: '', color: 'gold' }

function useAdminList(path) {
  const [items, setItems] = useState([])
  const [message, setMessage] = useState('')
  const token = getAuthToken()
  const load = () => fetch(`${api}/admin${path}`, { headers: { Authorization: `Bearer ${token}` } })
    .then(async (response) => {
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        if (response.status === 401) { localStorage.clear(); window.location.reload(); return }
        setMessage(result?.message || 'Gagal memuat.')
        return
      }
      setItems(result?.data || [])
    })
  useEffect(() => { if (token) load() }, [path]) // eslint-disable-line react-hooks/exhaustive-deps
  return { items, setItems, message, setMessage, load, token }
}

async function adminRequest(token, path, method, body) {
  const response = await fetch(`${api}/admin${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.message || 'Gagal menyimpan.')
  return result.data
}

/* ---------------- Pagination & pencarian daftar ---------------- */

const PAGE_SIZE = 6

// usePaged memotong daftar per halaman dan menyaring dengan kata kunci.
// fieldsOf(item) mengembalikan teks yang ikut dicari.
function usePaged(items, fieldsOf, size = PAGE_SIZE) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(item => fieldsOf(item).filter(Boolean).join(' ').toLowerCase().includes(q))
  }, [items, query]) // eslint-disable-line react-hooks/exhaustive-deps
  const pageCount = Math.max(1, Math.ceil(filtered.length / size))
  const current = Math.min(page, pageCount)
  const pageItems = filtered.slice((current - 1) * size, current * size)
  const search = (value) => { setQuery(value); setPage(1) }
  return { query, search, page: current, setPage, pageCount, pageItems, total: filtered.length, size }
}

function ListSearch({ paged, placeholder = 'Cari...' }) {
  return (
    <div className="admin-list-search">
      <input type="search" value={paged.query} onChange={e => paged.search(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  )
}

function Pager({ paged }) {
  const { page, pageCount, setPage, total, size } = paged
  if (total === 0) return null
  const from = (page - 1) * size + 1
  const to = Math.min(page * size, total)
  const pages = []
  for (let i = 1; i <= pageCount; i++) {
    if (i === 1 || i === pageCount || Math.abs(i - page) <= 1) pages.push(i)
    else if (pages[pages.length - 1] !== '...') pages.push('...')
  }
  const go = (n) => { setPage(n) }
  return (
    <nav className="admin-pager" aria-label="Halaman daftar">
      <span className="admin-pager-info">{from}-{to} dari {total}</span>
      {pageCount > 1 && (
        <div className="admin-pager-buttons">
          <button type="button" onClick={() => go(page - 1)} disabled={page === 1} aria-label="Halaman sebelumnya">‹</button>
          {pages.map((n, i) => n === '...'
            ? <span key={`gap-${i}`} className="admin-pager-gap">...</span>
            : <button type="button" key={n} className={n === page ? 'active' : ''} aria-current={n === page ? 'page' : undefined} onClick={() => go(n)}>{n}</button>)}
          <button type="button" onClick={() => go(page + 1)} disabled={page === pageCount} aria-label="Halaman berikutnya">›</button>
        </div>
      )}
    </nav>
  )
}

/* ---------------- Konten (Berita / Video / Galeri) ---------------- */

// ImageField: pilih sumber gambar lewat dropdown, tempel URL atau unggah file ke website.
// Nilai yang disimpan tetap satu teks: URL https://... atau tautan hasil unggah "/uploads/content/...".
function ImageField({ label, value, onChange, token, placeholder = 'https://...jpg' }) {
  const [mode, setMode] = useState(String(value || '').startsWith('/uploads/') ? 'upload' : 'url')
  const [state, setState] = useState({ busy: false, message: '' })
  useEffect(() => { if (String(value || '').startsWith('/uploads/')) setMode('upload') }, [value])

  const upload = async (file) => {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) { setState({ busy: false, message: 'Ukuran gambar maksimal 5 MB.' }); return }
    setState({ busy: true, message: `Mengunggah ${file.name}...` })
    try {
      const body = new FormData()
      body.append('file', file)
      const response = await fetch(`${api}/admin/content/upload`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.message || 'Gagal mengunggah gambar.')
      onChange(result.data.url)
      setState({ busy: false, message: `${file.name} terunggah.` })
    } catch (error) { setState({ busy: false, message: error.message }) }
  }

  return (
    <div className="image-field">
      <div className="image-field-head">
        <span>{label}</span>
        <select value={mode} onChange={e => { setMode(e.target.value); setState({ busy: false, message: '' }) }} aria-label={`Sumber ${label}`}>
          <option value="url">Masukkan URL</option>
          <option value="upload">Unggah file</option>
        </select>
      </div>
      {mode === 'url'
        ? <input type="url" value={String(value || '').startsWith('/uploads/') ? '' : value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
        : <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={state.busy} onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} />}
      {mode === 'upload' && <p className="admin-form-hint">JPG, PNG, WEBP, atau GIF, maksimal 5 MB.</p>}
      {state.message && <p className="admin-form-hint">{state.message}</p>}
      {value && (
        <div className="image-field-preview">
          <img src={value} alt="Pratinjau" onError={e => { e.currentTarget.style.display = 'none' }} onLoad={e => { e.currentTarget.style.display = '' }} />
          <button type="button" onClick={() => { onChange(''); setState({ busy: false, message: '' }) }}>Hapus gambar</button>
        </div>
      )}
    </div>
  )
}

function ContentView() {
  const { items, message, setMessage, load, token } = useAdminList('/content')
  const [form, setForm] = useState(blankContent)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const typed = useMemo(() => typeFilter === 'all' ? items : items.filter(i => i.type === typeFilter), [items, typeFilter])
  const paged = usePaged(typed, i => [i.title, i.category, i.description])

  const submit = async (event) => {
    event.preventDefault()
    setBusy(editing ? 'update' : 'create')
    try {
      await adminRequest(token, `/content${editing ? `/${editing}` : ''}`, editing ? 'PUT' : 'POST', form)
      setMessage('Konten tersimpan.'); setForm(blankContent); setEditing(null); load()
    } catch (error) { setMessage(error.message) } finally { setBusy('') }
  }
  const edit = (item) => {
    setEditing(item.id)
    setForm({ type: item.type, title: item.title, category: item.category || '', description: item.description || '', body: item.body || '', mediaUrl: item.mediaUrl || '', thumbnailUrl: item.thumbnailUrl || '', color: item.color || 'gold' })
    document.querySelector('.admin-layout .content-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const remove = async (id) => {
    if (!window.confirm('Hapus konten ini?')) return
    await fetch(`${api}/admin/content/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    load()
  }

  return (
    <section className="admin-layout">
      <form className="content-form" onSubmit={submit}>
        <div className="form-heading"><h2>{editing ? 'Ubah konten' : 'Tambah konten'}</h2>{editing && <button type="button" onClick={() => { setEditing(null); setForm(blankContent) }}>Batal</button>}</div>
        <label>Jenis konten<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}><option value="news">Berita</option><option value="video">Video</option><option value="gallery">Galeri</option></select></label>
        <label>Judul<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></label>
        <label>Kategori / label<input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} placeholder="Contoh: Pengumuman" /></label>
        <label>Ringkasan<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} required /></label>
        {form.type === 'news' && <label>Isi artikel (paragraf dipisah baris kosong)<textarea value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} placeholder="Paragraf pertama.&#10;&#10;Paragraf kedua." /></label>}
        {form.type === 'news' && <ImageField label="Gambar sampul (opsional)" value={form.thumbnailUrl} onChange={v => setForm(f => ({ ...f, thumbnailUrl: v }))} token={token} />}
        {form.type === 'video' && <label>URL video / media (opsional)<input type="url" value={form.mediaUrl} onChange={e => setForm({ ...form, mediaUrl: e.target.value })} placeholder="YouTube atau https://...mp4" /></label>}
        {form.type === 'video' && <ImageField label="Thumbnail video (opsional)" value={form.thumbnailUrl} onChange={v => setForm(f => ({ ...f, thumbnailUrl: v }))} token={token} placeholder="Otomatis bila URL YouTube" />}
        {form.type === 'gallery' && <ImageField label="Foto (opsional)" value={form.mediaUrl} onChange={v => setForm(f => ({ ...f, mediaUrl: v }))} token={token} />}
        <label>Warna kartu<select value={form.color} onChange={e => setForm({ ...form, color: e.target.value })}><option value="gold">Emas</option><option value="blue">Biru</option><option value="red">Merah</option><option value="green">Hijau</option></select></label>
        <button className="button dark" type="submit" disabled={busy}>{busy ? 'Menyimpan…' : (editing ? 'Simpan perubahan' : 'Terbitkan konten')} <b>→</b></button>
        {message && <p className="form-message">{message}</p>}
      </form>
      <section className="content-list">
        <div className="form-heading"><h2>Konten terbit</h2><span>{items.length} item</span></div>
        <div className="admin-list-tools">
          <ListSearch paged={paged} placeholder="Cari judul atau kategori..." />
          <div className="admin-chip-group" role="group" aria-label="Saring jenis konten">
            {[['all', 'Semua'], ['news', 'Berita'], ['video', 'Video'], ['gallery', 'Galeri']].map(([key, label]) => (
              <button type="button" key={key} className={typeFilter === key ? 'active' : ''} onClick={() => { setTypeFilter(key); paged.setPage(1) }}>{label}</button>
            ))}
          </div>
        </div>
        {paged.total === 0 && <p className="empty-state">Tidak ada konten yang cocok.</p>}
        {paged.pageItems.map(item => (
          <article className="admin-item" key={item.id}>
            <div className={`admin-swatch ${item.color}`} />
            <div><p className="card-meta">{item.type} · {item.category || 'Tanpa kategori'}</p><h3>{item.title}</h3><p>{item.description}</p></div>
            <div className="admin-actions"><button onClick={() => edit(item)}>Ubah</button><button onClick={() => remove(item.id)}>Hapus</button></div>
          </article>
        ))}
        <Pager paged={paged} />
      </section>
    </section>
  )
}

/* ---------------- Timeline ---------------- */

// Timeline disimpan per tahun. Tahun yang diedit otomatis mengikuti periode PKM yang sedang dibuka,
// dan bisa diganti lewat pilihan tahun (mis. dari tombol "Atur timeline" di tab Periode PKM).
function TimelineView({ initialYear }) {
  const { items, message, setMessage, load, token } = useAdminList('/timeline')
  const { items: periods } = useAdminList('/periods')
  const activePeriod = periods.find(p => p.status === 'open')
  const [year, setYear] = useState(initialYear || null)
  const blank = (y) => ({ year: y || new Date().getFullYear(), stage: '', label: '', note: '', order: 0 })
  const [form, setForm] = useState(() => blank(initialYear))
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)

  // Bila tahun belum dipilih, ikuti periode aktif; bila belum ada periode aktif, pakai tahun timeline terbaru.
  useEffect(() => {
    if (year) return
    const latest = items.reduce((max, t) => Math.max(max, Number(t.year) || 0), 0)
    const next = activePeriod?.year || latest || null
    if (next) { setYear(next); setForm(f => (editing ? f : blank(next))) }
  }, [activePeriod?.year, items.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const years = useMemo(() => {
    const set = new Set([...items.map(i => Number(i.year)), ...periods.map(p => Number(p.year))])
    if (year) set.add(Number(year))
    return [...set].filter(Boolean).sort((a, b) => b - a)
  }, [items, periods, year])
  const sorted = useMemo(() => items.filter(i => !year || Number(i.year) === Number(year)).sort((a, b) => a.order - b.order), [items, year])
  const paged = usePaged(sorted, i => [String(i.year), i.stage, i.label, i.note])
  const periodOfYear = periods.find(p => Number(p.year) === Number(year))

  const changeYear = (value) => { const y = Number(value); setYear(y); setEditing(null); setForm(blank(y)) }
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await adminRequest(token, `/timeline${editing ? `/${editing}` : ''}`, editing ? 'PUT' : 'POST', form)
      setMessage('Tahapan timeline tersimpan.'); setForm(blank(year)); setEditing(null); load()
    } catch (error) { setMessage(error.message) } finally { setBusy(false) }
  }
  const edit = (item) => { setEditing(item.id); setForm({ year: item.year, stage: item.stage, label: item.label || '', note: item.note || '', order: item.order || 0 }) }
  const remove = async (id) => {
    if (!window.confirm('Hapus tahapan ini?')) return
    await fetch(`${api}/admin/timeline/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    load()
  }

  return (
    <section className="admin-layout">
      <form className="content-form" onSubmit={submit}>
        <div className="form-heading"><h2>{editing ? 'Ubah tahapan' : 'Tambah tahapan'}</h2>{editing && <button type="button" onClick={() => { setEditing(null); setForm(blank(year)) }}>Batal</button>}</div>
        <p className="section-copy admin-form-note">
          {activePeriod
            ? <>Periode aktif: <strong>{activePeriod.name}</strong>. Beranda menampilkan timeline tahun {activePeriod.year}.</>
            : 'Belum ada periode yang dibuka. Beranda menampilkan timeline tahun terbaru.'}
        </p>
        <label>Tahun<input type="number" value={form.year} onChange={e => setForm({ ...form, year: Number(e.target.value) })} required /></label>
        <label>Tahapan<input value={form.stage} onChange={e => setForm({ ...form, stage: e.target.value })} placeholder="Contoh: Seleksi proposal (internal Unila)" required /></label>
        <label>Tanggal / jadwal<input value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} placeholder="Contoh: 1 – 15 Februari 2027" /></label>
        <label>Catatan<textarea value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label>
        <label>Urutan (1 = paling awal)<input type="number" value={form.order} onChange={e => setForm({ ...form, order: Number(e.target.value) })} /></label>
        <button className="button dark" type="submit" disabled={busy}>{busy ? 'Menyimpan…' : (editing ? 'Simpan perubahan' : 'Tambah tahapan')} <b>→</b></button>
        {message && <p className="form-message">{message}</p>}
      </form>
      <section className="content-list">
        <div className="form-heading">
          <h2>Timeline PKM {year || ''}</h2>
          <span>{periodOfYear ? `${periodOfYear.name} · ${PERIOD_STATUS[periodOfYear.status]?.[0] || periodOfYear.status}` : 'Belum ada periode untuk tahun ini'}</span>
        </div>
        <label className="admin-year-select">Tampilkan tahun
          <select value={year || ''} onChange={e => changeYear(e.target.value)}>
            {years.map(y => <option key={y} value={y}>{y}{activePeriod && Number(activePeriod.year) === y ? ' (periode aktif)' : ''}</option>)}
          </select>
        </label>
        <ListSearch paged={paged} placeholder="Cari tahapan..." />
        {paged.total === 0 && <p className="empty-state">Belum ada tahapan untuk tahun ini.</p>}
        {paged.pageItems.map(item => (
          <article className="admin-item" key={item.id}>
            <div className="admin-swatch gold" />
            <div><p className="card-meta">{item.year} · urutan {item.order || 0}</p><h3>{item.stage}</h3><p>{item.label}{item.note ? ` · ${item.note}` : ''}</p></div>
            <div className="admin-actions"><button onClick={() => edit(item)}>Ubah</button><button onClick={() => remove(item.id)}>Hapus</button></div>
          </article>
        ))}
        <Pager paged={paged} />
      </section>
    </section>
  )
}

/* ---------------- Pedoman ---------------- */

function PedomanView() {
  const { items, message, setMessage, load, token } = useAdminList('/pedoman')
  const [form, setForm] = useState({ year: new Date().getFullYear(), title: '', fileUrl: '', source: '', note: '' })
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const sorted = useMemo(() => [...items].sort((a, b) => b.year - a.year), [items])
  const paged = usePaged(sorted, i => [String(i.year), i.title, i.source, i.note])

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await adminRequest(token, `/pedoman${editing ? `/${editing}` : ''}`, editing ? 'PUT' : 'POST', form)
      setMessage('Pedoman tersimpan.'); setForm({ year: new Date().getFullYear(), title: '', fileUrl: '', source: '', note: '' }); setEditing(null); load()
    } catch (error) { setMessage(error.message) } finally { setBusy(false) }
  }
  const edit = (item) => { setEditing(item.id); setForm({ year: item.year, title: item.title, fileUrl: item.fileUrl || '', source: item.source || '', note: item.note || '' }) }
  const remove = async (id) => {
    if (!window.confirm('Hapus pedoman ini?')) return
    await fetch(`${api}/admin/pedoman/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    load()
  }

  return (
    <section className="admin-layout">
      <form className="content-form" onSubmit={submit}>
        <div className="form-heading"><h2>{editing ? 'Ubah pedoman' : 'Tambah pedoman'}</h2>{editing && <button type="button" onClick={() => { setEditing(null); setForm({ year: new Date().getFullYear(), title: '', fileUrl: '', source: '', note: '' }) }}>Batal</button>}</div>
        <label>Tahun<input type="number" value={form.year} onChange={e => setForm({ ...form, year: Number(e.target.value) })} required /></label>
        <label>Judul dokumen<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Contoh: Buku Panduan PKM 2026" required /></label>
        <label>URL file PDF / tautan unduhan<input type="url" value={form.fileUrl} onChange={e => setForm({ ...form, fileUrl: e.target.value })} placeholder="https://…pdf atau halaman unduhan" /></label>
        <label>Sumber / penerbit<input value={form.source} onChange={e => setForm({ ...form, source: e.target.value })} placeholder="Contoh: SIMBELMAWA" /></label>
        <label>Catatan<textarea value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label>
        <button className="button dark" type="submit" disabled={busy}>{busy ? 'Menyimpan…' : (editing ? 'Simpan perubahan' : 'Tambah pedoman')} <b>→</b></button>
        {message && <p className="form-message">{message}</p>}
      </form>
      <section className="content-list">
        <div className="form-heading"><h2>Daftar pedoman</h2><span>{items.length} dokumen</span></div>
        <ListSearch paged={paged} placeholder="Cari judul atau tahun..." />
        {paged.total === 0 && <p className="empty-state">Tidak ada pedoman yang cocok.</p>}
        {paged.pageItems.map(item => (
          <article className="admin-item" key={item.id}>
            <div className="admin-swatch blue" />
            <div><p className="card-meta">{item.year} · {item.source || 'Dokumen resmi'}</p><h3>{item.title}</h3><p>{item.note}{item.fileUrl ? ` · ${item.fileUrl}` : ' (belum ada tautan)'}</p></div>
            <div className="admin-actions"><button onClick={() => edit(item)}>Ubah</button><button onClick={() => remove(item.id)}>Hapus</button></div>
          </article>
        ))}
        <Pager paged={paged} />
      </section>
    </section>
  )
}

/* ---------------- Portofolio ---------------- */

function PortfolioView() {
  const { items, message, setMessage, load, token } = useAdminList('/portfolio')
  const [form, setForm] = useState({ year: new Date().getFullYear(), title: '', team: '', scheme: 'PKM-K', faculty: '', prodi: '', description: '', link: '' })
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const sorted = useMemo(() => [...items].sort((a, b) => b.year - a.year), [items])
  const paged = usePaged(sorted, i => [String(i.year), i.title, i.team, i.scheme, i.faculty, i.prodi])

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await adminRequest(token, `/portfolio${editing ? `/${editing}` : ''}`, editing ? 'PUT' : 'POST', form)
      setMessage('Proposal tersimpan.'); setForm({ year: new Date().getFullYear(), title: '', team: '', scheme: 'PKM-K', faculty: '', prodi: '', description: '', link: '' }); setEditing(null); load()
    } catch (error) { setMessage(error.message) } finally { setBusy(false) }
  }
  const edit = (item) => { setEditing(item.id); setForm({ year: item.year, title: item.title, team: item.team || '', scheme: item.scheme || 'PKM-K', faculty: item.faculty || '', prodi: item.prodi || '', description: item.description || '', link: item.link || '' }) }
  const remove = async (id) => {
    if (!window.confirm('Hapus proposal ini?')) return
    await fetch(`${api}/admin/portfolio/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    load()
  }

  return (
    <section className="admin-layout">
      <form className="content-form" onSubmit={submit}>
        <div className="form-heading"><h2>{editing ? 'Ubah proposal' : 'Tambah proposal'}</h2>{editing && <button type="button" onClick={() => { setEditing(null); setForm({ year: new Date().getFullYear(), title: '', team: '', scheme: 'PKM-K', faculty: '', prodi: '', description: '', link: '' }) }}>Batal</button>}</div>
        <label>Tahun pendanaan<input type="number" value={form.year} onChange={e => setForm({ ...form, year: Number(e.target.value) })} required /></label>
        <label>Judul proposal<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></label>
        <label>Skema<select value={form.scheme} onChange={e => setForm({ ...form, scheme: e.target.value })}>{Object.keys(schemeNames).map(s => <option key={s} value={s}>{s} · {schemeNames[s]}</option>)}</select></label>
        <label>Tim (dipisah koma)<input value={form.team} onChange={e => setForm({ ...form, team: e.target.value })} placeholder="Nama anggota tim" /></label>
        <label>Fakultas<input value={form.faculty} onChange={e => setForm({ ...form, faculty: e.target.value })} placeholder="Contoh: FMIPA" /></label>
        <label>Prodi<input value={form.prodi} onChange={e => setForm({ ...form, prodi: e.target.value })} placeholder="Contoh: Ilmu Komputer" /></label>
        <label>Ringkasan proposal<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
        <label>Tautan luaran (opsional)<input type="url" value={form.link} onChange={e => setForm({ ...form, link: e.target.value })} placeholder="https://…" /></label>
        <button className="button dark" type="submit" disabled={busy}>{busy ? 'Menyimpan…' : (editing ? 'Simpan perubahan' : 'Tambah proposal')} <b>→</b></button>
        {message && <p className="form-message">{message}</p>}
      </form>
      <section className="content-list">
        <div className="form-heading"><h2>Arsip proposal</h2><span>{items.length} proposal</span></div>
        <ListSearch paged={paged} placeholder="Cari judul, tim, skema, fakultas..." />
        {paged.total === 0 && <p className="empty-state">Tidak ada proposal yang cocok.</p>}
        {paged.pageItems.map(item => (
          <article className="admin-item" key={item.id}>
            <div className="admin-swatch green" />
            <div><p className="card-meta">{item.year} · {item.scheme || 'PKM'} · {item.faculty || '-'}</p><h3>{item.title}</h3><p>{item.team}</p></div>
            <div className="admin-actions"><button onClick={() => edit(item)}>Ubah</button><button onClick={() => remove(item.id)}>Hapus</button></div>
          </article>
        ))}
        <Pager paged={paged} />
      </section>
    </section>
  )
}

/* ---------------- Masukan (Kritik & Saran / Kontak) ---------------- */

function FeedbackView() {
  const { items, setItems, load, token } = useAdminList('/feedback')

  const markRead = async (id) => {
    await fetch(`${api}/admin/feedback/${id}/read`, { method: 'PUT', headers: { Authorization: `Bearer ${token}` } })
    load()
  }
  const remove = async (id) => {
    if (!window.confirm('Hapus pesan ini?')) return
    await fetch(`${api}/admin/feedback/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    load()
  }
  const unread = items.filter((item) => !item.read).length
  const [readFilter, setReadFilter] = useState('all')
  const shown = useMemo(() => readFilter === 'unread' ? items.filter(i => !i.read) : items, [items, readFilter])
  const paged = usePaged(shown, i => [i.name, i.email, i.message])

  return (
    <section className="admin-feedback">
      <div className="form-heading"><h2>Masukan dari pengunjung</h2><span>{unread} belum dibaca</span></div>
      {items.length === 0 && <p className="empty-state">Belum ada masukan masuk.</p>}
      {items.length > 0 && (
        <div className="admin-list-tools">
          <ListSearch paged={paged} placeholder="Cari nama, email, atau isi pesan..." />
          <div className="admin-chip-group" role="group" aria-label="Saring masukan">
            {[['all', 'Semua'], ['unread', 'Belum dibaca']].map(([key, label]) => (
              <button type="button" key={key} className={readFilter === key ? 'active' : ''} onClick={() => { setReadFilter(key); paged.setPage(1) }}>{label}</button>
            ))}
          </div>
        </div>
      )}
      {items.length > 0 && paged.total === 0 && <p className="empty-state">Tidak ada masukan yang cocok.</p>}
      {paged.pageItems.map((item) => (
        <article className={`admin-item feedback-item ${item.read ? 'read' : 'unread'}`} key={item.id}>
          <div className={`admin-swatch ${item.kind === 'saran' ? 'gold' : 'blue'}`} />
          <div>
            <p className="card-meta">{item.kind === 'saran' ? 'Kritik & Saran' : 'Form Kontak'}{!item.read && ' · BARU'}</p>
            <h3>{item.name || 'Anonim'}{item.email ? ` · ${item.email}` : ''}</h3>
            <p className="feedback-message">{item.message}</p>
            <p className="feedback-date">{new Date(item.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
          </div>
          <div className="admin-actions">
            {!item.read && <button onClick={() => markRead(item.id)}>Tandai dibaca</button>}
            <button onClick={() => remove(item.id)}>Hapus</button>
          </div>
        </article>
      ))}
      <Pager paged={paged} />
    </section>
  )
}

/* ---------------- Statistik skema ---------------- */

function StatsView() {
  const { items, message } = useAdminList('/stats')
  const total = items.reduce((sum, item) => sum + (item.count || 0), 0)

  return (
    <section className="admin-stats">
      <div className="form-heading"><h2>Usulan per skema PKM</h2><span>{items.length} skema</span></div>
      <p className="section-copy">Dihitung otomatis dari data proposal (status bukan draf) melalui view <code>v_scheme_stats</code>, tidak dapat diubah manual. Total {total} usulan.</p>
      <div className="stats-editor">
        {items.map((item) => (
          <div className="stat-input" key={item.scheme}>
            <span><b>{item.scheme}</b><small>{schemeNames[item.scheme] || 'Skema PKM'}</small></span>
            <strong className="stat-value">{item.count ?? 0}</strong>
          </div>
        ))}
      </div>
      {message && <p className="form-message">{message}</p>}
    </section>
  )
}

/* ---------------- Kontak ---------------- */

function ContactView() {
  const token = getAuthToken()
  const [form, setForm] = useState(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch(`${api}/admin/contact`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        const result = await response.json().catch(() => null)
        if (!response.ok) {
          if (response.status === 401) { localStorage.clear(); window.location.reload(); return }
          return
        }
        setForm(result?.data || {})
      })
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await adminRequest(token, '/contact', 'PUT', form)
      setMessage('Informasi kontak tersimpan.')
    } catch (error) { setMessage(error.message) } finally { setBusy(false) }
  }

  if (!form) return <section className="admin-feedback"><p className="form-message">Memuat…</p></section>

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  return (
    <section className="admin-layout">
      <form className="content-form" onSubmit={save}>
        <div className="form-heading"><h2>Informasi kontak</h2></div>
        <label>Alamat<textarea value={form.address || ''} onChange={set('address')} /></label>
        <label>Email<input type="email" value={form.email || ''} onChange={set('email')} /></label>
        <label>Telepon<input value={form.phone || ''} onChange={set('phone')} placeholder="(0721) 000 000" /></label>
        <label>WhatsApp<input value={form.whatsApp || ''} onChange={set('whatsApp')} placeholder="+62 812 0000 0000" /></label>
        <label>Instagram (dengan @)<input value={form.instagram || ''} onChange={set('instagram')} placeholder="@pkmcenter.unila" /></label>
        <label>Facebook<input value={form.facebook || ''} onChange={set('facebook')} /></label>
        <label>URL peta (embed)<input value={form.mapEmbed || ''} onChange={set('mapEmbed')} placeholder="https://maps.google.com/maps?q=…&output=embed" /></label>
        <button className="button dark" type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan kontak'} <b>→</b></button>
        {message && <p className="form-message">{message}</p>}
      </form>
      <section className="content-list"><div className="form-heading"><h2>Pratinjau</h2></div><p className="section-copy">Data ini tampil pada halaman Kontak (#kontak). Peta menggunakan URL embed tanpa API key.</p></section>
    </section>
  )
}

/* ---------------- AI Gateway (9Router & PKMATE) ---------------- */

function AIGatewayView() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  // State riwayat terpaginasi
  const [historyItems, setHistoryItems] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyMeta, setHistoryMeta] = useState({ total: 0, page: 1, totalPages: 1, limit: 15, models: [] })
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [modelFilter, setModelFilter] = useState('all')
  const [requesterFilter, setRequesterFilter] = useState('all')
  const [selectedItem, setSelectedItem] = useState(null)
  const [deletingId, setDeletingId] = useState('')
  const [copiedField, setCopiedField] = useState('')

  const fetchOverview = async () => {
    const token = getAuthToken()
    setRefreshing(true)
    setErrorMsg('')
    try {
      const res = await fetch(`${api}/admin/ai/overview`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.status === 401) {
        localStorage.clear()
        window.location.reload()
        return
      }
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(json?.message || 'Gagal memuat status AI Gateway.')
      }
      setData(json)
    } catch (err) {
      setErrorMsg(err?.message || 'Tidak dapat memuat statistik admin AI Gateway.')
      try {
        const statusRes = await fetch(`${api}/ai/status`)
        const statusJson = await statusRes.json()
        setData({
          gatewayStatus: statusJson.gatewayStatus,
          gatewayCode: statusJson.gatewayCode,
          gatewayUrl: statusJson.gatewayUrl,
          activeModel: statusJson.activeModel,
          availableModels: [],
          modelBreakdown: [],
          totalAnalyses: 0,
          recentAnalyses: [],
        })
      } catch {
        setData({ gatewayStatus: 'offline', gatewayCode: 503, totalAnalyses: 0, recentAnalyses: [] })
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const fetchHistory = async (targetPage = 1, q = searchQuery, model = modelFilter, requester = requesterFilter) => {
    const token = getAuthToken()
    setHistoryLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: '15',
      })
      if (q.trim()) params.set('q', q.trim())
      if (model && model !== 'all') params.set('model', model)
      if (requester && requester !== 'all') params.set('requester', requester)

      const res = await fetch(`${api}/admin/ai/history?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.status === 401) {
        localStorage.clear()
        window.location.reload()
        return
      }
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(json?.message || 'Gagal memuat riwayat AI.')
      }
      setHistoryItems(json?.data || [])
      setHistoryMeta({
        total: json?.total ?? 0,
        page: json?.page ?? targetPage,
        totalPages: json?.totalPages ?? 1,
        limit: json?.limit ?? 15,
        models: json?.models || [],
      })
    } catch (err) {
      setErrorMsg((prev) => prev || err?.message || 'Gagal memuat daftar riwayat AI.')
    } finally {
      setHistoryLoading(false)
    }
  }

  useEffect(() => {
    fetchOverview()
    fetchHistory(1, '', 'all', 'all')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const refreshAll = () => {
    fetchOverview()
    fetchHistory(historyMeta.page, searchQuery, modelFilter, requesterFilter)
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    setSearchQuery(searchInput)
    fetchHistory(1, searchInput, modelFilter, requesterFilter)
  }

  const handleModelChange = (val) => {
    setModelFilter(val)
    fetchHistory(1, searchQuery, val, requesterFilter)
  }

  const handleRequesterChange = (val) => {
    setRequesterFilter(val)
    fetchHistory(1, searchQuery, modelFilter, val)
  }

  const handleDeleteHistory = async (item) => {
    if (!item?.id || !window.confirm('Hapus entri riwayat konsultasi AI ini?')) return
    const token = getAuthToken()
    setDeletingId(item.id)
    try {
      const res = await fetch(`${api}/admin/ai/history/${item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err?.message || 'Gagal menghapus riwayat.')
      }
      if (selectedItem?.id === item.id) setSelectedItem(null)
      await Promise.all([
        fetchOverview(),
        fetchHistory(historyMeta.page, searchQuery, modelFilter, requesterFilter),
      ])
    } catch (err) {
      alert(err?.message || 'Gagal menghapus entri riwayat.')
    } finally {
      setDeletingId('')
    }
  }

  const copyText = (text, key) => {
    if (!text) return
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedField(key)
      setTimeout(() => setCopiedField(''), 1800)
    }).catch(() => {})
  }

  if (loading) {
    return (
      <section className="admin-ai-gateway" style={{ padding: '2.5rem 5.5vw 5rem', maxWidth: '1440px', margin: '0 auto', boxSizing: 'border-box' }}>
        <p className="section-copy">Memeriksa konektivitas, model, dan riwayat AI Gateway 9Router…</p>
      </section>
    )
  }

  const isOnline = data?.gatewayStatus === 'online'
  const displayedItems = historyItems.length > 0 || historyMeta.total > 0 || searchQuery || modelFilter !== 'all' || requesterFilter !== 'all'
    ? historyItems
    : (data?.recentAnalyses || [])
  const fromIdx = historyMeta.total === 0 ? 0 : (historyMeta.page - 1) * historyMeta.limit + 1
  const toIdx = Math.min(historyMeta.page * historyMeta.limit, historyMeta.total)

  return (
    <section className="admin-ai-gateway" style={{ padding: '2.5rem 5.5vw 5rem', maxWidth: '1440px', margin: '0 auto', boxSizing: 'border-box' }}>
      <div className="form-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2>Monitoring &amp; Riwayat AI Gateway (9Router &amp; PKMATE)</h2>
          <p className="section-copy">Pemantauan status gateway, statistik pemakaian model LLM, dan riwayat lengkap seluruh sesi konsultasi PKMATE.</p>
        </div>
        <button
          type="button"
          className="button dark"
          onClick={refreshAll}
          disabled={refreshing || historyLoading}
          style={{ fontSize: '0.82rem', padding: '0.5rem 1rem' }}
        >
          {refreshing || historyLoading ? 'Memperbarui…' : 'Segarkan Data'} <b>↻</b>
        </button>
      </div>

      {errorMsg && (
        <div style={{ marginBottom: '1rem', padding: '0.85rem 1rem', borderRadius: '12px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.86rem', fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', marginTop: '1rem', marginBottom: '1.75rem' }}>
        {/* Card 1: Status Gateway */}
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Status 9Router Gateway</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{
              width: '12px',
              height: '12px',
              borderRadius: '50%',
              background: isOnline ? '#10b981' : '#ef4444',
              boxShadow: isOnline ? '0 0 10px rgba(16, 185, 129, 0.7)' : 'none',
            }} />
            <span style={{ fontSize: '1.2rem', fontWeight: 700, color: isOnline ? '#059669' : '#dc2626' }}>
              {isOnline ? 'Online & Terhubung' : (data?.gatewayStatus || 'Terputus (Offline)')}
            </span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.6rem' }}>
            Endpoint: <code style={{ background: '#f1f5f9', padding: '0.15rem 0.4rem', borderRadius: '4px', color: '#0f172a' }}>{data?.gatewayUrl || 'http://9router:20128/v1'}</code>
          </div>
        </div>

        {/* Card 2: Model Aktif */}
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Combo / Model Aktif</div>
          <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
            {data?.activeModel || 'pkm-brainstorming'}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.6rem' }}>
            Model Tersedia:{' '}
            <span style={{ color: '#0071e3', fontWeight: 600 }}>
              {data?.availableModels?.length ? data.availableModels.join(', ') : 'Claude Sonnet 4.6 / Gemini Flash'}
            </span>
          </div>
        </div>

        {/* Card 3: Total Konsultasi & Breakdown Model */}
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Total Konsultasi PKMATE</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0071e3' }}>
            {data?.totalAnalyses ?? historyMeta.total ?? 0}
          </div>
          {data?.modelBreakdown?.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.5rem' }}>
              {data.modelBreakdown.map((m) => (
                <span key={m.modelName} style={{ background: '#f1f5f9', color: '#334155', padding: '0.15rem 0.5rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 600 }}>
                  {m.modelName}: {m.count}
                </span>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
              Tersimpan di tabel <code>ai_analyses</code>
            </div>
          )}
        </div>
      </div>

      {/* Akses Cepat Dashboard 9Router */}
      <div style={{ background: 'linear-gradient(135deg, #071938, #0f2e5c)', color: '#fff', borderRadius: '16px', padding: '1.25rem 1.5rem', marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#fff' }}>Dashboard Internal 9Router (Port 20128)</h3>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
            Kelola API key, pantau token usage, atur prioritas model (Tier 1-3), atau ganti provider LLM pada jaringan internal server.
          </p>
        </div>
        <a
          href={import.meta.env.VITE_9ROUTER_URL || `${window.location.protocol}//${window.location.hostname}:20128`}
          target="_blank"
          rel="noreferrer"
          className="button"
          style={{ background: '#0071e3', color: '#fff', border: 'none', padding: '0.6rem 1.1rem', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 600, textDecoration: 'none' }}
        >
          Buka 9Router UI ↗
        </a>
      </div>

      {/* Riwayat Lengkap Konsultasi AI */}
      <div className="content-list">
        <div className="form-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <h2>Riwayat Konsultasi AI Gateway</h2>
            <p className="section-copy">Klik salah satu baris atau tombol <strong>Detail</strong> untuk membaca pertanyaan penuh, jawaban lengkap AI, serta info pengirim.</p>
          </div>
          <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#475569' }}>
            {historyMeta.total > 0 ? `Menampilkan ${fromIdx}–${toIdx} dari ${historyMeta.total} riwayat` : '0 riwayat ditemukan'}
          </span>
        </div>

        {/* Filter & Pencarian */}
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem', alignItems: 'center' }}>
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari ide, jawaban AI, nama/email pengguna, atau model..."
            aria-label="Cari riwayat AI"
            style={{ flex: '1 1 260px', minHeight: '2.5rem', marginTop: 0, padding: '0.5rem 0.85rem', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#fff' }}
          />
          <select
            value={modelFilter}
            onChange={(e) => handleModelChange(e.target.value)}
            aria-label="Filter model AI"
            style={{ width: 'auto', minWidth: '170px', minHeight: '2.5rem', marginTop: 0, padding: '0.5rem 2.2rem 0.5rem 0.8rem', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
          >
            <option value="all">Semua Model</option>
            {historyMeta.models.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <select
            value={requesterFilter}
            onChange={(e) => handleRequesterChange(e.target.value)}
            aria-label="Filter tipe pengguna"
            style={{ width: 'auto', minWidth: '160px', minHeight: '2.5rem', marginTop: 0, padding: '0.5rem 2.2rem 0.5rem 0.8rem', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
          >
            <option value="all">Semua Pengirim</option>
            <option value="auth">Akun Terdaftar</option>
            <option value="guest">Tamu (Publik)</option>
          </select>
          <button
            type="submit"
            className="button dark"
            style={{ minHeight: '2.5rem', padding: '0.45rem 1rem', fontSize: '0.82rem' }}
          >
            Cari
          </button>
          {(searchQuery || modelFilter !== 'all' || requesterFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('')
                setSearchQuery('')
                setModelFilter('all')
                setRequesterFilter('all')
                fetchHistory(1, '', 'all', 'all')
              }}
              style={{ minHeight: '2.5rem', padding: '0.45rem 0.9rem', borderRadius: '999px', border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontSize: '0.8rem', fontWeight: 600 }}
            >
              Reset
            </button>
          )}
        </form>

        {historyLoading && displayedItems.length === 0 ? (
          <p className="section-copy">Memuat riwayat konsultasi AI…</p>
        ) : displayedItems.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '2rem', textAlign: 'center', color: '#64748b' }}>
            Tidak ada riwayat konsultasi AI yang cocok dengan filter saat ini.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', background: '#fff', borderRadius: '14px', border: '1px solid #e2e8f0', opacity: historyLoading ? 0.65 : 1, transition: 'opacity 0.15s ease' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Waktu</th>
                  <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Pengirim</th>
                  <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Model</th>
                  <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Pertanyaan / Ide</th>
                  <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Ringkasan Hasil</th>
                  <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569', textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {displayedItems.map((item, idx) => (
                  <tr
                    key={item.id || idx}
                    onClick={() => setSelectedItem(item)}
                    style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                  >
                    <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap', color: '#64748b' }}>
                      {item.createdAt ? new Date(item.createdAt).toLocaleString('id-ID') : '-'}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{item.userName || (item.requestedBy ? 'Pengguna Terdaftar' : 'Tamu (Publik)')}</div>
                      {item.userEmail && <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{item.userEmail}</div>}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap' }}>
                      <span style={{
                        background: item.modelName === 'fallback-local-rule-engine' ? '#fef3c7' : '#e0e7ff',
                        color: item.modelName === 'fallback-local-rule-engine' ? '#92400e' : '#4338ca',
                        padding: '0.2rem 0.5rem',
                        borderRadius: '6px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                      }}>
                        {item.modelName || '9router'}
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', maxWidth: '260px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#1e293b' }}>
                      {item.inputText}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#475569' }}>
                      {item.outputText?.replace(/#/g, '')}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap', textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          style={{ padding: '0.3rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', color: '#0f172a', fontSize: '0.76rem', fontWeight: 600 }}
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => handleDeleteHistory(item)}
                          style={{ padding: '0.3rem 0.65rem', borderRadius: '8px', border: '1px solid #fecaca', background: '#fff5f5', color: '#b91c1c', fontSize: '0.76rem', fontWeight: 600 }}
                        >
                          {deletingId === item.id ? '…' : 'Hapus'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {historyMeta.totalPages > 1 && (
          <nav className="admin-pager" aria-label="Halaman riwayat AI" style={{ marginTop: '1rem' }}>
            <span className="admin-pager-info">Halaman {historyMeta.page} dari {historyMeta.totalPages} ({historyMeta.total} total)</span>
            <div className="admin-pager-buttons">
              <button
                type="button"
                disabled={historyMeta.page <= 1 || historyLoading}
                onClick={() => fetchHistory(historyMeta.page - 1, searchQuery, modelFilter, requesterFilter)}
                aria-label="Halaman sebelumnya"
              >
                ‹
              </button>
              {Array.from({ length: historyMeta.totalPages }, (_, i) => i + 1)
                .filter((p) => p === 1 || p === historyMeta.totalPages || Math.abs(p - historyMeta.page) <= 1)
                .map((p, idx, arr) => {
                  const prev = arr[idx - 1]
                  return (
                    <span key={p} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      {prev && p - prev > 1 && <span className="admin-pager-gap">...</span>}
                      <button
                        type="button"
                        className={p === historyMeta.page ? 'active' : ''}
                        disabled={historyLoading}
                        onClick={() => fetchHistory(p, searchQuery, modelFilter, requesterFilter)}
                      >
                        {p}
                      </button>
                    </span>
                  )
                })}
              <button
                type="button"
                disabled={historyMeta.page >= historyMeta.totalPages || historyLoading}
                onClick={() => fetchHistory(historyMeta.page + 1, searchQuery, modelFilter, requesterFilter)}
                aria-label="Halaman berikutnya"
              >
                ›
              </button>
            </div>
          </nav>
        )}
      </div>

      {/* Modal Detail Riwayat Konsultasi AI */}
      {selectedItem && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedItem(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15, 23, 42, 0.58)', backdropFilter: 'blur(6px)', display: 'grid', placeItems: 'center', padding: '1rem' }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-history-detail-title"
            onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(100%, 780px)', maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: '20px', padding: '1.5rem', boxShadow: '0 24px 60px rgba(15, 23, 42, 0.28)', border: '1px solid #e2e8f0' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '1rem' }}>
              <div>
                <p className="eyebrow" style={{ marginBottom: '0.35rem' }}>DETAIL LOG AI GATEWAY</p>
                <h3 id="ai-history-detail-title" style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a' }}>
                  Riwayat Konsultasi PKMATE
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                aria-label="Tutup detail"
                style={{ width: '2.2rem', height: '2.2rem', borderRadius: '50%', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#334155', fontSize: '1.15rem', fontWeight: 700 }}
              >
                ×
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem', padding: '0.85rem 1rem', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: '1.15rem', fontSize: '0.82rem' }}>
              <div>
                <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase' }}>Waktu</div>
                <div style={{ fontWeight: 600, color: '#0f172a' }}>{selectedItem.createdAt ? new Date(selectedItem.createdAt).toLocaleString('id-ID') : '-'}</div>
              </div>
              <div>
                <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase' }}>Pengirim</div>
                <div style={{ fontWeight: 600, color: '#0f172a' }}>{selectedItem.userName || 'Tamu (Publik)'}</div>
                {selectedItem.userEmail && <div style={{ color: '#64748b', fontSize: '0.74rem' }}>{selectedItem.userEmail}</div>}
              </div>
              <div>
                <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase' }}>Model &amp; Tipe</div>
                <div style={{ fontWeight: 600, color: '#4338ca' }}>{selectedItem.modelName || '9router'}</div>
                <div style={{ color: '#64748b', fontSize: '0.74rem' }}>{selectedItem.analysisType || 'brainstorm'}</div>
              </div>
            </div>

            <div style={{ marginBottom: '1.15rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <strong style={{ fontSize: '0.85rem', color: '#123b66' }}>Pertanyaan / Prompt Pengguna</strong>
                <button
                  type="button"
                  onClick={() => copyText(selectedItem.inputText, 'input')}
                  style={{ padding: '0.22rem 0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.74rem', fontWeight: 600 }}
                >
                  {copiedField === 'input' ? 'Tersalin!' : 'Salin Prompt'}
                </button>
              </div>
              <div style={{ padding: '0.9rem 1rem', borderRadius: '12px', background: '#f1f5f9', color: '#0f172a', fontSize: '0.88rem', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {selectedItem.inputText || '-'}
              </div>
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <strong style={{ fontSize: '0.85rem', color: '#123b66' }}>Jawaban Lengkap AI</strong>
                <button
                  type="button"
                  onClick={() => copyText(selectedItem.outputText, 'output')}
                  style={{ padding: '0.22rem 0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.74rem', fontWeight: 600 }}
                >
                  {copiedField === 'output' ? 'Tersalin!' : 'Salin Jawaban'}
                </button>
              </div>
              <div style={{ padding: '0.95rem 1rem', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', color: '#1e293b', fontSize: '0.86rem', lineHeight: 1.65, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: '38vh', overflowY: 'auto' }}>
                {selectedItem.outputText || '-'}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={deletingId === selectedItem.id}
                onClick={() => handleDeleteHistory(selectedItem)}
                style={{ padding: '0.55rem 1rem', borderRadius: '999px', border: '1px solid #fecaca', background: '#fef2f2', color: '#b91c1c', fontSize: '0.82rem', fontWeight: 600 }}
              >
                {deletingId === selectedItem.id ? 'Menghapus…' : 'Hapus Riwayat Ini'}
              </button>
              <button
                type="button"
                className="button dark"
                onClick={() => setSelectedItem(null)}
                style={{ fontSize: '0.84rem', padding: '0.55rem 1.25rem' }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

/* ---------------- Panel utama ---------------- */

/* ---------------- Bidang reviewer (akses seleksi ide & proposal) ---------------- */

function ReviewerFieldsView() {
  const { items, load, token, message } = useAdminList('/reviewers')
  const [fields, setFields] = useState([])
  const [draft, setDraft] = useState({})
  const [saving, setSaving] = useState('')
  const [notice, setNotice] = useState('')
  const paged = usePaged(items, r => [r.name, r.email])

  useEffect(() => {
    fetch(`${api}/fields`).then(r => r.json()).then(r => setFields(r.data || [])).catch(() => {})
  }, [])

  const selected = (reviewer) => draft[reviewer.id] ?? reviewer.fieldIds ?? []
  const toggle = (reviewer, fieldId) => {
    const current = selected(reviewer)
    const next = current.includes(fieldId) ? current.filter(id => id !== fieldId) : [...current, fieldId]
    setDraft(d => ({ ...d, [reviewer.id]: next }))
  }
  const save = async (reviewer) => {
    setSaving(reviewer.id)
    try {
      await adminRequest(token, `/reviewers/${reviewer.id}/fields`, 'PUT', { fieldIds: selected(reviewer) })
      setDraft(d => { const n = { ...d }; delete n[reviewer.id]; return n })
      setNotice(`Bidang ${reviewer.name} tersimpan.`)
      load()
    } catch (err) {
      setNotice(err.message)
    } finally {
      setSaving('')
    }
  }

  return (
    <section className="admin-reviewer-fields">
      <div className="form-heading"><h2>Bidang reviewer</h2><span>Reviewer hanya melihat ide dan proposal dari bidang yang dicentang</span></div>
      {(notice || message) && <p className="form-message">{notice || message}</p>}
      {items.length === 0 && <p className="empty-state">Belum ada akun dengan peran reviewer.</p>}
      {items.length > 0 && <ListSearch paged={paged} placeholder="Cari nama atau email reviewer..." />}
      {items.length > 0 && paged.total === 0 && <p className="empty-state">Tidak ada reviewer yang cocok.</p>}
      {paged.pageItems.map((reviewer) => (
        <article className="admin-item reviewer-field-item" key={reviewer.id}>
          <div>
            <h3>{reviewer.name}</h3>
            <p className="card-meta">{reviewer.email}</p>
            <div className="reviewer-field-options">
              {fields.map((field) => (
                <label key={field.id} className={selected(reviewer).includes(field.id) ? 'checked' : ''}>
                  <input type="checkbox" checked={selected(reviewer).includes(field.id)} onChange={() => toggle(reviewer, field.id)} />
                  {field.name}
                </label>
              ))}
            </div>
          </div>
          <div className="admin-actions">
            <button onClick={() => save(reviewer)} disabled={saving === reviewer.id || !draft[reviewer.id]}>
              {saving === reviewer.id ? 'Menyimpan...' : 'Simpan bidang'}
            </button>
          </div>
        </article>
      ))}
      <Pager paged={paged} />
    </section>
  )
}

/* ---------------- Periode PKM ---------------- */

const PERIOD_STATUS = {
  draft: ['Draf', 'Belum terlihat oleh mahasiswa'],
  open: ['Dibuka', 'Periode aktif: tim dan usulan baru masuk ke sini'],
  closed: ['Ditutup', 'Pendaftaran selesai, data tetap tersimpan'],
  archived: ['Diarsipkan', 'Periode lama'],
}
const blankPeriod = () => {
  const year = new Date().getFullYear() + 1
  return { name: `PKM ${year}`, year, registrationStart: '', registrationEnd: '', status: 'draft' }
}
const dateInput = (value) => (value ? String(value).slice(0, 10) : '')
const dateLabel = (value) => (value ? new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : null)

// Tanggal tahapan timeline disimpan sebagai teks (kolom "label"). Formulir periode memakai
// pemilih tanggal lalu menyusun teksnya, mis. "1 – 15 Februari 2027".
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const pad2 = (n) => String(n).padStart(2, '0')
const isoDate = (d, m, y) => `${y}-${pad2(m)}-${pad2(d)}`
function formatStageDate(start, end) {
  if (!start) return ''
  const [sy, sm, sd] = start.split('-').map(Number)
  if (!end || end === start) return `${sd} ${BULAN[sm - 1]} ${sy}`
  const [ey, em, ed] = end.split('-').map(Number)
  if (sy === ey && sm === em) return `${sd} – ${ed} ${BULAN[em - 1]} ${ey}`
  if (sy === ey) return `${sd} ${BULAN[sm - 1]} – ${ed} ${BULAN[em - 1]} ${ey}`
  return `${sd} ${BULAN[sm - 1]} ${sy} – ${ed} ${BULAN[em - 1]} ${ey}`
}
// Membaca kembali teks buatan formatStageDate; teks lain (mis. "Jadwal menyusul") dianggap kosong.
function parseStageDate(label) {
  const text = String(label || '').trim()
  const bulan = (name) => BULAN.findIndex(b => b.toLowerCase() === String(name).toLowerCase()) + 1
  let m = text.match(/^(\d{1,2}) (\p{L}+) (\d{4})$/u)
  if (m && bulan(m[2])) return { start: isoDate(m[1], bulan(m[2]), m[3]), end: '' }
  m = text.match(/^(\d{1,2}) – (\d{1,2}) (\p{L}+) (\d{4})$/u)
  if (m && bulan(m[3])) return { start: isoDate(m[1], bulan(m[3]), m[4]), end: isoDate(m[2], bulan(m[3]), m[4]) }
  m = text.match(/^(\d{1,2}) (\p{L}+) – (\d{1,2}) (\p{L}+) (\d{4})$/u)
  if (m && bulan(m[2]) && bulan(m[4])) return { start: isoDate(m[1], bulan(m[2]), m[5]), end: isoDate(m[3], bulan(m[4]), m[5]) }
  m = text.match(/^(\d{1,2}) (\p{L}+) (\d{4}) – (\d{1,2}) (\p{L}+) (\d{4})$/u)
  if (m && bulan(m[2]) && bulan(m[5])) return { start: isoDate(m[1], bulan(m[2]), m[3]), end: isoDate(m[4], bulan(m[5]), m[6]) }
  return { start: '', end: '' }
}

function PeriodView({ onOpenTimeline }) {
  const { items, message, setMessage, load, token } = useAdminList('/periods')
  const [form, setForm] = useState(blankPeriod)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState('')
  const paged = usePaged(items, i => [i.name, String(i.year), PERIOD_STATUS[i.status]?.[0]])
  const openPeriod = items.find(i => i.status === 'open')
  const { items: timeline, load: loadTimeline } = useAdminList('/timeline')
  // stageDates: { [nama tahapan]: { start, end } } milik periode yang sedang diisi di formulir.
  const [stageDates, setStageDates] = useState({})
  const editingItem = items.find(i => i.id === editing)

  // Daftar tahapan diambil dari tab Timeline untuk tahun formulir. Tahun yang belum punya
  // timeline memakai nama tahapan tahun terakhir (sama dengan yang dibuat backend saat disimpan).
  const yearStages = useMemo(() => {
    const own = timeline.filter(t => Number(t.year) === Number(form.year)).sort((a, b) => a.order - b.order)
    if (own.length) return own
    const latest = timeline.reduce((max, t) => Math.max(max, Number(t.year)), 0)
    return timeline.filter(t => Number(t.year) === latest).sort((a, b) => a.order - b.order)
      .map(t => ({ ...t, id: undefined, label: '' }))
  }, [timeline, form.year])

  // Isi awal: tanggal yang tersimpan di periode. Untuk periode aktif yang belum punya data,
  // tanggal dibaca dari Timeline supaya jadwal lama tidak hilang.
  useEffect(() => {
    const saved = Array.isArray(editingItem?.stageDates) ? editingItem.stageDates : []
    const next = {}
    yearStages.forEach(t => {
      const own = saved.find(d => d.stage === t.stage)
      if (own) next[t.stage] = { start: own.start || '', end: own.end || '' }
      else if (editingItem?.status === 'open') next[t.stage] = parseStageDate(t.label)
      else next[t.stage] = { start: '', end: '' }
    })
    setStageDates(next)
  }, [yearStages, editingItem])

  const setStageDate = (stage, field, value) => setStageDates(prev => ({ ...prev, [stage]: { ...prev[stage], [field]: value } }))
  const stagePayload = () => yearStages.map(t => ({ stage: t.stage, start: stageDates[t.stage]?.start || '', end: stageDates[t.stage]?.end || '' }))

  const reset = () => { setEditing(null); setForm(blankPeriod()) }
  const submit = async (event) => {
    event.preventDefault()
    if (form.status === 'open' && openPeriod && openPeriod.id !== editing &&
      !window.confirm(`${openPeriod.name} sedang dibuka dan akan otomatis ditutup. Lanjutkan?`)) return
    setBusy('form')
    try {
      await adminRequest(token, `/periods${editing ? `/${editing}` : ''}`, editing ? 'PUT' : 'POST', { ...form, stageDates: stagePayload() })
      const note = form.status === 'open' ? ' Timeline dan beranda ikut diperbarui.' : ' Jadwal tahapan dipakai di Timeline saat periode ini dibuka.'
      setMessage((editing ? 'Periode tersimpan.' : 'Periode baru dibuat.') + note)
      reset(); load(); loadTimeline()
    } catch (error) { setMessage(error.message) } finally { setBusy('') }
  }
  const edit = (item) => {
    setEditing(item.id)
    setForm({ name: item.name, year: item.year, registrationStart: dateInput(item.registrationStart), registrationEnd: dateInput(item.registrationEnd), status: item.status })
    document.querySelector('.admin-layout .content-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const setStatus = async (item, status) => {
    if (status === 'open' && openPeriod && openPeriod.id !== item.id &&
      !window.confirm(`Buka ${item.name}? ${openPeriod.name} akan otomatis ditutup.`)) return
    setBusy(item.id)
    try {
      await adminRequest(token, `/periods/${item.id}`, 'PUT', { name: item.name, year: item.year, registrationStart: dateInput(item.registrationStart), registrationEnd: dateInput(item.registrationEnd), status })
      setMessage(`${item.name} sekarang ${PERIOD_STATUS[status][0].toLowerCase()}.${status === 'open' ? ' Timeline mengikuti jadwal tahapan periode ini.' : ''}`)
      load(); loadTimeline()
    } catch (error) { setMessage(error.message) } finally { setBusy('') }
  }
  const remove = async (item) => {
    if (!window.confirm(`Hapus ${item.name}? Tindakan ini tidak bisa dibatalkan.`)) return
    setBusy(item.id)
    try {
      await adminRequest(token, `/periods/${item.id}`, 'DELETE')
      setMessage('Periode dihapus.'); if (editing === item.id) reset(); load()
    } catch (error) { setMessage(error.message) } finally { setBusy('') }
  }

  return (
    <section className="admin-layout">
      <form className="content-form" onSubmit={submit}>
        <div className="form-heading"><h2>{editing ? 'Ubah periode' : 'Periode baru'}</h2>{editing && <button type="button" onClick={reset}>Batal</button>}</div>
        <p className="section-copy admin-form-note">Tim, usulan, dan pilihan rencana mahasiswa dihitung per periode. Buka periode baru tiap tahun supaya mahasiswa bisa mulai lagi, termasuk yang tahun lalu jadi anggota dan kini ingin jadi ketua.</p>
        <label>Nama periode<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Contoh: PKM 2027" required /></label>
        <label>Tahun<input type="number" min="2000" max="2100" value={form.year} onChange={e => setForm({ ...form, year: Number(e.target.value) })} required /></label>
        <div className="admin-form-row">
          <label>Mulai pendaftaran<input type="date" value={form.registrationStart} onChange={e => setForm({ ...form, registrationStart: e.target.value })} /></label>
          <label>Akhir pendaftaran<input type="date" value={form.registrationEnd} min={form.registrationStart || undefined} onChange={e => setForm({ ...form, registrationEnd: e.target.value })} /></label>
        </div>
        <label>Status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
          {Object.entries(PERIOD_STATUS).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <p className="admin-form-hint">{PERIOD_STATUS[form.status]?.[1]}. Hanya satu periode yang bisa dibuka sekaligus.</p>
        <fieldset className="period-stage-dates">
          <legend>Jadwal tahapan timeline</legend>
          {yearStages.length === 0
            ? <p className="admin-form-hint">Belum ada tahapan. Tambahkan tahapan di tab Timeline.</p>
            : <p className="admin-form-hint">{form.status === 'open'
              ? 'Periode ini aktif: tanggal yang disimpan langsung mengganti tanggal di Timeline dan beranda.'
              : 'Tanggal disimpan di periode ini dan baru dipakai di Timeline saat periode dibuka.'} Tahapan yang dikosongkan tidak mengubah Timeline.</p>}
          {yearStages.map((stage, i) => {
            const dates = stageDates[stage.stage] || { start: '', end: '' }
            const preview = formatStageDate(dates.start, dates.end)
            return (
              <div className="period-stage-row" key={stage.stage}>
                <p className="period-stage-name"><b>{i + 1}.</b> {stage.stage}</p>
                <div className="admin-form-row">
                  <label>Tanggal mulai<input type="date" value={dates.start || ''} onChange={e => setStageDate(stage.stage, 'start', e.target.value)} /></label>
                  <label>Tanggal selesai (opsional)<input type="date" value={dates.end || ''} min={dates.start || undefined} onChange={e => setStageDate(stage.stage, 'end', e.target.value)} /></label>
                </div>
                {preview && <p className="admin-form-hint">Ditulis di timeline: {preview}</p>}
              </div>
            )
          })}
          <button type="button" className="button" onClick={() => onOpenTimeline?.(form.year)}>Tambah atau ubah nama tahapan di tab Timeline <b>→</b></button>
        </fieldset>
        <button className="button dark" type="submit" disabled={busy === 'form'}>{busy === 'form' ? 'Menyimpan...' : (editing ? 'Simpan perubahan' : 'Buat periode')} <b>→</b></button>
        {message && <p className="form-message">{message}</p>}
      </form>
      <section className="content-list">
        <div className="form-heading"><h2>Periode PKM</h2><span>{openPeriod ? `Aktif: ${openPeriod.name}` : 'Belum ada yang dibuka'}</span></div>
        {items.length > 4 && <ListSearch paged={paged} placeholder="Cari nama atau tahun..." />}
        {items.length === 0 && <p className="empty-state">Belum ada periode.</p>}
        {paged.pageItems.map(item => {
          const range = [dateLabel(item.registrationStart), dateLabel(item.registrationEnd)].filter(Boolean).join(' s.d. ')
          const used = item.teamCount > 0 || item.proposalCount > 0
          return (
            <article className={`admin-item period-item status-${item.status}`} key={item.id}>
              <div className={`admin-swatch ${item.status === 'open' ? 'green' : item.status === 'draft' ? 'gold' : 'blue'}`} />
              <div>
                <p className="card-meta">{item.year} · <span className={`period-badge ${item.status}`}>{PERIOD_STATUS[item.status]?.[0] || item.status}</span></p>
                <h3>{item.name}</h3>
                <p>{range ? `Pendaftaran ${range}` : 'Jadwal pendaftaran belum diisi'}</p>
                <p className="period-counts">{item.teamCount} tim · {item.proposalCount} usulan · {(item.stageDates || []).filter(d => d.start).length} tahapan berjadwal</p>
              </div>
              <div className="admin-actions">
                {item.status !== 'open' && <button type="button" className="primary" disabled={busy === item.id} onClick={() => setStatus(item, 'open')}>Buka periode</button>}
                {item.status === 'open' && <button type="button" disabled={busy === item.id} onClick={() => setStatus(item, 'closed')}>Tutup</button>}
                <button type="button" onClick={() => edit(item)}>Ubah</button>
                <button type="button" onClick={() => onOpenTimeline?.(item.year)}>Atur timeline</button>
                {!used && <button type="button" className="danger" disabled={busy === item.id} onClick={() => remove(item)}>Hapus</button>}
              </div>
            </article>
          )
        })}
        <Pager paged={paged} />
      </section>
    </section>
  )
}

const TABS = [
  ['periode', 'Periode PKM'],
  ['konten', 'Konten'],
  ['timeline', 'Timeline'],
  ['pedoman', 'Pedoman'],
  ['portofolio', 'Portofolio'],
  ['masukan', 'Masukan'],
  ['reviewer', 'Bidang Reviewer'],
  ['statistik', 'Statistik'],
  ['kontak', 'Kontak'],
  ['ai-gateway', 'AI Gateway'],
]

// Bar tab satu baris yang bisa digeser: roda mouse menggeser ke samping, tombol panah
// muncul di tepi bila masih ada tab tersembunyi, dan tab aktif selalu digulir agar terlihat.
function AdminTabs({ active, onChange }) {
  const scrollerRef = useRef(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return undefined
    const update = () => setEdges({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 })
    const onWheel = (e) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('resize', update)
    return () => {
      el.removeEventListener('scroll', update)
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('resize', update)
    }
  }, [])

  useEffect(() => {
    const el = scrollerRef.current
    const btn = el?.querySelector('button.active')
    if (!el || !btn) return
    const left = btn.offsetLeft - el.offsetLeft
    if (left < el.scrollLeft || left + btn.offsetWidth > el.scrollLeft + el.clientWidth) {
      el.scrollTo({ left: left - el.clientWidth / 2 + btn.offsetWidth / 2, behavior: 'smooth' })
    }
  }, [active])

  const nudge = (dir) => {
    const el = scrollerRef.current
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.6, behavior: 'smooth' })
  }

  return (
    <div className={['admin-tabs-bar', edges.left && 'can-left', edges.right && 'can-right'].filter(Boolean).join(' ')}>
      {edges.left && <button type="button" className="admin-tabs-arrow left" onClick={() => nudge(-1)} aria-label="Geser tab ke kiri">‹</button>}
      <div className="admin-tabs" ref={scrollerRef} role="tablist" aria-label="Bagian panel admin">
        {TABS.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={active === key} className={active === key ? 'active' : ''} onClick={() => onChange(key)}>{label}</button>
        ))}
      </div>
      {edges.right && <button type="button" className="admin-tabs-arrow right" onClick={() => nudge(1)} aria-label="Geser tab ke kanan">›</button>}
    </div>
  )
}

export function AdminPanel({ user }) {
  const [view, setView] = useState(() => {
    try { return sessionStorage.getItem('pkm_admin_tab') || 'periode' } catch { return 'periode' }
  })
  const [timelineYear, setTimelineYear] = useState(null)
  const openTimeline = (year) => { setTimelineYear(Number(year) || null); changeView('timeline') }
  const changeView = (key) => {
    if (key !== 'timeline') setTimelineYear(null)
    setView(key)
    try { sessionStorage.setItem('pkm_admin_tab', key) } catch { /* abaikan */ }
  }
  if (user?.role !== 'admin') {
    return (
      <main>
        <PageIntro
          eyebrow="AKSES TERBATAS"
          title={<>Halaman ini<br /><em>untuk admin.</em></>}
          copy="Silakan masuk memakai akun admin untuk mengelola konten publik."
        />
      </main>
    )
  }

  return (
    <main className="admin-page">
      <header className="admin-head">
        <p className="eyebrow">DASHBOARD ADMIN</p>
        <h1>Panel <em>PKM Center</em></h1>
        <p>Kelola periode PKM, konten publik, timeline, pedoman, portofolio, masukan pengunjung, dan AI Gateway.</p>
      </header>
      <AdminTabs active={view} onChange={changeView} />
      {view === 'periode' && <PeriodView onOpenTimeline={openTimeline} />}
      {view === 'konten' && <ContentView />}
      {view === 'timeline' && <TimelineView key={timelineYear || 'aktif'} initialYear={timelineYear} />}
      {view === 'pedoman' && <PedomanView />}
      {view === 'portofolio' && <PortfolioView />}
      {view === 'masukan' && <FeedbackView />}
      {view === 'reviewer' && <ReviewerFieldsView />}
      {view === 'statistik' && <StatsView />}
      {view === 'kontak' && <ContactView />}
      {view === 'ai-gateway' && <AIGatewayView />}
    </main>
  )
}
