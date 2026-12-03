import React, { useState } from 'react'
import { IDEA_SELECTION_ENABLED } from '../lib/features'

function DockIcon({ name, size = 19 }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  }

  switch (name) {
    case 'home':
      return <svg {...props}><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
    case 'newspaper':
      return <svg {...props}><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" /><path d="M18 14h-8" /><path d="M15 18h-5" /><path d="M10 6h8v4h-8V6Z" /></svg>
    case 'book':
      return <svg {...props}><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></svg>
    case 'sparkles':
      return <svg {...props}><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" /></svg>
    case 'user':
      return <svg {...props}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
    case 'user-check':
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><polyline points="16 11 18 13 22 9" /></svg>
    case 'search':
      return <svg {...props}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
    case 'dashboard':
      return <svg {...props}><rect width="7" height="9" x="3" y="3" rx="1" /><rect width="7" height="5" x="14" y="3" rx="1" /><rect width="7" height="9" x="14" y="12" rx="1" /><rect width="7" height="5" x="3" y="16" rx="1" /></svg>
    case 'file-plus':
      return <svg {...props}><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /><path d="M9 15h6" /><path d="M12 18v-6" /></svg>
    case 'clipboard':
      return <svg {...props}><rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M12 11h4" /><path d="M12 16h4" /><path d="M8 11h.01" /><path d="M8 16h.01" /></svg>
    case 'users':
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
    case 'message':
      return <svg {...props}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
    case 'grad':
      return <svg {...props}><path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" /></svg>
    case 'scale':
      return <svg {...props}><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="M7 21h10" /><path d="M12 3v18" /><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" /></svg>
    case 'folder-cog':
      return <svg {...props}><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" /><circle cx="12" cy="13" r="2" /></svg>
    case 'logout':
      return <svg {...props}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" x2="9" y1="12" y2="12" /></svg>
    case 'more':
      return <svg {...props}><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></svg>
    case 'x':
      return <svg {...props}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
    case 'switch':
      return <svg {...props}><path d="M8 3 4 7l4 4" /><path d="M4 7h16" /><path d="m16 21 4-4-4-4" /><path d="M20 17H4" /></svg>
    case 'lightbulb':
      return <svg {...props}><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" /><path d="M9 18h6" /><path d="M10 22h4" /></svg>
    default:
      return null
  }
}

