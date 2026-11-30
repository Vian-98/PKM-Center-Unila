import { useState, useMemo, useEffect, useCallback } from 'react'
import {
  Users, UserPlus, Shield, CheckCircle2, Clock, ArrowRight, UserCheck,
  Check, X, Briefcase, Plus, AlertCircle, Sparkles, Send, Trash2,
  GraduationCap, Search, MessageSquare, Edit3, LogOut
} from 'lucide-react'
import {
  getStudents,
  getSupervisors,
  getTeamManagement,
  saveTeamInfo,
  removeTeamMember,
  sendTeamInvitation,
  cancelTeamInvitation,
  respondTeamInvitation,
  getTeamVacancies,
  createTeamVacancy,
  deleteTeamVacancy,
  applyToTeamVacancy,
  respondTeamJoinRequest,
  requestSupervisor,
} from '../lib/studentApi'

const FACULTIES = [
  'Semua Fakultas',
  'Fakultas Teknik',
  'FMIPA',
  'Fakultas Pertanian',
  'FEB',
  'FKIP',
  'FISIP',
  'Fakultas Kedokteran',
  'Fakultas Hukum',
]

const PKM_SCHEMES = [
  { code: 'PKM-RE', label: 'PKM-RE (Riset Eksakta)' },
  { code: 'PKM-RSH', label: 'PKM-RSH (Riset Sosial Humaniora)' },
  { code: 'PKM-K', label: 'PKM-K (Kewirausahaan)' },
  { code: 'PKM-PM', label: 'PKM-PM (Pengabdian Masyarakat)' },
  { code: 'PKM-PI', label: 'PKM-PI (Penerapan Iptek)' },
  { code: 'PKM-KC', label: 'PKM-KC (Karsa Cipta)' },
  { code: 'PKM-KI', label: 'PKM-KI (Karya Inovatif)' },
  { code: 'PKM-VGK', label: 'PKM-VGK (Video Gagasan Konstruktif)' },
  { code: 'PKM-GFT', label: 'PKM-GFT (Gagasan Futuristik Tertulis)' },
  { code: 'PKM-AI', label: 'PKM-AI (Artikel Ilmiah)' },
]

function getSkillsForStudent(prodi = '', faculty = '') {
  const sp = (prodi || '').toLowerCase()
  const fac = (faculty || '').toLowerCase()
  if (sp.includes('komputer') || sp.includes('informatika')) {
    return ['AI & Computer Vision', 'Pengembangan Web/App', 'IoT Systems', 'Software Engineering']
  }
  if (sp.includes('elektro')) {
    return ['Smart IoT', 'Edge AI', 'Otomasi Hardware', 'C++ / MicroPython']
  }
  if (sp.includes('agribisnis') || fac.includes('pertanian')) {
    return ['Rantai Pasok Agribisnis', 'Analisis Usaha Tani', 'Pemberdayaan Petani', 'Hilirisasi Pangan']
  }
  if (sp.includes('manajemen') || sp.includes('bisnis') || fac.includes('feb')) {
    return ['Business Model Canvas', 'Analisis Finansial', 'Digital Marketing', 'Validasi Pasar']
  }
  if (sp.includes('komunikasi') || fac.includes('fisip')) {
    return ['Komunikasi Publik', 'Kampanye Kreatif', 'Content Creation', 'Hubungan Masyarakat']
  }
  if (sp.includes('dokter') || fac.includes('kedokteran')) {
    return ['Riset Biomedis', 'Kesehatan Tropis', 'Edukasi Preventif', 'Metodologi Medis']
  }
  if (sp.includes('kimia') || sp.includes('fisika') || sp.includes('biologi')) {
    return ['Kimia Analitik', 'Bio-Briket', 'Spektroskopi', 'Karakterisasi Bahan']
  }
  if (fac.includes('hukum')) {
    return ['Analisis Regulasi', 'Hukum Lingkungan', 'Policy Brief', 'Sosiologi Hukum']
  }
  return ['PKM Teamwork', 'Riset Ilmiah', 'Kolaborasi Multidisiplin']
}

function getSkemaForStudent(faculty = '') {
  const fac = (faculty || '').toLowerCase()
  if (fac.includes('teknik') || fac.includes('mipa')) return 'PKM-KC'
  if (fac.includes('pertanian') || fac.includes('feb')) return 'PKM-K'
  if (fac.includes('fisip') || fac.includes('hukum') || fac.includes('fkip')) return 'PKM-PM'
  if (fac.includes('kedokteran')) return 'PKM-RE'
  return 'PKM-KC'
}

function getSkillsForDosen(prodi = '', faculty = '') {
  const sp = (prodi || '').toLowerCase()
  const fac = (faculty || '').toLowerCase()
  if (sp.includes('elektro') || fac.includes('teknik')) {
    return ['Internet of Things', 'Sistem Tertanam', 'Rekayasa Teknologi', 'Karsa Cipta']
  }
  if (sp.includes('komputer') || sp.includes('informatika') || fac.includes('mipa')) {
    return ['Kecerdasan Buatan', 'Rekayasa Perangkat Lunak', 'Sains Data', 'Karya Inovatif']
  }
  if (fac.includes('pertanian')) {
    return ['Teknologi Pangan', 'Hilirisasi Pertanian', 'Agroteknologi']
  }
  return ['Pembimbing PKM Unila', 'Metodologi Riset', 'Pendampingan Proposal']
}

const getInitials = (name) => {
  if (!name) return 'U'
  return name.split(' ').filter(Boolean).map(n => n[0]).slice(0, 2).join('').toUpperCase()
}

const INV_STATUS_LABEL = {
  pending: 'Menunggu Konfirmasi',
  accepted: 'Diterima',
  rejected: 'Ditolak',
  cancelled: 'Dibatalkan',
}

