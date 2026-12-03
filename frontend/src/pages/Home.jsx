import { useEffect } from 'react'
import { GlowCard } from '../components/GlowCard'
import { HeroBrandLogo } from '../components/brand/HeroBrandLogo'
import {
  useContent,
  fallbackNews,
  fallbackGallery,
  useTimeline,
  useApi,
  usePedoman,
  formatDate,
  hideBrokenImage,
  optimizeImageUrl,
  buildImageSrcSet,
} from '../lib/content'

function HeroSection({ onMulaiAjukan }) {
  return (
    <section className="ref-hero">
      <div className="ref-hero-copy">
        <h1>
          <span className="hero-title-main">PKM - CENTER</span>
          <span className="hl-blue underline-gold hero-title-uni">UNIVERSITAS LAMPUNG</span>
        </h1>
        <p className="ref-sub">Portal resmi <strong>PKM Center Unila</strong> (PKM Center Lampung) untuk mewujudkan gagasan kreatif mahasiswa Universitas Lampung, membangun tim multidisiplin, dan meraih prestasi PIMNAS lewat ekosistem PKM terintegrasi berbasis AI.</p>
        <div className="ref-cta">
          <button className="btn-primary" type="button" onClick={onMulaiAjukan}>Mulai ajukan proposal <b>&rarr;</b></button>
          <a className="link-more" href="#tentang">Pelajari PKM <b>&rsaquo;</b></a>
        </div>
        <div className="ref-social">
          <div className="avatars" aria-hidden="true"><span>AR</span><span>DN</span><span>RS</span><span className="more">&bull;</span></div>
          <p><b>1.248 mahasiswa</b><br />telah bergabung tahun ini</p>
        </div>
      </div>
      <div className="ref-hero-art">
        <HeroBrandLogo />
      </div>
    </section>
  )
}

function StatsBar() {
  const items = [
    ['321', 'Proposal terdata (2026)'],
    ['168', 'Dosen pembimbing'],
    ['23', 'Reviewer internal'],
    ['8', 'Fakultas berpartisipasi'],
  ]
  return (
    <section className="ref-stats" aria-label="Statistik PKM">
      {items.map(([num, label]) => (
        <div className="ref-stat" key={label}><strong>{num}</strong><span>{label}</span></div>
      ))}
    </section>
  )
}

function Ecosystem() {
  const cards = [
    {
      tag: 'DIDUKUNG AI',
      tagClass: 'gold',
      title: 'Uji kekuatan idemu',
      copy: 'Dapatkan analisis kebaruan, dampak, dan kelayakan ide sebelum menyusun proposal.',
      link: 'Coba PKMATE',
      href: '#pkmate',

      dark: true,
    },
    {
      tag: 'KOLABORASI MULTIDISIPLIN',
      tagClass: 'blue',
      title: 'Temukan tim multidisiplin',
      copy: 'Rekomendasi anggota dengan kompetensi yang saling melengkapi dari seluruh fakultas.',
      link: 'Cari anggota',
      href: '#mahasiswa/caritim',
      dark: false,
    },
    {
      tag: 'MENTORSHIP TERARAH',
      tagClass: 'green',
      title: 'Terhubung dengan mentor',
      copy: 'Pilih dosen pembimbing berdasarkan bidang riset dan pengalaman PKM.',
      link: 'Lihat pembimbing',
      href: '#mahasiswa/caritim',
      dark: false,
    },
  ]
  return (
    <section className="ref-eco" id="tentang">
      <p className="ref-eyebrow gold">EKOSISTEM TERINTEGRASI</p>
      <h2>Ide hebat dimulai dari <span className="hl-blue">langkah</span> <span className="hl-blue underline-gold">pertama.</span></h2>
      <p className="ref-desc">Teknologi membantu proses, kolaborasi menguatkan ide, dan mentor mengarahkanmu menuju dampak yang nyata.</p>
      <div className="ref-eco-grid">
        {cards.map((c, i) => (
          <GlowCard
            key={c.title}
            customSize
            dark={c.dark}
            glowColor={c.dark ? 'gold' : i === 1 ? 'blue' : 'green'}
            className={`eco-card ${c.dark ? 'dark' : ''}`}
          >
            <div className="eco-top">
              {c.tag && <span className={`eco-tag ${c.tagClass || ''}`}>{c.tag}</span>}
            </div>
            <h3>{c.title}</h3>
            <p>{c.copy}</p>
            <a href={c.href}>
              {c.link} <span aria-hidden="true">&rarr;</span>
            </a>
          </GlowCard>
        ))}
      </div>
    </section>
  )
}

// Tahapan cadangan jika API dan data timeline belum tersedia.
const DEFAULT_STAGES = [
  { stage: 'Sosialisasi', label: '30 November 2026' },
  { stage: 'Seleksi ide, pembentukan tim, dan pencarian pembimbing', label: 'Jadwal menyusul' },
  { stage: 'Seleksi proposal (internal Unila)', label: 'Jadwal menyusul' },
  { stage: 'Review dan penilaian proposal', label: 'Jadwal menyusul' },
  { stage: 'Penetapan Lolos Tahap Pendanaan', label: 'Jadwal menyusul' },
]

