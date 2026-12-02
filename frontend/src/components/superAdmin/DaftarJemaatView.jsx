import { useMemo, useState } from 'react'
import {
  calculateAge,
  formatIndonesianDate,
  WILAYAH_LIST,
} from '../../lib/superAdminData.js'

function matchAllJemaatFields(m, query) {
  if (!query) return true
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true

  const corpus = [
    // 1. Identitas Pribadi
    m.nama_lengkap,
    m.nik,
    m.jenis_kelamin,
    m.tmpt_lhr,
    m.gol_darah,
    m.status_jemaat,
    m.no_whatsapp,
    m.email,
    m.alamat,

    // 2. Data Keluarga & Wilayah
    m.no_kk,
    m.hubungan_keluarga,
    m.nama_wilayah,

    // 3. Data Gerejawi
    m.gerejawi?.status_baptis,
    m.gerejawi?.status_sidi,
    m.gerejawi?.status_pernikahan,
    m.gerejawi?.status_keaktifan,

    // 4. Data Pendidikan
    m.pendidikan?.pendidikan_terakhir,
    m.pendidikan?.nama_sekolah,
    m.pendidikan?.thn_lulus,

    // 5. Data Pekerjaan & Profesi
    m.pekerjaan?.pekerjaan,
    m.pekerjaan?.instansi,
    m.pekerjaan?.jabatan,

    // 6. Data Pelayanan & Dokumen
    ...(Array.isArray(m.riwayat_pelayanan)
      ? m.riwayat_pelayanan.map((p) => p.nama_pelayanan)
      : []),
    ...(Array.isArray(m.dokumen)
      ? m.dokumen.map((d) => d.jenis_dokumen)
      : []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  return terms.every((term) => corpus.includes(term))
}

function highlightMatch(text, query) {
  if (text === null || text === undefined || text === '') return null
  if (!query || !query.trim()) return text

  const terms = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (terms.length === 0) return text

  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const splitRegex = new RegExp(`(${escaped.join('|')})`, 'gi')
  const testRegex = new RegExp(`^(?:${escaped.join('|')})$`, 'i')

  const parts = String(text).split(splitRegex)

  return parts.map((part, i) =>
    testRegex.test(part) ? (
      <mark key={i} className="sa-search-highlight">
        {part}
      </mark>
    ) : (
      part
    )
  )
}

function getExtraMatchInfo(m, query) {
  if (!query || !query.trim()) return null
  const q = query.toLowerCase().trim()

  const matches = []
  if (m.pendidikan?.thn_lulus && String(m.pendidikan.thn_lulus).includes(q)) {
    matches.push(`Lulus Thn: ${m.pendidikan.thn_lulus}`)
  }
  if (m.pekerjaan?.jabatan && m.pekerjaan.jabatan.toLowerCase().includes(q)) {
    matches.push(`Jabatan: ${m.pekerjaan.jabatan}`)
  }
  if (m.gerejawi?.tgl_baptis && m.gerejawi.tgl_baptis.includes(q)) {
    matches.push(`Tgl Baptis: ${formatIndonesianDate(m.gerejawi.tgl_baptis)}`)
  }
  if (m.gerejawi?.tgl_sidi && m.gerejawi.tgl_sidi.includes(q)) {
    matches.push(`Tgl Sidi: ${formatIndonesianDate(m.gerejawi.tgl_sidi)}`)
  }
  if (m.gerejawi?.tgl_pernikahan && m.gerejawi.tgl_pernikahan.includes(q)) {
    matches.push(`Tgl Nikah: ${formatIndonesianDate(m.gerejawi.tgl_pernikahan)}`)
  }
  if (Array.isArray(m.dokumen)) {
    const matchedDoc = m.dokumen.find((d) => d.jenis_dokumen?.toLowerCase().includes(q))
    if (matchedDoc) {
      matches.push(`Dokumen: ${matchedDoc.jenis_dokumen}`)
    }
  }

  if (matches.length === 0) return null

  return (
    <div className="sa-match-hint">
      🔍 {matches.join(' · ')}
    </div>
  )
}

const ID_COLLATOR = new Intl.Collator('id', { sensitivity: 'base', numeric: true })

function getSortValue(member, key) {
  switch (key) {
    case 'nama_lengkap':
      return member.nama_lengkap?.trim() || ''
    default:
      return member[key] ?? ''
  }
}

function sortMembers(list, { key, direction }) {
  const factor = direction === 'asc' ? 1 : -1

  return [...list].sort((a, b) => {
    const valA = getSortValue(a, key)
    const valB = getSortValue(b, key)

    // Data kosong selalu di baris paling bawah (nulls last)
    const emptyA = valA === '' || valA === null || valA === undefined
    const emptyB = valB === '' || valB === null || valB === undefined
    if (emptyA && emptyB) return 0
    if (emptyA) return 1
    if (emptyB) return -1

    if (typeof valA === 'number' && typeof valB === 'number') {
      return (valA - valB) * factor
    }

    return ID_COLLATOR.compare(String(valA), String(valB)) * factor
  })
}

export default function DaftarJemaatView({
  data,
  onAddJemaat,
  onViewJemaat,
  onEditJemaat,
  onDeleteJemaat,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [filterWilayah, setFilterWilayah] = useState('Semua')
  const [filterKeaktifan, setFilterKeaktifan] = useState('Semua')
  const [filterSakramen, setFilterSakramen] = useState('Semua')
  const [filterGender, setFilterGender] = useState('Semua')
  const [sortConfig, setSortConfig] = useState({
    key: 'nama_lengkap',
    direction: 'asc',
  })

  function handleSort(key) {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
      }
      return { key, direction: 'asc' }
    })
  }

  const filteredMembers = useMemo(() => {
    const filtered = data.members.filter((m) => {
      // Pencarian menyeluruh ke seluruh field data jemaat
      const matchSearch = matchAllJemaatFields(m, searchQuery)

      // Filter Wilayah
      const matchWil = filterWilayah === 'Semua' || m.id_wil === filterWilayah

      // Filter Status Keaktifan
      const matchKeaktifan =
        filterKeaktifan === 'Semua' || m.gerejawi?.status_keaktifan === filterKeaktifan

      // Filter Sakramen
      let matchSakramen = true
      if (filterSakramen === 'Sudah Baptis') matchSakramen = m.gerejawi?.status_baptis === 'Sudah'
      else if (filterSakramen === 'Belum Baptis') matchSakramen = m.gerejawi?.status_baptis !== 'Sudah'
      else if (filterSakramen === 'Sudah Sidi') matchSakramen = m.gerejawi?.status_sidi === 'Sudah'
      else if (filterSakramen === 'Belum Sidi') matchSakramen = m.gerejawi?.status_sidi !== 'Sudah'

      // Filter Gender
      const matchGender = filterGender === 'Semua' || m.jenis_kelamin === filterGender

      return matchSearch && matchWil && matchKeaktifan && matchSakramen && matchGender
    })

    return sortMembers(filtered, sortConfig)
  }, [data.members, searchQuery, filterWilayah, filterKeaktifan, filterSakramen, filterGender, sortConfig])

  return (
    <div className="sa-table-card">
      {/* TOOLBAR FILTER & SEARCH */}
      <div className="sa-table-toolbar">
        <div className="sa-toolbar-filters">
          <div className="sa-search-input">
            <span className="sa-search-icon">🔍</span>
            <input
              type="text"
              placeholder="Cari nama, NIK, pekerjaan, sekolah, pelayanan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <select
            className="sa-select-filter"
            value={filterWilayah}
            onChange={(e) => setFilterWilayah(e.target.value)}
          >
            <option value="Semua">Semua Wilayah</option>
            {WILAYAH_LIST.map((w) => (
              <option key={w.id_wil} value={w.id_wil}>
                {w.nama_wilayah}
              </option>
            ))}
          </select>

          <select
            className="sa-select-filter"
            value={filterKeaktifan}
            onChange={(e) => setFilterKeaktifan(e.target.value)}
          >
            <option value="Semua">Semua Keaktifan</option>
            <option value="Aktif">Aktif</option>
            <option value="Pasif">Pasif</option>
            <option value="Pindah">Pindah</option>
            <option value="Meninggal">Meninggal</option>
          </select>

          <select
            className="sa-select-filter"
            value={filterSakramen}
            onChange={(e) => setFilterSakramen(e.target.value)}
          >
            <option value="Semua">Semua Status Sakramen</option>
            <option value="Sudah Baptis">Sudah Baptis</option>
            <option value="Belum Baptis">Belum Baptis</option>
            <option value="Sudah Sidi">Sudah Sidi</option>
            <option value="Belum Sidi">Belum Sidi</option>
          </select>

          <select
            className="sa-select-filter"
            value={filterGender}
            onChange={(e) => setFilterGender(e.target.value)}
          >
            <option value="Semua">Semua Gender</option>
            <option value="Laki-laki">Laki-laki</option>
            <option value="Perempuan">Perempuan</option>
          </select>
        </div>

        <div className="sa-toolbar-actions">
          <button className="sa-btn-primary" type="button" onClick={onAddJemaat}>
            ＋ Tambah Jemaat
          </button>
        </div>
      </div>

      {/* TABEL DATA JEMAAT */}
      <div className="sa-table-responsive">
        <table className="sa-table">
          <thead>
            <tr>
              <th
                aria-sort={
                  sortConfig.key !== 'nama_lengkap'
                    ? 'none'
                    : sortConfig.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                }
              >
                <button
                  type="button"
                  className={`sa-sort-btn ${sortConfig.key === 'nama_lengkap' ? 'active' : ''}`}
                  onClick={() => handleSort('nama_lengkap')}
                  title={
                    sortConfig.key === 'nama_lengkap' && sortConfig.direction === 'asc'
                      ? 'Urutkan Nama Z–A'
                      : 'Urutkan Nama A–Z'
                  }
                >
                  <span>Jemaat (Nama & NIK)</span>
                  <span className="sa-sort-arrows" aria-hidden="true">
                    <span
                      className={
                        sortConfig.key === 'nama_lengkap' && sortConfig.direction === 'asc'
                          ? 'on'
                          : ''
                      }
                    >
                      ▲
                    </span>
                    <span
                      className={
                        sortConfig.key === 'nama_lengkap' && sortConfig.direction === 'desc'
                          ? 'on'
                          : ''
                      }
                    >
                      ▼
                    </span>
                  </span>
                </button>
              </th>
              <th>Gender & Gol</th>
              <th>TTL & Usia</th>
              <th>Pendidikan & Profesi</th>
              <th>Keluarga & Alamat</th>
              <th>Wilayah</th>
              <th>Status Keaktifan</th>
              <th>Sakramen & Pelayanan</th>
              <th>WhatsApp</th>
              <th style={{ textAlign: 'center' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filteredMembers.length === 0 ? (
              <tr>
                <td colSpan="10">
                  <div className="sa-empty-state">
                    Tidak ada data jemaat yang sesuai dengan filter atau kata kunci pencarian.
                  </div>
                </td>
              </tr>
            ) : (
              filteredMembers.map((m) => {
                const usia = calculateAge(m.tgl_lhr)
                const keaktifan = m.gerejawi?.status_keaktifan || 'Aktif'
                const badgeClass =
                  keaktifan === 'Aktif'
                    ? 'sa-badge-aktif'
                    : keaktifan === 'Pasif'
                    ? 'sa-badge-pasif'
                    : keaktifan === 'Pindah'
                    ? 'sa-badge-pindah'
                    : 'sa-badge-meninggal'

                return (
                  <tr key={m.nik}>
                    {/* 1. Jemaat (Nama & NIK) */}
                    <td>
                      <div className="sa-member-cell">
                        <div className="sa-avatar-circle">
                          {m.nama_lengkap.charAt(0)}
                        </div>
                        <div className="sa-member-meta">
                          <strong>{highlightMatch(m.nama_lengkap, searchQuery)}</strong>
                          <span>NIK: {highlightMatch(m.nik, searchQuery)}</span>
                          {m.email && (
                            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                              ✉️ {highlightMatch(m.email, searchQuery)}
                            </div>
                          )}
                          {getExtraMatchInfo(m, searchQuery)}
                        </div>
                      </div>
                    </td>

                    {/* 2. Gender & Gol Darah */}
                    <td>
                      <div>{highlightMatch(m.jenis_kelamin, searchQuery)}</div>
                      <div style={{ marginTop: 4 }}>
                        <span className="sa-blood-badge">
                          Gol: {highlightMatch(m.gol_darah, searchQuery) || '-'}
                        </span>
                      </div>
                    </td>

                    {/* 3. TTL & Usia */}
                    <td>
                      <div style={{ fontSize: 12 }}>
                        <div>
                          {m.tmpt_lhr ? highlightMatch(m.tmpt_lhr, searchQuery) + ', ' : ''}
                          {formatIndonesianDate(m.tgl_lhr)}
                        </div>
                        <span style={{ color: '#64748b' }}>({usia} tahun)</span>
                      </div>
                    </td>

                    {/* 4. Pendidikan & Profesi */}
                    <td>
                      <div style={{ fontSize: 12 }}>
                        <strong>💼 {highlightMatch(m.pekerjaan?.pekerjaan, searchQuery) || '-'}</strong>
                        {m.pekerjaan?.instansi && (
                          <div style={{ color: '#64748b', fontSize: 11 }}>
                            {highlightMatch(m.pekerjaan.instansi, searchQuery)}
                          </div>
                        )}
                        <div style={{ fontSize: 11, marginTop: 4, color: '#334155' }}>
                          🎓 {highlightMatch(m.pendidikan?.pendidikan_terakhir, searchQuery) || '-'}
                          {m.pendidikan?.nama_sekolah && (
                            <span style={{ color: '#64748b' }}>
                              {' '}({highlightMatch(m.pendidikan.nama_sekolah, searchQuery)})
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* 5. Keluarga & Alamat */}
                    <td>
                      <div style={{ fontSize: 12 }}>
                        <strong>{highlightMatch(m.hubungan_keluarga, searchQuery) || 'Anggota'}</strong>
                        <div style={{ color: '#64748b', fontSize: 11 }}>
                          KK: {highlightMatch(m.no_kk, searchQuery) || '-'}
                        </div>
                        {m.alamat && (
                          <div style={{ color: '#64748b', fontSize: 11, marginTop: 2 }}>
                            📍 {highlightMatch(m.alamat, searchQuery)}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* 6. Wilayah */}
                    <td>
                      <span style={{ fontWeight: 500 }}>
                        {highlightMatch(m.nama_wilayah, searchQuery)}
                      </span>
                    </td>

                    {/* 7. Status Keaktifan & Nikah */}
                    <td>
                      <span className={`sa-badge ${badgeClass}`}>
                        {highlightMatch(keaktifan, searchQuery)}
                      </span>
                      {m.gerejawi?.status_pernikahan && (
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                          💍 {highlightMatch(m.gerejawi.status_pernikahan, searchQuery)}
                        </div>
                      )}
                    </td>

                    {/* 8. Sakramen & Pelayanan */}
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <span className="sa-badge sa-badge-baptis">
                          Baptis: {highlightMatch(m.gerejawi?.status_baptis || 'Belum', searchQuery)}
                        </span>
                        <span style={{ fontSize: 11, color: '#64748b' }}>
                          Sidi: {highlightMatch(m.gerejawi?.status_sidi || 'Belum', searchQuery)}
                        </span>
                      </div>
                      {Array.isArray(m.riwayat_pelayanan) && m.riwayat_pelayanan.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginTop: 4 }}>
                          {m.riwayat_pelayanan.map((p, idx) => (
                            <span key={idx} className="sa-service-tag">
                              🕊️ {highlightMatch(p.nama_pelayanan, searchQuery)}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* 9. WhatsApp */}
                    <td>{highlightMatch(m.no_whatsapp, searchQuery) || '-'}</td>
                    <td>
                      <div className="sa-actions-cell" style={{ justifyContent: 'center' }}>
                        <button
                          className="sa-btn-icon view"
                          type="button"
                          onClick={() => onViewJemaat(m)}
                          title="Lihat Detail Lengkap"
                        >
                          👁️
                        </button>
                        <button
                          className="sa-btn-icon edit"
                          type="button"
                          onClick={() => onEditJemaat(m)}
                          title="Edit Data Jemaat"
                        >
                          ✏️
                        </button>
                        <button
                          className="sa-btn-icon delete"
                          type="button"
                          onClick={() => onDeleteJemaat(m)}
                          title="Hapus Data Jemaat"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER TABEL */}
      <div className="sa-table-footer">
        <span>
          Menampilkan <strong>{filteredMembers.length}</strong> dari <strong>{data.members.length}</strong> total data jemaat
        </span>
        <span>GKJ Kotagede Yogyakarta</span>
      </div>
    </div>
  )
}