export function TeamManagement({ user, initialTab = 'tim' }) {
  const userKey = user?.email ? user.email.toLowerCase().replace(/[^a-z0-9]/g, '_') : (user?.id || 'guest')
  const [activeTab, setActiveTab] = useState(initialTab || 'tim')

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab)
  }, [initialTab])

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [activeTab])

  // State Data Nyata dari PostgreSQL
  const [loading, setLoading] = useState(true)
  const [team, setTeam] = useState(null)
  const [supervisor, setSupervisor] = useState(null)
  const [incomingInvites, setIncomingInvites] = useState([])
  const [outgoingInvites, setOutgoingInvites] = useState([])
  const [incomingRequests, setIncomingRequests] = useState([])
  const [vacancies, setVacancies] = useState([])
  const [dosenList, setDosenList] = useState([])
  const [mahasiswaList, setMahasiswaList] = useState([])

  // Feedback & Busy State
  const [alertMsg, setAlertMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [busyKey, setBusyKey] = useState('')

  // Filter & Pencarian
  const [searchQuery, setSearchQuery] = useState('')
  const [facultyFilter, setFacultyFilter] = useState('Semua Fakultas')

  // Form Buat/Edit Tim
  const [editingTeam, setEditingTeam] = useState(false)
  const [teamForm, setTeamForm] = useState({
    name: '',
    schemeCode: 'PKM-KC',
  })

  // Modal Buka Lowongan Rekrutmen
  const [showVacancyModal, setShowVacancyModal] = useState(false)
  const [newVac, setNewVac] = useState({
    roleName: '',
    scheme: 'PKM-KC',
    targetFaculty: 'Fakultas Teknik',
    targetMajor: '',
    skills: '',
    description: '',
    slots: 1,
  })

  const showSuccess = (msg) => {
    setErrorMsg('')
    setAlertMsg(msg)
    setTimeout(() => setAlertMsg(''), 5500)
  }

  const showError = (msg) => {
    setAlertMsg('')
    setErrorMsg(msg)
    setTimeout(() => setErrorMsg(''), 6500)
  }

  const refreshAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const [teamRes, supRes, stuRes, vacRes] = await Promise.allSettled([
        getTeamManagement(),
        getSupervisors(),
        getStudents(),
        getTeamVacancies(),
      ])

      if (teamRes.status === 'fulfilled' && teamRes.value?.data) {
        const d = teamRes.value.data
        setTeam(d.team || null)
        setSupervisor(d.supervisor || null)
        setIncomingInvites((d.incomingInvitations || []).filter(i => i.status === 'pending'))
        setOutgoingInvites(d.outgoingInvitations || [])
        setIncomingRequests(d.incomingRequests || [])
        if (d.team) {
          setTeamForm({
            name: d.team.name || '',
            schemeCode: d.team.schemeCode || 'PKM-KC',
          })
        } else {
          setTeamForm({
            name: user?.name ? `Tim ${user.name}` : 'Tim PKM Unila',
            schemeCode: 'PKM-KC',
          })
        }
      } else if (teamRes.status === 'rejected') {
        showError(teamRes.reason?.message || 'Gagal memuat data tim dari server.')
      }

      if (supRes.status === 'fulfilled' && Array.isArray(supRes.value?.data)) {
        setDosenList(supRes.value.data.map(d => ({
          id: d.id,
          name: d.name,
          email: d.email,
          nidn: d.lecturerNumber || '-',
          faculty: d.faculty || 'Universitas Lampung',
          prodi: d.studyProgram || d.department || 'Universitas Lampung',
          academicPosition: d.academicPosition || 'Dosen Pembimbing',
          supervisionCapacity: d.supervisionCapacity || 10,
          activeSupervisedCount: d.activeSupervisedCount || 0,
          requestStatus: d.requestStatus || '',
          bidang: getSkillsForDosen(d.studyProgram || d.department, d.faculty),
        })))
      }

      if (stuRes.status === 'fulfilled' && Array.isArray(stuRes.value?.data)) {
        setMahasiswaList(stuRes.value.data.map(s => ({
          id: s.id,
          name: s.name,
          email: s.email,
          faculty: s.faculty || 'Universitas Lampung',
          prodi: s.studyProgram || s.department || 'Universitas Lampung',
          npm: s.npm || '-',
          bio: s.bio || `Mahasiswa aktif ${s.studyProgram || s.faculty || 'Universitas Lampung'}. Terbuka berkolaborasi dalam tim PKM.`,
          skema: getSkemaForStudent(s.faculty),
          skills: getSkillsForStudent(s.studyProgram || s.department, s.faculty),
        })))
      }

      if (vacRes.status === 'fulfilled' && Array.isArray(vacRes.value?.data)) {
        setVacancies(vacRes.value.data)
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }, [user?.name])

  useEffect(() => {
    refreshAll()
  }, [userKey, refreshAll])

  useEffect(() => {
    if (!showVacancyModal) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setShowVacancyModal(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showVacancyModal])

  // Buat atau Perbarui Identitas Tim di PostgreSQL
  const handleSaveTeam = async (e) => {
    e.preventDefault()
    if (!teamForm.name.trim()) {
      showError('Nama tim wajib diisi.')
      return
    }
    setBusyKey('save-team')
    try {
      const res = await saveTeamInfo({
        name: teamForm.name.trim(),
        schemeCode: teamForm.schemeCode,
      })
      setEditingTeam(false)
      await refreshAll(true)
      showSuccess(res?.message || 'Data tim berhasil disimpan ke database!')
    } catch (err) {
      showError(err.message || 'Gagal menyimpan data tim.')
    } finally {
      setBusyKey('')
    }
  }

  // Keluarkan Anggota / Keluar dari Tim
  const handleRemoveMember = async (member) => {
    const isSelf = member.studentId === user?.id
    const confirmText = isSelf
      ? `Apakah Anda yakin ingin keluar dari ${team?.name}?`
      : `Keluarkan ${member.name} dari keanggotaan ${team?.name}?`
    if (!window.confirm(confirmText)) return

    setBusyKey(`remove-${member.studentId}`)
    try {
      const res = await removeTeamMember(member.studentId)
      await refreshAll(true)
      showSuccess(res?.message || 'Keanggotaan tim diperbarui.')
    } catch (err) {
      showError(err.message || 'Gagal memperbarui anggota tim.')
    } finally {
      setBusyKey('')
    }
  }

  // Terima / Tolak Undangan Bergabung dari Tim Lain
  const handleAcceptInvite = async (inv) => {
    setBusyKey(`accept-inv-${inv.id}`)
    try {
      const res = await respondTeamInvitation(inv.id, 'accept')
      await refreshAll(true)
      showSuccess(res?.message || `Selamat! Anda telah resmi bergabung ke dalam ${inv.teamName}!`)
    } catch (err) {
      showError(err.message || 'Gagal menerima undangan tim.')
    } finally {
      setBusyKey('')
    }
  }

  const handleRejectInvite = async (inv) => {
    setBusyKey(`reject-inv-${inv.id}`)
    try {
      const res = await respondTeamInvitation(inv.id, 'reject')
      await refreshAll(true)
      showSuccess(res?.message || `Undangan bergabung ke ${inv.teamName} telah ditolak.`)
    } catch (err) {
      showError(err.message || 'Gagal menolak undangan tim.')
    } finally {
      setBusyKey('')
    }
  }

  // Batalkan Undangan Keluar yang Masih Pending
  const handleCancelOutgoingInvite = async (invId) => {
    setBusyKey(`cancel-inv-${invId}`)
    try {
      const res = await cancelTeamInvitation(invId)
      await refreshAll(true)
      showSuccess(res?.message || 'Undangan berhasil dibatalkan.')
    } catch (err) {
      showError(err.message || 'Gagal membatalkan undangan.')
    } finally {
      setBusyKey('')
    }
  }

  // Undang Mahasiswa dari Direktori Nyata ke Tim
  const handleInviteStudent = async (student) => {
    setBusyKey(`invite-stu-${student.id}`)
    try {
      const res = await sendTeamInvitation({
        recipientId: student.id,
        recipientEmail: student.email,
        recipientNpm: student.npm,
        roleOffered: 'Calon Anggota Multidisiplin',
        message: `Halo ${student.name}, kami mengundang Anda untuk bergabung ke dalam ${team?.name || `Tim ${user?.name || 'PKM'}`} sebagai Calon Anggota Multidisiplin.`,
      })
      await refreshAll(true)
      showSuccess(res?.message || `Undangan resmi berhasil dikirimkan kepada ${student.name}!`)
    } catch (err) {
      showError(err.message || 'Gagal mengirimkan undangan.')
    } finally {
      setBusyKey('')
    }
  }

  // Undang Dosen Pembimbing dari Direktori Nyata
  const handleRequestDosen = async (dosen) => {
    setBusyKey(`invite-dosen-${dosen.id}`)
    try {
      const res = await requestSupervisor({
        lecturerId: dosen.id,
      })
      await refreshAll(true)
      showSuccess(res?.message || `Permohonan bimbingan resmi berhasil dikirimkan kepada ${dosen.name}!`)
    } catch (err) {
      showError(err.message || 'Gagal mengirimkan permohonan pembimbing.')
    } finally {
      setBusyKey('')
    }
  }

  // Buat Lowongan Rekrutmen Baru di PostgreSQL
  const handleCreateVacancy = async (e) => {
    e.preventDefault()
    if (!newVac.roleName.trim() || !newVac.description.trim()) {
      showError('Mohon lengkapi judul posisi dan deskripsi peran yang dibutuhkan.')
      return
    }

    setBusyKey('create-vacancy')
    try {
      const res = await createTeamVacancy({
        roleName: newVac.roleName.trim(),
        scheme: newVac.scheme || team?.schemeCode || 'PKM-KC',
        targetFaculty: newVac.targetFaculty,
        targetMajor: newVac.targetMajor.trim(),
        skills: newVac.skills.trim(),
        slots: Number(newVac.slots) || 1,
        description: newVac.description.trim(),
      })
      setShowVacancyModal(false)
      setSearchQuery('')
      setFacultyFilter('Semua Fakultas')
      setActiveTab('lowongan')
      setNewVac({
        roleName: '',
        scheme: team?.schemeCode || 'PKM-KC',
        targetFaculty: 'Fakultas Teknik',
        targetMajor: '',
        skills: '',
        description: '',
        slots: 1,
      })
      await refreshAll(true)
      showSuccess(res?.message || 'Lowongan rekrutmen tim berhasil dipublikasikan!')
    } catch (err) {
      showError(err.message || 'Gagal mempublikasikan lowongan.')
    } finally {
      setBusyKey('')
    }
  }

  // Tutup Lowongan Tim Sendiri
  const handleDeleteVacancy = async (vacId) => {
    setBusyKey(`del-vac-${vacId}`)
    try {
      const res = await deleteTeamVacancy(vacId)
      await refreshAll(true)
      showSuccess(res?.message || 'Lowongan berhasil ditutup.')
    } catch (err) {
      showError(err.message || 'Gagal menutup lowongan.')
    } finally {
      setBusyKey('')
    }
  }

  // Melamar ke Lowongan Tim Lain
  const handleApplyToVacancy = async (vac) => {
    setBusyKey(`apply-vac-${vac.id}`)
    try {
      const res = await applyToTeamVacancy(vac.id)
      await refreshAll(true)
      showSuccess(res?.message || `Permintaan bergabung ke tim "${vac.teamName}" berhasil diajukan!`)
    } catch (err) {
      showError(err.message || 'Gagal mengajukan diri ke lowongan.')
    } finally {
      setBusyKey('')
    }
  }

  // Ketua Tim Menanggapi Permintaan Bergabung dari Bursa Lowongan
  const handleAcceptJoinRequest = async (req) => {
    setBusyKey(`accept-req-${req.id}`)
    try {
      const res = await respondTeamJoinRequest(req.id, 'accept')
      await refreshAll(true)
      showSuccess(res?.message || `${req.studentName} berhasil diterima ke dalam tim!`)
    } catch (err) {
      showError(err.message || 'Gagal menerima permintaan bergabung.')
    } finally {
      setBusyKey('')
    }
  }

  const handleRejectJoinRequest = async (req) => {
    setBusyKey(`reject-req-${req.id}`)
    try {
      const res = await respondTeamJoinRequest(req.id, 'reject')
      await refreshAll(true)
      showSuccess(res?.message || `Permintaan dari ${req.studentName} telah ditolak.`)
    } catch (err) {
      showError(err.message || 'Gagal menolak permintaan bergabung.')
    } finally {
      setBusyKey('')
    }
  }

  // Filtering
  const filteredDosen = useMemo(() => {
    const q = searchQuery.toLowerCase()
    return dosenList.filter(d => {
      const matchSearch =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.prodi.toLowerCase().includes(q) ||
        d.bidang.some(b => b.toLowerCase().includes(q))
      const matchFaculty = facultyFilter === 'Semua Fakultas' || d.faculty === facultyFilter
      return matchSearch && matchFaculty
    })
  }, [dosenList, searchQuery, facultyFilter])

  const filteredMahasiswa = useMemo(() => {
    const q = searchQuery.toLowerCase()
    return mahasiswaList.filter(m => {
      const matchSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.prodi.toLowerCase().includes(q) ||
        m.npm.toLowerCase().includes(q) ||
        m.skills.some(s => s.toLowerCase().includes(q)) ||
        m.bio.toLowerCase().includes(q)
      const matchFaculty = facultyFilter === 'Semua Fakultas' || m.faculty === facultyFilter
      return matchSearch && matchFaculty
    })
  }, [mahasiswaList, searchQuery, facultyFilter])

  const filteredVacancies = useMemo(() => {
    const q = searchQuery.toLowerCase()
    return vacancies.filter(v => {
      const matchSearch =
        !q ||
        (v.teamName || '').toLowerCase().includes(q) ||
        (v.roleName || '').toLowerCase().includes(q) ||
        (v.targetFaculty || '').toLowerCase().includes(q) ||
        (v.description || '').toLowerCase().includes(q) ||
        (v.skills || []).some(s => s.toLowerCase().includes(q))
      const matchFaculty = facultyFilter === 'Semua Fakultas' || v.targetFaculty === facultyFilter
      return matchSearch && matchFaculty
    })
  }, [vacancies, searchQuery, facultyFilter])

  const memberIds = useMemo(() => new Set((team?.members || []).map(m => m.studentId)), [team])
  const pendingOutgoingRecipientIds = useMemo(
    () => new Set(outgoingInvites.filter(i => i.status === 'pending').map(i => i.recipientId)),
    [outgoingInvites]
  )
  const pendingRequests = incomingRequests.filter(r => r.status === 'pending')
  const teamMembers = team?.members || []

  return (
    <div className="module-container">
      {/* ========================================================
          PAGE HEADER
          ======================================================== */}
      <section className="module-header" style={{ marginBottom: '1.5rem' }}>
        <div className="module-header-top">
          <div>
            <div className="module-badge">PORTAL TIM &amp; MATCHMAKING PKM</div>
            <h1 className="module-title">Manajemen &amp; Cari Tim PKM</h1>
            <p className="module-subtitle">
              Satu ruang terpadu untuk mengelola susunan tim aktif, menanggapi undangan tim, mencari rekan mahasiswa multidisiplin, dan menghubungi dosen pembimbing resmi.
            </p>
          </div>
          <div className="student-header-meta">
            <span className="student-eyebrow">Status Tim Anda</span>
            <span className="student-name">{team ? team.name : 'Belum Bergabung Tim'}</span>
            <span className="student-sub">
              <strong>{team ? teamMembers.length : 0} / 5</strong> Anggota (Maks. 5 Mahasiswa)
            </span>
          </div>
        </div>
      </section>

      {/* Alert Notification Banners */}
      {alertMsg && (
        <div className="student-message-box" style={{ borderLeftColor: '#10b981', display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1.25rem', background: '#ecfdf5', color: '#065f46' }}>
          <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
          <span>{alertMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="student-message-box" style={{ borderLeftColor: '#dc2626', display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1.25rem', background: '#fef2f2', color: '#991b1b' }}>
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ========================================================
          NAVIGASI TAB UTAMA
          ======================================================== */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.75rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', overflowX: 'auto' }}>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'tim' ? 'active' : ''}`}
          onClick={() => setActiveTab('tim')}
        >
          <Users size={16} />
          <span>Tim Saya (Manajemen)</span>
          <span className="tab-badge" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
            {teamMembers.length}/5
          </span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'dosen' ? 'active' : ''}`}
          onClick={() => setActiveTab('dosen')}
        >
          <GraduationCap size={16} />
          <span>Cari Dosen Pembimbing</span>
          <span className="tab-badge">{filteredDosen.length}</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'mahasiswa' ? 'active' : ''}`}
          onClick={() => setActiveTab('mahasiswa')}
        >
          <UserPlus size={16} />
          <span>Cari Rekan Mahasiswa</span>
          <span className="tab-badge">{filteredMahasiswa.length}</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'lowongan' ? 'active' : ''}`}
          onClick={() => setActiveTab('lowongan')}
        >
          <Briefcase size={16} />
          <span>Bursa Lowongan Rekrutmen</span>
          <span className="tab-badge" style={{ background: '#fef3c7', color: '#b45309' }}>
            {filteredVacancies.length}
          </span>
        </button>
      </div>

      {/* ========================================================
          KONTEN TAB 1: TIM SAYA (MANAJEMEN ANGGOTA & UNDANGAN)
          ======================================================== */}
      {activeTab === 'tim' && (
        <>
          {/* BANNER UNDANGAN MASUK DARI TIM LAIN (REAL DB) */}
          {incomingInvites.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.75rem' }}>
              {incomingInvites.map((inv) => (
                <div
                  key={inv.id}
                  style={{
                    background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                    border: '1.5px solid #93c5fd',
                    borderRadius: '18px',
                    padding: '1.25rem 1.5rem',
                    boxShadow: '0 4px 16px rgba(0, 113, 227, 0.08)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem'
                  }}
                >
                  <div style={{ flex: '1 1 320px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                      <span className="bento-scheme-pill" style={{ background: '#0071e3', color: '#fff' }}>
                        UNDANGAN TIM PKM
                      </span>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1e40af' }}>
                        Skema: {inv.scheme || 'PKM-KC'}
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                      {inv.teamName} mengundang Anda bergabung!
                    </h3>
                    <p style={{ margin: '0 0 0.4rem', fontSize: '0.84rem', color: '#334155', lineHeight: 1.45 }}>
                      Ketua Tim: <strong>{inv.senderName}</strong> {inv.senderProdi ? `(${inv.senderProdi})` : ''} • Posisi Ditawarkan: <strong>{inv.roleOffered}</strong>
                    </p>
                    {inv.message && (
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#475569', fontStyle: 'italic' }}>
                        &ldquo;{inv.message}&rdquo;
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '0.65rem', flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn-action primary"
                      disabled={busyKey === `accept-inv-${inv.id}`}
                      onClick={() => handleAcceptInvite(inv)}
                      style={{ background: '#059669', gap: '0.35rem', padding: '0.65rem 1.25rem' }}
                    >
                      <Check size={15} />
                      <span>{busyKey === `accept-inv-${inv.id}` ? 'Memproses...' : 'Terima & Gabung Tim'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn-action secondary"
                      disabled={busyKey === `reject-inv-${inv.id}`}
                      onClick={() => handleRejectInvite(inv)}
                      style={{ color: '#dc2626', gap: '0.35rem', padding: '0.65rem 1rem' }}
                    >
                      <X size={15} />
                      <span>Tolak</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <section className="student-panel">
              <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>Memuat data tim dari database...</p>
            </section>
          ) : !team ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.75rem' }}>
              <section className="student-panel">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1rem' }}>
                  <div className="caritim-hub-icon blue" style={{ width: 38, height: 38 }}>
                    <Users size={18} />
                  </div>
                  <div>
                    <h3 className="student-panel-title" style={{ margin: 0 }}>Belum Terdaftar di Tim PKM</h3>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Buat tim baru sebagai ketua atau lamar lewat Bursa Lowongan.
                    </span>
                  </div>
                </div>

                <form onSubmit={handleSaveTeam} style={{ display: 'grid', gap: '0.85rem' }}>
                  <div className="student-field" style={{ margin: 0 }}>
                    <label className="student-label">Nama Tim PKM</label>
                    <input
                      className="student-input"
                      type="text"
                      value={teamForm.name}
                      onChange={e => setTeamForm(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="misal: Tim Smart Agri Unila"
                      required
                    />
                  </div>
                  <div className="student-field" style={{ margin: 0 }}>
                    <label className="student-label">Rencana Skema PKM</label>
                    <select
                      className="student-input"
                      value={teamForm.schemeCode}
                      onChange={e => setTeamForm(prev => ({ ...prev, schemeCode: e.target.value }))}
                    >
                      {PKM_SCHEMES.map(s => (
                        <option key={s.code} value={s.code}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                    <button
                      type="submit"
                      className="btn-action primary"
                      disabled={busyKey === 'save-team'}
                    >
                      <Plus size={15} />
                      <span>{busyKey === 'save-team' ? 'Membuat Tim...' : 'Buat Tim PKM Saya'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn-action secondary"
                      onClick={() => setActiveTab('lowongan')}
                    >
                      <Briefcase size={15} />
                      <span>Cari Lowongan Tim Lain</span>
                    </button>
                  </div>
                </form>
              </section>

              <section className="student-panel">
                <h3 className="student-panel-title" style={{ marginBottom: '0.5rem' }}>Opsi Bergabung ke Tim</h3>
                <p style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.6, margin: '0 0 1rem' }}>
                  Sesuai pedoman Belmawa, setiap mahasiswa hanya dapat tergabung dalam <strong>1 tim aktif</strong> pada periode PKM berjalan. Jika Anda ingin menjadi anggota kelompok, Anda dapat:
                </p>
                <div style={{ display: 'grid', gap: '0.65rem' }}>
                  <button type="button" className="btn-action secondary" onClick={() => setActiveTab('lowongan')} style={{ justifyContent: 'space-between' }}>
                    <span>Lihat Bursa Lowongan Rekrutmen ({vacancies.length} terbuka)</span>
                    <ArrowRight size={15} />
                  </button>
                  <button type="button" className="btn-action secondary" onClick={() => setActiveTab('mahasiswa')} style={{ justifyContent: 'space-between' }}>
                    <span>Lihat Direktori Mahasiswa Terdaftar ({mahasiswaList.length})</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </section>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.75rem' }}>
              {/* Kolom 1: Daftar Anggota Tim Aktif & Pembimbing */}
              <section className="student-panel">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.15rem', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <h3 className="student-panel-title" style={{ margin: 0 }}>{team.name}</h3>
                      <span className="bento-scheme-pill">{team.schemeCode || 'PKM-KC'}</span>
                      {team.isLeader && (
                        <span style={{ fontSize: '0.68rem', background: '#eff6ff', color: '#1d4ed8', padding: '0.15rem 0.5rem', borderRadius: '999px', fontWeight: 700 }}>
                          Ketua Tim
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      Susunan Anggota Resmi (Min 3, Maks 5 Mahasiswa)
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    {team.isLeader && (
                      <button
                        type="button"
                        className="btn-action secondary"
                        onClick={() => setEditingTeam(!editingTeam)}
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
                        title="Edit nama atau skema tim"
                      >
                        <Edit3 size={13} />
                        <span>Edit</span>
                      </button>
                    )}
                    <span
                      className="bento-funded-pill"
                      style={{
                        fontSize: '0.74rem',
                        background: teamMembers.length >= 3 ? '#dcfce7' : '#fef3c7',
                        color: teamMembers.length >= 3 ? '#15803d' : '#b45309'
                      }}
                    >
                      {teamMembers.length >= 3 ? 'Syarat Kuota Terpenuhi' : `Butuh ${3 - teamMembers.length} Lagi`}
                    </span>
                  </div>
                </div>

                {editingTeam && team.isLeader && (
                  <form
                    onSubmit={handleSaveTeam}
                    style={{
                      display: 'grid',
                      gap: '0.7rem',
                      padding: '0.9rem',
                      marginBottom: '1rem',
                      borderRadius: '12px',
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                    }}
                  >
                    <div className="student-field" style={{ margin: 0 }}>
                      <label className="student-label">Nama Tim</label>
                      <input
                        className="student-input"
                        type="text"
                        value={teamForm.name}
                        onChange={e => setTeamForm(prev => ({ ...prev, name: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="student-field" style={{ margin: 0 }}>
                      <label className="student-label">Skema PKM</label>
                      <select
                        className="student-input"
                        value={teamForm.schemeCode}
                        onChange={e => setTeamForm(prev => ({ ...prev, schemeCode: e.target.value }))}
                      >
                        {PKM_SCHEMES.map(s => (
                          <option key={s.code} value={s.code}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                      <button type="button" className="btn-action secondary" onClick={() => setEditingTeam(false)} style={{ padding: '0.4rem 0.85rem', fontSize: '0.78rem' }}>
                        Batal
                      </button>
                      <button type="submit" className="btn-action primary" disabled={busyKey === 'save-team'} style={{ padding: '0.4rem 0.95rem', fontSize: '0.78rem' }}>
                        {busyKey === 'save-team' ? 'Menyimpan...' : 'Simpan Perubahan'}
                      </button>
                    </div>
                  </form>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem' }}>
                  {teamMembers.map((m) => {
                    const isLeaderMember = m.memberRole === 'leader' || m.studentId === team.leaderId
                    const isSelf = m.studentId === user?.id || (user?.email && m.email === user.email)
                    const canRemove = (team.isLeader && !isLeaderMember) || (!team.isLeader && isSelf)
                    return (
                      <div
                        key={m.studentId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.85rem',
                          padding: '0.85rem 1rem',
                          background: 'rgba(248, 250, 252, 0.85)',
                          border: '1px solid rgba(226, 232, 240, 0.9)',
                          borderRadius: '14px'
                        }}
                      >
                        <div className={`caritim-avatar ${isLeaderMember ? 'gold' : 'blue'}`} style={{ width: 42, height: 42, fontSize: '0.85rem' }}>
                          {getInitials(m.name)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '0.92rem', color: '#0f172a' }}>{m.name}</strong>
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                padding: '0.15rem 0.45rem',
                                borderRadius: '6px',
                                background: isLeaderMember ? '#fef3c7' : m.invitationStatus === 'pending' ? '#f1f5f9' : '#e0f2fe',
                                color: isLeaderMember ? '#b45309' : m.invitationStatus === 'pending' ? '#475569' : '#0369a1'
                              }}
                            >
                              {isLeaderMember ? 'Ketua Pengusul' : m.invitationStatus === 'pending' ? 'Menunggu Konfirmasi' : 'Anggota Tim'}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.15rem' }}>
                            {m.studyProgram} ({m.faculty}) • NPM: {m.npm || '-'}
                          </div>
                        </div>
                        {canRemove && (
                          <button
                            type="button"
                            className="btn-action secondary"
                            disabled={busyKey === `remove-${m.studentId}`}
                            onClick={() => handleRemoveMember(m)}
                            title={isSelf ? 'Keluar dari tim' : `Keluarkan ${m.name}`}
                            style={{ padding: '0.4rem 0.65rem', fontSize: '0.74rem', color: '#dc2626', borderColor: '#fecaca', background: '#fef2f2' }}
                          >
                            {isSelf ? <LogOut size={13} /> : <Trash2 size={13} />}
                            <span>{isSelf ? 'Keluar' : 'Hapus'}</span>
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Box Dosen Pembimbing */}
                <div
                  style={{
                    padding: '1rem',
                    borderRadius: '14px',
                    background: 'linear-gradient(135deg, rgba(239, 246, 255, 0.7), rgba(248, 250, 252, 0.9))',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div className="caritim-avatar" style={{ background: '#1e3a8a', color: '#fff', width: 40, height: 40 }}>
                      <GraduationCap size={18} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase' }}>
                        Dosen Pembimbing Akademik
                      </div>
                      {supervisor ? (
                        <>
                          <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.9rem' }}>
                            {supervisor.name}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                            {supervisor.studyProgram || supervisor.faculty} • Status: <strong>{supervisor.status}</strong>
                          </div>
                        </>
                      ) : (
                        <div style={{ fontSize: '0.82rem', color: '#64748b' }}>Belum ditetapkan</div>
                      )}
                    </div>
                  </div>
                  {!supervisor && (
                    <button
                      type="button"
                      className="btn-action primary"
                      onClick={() => setActiveTab('dosen')}
                      style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}
                    >
                      Cari Pembimbing
                    </button>
                  )}
                </div>

                {/* Tombol Aksi Tambah Anggota / Buka Lowongan */}
                <div style={{ display: 'flex', gap: '0.65rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-action secondary"
                    onClick={() => setActiveTab('mahasiswa')}
                    style={{ flex: 1, justifyContent: 'center', padding: '0.75rem' }}
                  >
                    <UserPlus size={15} style={{ marginRight: '0.4rem' }} />
                    <span>Cari Rekan Mahasiswa</span>
                  </button>
                  <button
                    type="button"
                    className="btn-action secondary"
                    onClick={() => setActiveTab('dosen')}
                    style={{ flex: 1, justifyContent: 'center', padding: '0.75rem' }}
                  >
                    <GraduationCap size={15} style={{ marginRight: '0.4rem' }} />
                    <span>Cari Dosen</span>
                  </button>
                  {team.isLeader && (
                    <button
                      type="button"
                      className="btn-action primary"
                      onClick={() => {
                        setNewVac(prev => ({ ...prev, scheme: team?.schemeCode || prev.scheme || 'PKM-KC' }))
                        setShowVacancyModal(true)
                      }}
                      style={{ padding: '0.75rem 1rem', gap: '0.35rem' }}
                    >
                      <Plus size={15} />
                      <span>Lowongan</span>
                    </button>
                  )}
                </div>
              </section>

              {/* Kolom 2: Permintaan Bergabung Masuk & Undangan Keluar */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
                <section className="student-panel">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div className="caritim-hub-icon gold" style={{ width: 36, height: 36 }}>
                        <Sparkles size={18} />
                      </div>
                      <div>
                        <h3 className="student-panel-title" style={{ margin: 0 }}>Permintaan Masuk</h3>
                        <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Mahasiswa melamar lewat Bursa Lowongan</span>
                      </div>
                    </div>
                    <span
                      className="bento-scheme-pill"
                      style={{
                        fontSize: '0.75rem',
                        background: pendingRequests.length > 0 ? '#fef3c7' : '#f1f5f9',
                        color: pendingRequests.length > 0 ? '#b45309' : '#64748b'
                      }}
                    >
                      {pendingRequests.length} Menunggu Persetujuan
                    </span>
                  </div>

                  {incomingRequests.length === 0 ? (
                    <div className="student-empty" style={{ padding: '2rem 1rem' }}>
                      <h4>Belum ada permintaan masuk</h4>
                      <p>Mahasiswa yang melamar lewat Bursa Lowongan tim Anda akan muncul di sini untuk ditinjau.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                      {incomingRequests.map((req) => (
                        <div
                          key={req.id}
                          style={{
                            padding: '1rem',
                            borderRadius: '14px',
                            background: req.status === 'pending' ? '#fffbeb' : 'rgba(248, 250, 252, 0.7)',
                            border: `1px solid ${req.status === 'pending' ? '#fcd34d' : '#e2e8f0'}`,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.6rem'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                            <div>
                              <strong style={{ color: '#0f172a', fontSize: '0.95rem' }}>{req.studentName}</strong>
                              <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                                {req.prodi} ({req.faculty}) • NPM: {req.npm}
                              </div>
                            </div>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                padding: '0.2rem 0.55rem',
                                borderRadius: '9999px',
                                background: req.status === 'accepted' ? '#dcfce7' : req.status === 'rejected' ? '#fee2e2' : '#fef3c7',
                                color: req.status === 'accepted' ? '#15803d' : req.status === 'rejected' ? '#b91c1c' : '#b45309'
                              }}
                            >
                              {req.status === 'accepted' ? 'Diterima' : req.status === 'rejected' ? 'Ditolak' : 'Pending'}
                            </span>
                          </div>

                          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#0071e3' }}>
                            Posisi Dilamar: {req.appliedRole}
                          </div>

                          {req.message && (
                            <p style={{ margin: 0, fontSize: '0.78rem', color: '#475569', lineHeight: 1.45, fontStyle: 'italic' }}>
                              &ldquo;{req.message}&rdquo;
                            </p>
                          )}

                          {req.status === 'pending' && team.isLeader && (
                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem', borderTop: '0.5px solid #e2e8f0', paddingTop: '0.65rem' }}>
                              <button
                                type="button"
                                className="btn-action primary"
                                disabled={busyKey === `accept-req-${req.id}`}
                                onClick={() => handleAcceptJoinRequest(req)}
                                style={{ flex: 1, padding: '0.5rem 0.75rem', fontSize: '0.78rem', background: '#059669', gap: '0.35rem' }}
                              >
                                <Check size={13} />
                                <span>{busyKey === `accept-req-${req.id}` ? 'Memproses...' : 'Terima ke Tim'}</span>
                              </button>
                              <button
                                type="button"
                                className="btn-action secondary"
                                disabled={busyKey === `reject-req-${req.id}`}
                                onClick={() => handleRejectJoinRequest(req)}
                                style={{ padding: '0.5rem 0.75rem', fontSize: '0.78rem', color: '#ef4444', gap: '0.35rem' }}
                              >
                                <X size={13} />
                                <span>Tolak</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Undangan Keluar */}
                <section className="student-panel">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div className="caritim-hub-icon green" style={{ width: 36, height: 36 }}>
                        <Send size={18} />
                      </div>
                      <div>
                        <h3 className="student-panel-title" style={{ margin: 0 }}>Undangan Keluar</h3>
                        <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Undangan yang tim Anda kirimkan ke calon anggota</span>
                      </div>
                    </div>
                    <span className="bento-scheme-pill">
                      {outgoingInvites.length} Terkirim
                    </span>
                  </div>

                  {outgoingInvites.length === 0 ? (
                    <div className="student-empty" style={{ padding: '1.5rem 1rem' }}>
                      <h4>Belum ada undangan terkirim</h4>
                      <p>Buka tab &ldquo;Cari Rekan Mahasiswa&rdquo; di atas untuk mengundang anggota dari database terdaftar.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {outgoingInvites.map((inv) => (
                        <div
                          key={inv.id}
                          style={{
                            padding: '0.75rem 1rem',
                            background: 'rgba(248, 250, 252, 0.75)',
                            border: '1px solid rgba(226, 232, 240, 0.8)',
                            borderRadius: '12px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '0.75rem',
                            flexWrap: 'wrap'
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.88rem' }}>{inv.recipientName}</div>
                            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                              {inv.recipientFaculty || 'Universitas Lampung'} • {inv.roleOffered}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                padding: '0.2rem 0.55rem',
                                borderRadius: '9999px',
                                background: inv.status === 'accepted' ? '#dcfce7' : inv.status === 'rejected' || inv.status === 'cancelled' ? '#fee2e2' : '#fef3c7',
                                color: inv.status === 'accepted' ? '#15803d' : inv.status === 'rejected' || inv.status === 'cancelled' ? '#b91c1c' : '#b45309',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                            >
                              <Clock size={11} />
                              {INV_STATUS_LABEL[inv.status] || inv.status}
                            </span>
                            {inv.status === 'pending' && team.isLeader && (
                              <button
                                type="button"
                                className="btn-action secondary"
                                disabled={busyKey === `cancel-inv-${inv.id}`}
                                onClick={() => handleCancelOutgoingInvite(inv.id)}
                                title="Batalkan undangan"
                                style={{ padding: '0.25rem 0.55rem', fontSize: '0.7rem', color: '#dc2626' }}
                              >
                                Batalkan
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </>
      )}

      {/* ========================================================
          KONTEN TAB 2: CARI DOSEN PEMBIMBING (REAL DB)
          ======================================================== */}
      {activeTab === 'dosen' && (
        <section className="student-panel" style={{ marginTop: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 className="student-panel-title" style={{ margin: 0, fontSize: '1.15rem' }}>
                Direktori Dosen Pembimbing Terverifikasi
              </h3>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                Pilih dosen pembimbing aktif di PKM Center Unila sesuai bidang fokus usulan Anda.
              </p>
            </div>
            <span className="bento-scheme-pill" style={{ background: '#ecfdf5', color: '#065f46' }}>
              {filteredDosen.length} Dosen Terdaftar Aktif
            </span>
          </div>

          <div className="caritim-filter-row">
            <div className="caritim-search-bar" style={{ flex: '1 1 280px', maxWidth: '420px' }}>
              <Search size={16} color="#94a3b8" />
              <input
                type="search"
                className="caritim-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama dosen, keahlian riset, atau prodi..."
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#94a3b8', display: 'flex' }}
                  title="Hapus pencarian"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="caritim-faculty-pills">
              {FACULTIES.slice(0, 5).map(fac => (
                <button
                  key={fac}
                  type="button"
                  className={`caritim-fac-btn ${facultyFilter === fac ? 'active' : ''}`}
                  onClick={() => setFacultyFilter(fac)}
                >
                  {fac}
                </button>
              ))}
            </div>
          </div>

          {filteredDosen.length === 0 ? (
            <div className="student-empty" style={{ padding: '2.5rem 1.5rem' }}>
              <h4>Belum ada dosen yang sesuai</h4>
              <p>Coba ubah filter fakultas atau kata kunci pencarian Anda.</p>
            </div>
          ) : (
            <div className="caritim-directory-grid">
              {filteredDosen.map(d => {
                const isAccepted = d.requestStatus === 'accepted'
                const isPending = d.requestStatus === 'pending'
                const isBusy = busyKey === `invite-dosen-${d.id}`
                return (
                  <article key={d.id} className="caritim-card">
                    <div>
                      <div className="caritim-card-head">
                        <div className="caritim-avatar gold">
                          {getInitials(d.name)}
                        </div>
                        <div className="caritim-card-meta">
                          <h3 className="caritim-card-name" title={d.name}>{d.name}</h3>
                          <div className="caritim-card-faculty">
                            <GraduationCap size={14} />
                            <span>{d.faculty} • {d.prodi}</span>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.65rem', flexWrap: 'wrap' }}>
                        <span className="bento-funded-pill" style={{ fontSize: '0.7rem', padding: '0.15rem 0.55rem' }}>
                          {d.academicPosition} • {d.activeSupervisedCount}/{d.supervisionCapacity} Bimbingan
                        </span>
                        <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                          NIDN/NIP: {d.nidn}
                        </span>
                      </div>

                      <p style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.5, margin: '0 0 0.75rem' }}>
                        Dosen aktif {d.prodi}, {d.faculty} Universitas Lampung. Siap mendampingi penyusunan dan validasi proposal PKM.
                      </p>

                      <div className="caritim-card-tags">
                        {d.bidang.map(b => (
                          <span key={b} className="caritim-tag-pill">#{b}</span>
                        ))}
                      </div>
                    </div>

                    <div className="caritim-card-actions">
                      <button
                        type="button"
                        className={`btn-action ${isAccepted || isPending ? 'success' : 'primary'}`}
                        disabled={isAccepted || isPending || isBusy}
                        onClick={() => handleRequestDosen(d)}
                        style={{ flex: 1 }}
                      >
                        {isAccepted ? (
                          <>
                            <Check size={14} />
                            <span>Pembimbing Aktif</span>
                          </>
                        ) : isPending ? (
                          <>
                            <Clock size={14} />
                            <span>Menunggu Persetujuan</span>
                          </>
                        ) : (
                          <>
                            <GraduationCap size={14} />
                            <span>{isBusy ? 'Mengirim...' : 'Undang Pembimbing'}</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          localStorage.setItem('pkm_target_chat_contact', d.email || d.id)
                          window.location.hash = '#mahasiswa/pesan'
                        }}
                        className="btn-action secondary"
                        title={`Kirim pesan langsung ke ${d.name}`}
                        style={{ padding: '0.65rem 0.85rem', cursor: 'pointer' }}
                      >
                        <MessageSquare size={14} />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* ========================================================
          KONTEN TAB 3: CARI REKAN MAHASISWA (REAL DB)
          ======================================================== */}
      {activeTab === 'mahasiswa' && (
        <section className="student-panel" style={{ marginTop: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 className="student-panel-title" style={{ margin: 0, fontSize: '1.15rem' }}>
                Direktori Mahasiswa Siap Kolaborasi
              </h3>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                Temukan rekan mahasiswa terdaftar dari berbagai fakultas untuk melengkapi tim PKM Anda.
              </p>
            </div>
            <span className="bento-scheme-pill" style={{ background: '#eff6ff', color: '#1d4ed8' }}>
              {filteredMahasiswa.length} Mahasiswa Terdaftar
            </span>
          </div>

          <div className="caritim-filter-row">
            <div className="caritim-search-bar" style={{ flex: '1 1 280px', maxWidth: '420px' }}>
              <Search size={16} color="#94a3b8" />
              <input
                type="search"
                className="caritim-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama mahasiswa, NPM, minat keahlian, atau prodi..."
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#94a3b8', display: 'flex' }}
                  title="Hapus pencarian"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="caritim-faculty-pills">
              {FACULTIES.slice(0, 6).map(fac => (
                <button
                  key={fac}
                  type="button"
                  className={`caritim-fac-btn ${facultyFilter === fac ? 'active' : ''}`}
                  onClick={() => setFacultyFilter(fac)}
                >
                  {fac}
                </button>
              ))}
            </div>
          </div>

          {filteredMahasiswa.length === 0 ? (
            <div className="student-empty" style={{ padding: '2.5rem 1.5rem' }}>
              <h4>Belum ada mahasiswa yang sesuai</h4>
              <p>Coba ubah filter fakultas atau kata kunci pencarian Anda.</p>
            </div>
          ) : (
            <div className="caritim-directory-grid">
              {filteredMahasiswa.map(m => {
                const alreadyMember = memberIds.has(m.id)
                const alreadyInvited = pendingOutgoingRecipientIds.has(m.id)
                const isBusy = busyKey === `invite-stu-${m.id}`
                return (
                  <article key={m.id} className="caritim-card">
                    <div>
                      <div className="caritim-card-head">
                        <div className="caritim-avatar blue">
                          {getInitials(m.name)}
                        </div>
                        <div className="caritim-card-meta">
                          <h3 className="caritim-card-name" title={m.name}>{m.name}</h3>
                          <div className="caritim-card-faculty">
                            <Users size={14} />
                            <span>{m.faculty} • {m.prodi}</span>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.65rem' }}>
                        <span className="bento-scheme-pill">
                          Minat: {m.skema}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                          NPM: {m.npm}
                        </span>
                      </div>

                      <p style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.5, margin: '0 0 0.75rem' }}>
                        {m.bio}
                      </p>

                      <div className="caritim-card-tags">
                        {m.skills.map(s => (
                          <span key={s} className="caritim-tag-pill">#{s}</span>
                        ))}
                      </div>
                    </div>

                    <div className="caritim-card-actions">
                      <button
                        type="button"
                        className={`btn-action ${alreadyMember || alreadyInvited ? 'success' : 'primary'}`}
                        disabled={alreadyMember || alreadyInvited || isBusy}
                        onClick={() => handleInviteStudent(m)}
                        style={{ flex: 1 }}
                      >
                        {alreadyMember ? (
                          <>
                            <UserCheck size={14} />
                            <span>Sudah Anggota Tim</span>
                          </>
                        ) : alreadyInvited ? (
                          <>
                            <Check size={14} />
                            <span>Undangan Terkirim</span>
                          </>
                        ) : (
                          <>
                            <UserPlus size={14} />
                            <span>{isBusy ? 'Mengirim...' : 'Undang ke Tim'}</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          localStorage.setItem('pkm_target_chat_contact', m.email || m.id)
                          window.location.hash = '#mahasiswa/pesan'
                        }}
                        className="btn-action secondary"
                        title={`Kirim pesan langsung ke ${m.name}`}
                        style={{ padding: '0.65rem 0.85rem', cursor: 'pointer' }}
                      >
                        <MessageSquare size={14} />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* ========================================================
          KONTEN TAB 4: BURSA LOWONGAN REKRUTMEN (REAL DB)
          ======================================================== */}
      {activeTab === 'lowongan' && (
        <section className="student-panel" style={{ marginTop: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 className="student-panel-title" style={{ margin: 0, fontSize: '1.15rem' }}>
                Bursa Lowongan Rekrutmen Tim PKM
              </h3>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                Bergabunglah dengan tim yang sedang membutuhkan kompetensi spesifik Anda, atau publikasikan lowongan untuk tim Anda.
              </p>
            </div>
            {(!team || team.isLeader) && (
              <button
                type="button"
                className="btn-action primary"
                onClick={() => {
                  setNewVac(prev => ({ ...prev, scheme: team?.schemeCode || prev.scheme || 'PKM-KC' }))
                  setShowVacancyModal(true)
                }}
                style={{ gap: '0.4rem' }}
              >
                <Plus size={15} />
                <span>Buka Lowongan Baru</span>
              </button>
            )}
          </div>

          <div className="caritim-search-bar" style={{ marginBottom: '1.25rem', maxWidth: '440px' }}>
            <Search size={16} color="#94a3b8" />
            <input
              type="search"
              className="caritim-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari posisi lowongan, nama tim, atau kompetensi yang dicari..."
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#94a3b8', display: 'flex' }}
                title="Hapus pencarian"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {filteredVacancies.length === 0 ? (
            <div className="student-empty" style={{ padding: '2.5rem 1.5rem' }}>
              <h4>Belum ada lowongan rekrutmen terbuka</h4>
              <p>
                {(!team || team.isLeader)
                  ? 'Klik "Buka Lowongan Baru" untuk mempublikasikan kebutuhan anggota tim Anda ke seluruh mahasiswa Unila.'
                  : 'Belum ada tim yang membuka lowongan rekrutmen saat ini.'}
              </p>
            </div>
          ) : (
            <div className="caritim-directory-grid">
              {filteredVacancies.map(vac => {
                const isOwnVacancy = Boolean(vac.isOwnVacancy)
                const isBusy = busyKey === `del-vac-${vac.id}` || busyKey === `apply-vac-${vac.id}`
                return (
                  <article key={vac.id} className="caritim-card" style={{ borderLeft: isOwnVacancy ? '4px solid #0071e3' : '4px solid #f59e0b' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem', gap: '0.5rem' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <span className="bento-scheme-pill">{vac.scheme}</span>
                            {isOwnVacancy && (
                              <span style={{ fontSize: '0.68rem', background: '#eff6ff', color: '#1d4ed8', padding: '0.18rem 0.5rem', borderRadius: '999px', fontWeight: 700 }}>
                                Lowongan Tim Anda
                              </span>
                            )}
                          </div>
                          <h3 className="caritim-card-name" style={{ marginTop: '0.35rem' }}>{vac.roleName}</h3>
                          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                            Tim: <strong style={{ color: '#0f172a' }}>{vac.teamName}</strong>
                            {vac.leaderName ? ` • Ketua: ${vac.leaderName}` : ''}
                          </div>
                        </div>
                        <span style={{ fontSize: '0.72rem', background: '#fef3c7', color: '#b45309', padding: '0.2rem 0.55rem', borderRadius: '6px', fontWeight: 700, flexShrink: 0 }}>
                          {vac.slots} Slot
                        </span>
                      </div>

                      <p style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.5, margin: '0.65rem 0' }}>
                        {vac.description}
                      </p>

                      <div style={{ fontSize: '0.76rem', color: '#0071e3', fontWeight: 600, marginBottom: '0.5rem' }}>
                        Target: {vac.targetFaculty} • {vac.targetMajor}
                      </div>

                      <div className="caritim-card-tags">
                        {(vac.skills || []).map(s => (
                          <span key={s} className="caritim-tag-pill">#{s}</span>
                        ))}
                      </div>
                    </div>

                    <div className="caritim-card-actions" style={{ marginTop: '1rem' }}>
                      {isOwnVacancy ? (
                        <button
                          type="button"
                          className="btn-action secondary"
                          disabled={isBusy}
                          onClick={() => handleDeleteVacancy(vac.id)}
                          style={{ width: '100%', justifyContent: 'center', color: '#dc2626', borderColor: '#fecaca', background: '#fef2f2' }}
                        >
                          <Trash2 size={14} />
                          <span>{isBusy ? 'Menutup...' : 'Tutup Lowongan'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`btn-action ${vac.hasApplied ? 'secondary' : 'primary'}`}
                          disabled={vac.hasApplied || isBusy}
                          onClick={() => handleApplyToVacancy(vac)}
                          style={{ width: '100%', justifyContent: 'center' }}
                        >
                          {vac.hasApplied ? (
                            <>
                              <Check size={14} />
                              <span>Lamaran Terkirim</span>
                            </>
                          ) : (
                            <>
                              <Send size={14} />
                              <span>{isBusy ? 'Mengirim...' : 'Ajukan Diri Bergabung'}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* ========================================================
          MODAL: BUAT LOWONGAN REKRUTMEN BARU (OVERLAY POPUP)
          ======================================================== */}
      {showVacancyModal && (
        <div
          className="modal-backdrop login-backdrop"
          style={{ position: 'fixed', inset: 0, zIndex: 1300 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowVacancyModal(false)
          }}
        >
          <section
            className="student-panel apple-card-glass"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vacancy-modal-title"
            style={{
              width: 'min(100%, 40rem)',
              maxWidth: '94vw',
              maxHeight: 'calc(100dvh - 2rem)',
              overflowY: 'auto',
              padding: '1.5rem 1.65rem',
              background: 'rgba(255, 255, 255, 0.96)',
              borderRadius: '20px',
              boxShadow: '0 25px 65px rgba(12, 49, 84, 0.28)',
              margin: 0
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '1.15rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div className="caritim-hub-icon" style={{ width: 38, height: 38, borderRadius: 10, background: '#eff6ff', color: '#0071e3', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Briefcase size={18} />
                </div>
                <div>
                  <h3 id="vacancy-modal-title" className="student-panel-title" style={{ margin: 0 }}>
                    Pasang Lowongan Rekrutmen Tim Baru
                  </h3>
                  <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                    Tim: <strong style={{ color: '#0f172a' }}>{team?.name || `Tim ${user?.name || 'Mahasiswa'}`}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowVacancyModal(false)}
                aria-label="Tutup modal lowongan"
                style={{ background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: '8px', width: 32, height: 32, display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#475569', flexShrink: 0 }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateVacancy} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.95rem' }}>
              <div className="student-field" style={{ margin: 0 }}>
                <label className="student-label">Peran / Posisi yang Dicari *</label>
                <input
                  className="student-input"
                  type="text"
                  placeholder="misal: Ahli Desain Casing Alat / Estimator Biaya"
                  value={newVac.roleName}
                  onChange={e => setNewVac({ ...newVac, roleName: e.target.value })}
                  autoFocus
                  required
                />
              </div>

              <div className="student-field" style={{ margin: 0 }}>
                <label className="student-label">Skema PKM</label>
                <select
                  className="student-input"
                  value={newVac.scheme}
                  onChange={e => setNewVac({ ...newVac, scheme: e.target.value })}
                >
                  {PKM_SCHEMES.map(s => (
                    <option key={s.code} value={s.code}>{s.label}</option>
                  ))}
                </select>
              </div>

              <div className="student-field" style={{ margin: 0 }}>
                <label className="student-label">Target Fakultas</label>
                <select
                  className="student-input"
                  value={newVac.targetFaculty}
                  onChange={e => setNewVac({ ...newVac, targetFaculty: e.target.value })}
                >
                  {FACULTIES.filter(f => f !== 'Semua Fakultas').map(fac => (
                    <option key={fac} value={fac}>{fac}</option>
                  ))}
                  <option value="Semua Fakultas">Semua Fakultas</option>
                </select>
              </div>

              <div className="student-field" style={{ margin: 0 }}>
                <label className="student-label">Jumlah Slot Dibutuhkan</label>
                <select
                  className="student-input"
                  value={newVac.slots}
                  onChange={e => setNewVac({ ...newVac, slots: Number(e.target.value) })}
                >
                  <option value={1}>1 Mahasiswa</option>
                  <option value={2}>2 Mahasiswa</option>
                  <option value={3}>3 Mahasiswa</option>
                  <option value={4}>4 Mahasiswa</option>
                </select>
              </div>

              <div className="student-field" style={{ margin: 0 }}>
                <label className="student-label">Target Jurusan / Prodi Spesifik</label>
                <input
                  className="student-input"
                  type="text"
                  placeholder="misal: Teknik Elektro / Ilmu Komputer / Agribisnis"
                  value={newVac.targetMajor}
                  onChange={e => setNewVac({ ...newVac, targetMajor: e.target.value })}
                />
              </div>

              <div className="student-field" style={{ margin: 0 }}>
                <label className="student-label">Keahlian Kunci (pisahkan koma)</label>
                <input
                  className="student-input"
                  type="text"
                  placeholder="misal: IoT, 3D CAD, Python, Rencana Anggaran"
                  value={newVac.skills}
                  onChange={e => setNewVac({ ...newVac, skills: e.target.value })}
                />
              </div>

              <div className="student-field" style={{ gridColumn: '1 / -1', margin: 0 }}>
                <label className="student-label">Deskripsi Pekerjaan &amp; Tanggung Jawab Anggota *</label>
                <textarea
                  className="student-input"
                  style={{ minHeight: '90px', resize: 'vertical' }}
                  placeholder="Jelaskan peran yang akan dijalankan anggota dalam penyusunan proposal PKM tim Anda..."
                  value={newVac.description}
                  onChange={e => setNewVac({ ...newVac, description: e.target.value })}
                  required
                />
              </div>

              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.35rem' }}>
                <button
                  type="button"
                  className="btn-action secondary"
                  onClick={() => setShowVacancyModal(false)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-action primary"
                  disabled={busyKey === 'create-vacancy'}
                >
                  <Plus size={15} />
                  <span>{busyKey === 'create-vacancy' ? 'Mempublikasikan...' : 'Publikasikan Lowongan Sekarang'}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
