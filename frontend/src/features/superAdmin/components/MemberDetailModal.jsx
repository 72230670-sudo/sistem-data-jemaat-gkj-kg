import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { resolvePhotoDisplayUrl } from '../../../services/superAdmin/storageService';
import { buildWhatsAppUrl, calculateAge, formatIndonesianDate, getAgeCategoryLabel, getInitials, maskId } from '../utils/superAdminHelpers';
import { isFlagTrue } from '../utils/superAdminStats';

export default function MemberDetailModal({ member, families, maskIds, onClose, onEditMember, onNotify }) {
    const [auditHistory, setAuditHistory] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    useEffect(() => {
        let active = true;
        if (!member?.nik) return undefined;
        setLoadingHistory(true);
        setAuditHistory([]);

        (async () => {
            try {
                const { data: logs, error } = await supabase
                    .from('audit_log').select('*').eq('target_key', member.nik)
                    .order('created_at', { ascending: false }).limit(8);
                if (active && !error && Array.isArray(logs) && logs.length > 0) setAuditHistory(logs);
            } catch {
                // Fallback ke metadata baris
            } finally {
                if (active) setLoadingHistory(false);
            }
        })();

        return () => { active = false; };
    }, [member?.nik]);

    if (!member) return null;

    const family = families.find((f) => String(f.no_kk) === String(member.no_kk)) || {};
    const age = calculateAge(member.tgl_lhr);
    const sudahBaptis = isFlagTrue(member.gerejawi?.status_baptis) || Boolean(member.gerejawi?.tgl_baptis);
    const sudahSidi = isFlagTrue(member.gerejawi?.status_sidi) || Boolean(member.gerejawi?.tgl_sidi);
    const sakramenChip = sudahBaptis && sudahSidi ? 'Sudah Sidi' : sudahBaptis ? 'Sudah Baptis' : 'Belum Baptis';
    const keaktifanChip = member.gerejawi?.status_keaktifan || member.status_jemaat || 'Aktif';
    const waUrl = buildWhatsAppUrl(member.no_hp);
    const photoDisplayUrl = resolvePhotoDisplayUrl(member);

    const fullAddress = [
        family.alamat || member.alamat, family.rt ? `RT ${family.rt}` : '', family.rw ? `RW ${family.rw}` : '',
        family.dusun || '', family.desa || '', family.kecamatan || '', family.kabupaten || '',
        family.provinsi || '', family.kode_pos || '',
    ].map((x) => String(x || '').trim()).filter(Boolean).join(', ');

    const handleCopyNik = async () => {
        try {
            await navigator.clipboard.writeText(String(member.nik || ''));
            onNotify?.('NIK disalin ke clipboard.');
        } catch {
            onNotify?.('Gagal menyalin NIK.', 'error');
        }
    };

    return (
        <div className="sas-modal-backdrop" onClick={onClose}>
            <div className="sas-modal-card sas-detail-card" onClick={(e) => e.stopPropagation()}>
                <header className="sas-modal-head">
                    <h3>Detail Demografi Lengkap Jemaat</h3>
                    <button type="button" onClick={onClose}>x</button>
                </header>
                <div className="sas-modal-body sas-detail-body">
                    <section className="sas-profile-hero">
                        <div className="sas-profile-left">
                            {photoDisplayUrl ? (
                                <img src={photoDisplayUrl} alt={member.nama_lengkap} className="sas-avatar-img" />
                            ) : (
                                <div className="sas-avatar-fallback">{getInitials(member.nama_lengkap)}</div>
                            )}
                            <div>
                                <h4 className="sas-profile-name">{member.nama_lengkap}</h4>
                                <div className="sas-chip-row">
                                    <span className="sas-chip sas-chip--ok">{keaktifanChip}</span>
                                    <span className="sas-chip sas-chip--warm">{sakramenChip}</span>
                                    <span className="sas-chip sas-chip--neutral">{getAgeCategoryLabel(age)}</span>
                                </div>
                            </div>
                        </div>
                        <div className="sas-profile-actions">
                            <button type="button" className="sas-btn-ghost" onClick={handleCopyNik}>Salin NIK</button>
                            {waUrl && <a href={waUrl} target="_blank" rel="noreferrer" className="sas-btn-wa">WhatsApp</a>}
                        </div>
                    </section>

                    <section className="sas-detail-grid">
                        <div className="sas-detail-col">
                            <div className="sas-kv"><span>Nomor ID</span><strong>: {member.id_jemaat || maskId(member.nik, 6)}</strong></div>
                            <div className="sas-kv"><span>NIK</span><strong>: {maskIds ? maskId(member.nik) : member.nik}</strong></div>
                            <div className="sas-kv"><span>No. KK</span><strong>: {maskIds ? maskId(member.no_kk) : (member.no_kk || '-')}</strong></div>
                            <div className="sas-kv"><span>Jenis Kelamin</span><strong>: {member.jenis_kelamin || '-'}</strong></div>
                            <div className="sas-kv"><span>Tempat Lahir</span><strong>: {member.tmpt_lhr || member.tempat_lhr || '-'}</strong></div>
                            <div className="sas-kv"><span>Tanggal Lahir</span><strong>: {member.tgl_lhr ? formatIndonesianDate(member.tgl_lhr) : '-'}</strong></div>
                            <div className="sas-kv"><span>Usia</span><strong>: {age !== null && age >= 0 ? `${age} Tahun` : '-'}</strong></div>
                            <div className="sas-kv"><span>Golongan Darah</span><strong>: {member.gol_darah || '-'}</strong></div>
                        </div>
                        <div className="sas-detail-col">
                            <div className="sas-kv"><span>Wilayah</span><strong>: {member.nama_wilayah || '-'}</strong></div>
                            <div className="sas-kv"><span>Status Keluarga</span><strong>: {member.hubungan_keluarga || '-'}</strong></div>
                            <div className="sas-kv"><span>Status Nikah</span><strong>: {member.gerejawi?.status_pernikahan || member.status_nikah || '-'}</strong></div>
                            <div className="sas-kv"><span>Tgl. Nikah</span><strong>: {member.gerejawi?.tgl_pernikahan ? formatIndonesianDate(member.gerejawi.tgl_pernikahan) : '-'}</strong></div>
                            <div className="sas-kv"><span>No. WhatsApp</span><strong>: {member.no_hp || '-'}</strong></div>
                            <div className="sas-kv"><span>Pendidikan</span><strong>: {member.pendidikan?.pendidikan_terakhir || '-'}</strong></div>
                            <div className="sas-kv"><span>Pekerjaan</span><strong>: {member.pekerjaan?.pekerjaan || '-'}</strong></div>
                            <div className="sas-kv"><span>Bidang Keahlian</span><strong>: {member.bidang_keahlian || member.pekerjaan?.bidang_keahlian || '-'}</strong></div>
                        </div>
                    </section>

                    <section className="sas-detail-extra">
                        <div className="sas-extra-row"><span>Alamat KK:</span><strong>{fullAddress || '-'}</strong></div>
                        <div className="sas-extra-row"><span>Minat / Bakat:</span><strong>{member.minat_bakat || '-'}</strong></div>
                        <div className="sas-extra-row"><span>Baptis / Sidi:</span><strong>Baptis: {sudahBaptis ? (member.gerejawi?.tgl_baptis || 'Ya') : 'Belum'} · Sidi: {sudahSidi ? (member.gerejawi?.tgl_sidi || 'Ya') : 'Belum'}</strong></div>
                        <div className="sas-extra-row"><span>Path Storage:</span><strong>{member.foto_path || '-'}</strong></div>
                        <div className="sas-extra-row"><span>URL Foto:</span><strong>{photoDisplayUrl || '-'}</strong></div>
                        <div className="sas-extra-row"><span>Catatan:</span><strong>{member.catatan || '-'}</strong></div>
                    </section>

                    <section className="sas-history-box">
                        <strong>Riwayat Pencatatan</strong>
                        {loadingHistory ? <p className="sas-muted">Memuat riwayat...</p> : auditHistory.length > 0 ? (
                            <ul className="sas-history-list">
                                {auditHistory.map((log, i) => <li key={log.id || i}>{log.summary || `${log.action || 'UPDATE'} pada ${log.table_name || 'jemaat'}`} ({log.actor_role || 'sistem'} · {log.created_at || '-'})</li>)}
                            </ul>
                        ) : <p className="sas-muted">Terdaftar di wilayah {member.nama_wilayah}{member.updated_at ? ` · Pembaruan terakhir: ${member.updated_at}` : ''}</p>}
                    </section>
                </div>
                <footer className="sas-modal-foot">
                    <button type="button" className="sas-btn-soft" onClick={() => { const t = member; onClose(); onEditMember?.(t); }}>Ubah Data</button>
                    <button type="button" className="sas-btn-primary" onClick={onClose}>Tutup</button>
                </footer>
            </div>
        </div>
    );
}