export function AppleMobileDock({ active, user, onLogin, onLogout, onSwitchRole, onOpenProfile }) {
  const [sheetOpen, setSheetOpen] = useState(false)

  // Configure role-based dock items (maximum 5 items for perfect thumb reach)
  const getDockItems = () => {
    if (!user) {
      return [
        { id: 'beranda', label: 'Beranda', icon: <DockIcon name="home" />, href: '#beranda' },
        { id: 'berita', label: 'Berita', icon: <DockIcon name="newspaper" />, href: '#berita' },
        { id: 'pedoman', label: 'Panduan', icon: <DockIcon name="book" />, href: '#pedoman' },
        { id: 'pkmate', label: 'PKMATE', icon: <DockIcon name="sparkles" />, href: '#pkmate' },
        { id: 'masuk', label: 'Masuk', icon: <DockIcon name="user" />, onClick: onLogin },
      ]
    }

    switch (user.role) {
      case 'dosen':
        return [
          { id: 'dosen', label: 'Bimbingan', icon: <DockIcon name="grad" />, href: '#dosen' },
          { id: 'dosen/pesan', label: 'Pesan', icon: <DockIcon name="message" />, href: '#dosen/pesan' },
          { id: 'pedoman', label: 'Panduan', icon: <DockIcon name="book" />, href: '#pedoman' },
          { id: 'beranda', label: 'Beranda', icon: <DockIcon name="home" />, href: '#beranda' },
          { id: 'more', label: 'Lainnya', icon: <DockIcon name="more" />, onClick: () => setSheetOpen(true) },
        ]
      case 'reviewer':
        return [
          { id: 'reviewer', label: 'Penilaian', icon: <DockIcon name="scale" />, href: '#reviewer' },
          { id: 'reviewer/pesan', label: 'Pesan', icon: <DockIcon name="message" />, href: '#reviewer/pesan' },
          { id: 'pedoman', label: 'Panduan', icon: <DockIcon name="book" />, href: '#pedoman' },
          { id: 'beranda', label: 'Beranda', icon: <DockIcon name="home" />, href: '#beranda' },
          { id: 'more', label: 'Lainnya', icon: <DockIcon name="more" />, onClick: () => setSheetOpen(true) },
        ]
      case 'admin':
        return [
          { id: 'admin', label: 'Konten', icon: <DockIcon name="folder-cog" />, href: '#admin' },
          { id: 'admin-akun', label: 'Verifikasi', icon: <DockIcon name="user-check" />, href: '#admin-akun' },
          { id: 'admin/pesan', label: 'Pesan', icon: <DockIcon name="message" />, href: '#admin/pesan' },
          { id: 'more', label: 'Lainnya', icon: <DockIcon name="more" />, onClick: () => setSheetOpen(true) },
        ]
      case 'mahasiswa':
      default:
        return [
          { id: 'mahasiswa', label: 'Dashboard', icon: <DockIcon name="dashboard" />, href: '#mahasiswa' },
          { id: 'mahasiswa/ajukan-proposal', label: 'Usulan', icon: <DockIcon name="file-plus" />, href: '#mahasiswa/ajukan-proposal' },
          { id: 'mahasiswa/logbook', label: 'Logbook', icon: <DockIcon name="clipboard" />, href: '#mahasiswa/logbook' },
          { id: 'mahasiswa/tim', label: 'Tim', icon: <DockIcon name="users" />, href: '#mahasiswa/tim' },
          { id: 'more', label: 'Lainnya', icon: <DockIcon name="more" />, onClick: () => setSheetOpen(true) },
        ]
    }
  }

  const items = getDockItems()

  return (
    <>
      <nav className="apple-mobile-dock" aria-label="Navigasi Bawah">
        <div className="dock-pill-container">
          {items.map(item => {
            const currentHash = typeof window !== 'undefined' ? (window.location.hash || '#beranda') : '#beranda'
            const isSelected = currentHash === `#${item.id}` || currentHash.startsWith(`#${item.id}/`)
            if (item.onClick) {
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`dock-item ${isSelected ? 'active' : ''}`}
                  onClick={item.onClick}
                >
                  <span className="dock-icon">{item.icon}</span>
                  <span className="dock-label">{item.label}</span>
                </button>
              )
            }
            return (
              <a
                key={item.id}
                href={item.href}
                className={`dock-item ${isSelected ? 'active' : ''}`}
                onClick={() => {
                  window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
                  document.documentElement.scrollTop = 0
                  document.body.scrollTop = 0
                }}
              >
                <span className="dock-icon">{item.icon}</span>
                <span className="dock-label">{item.label}</span>
                {isSelected && <span className="dock-active-glow" />}
              </a>
            )
          })}
        </div>
      </nav>

      {/* Apple-style Action Sheet Modal on Mobile for "Lainnya" */}
      {sheetOpen && (
        <div className="apple-sheet-backdrop" onClick={() => setSheetOpen(false)}>
          <div className="apple-sheet-card" onClick={e => e.stopPropagation()}>
            <div className="apple-sheet-handle" />
            <div className="apple-sheet-header">
              <div className="apple-sheet-title">Menu Cepat PKM</div>
              <button type="button" className="apple-sheet-close" onClick={() => setSheetOpen(false)}>
                <DockIcon name="x" size={18} />
              </button>
            </div>

            <div className="apple-sheet-grid">
              {user && onOpenProfile && (
                <button
                  type="button"
                  className="apple-sheet-item"
                  style={{ border: 'none', background: 'transparent', width: '100%', cursor: 'pointer' }}
                  onClick={() => {
                    setSheetOpen(false)
                    onOpenProfile()
                  }}
                >
                  <div className="apple-sheet-icon" style={{ background: '#eff6ff', color: '#2563eb' }}><DockIcon name="user" size={20} /></div>
                  <span>Profil Saya</span>
                </button>
              )}
              {user?.role === 'mahasiswa' && (
                <>
                  {IDEA_SELECTION_ENABLED && (
                    <a href="#mahasiswa/ajukan-ide" className="apple-sheet-item" onClick={() => { setSheetOpen(false); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }}>
                      <div className="apple-sheet-icon" style={{ background: '#fefce8', color: '#ca8a04' }}><DockIcon name="lightbulb" size={20} /></div>
                      <span>Ajukan Ide</span>
                    </a>
                  )}

                  <a href="#mahasiswa/pkmate" className="apple-sheet-item" onClick={() => { setSheetOpen(false); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }}>
                    <div className="apple-sheet-icon" style={{ background: '#eff6ff', color: '#0071e3' }}><DockIcon name="sparkles" size={20} /></div>
                    <span>PKMATE (AI)</span>
                  </a>

                  <a href="#mahasiswa/tim" className="apple-sheet-item" onClick={() => { setSheetOpen(false); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }}>
                    <div className="apple-sheet-icon" style={{ background: '#f0fdf4', color: '#16a34a' }}><DockIcon name="users" size={20} /></div>
                    <span>Manajemen &amp; Cari Tim</span>
                  </a>
                  <a href="#mahasiswa/cek-status" className="apple-sheet-item" onClick={() => { setSheetOpen(false); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }}>
                    <div className="apple-sheet-icon" style={{ background: '#fefce8', color: '#ca8a04' }}><DockIcon name="search" size={20} /></div>
                    <span>Lacak Usulan</span>
                  </a>
                  <a href="#mahasiswa/pesan" className="apple-sheet-item" onClick={() => { setSheetOpen(false); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }}>
                    <div className="apple-sheet-icon" style={{ background: '#faf5ff', color: '#9333ea' }}><DockIcon name="message" size={20} /></div>
                    <span>Pesan &amp; Revisi</span>
                  </a>
                </>
              )}
              <a href="#beranda" className="apple-sheet-item" onClick={() => { setSheetOpen(false); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }}>
                <div className="apple-sheet-icon" style={{ background: '#f1f5f9', color: '#475569' }}><DockIcon name="home" size={20} /></div>
                <span>Beranda Publik</span>
              </a>
              <a href="#pedoman" className="apple-sheet-item" onClick={() => { setSheetOpen(false); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }}>
                <div className="apple-sheet-icon" style={{ background: '#f1f5f9', color: '#475569' }}><DockIcon name="book" size={20} /></div>
                <span>Buku Pedoman</span>
              </a>
              {/* Pilihan Switch Role di Action Sheet Mobile */}
              {user?.roles && onSwitchRole && (
                <>
                  {(() => {
                    const roles = user?.roles || []
                    let target = null
                    let label = ''

                    if (user?.role === 'admin') {
                      if (roles.includes('dosen')) { target = 'dosen'; label = 'Ganti ke Dosen' }
                      else if (roles.includes('reviewer')) { target = 'reviewer'; label = 'Ganti ke Reviewer' }
                    } else if (user?.role === 'dosen') {
                      if (roles.includes('admin')) { target = 'admin'; label = 'Kembali ke Panel Admin' }
                      else if (roles.includes('reviewer')) { target = 'reviewer'; label = 'Ganti ke Reviewer' }
                    } else if (user?.role === 'reviewer') {
                      if (roles.includes('admin')) { target = 'admin'; label = 'Kembali ke Panel Admin' }
                      else if (roles.includes('dosen')) { target = 'dosen'; label = 'Ganti ke Dosen' }
                    }

                    if (!target) return null

                    const bgColor = user.role === 'dosen' ? '#f5f3ff' : user.role === 'reviewer' ? '#eff6ff' : '#f1f5f9'
                    const textColor = user.role === 'dosen' ? '#7c3aed' : user.role === 'reviewer' ? '#2563eb' : '#1d4ed8'

                    return (
                      <button
                        type="button"
                        className="apple-sheet-item"
                        style={{ border: 'none', background: 'transparent', width: '100%', cursor: 'pointer' }}
                        onClick={() => {
                          setSheetOpen(false)
                          onSwitchRole(target)
                        }}
                      >
                        <div className="apple-sheet-icon" style={{ background: bgColor, color: textColor }}>
                          <DockIcon name="switch" size={20} />
                        </div>
                        <span>{label}</span>
                      </button>
                    )
                  })()}
                </>
              )}
              <a href="#galeri" className="apple-sheet-item" onClick={() => { setSheetOpen(false); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }}>
                <div className="apple-sheet-icon" style={{ background: '#f1f5f9', color: '#475569' }}><DockIcon name="newspaper" size={20} /></div>
                <span>Galeri Kegiatan</span>
              </a>
            </div>

            <div className="apple-sheet-footer">
              <button
                type="button"
                className="apple-sheet-logout"
                onClick={() => { setSheetOpen(false); onLogout() }}
              >
                <DockIcon name="logout" size={16} /> Keluar dari Akun
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
