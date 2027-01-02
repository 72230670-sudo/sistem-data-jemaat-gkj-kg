import { useMemo, useState } from 'react';
import { resolvePhotoDisplayUrl } from '../../../services/superAdmin/storageService';
import { calculateAge, formatIndonesianDate, getInitials, maskId } from '../utils/superAdminHelpers';
import { isFlagTrue } from '../utils/superAdminStats';

export default function DaftarJemaatView({ data, wilayahOptions, maskIds, onAddJemaat, onViewJemaat, onEditJemaat, onDeleteJemaat }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [filterWilayah, setFilterWilayah] = useState('Semua');
    const [filterKeanggotaan, setFilterKeanggotaan] = useState('Semua');
    const [filterSakramen, setFilterSakramen] = useState('Semua');

    const filteredMembers = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        return data.members.filter((m) => {
            const matchSearch = !q || `${m.nama_lengkap || ''} ${m.nik || ''} ${m.no_kk || ''} ${m.no_hp || ''} ${m.status_jemaat || ''} ${m.nama_wilayah || ''}`.toLowerCase().includes(q);
            const matchWil = filterWilayah === 'Semua' || String(m.id_wil) === String(filterWilayah);
            const isSimp = String(m.status_jemaat || '').toLowerCase() === 'simpatisan';
            const matchKeanggotaan = filterKeanggotaan === 'Semua' || (filterKeanggotaan === 'simpatisan' ? isSimp : !isSimp);
            const sudahB = isFlagTrue(m.gerejawi?.status_baptis) || Boolean(m.gerejawi?.tgl_baptis);
            const sudahS = isFlagTrue(m.gerejawi?.status_sidi) || Boolean(m.gerejawi?.tgl_sidi);
            const matchSakramen = filterSakramen === 'Semua' || (filterSakramen === 'sidi' ? sudahB && sudahS : filterSakramen === 'baptis' ? sudahB && !sudahS : !sudahB);
            return matchSearch && matchWil && matchKeanggotaan && matchSakramen;
        });
    }, [data.members, searchQuery, filterWilayah, filterKeanggotaan, filterSakramen]);

    return (
        <section className="sas-panel">
            <header className="sas-panel-head">
                <div><h2>Master Data Jemaat</h2><p>Menampilkan {filteredMembers.length} dari {data.members.length} jemaat lintas wilayah.</p></div>
                <div className="sas-filters no-print">
                    <select className="sas-select" value={filterWilayah} onChange={(e) => setFilterWilayah(e.target.value)}><option value="Semua">Semua Wilayah</option>{wilayahOptions.map((w) => <option key={w.id_wil} value={w.id_wil}>{w.nama_wilayah}</option>)}</select>
                    <select className="sas-select" value={filterKeanggotaan} onChange={(e) => setFilterKeanggotaan(e.target.value)}><option value="Semua">Semua Keanggotaan</option><option value="tetap">Jemaat Tetap GKJ</option><option value="simpatisan">Simpatisan</option></select>
                    <select className="sas-select" value={filterSakramen} onChange={(e) => setFilterSakramen(e.target.value)}><option value="Semua">Semua Sakramen</option><option value="sidi">Baptis &amp; Sidi</option><option value="baptis">Baptis (Blm Sidi)</option><option value="belum">Belum Baptis</option></select>
                    <input type="search" className="sas-search" placeholder="Cari nama, NIK, No. KK, HP..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                    <button type="button" className="sas-btn-primary" onClick={onAddJemaat}>Tambah Jemaat</button>
                </div>
            </header>

            {filteredMembers.length === 0 ? <p className="sas-empty">Tidak ada data jemaat yang cocok.</p> : (
                <div className="sas-table-wrap">
                    <table className="sas-table">
                        <thead><tr><th>Warga Jemaat</th><th>TTL &amp; Usia</th><th>Wilayah &amp; KK</th><th>Keanggotaan</th><th>Baptis / Sidi</th><th className="no-print">Aksi</th></tr></thead>
                        <tbody>
                            {filteredMembers.map((m) => {
                                const sudahB = isFlagTrue(m.gerejawi?.status_baptis) || Boolean(m.gerejawi?.tgl_baptis);
                                const sudahS = isFlagTrue(m.gerejawi?.status_sidi) || Boolean(m.gerejawi?.tgl_sidi);
                                const isSimp = String(m.status_jemaat || '').toLowerCase() === 'simpatisan';
                                const photoUrl = resolvePhotoDisplayUrl(m);
                                return (
                                    <tr key={m.nik}>
                                        <td>
                                            <div className="sas-member-cell">
                                                {photoUrl ? <img src={photoUrl} alt={m.nama_lengkap} className="sas-row-avatar" /> : <div className="sas-row-avatar-fallback">{getInitials(m.nama_lengkap)}</div>}
                                                <div><strong>{m.nama_lengkap}</strong><small>NIK: {maskIds ? maskId(m.nik) : m.nik} · {m.jenis_kelamin || '-'}</small></div>
                                            </div>
                                        </td>
                                        <td>{formatIndonesianDate(m.tgl_lhr)}<small>{calculateAge(m.tgl_lhr) ?? '-'} tahun</small></td>
                                        <td>{m.nama_wilayah}<small>KK: {maskIds ? maskId(m.no_kk) : (m.no_kk || '-')}</small></td>
                                        <td><span className="sas-badge">{isSimp ? 'Simpatisan' : 'Jemaat Tetap GKJ'}</span><small>{m.gerejawi?.status_keaktifan || m.status_jemaat || '-'}</small></td>
                                        <td>{sudahB && sudahS ? 'Baptis & Sidi' : sudahB ? 'Baptis (Blm Sidi)' : 'Belum Baptis'}</td>
                                        <td className="no-print">
                                            <div className="sas-actions">
                                                <button type="button" className="sas-btn-ghost" onClick={() => onViewJemaat(m)}>Detail</button>
                                                <button type="button" className="sas-btn-soft" onClick={() => onEditJemaat(m)}>Ubah</button>
                                                <button type="button" className="sas-btn-danger" onClick={() => onDeleteJemaat(m)}>Hapus</button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                        <tfoot><tr className="sas-table-total-row"><td colSpan={4}><strong>Total Jemaat (Hasil Filter)</strong></td><td colSpan={2}><strong>{filteredMembers.length} Jiwa</strong></td></tr></tfoot>
                    </table>
                </div>
            )}
        </section>
    );
}