function Timeline() {
  const timeline = useTimeline()
  const activePeriod = useApi('/periods/active', null)
  // Ikuti tahun periode yang sedang dibuka; bila belum ada timeline-nya, pakai tahun terbaru.
  // Tanggal tiap tahap diatur admin lewat tab Timeline.
  const latestYear = timeline.reduce((max, t) => Math.max(max, Number(t.year) || 0), 0)
  const activeYear = Number(activePeriod?.year) || 0
  const pickYear = activeYear && timeline.some((t) => Number(t.year) === activeYear) ? activeYear : latestYear
  const items = timeline.filter((t) => Number(t.year) === pickYear).sort((a, b) => a.order - b.order).slice(0, 5)
  const shown = items.length ? items : DEFAULT_STAGES
  const year = items.length ? pickYear : 2027
  return (
    <section className="ref-timeline" id="timeline">
      <div className="tl-left">
        <p className="ref-eyebrow gold">TIMELINE PKM UNILA {year}</p>
        <h2>Catat setiap tahap. Jangan lewatkan kesempatan.</h2>
        <p>Pastikan timmu menyelesaikan setiap proses tepat waktu untuk mengikuti seleksi internal.</p>
        <button className="btn-outline" type="button" onClick={() => window.alert('Fitur kalender segera hadir.')}>Tambahkan ke kalender</button>
      </div>
      <ol className="tl-right">
        {shown.map((s, i) => (
          <li key={s.id ?? i} className={i === 0 ? 'active' : ''}>
            <span className="tl-num">{`0${i + 1}`}</span>
            <div>
              <small>{`TAHAP ${i + 1}`}</small>
              <h3>{s.stage}</h3>
              <p>{s.label}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function PhotoHighlights() {
  // Foto diambil dari konten Galeri, jadi admin cukup mengunggah foto PIMNAS/kegiatan lewat panel admin.
  const photos = useContent('gallery', fallbackGallery).filter((item) => item.mediaUrl).slice(0, 5)
  if (!photos.length) return null
  return (
    <section className="ref-photos" aria-labelledby="ref-photos-heading">
      <div className="ref-news-head">
        <div>
          <p className="ref-eyebrow gold left">PIMNAS &amp; KEGIATAN</p>
          <h2 id="ref-photos-heading">Jejak prestasi mahasiswa Unila</h2>
        </div>
        <a href="#galeri">Lihat galeri <b>&rarr;</b></a>
      </div>
      <div className="ref-photos-grid">
        {photos.map((item, i) => (
          <figure className={`ref-photo ${i === 0 ? 'big' : ''}`} key={item.id ?? i}>
            <img
              src={optimizeImageUrl(item.mediaUrl, i === 0 ? 720 : 480)}
              srcSet={buildImageSrcSet(item.mediaUrl, i === 0 ? [480, 720, 960] : [360, 480, 720])}
              sizes={i === 0 ? '(max-width: 680px) 92vw, 540px' : '(max-width: 680px) 92vw, 280px'}
              alt={item.title || 'Dokumentasi kegiatan PKM'}
              width={i === 0 ? 720 : 480}
              height={i === 0 ? 540 : 320}
              loading="lazy"
              decoding="async"
              onError={hideBrokenImage}
            />
            <figcaption>{item.title}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}

const NEWS_COVER = ['PKM 2025', 'KLINIK IDE', 'PRESTASI']

function NewsPreview() {
  const items = useContent('news', fallbackNews).slice(0, 3)
  return (
    <section className="ref-news">
      <p className="ref-eyebrow gold left">KABAR TERKINI</p>
      <div className="ref-news-head"><h2>Berita dari PKM Center</h2><a href="#berita">Lihat semua berita <b>&rarr;</b></a></div>
      <div className="ref-news-grid">
        {items.map((item, i) => (
          <a className="news-card-new" href={`#berita/${item.id}`} key={item.id}>
            <div className={`news-cover c${i % 3}`}>
              {item.thumbnailUrl && (
                <img
                  src={optimizeImageUrl(item.thumbnailUrl, 480)}
                  srcSet={buildImageSrcSet(item.thumbnailUrl, [360, 480, 720])}
                  sizes="(max-width: 680px) 92vw, 360px"
                  alt=""
                  aria-hidden="true"
                  width={480}
                  height={270}
                  loading="lazy"
                  decoding="async"
                  onError={hideBrokenImage}
                />
              )}
              <span>{NEWS_COVER[i % 3]}</span>
            </div>
            <div className="news-body">
              <p className="news-meta"><span className="pill">{item.category}</span> {formatDate(item)}</p>
              <h3>{item.title}</h3>
              <p className="excerpt">{item.description}</p>
              <span className="read">Baca selengkapnya <b>&rarr;</b></span>
            </div>
          </a>
        ))}
      </div>
    </section>
  )
}

const FAQ_ITEMS = [
  {
    q: 'Apa itu PKM Center Unila (PKM Center Lampung)?',
    a: 'PKM Center Unila adalah Pusat Kreativitas Mahasiswa Universitas Lampung yang menjadi ekosistem terintegrasi bagi mahasiswa di Lampung untuk menguji gagasan, membentuk tim multidisiplin, mencari dosen pembimbing, dan menyiapkan proposal Program Kreativitas Mahasiswa (PKM) menuju pendanaan dan PIMNAS.',
  },
  {
    q: 'Bagaimana cara mengajukan proposal PKM Unila di portal ini?',
    a: 'Mahasiswa Universitas Lampung dapat mendaftar atau masuk menggunakan akun terverifikasi, menguji kekuatan gagasan melalui fitur PKMATE berbasis AI, melengkapi tim beranggotakan 3–5 mahasiswa lintas program studi, memilih dosen pembimbing, lalu mengunggah proposal PKM sesuai jadwal seleksi internal.',
  },
  {
    q: 'Apa saja skema PKM yang didampingi oleh PKM Center Universitas Lampung?',
    a: 'PKM Center Unila mendampingi seluruh 10 skema PKM resmi Belmawa/SIMBELMAWA: PKM-RE (Riset Eksakta), PKM-RSH (Riset Sosial Humaniora), PKM-K (Kewirausahaan), PKM-PM (Pengabdian kepada Masyarakat), PKM-PI (Penerapan Iptek), PKM-KC (Karsa Cipta), PKM-KI (Karya Inovatif), PKM-VGK (Video Gagasan Konstruktif), PKM-GFT (Gagasan Futuristik Tertulis), dan PKM-AI (Artikel Ilmiah).',
  },
  {
    q: 'Apa fungsi fitur PKMATE AI di PKM Center Unila?',
    a: 'PKMATE adalah asisten berbasis kecerdasan buatan (AI) di PKM Center Unila untuk menganalisis kebaruan ide, tingkat dampak, ketepatan pemilihan skema PKM, serta mengecek kesesuaian format proposal sebelum dinilai oleh reviewer internal.',
  },
  {
    q: 'Di mana lokasi dan kontak resmi PKM Center Lampung?',
    a: 'Sekretariat PKM Center Universitas Lampung berlokasi di Gedung Rektorat Unila, Jl. Prof. Dr. Soemantri Brojonegoro No. 1, Gedong Meneng, Bandar Lampung 35145, email pkmcenter@unila.ac.id, atau Instagram @pkmcenter.unila.',
  },
]

function FaqSection() {
  return (
    <section className="ref-faq" id="faq" aria-labelledby="faq-heading">
      <p className="ref-eyebrow gold">INFORMASI &amp; TANYA JAWAB</p>
      <h2 id="faq-heading">Seputar <span className="hl-blue">PKM Center</span> <span className="hl-blue underline-gold">Unila.</span></h2>
      <p className="ref-desc">Jawaban ringkas seputar Program Kreativitas Mahasiswa (PKM) Universitas Lampung, layanan pendampingan, dan alur seleksi internal.</p>
      <div className="faq-list">
        {FAQ_ITEMS.map((item) => (
          <details className="faq-item" key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

function PanduanBanner() {
  const pedoman = usePedoman()
  const latest = [...pedoman].sort((a, b) => b.year - a.year)[0]
  return (
    <section className="ref-panduan">
      <div className="panduan-ico" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" /><path d="M6 6h10" /><path d="M6 10h10" /></svg>
      </div>
      <div>
        <p className="ref-eyebrow gold left small">PANDUAN RESMI</p>
        <h2>Siap menyusun proposal terbaikmu?</h2>
        <p>Unduh panduan PKM {latest?.year || 2025} dan pahami setiap ketentuan sebelum memulai.</p>
      </div>
      <a className="btn-primary" href={latest?.fileUrl || '#pedoman'} target={latest?.fileUrl ? '_blank' : undefined} rel="noreferrer">Unduh panduan PKM {latest?.year || 2025} <b>&rarr;</b></a>
    </section>
  )
}

export function Home({ anchor = 'beranda', user, onLogin }) {
  useEffect(() => {
    if (anchor && anchor !== 'beranda') {
      const el = document.getElementById(anchor)
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 50)
    } else {
      window.scrollTo({ top: 0 })
    }
  }, [anchor])

  const handleMulaiAjukan = () => {
    if (!user) {
      onLogin()
      return
    }
    if (user.role === 'mahasiswa') {
      window.location.hash = '#mahasiswa/ajukan-proposal'
    } else {
      window.location.hash = '#kontak'
    }
  }

  return (
    <main className="ref-page">
      <div className="ref-hero-screen" id="beranda">
        <HeroSection onMulaiAjukan={handleMulaiAjukan} />
        <StatsBar />
      </div>
      <PhotoHighlights />
      <Ecosystem />
      <Timeline />
      <NewsPreview />
      <FaqSection />
      <PanduanBanner />
    </main>
  )
}
