import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { resolvePhotoDisplayUrl, validatePhotoFile } from '../../../services/superAdmin/storageService';
import { FORM_STEPS, HUBUNGAN_KELUARGA_OPTIONS, TABLES } from '../constants/superAdminConstants';
import { getInitials } from '../utils/superAdminHelpers';
import { isFlagTrue } from '../utils/superAdminStats';

export default function JemaatFormModal({
    isOpen, onClose, onSave, initialData, defaultNoKk = '', defaultIdWil = '',
    families, existingMembers = [], wilayahOptions, dropdownOptions, onNotifyError,
}) {
    const isEditing = Boolean(initialData?.nik);
    const [activeTab, setActiveTab] = useState('identitas');
    const [kkSearch, setKkSearch] = useState('');
    const [kkDropdownOpen, setKkDropdownOpen] = useState(false);
    const kkComboboxRef = useRef(null);
    const [pendingConfirm, setPendingConfirm] = useState(null);
    const [saving, setSaving] = useState(false);
    const [dbMaxNik, setDbMaxNik] = useState('');
    const [photoFile, setPhotoFile] = useState(null);
    const [photoCleared, setPhotoCleared] = useState(false);
    const [photoPreviewUrl, setPhotoPreviewUrl] = useState(() => resolvePhotoDisplayUrl(initialData));

    const activePendidikan = useMemo(() => (dropdownOptions?.pendidikan || []).filter((o) => o.is_active).map((o) => o.label), [dropdownOptions]);
    const activePekerjaan = useMemo(() => (dropdownOptions?.pekerjaan || []).filter((o) => o.is_active).map((o) => o.label), [dropdownOptions]);
    const activeGolDarah = useMemo(() => (dropdownOptions?.gol_darah || []).filter((o) => o.is_active).map((o) => o.label), [dropdownOptions]);
    const activeStatusJemaat = useMemo(() => (dropdownOptions?.status_jemaat || []).filter((o) => o.is_active).map((o) => o.label), [dropdownOptions]);
    const activeStatusNikah = useMemo(() => (dropdownOptions?.status_nikah || []).filter((o) => o.is_active).map((o) => o.label), [dropdownOptions]);
    const activeKeaktifanPelayanan = useMemo(() => (dropdownOptions?.keaktifan_pelayanan || []).filter((o) => o.is_active).map((o) => o.label), [dropdownOptions]);
    const activeBidangKeahlian = useMemo(() => (dropdownOptions?.bidang_keahlian || []).filter((o) => o.is_active).map((o) => o.label), [dropdownOptions]);
    const activeMinatBakat = useMemo(() => (dropdownOptions?.minat_bakat || []).filter((o) => o.is_active).map((o) => o.label), [dropdownOptions]);
    const activeWilayahOptions = useMemo(
        () => wilayahOptions.filter((w) => w.is_active !== false || String(w.id_wil) === String(initialData?.id_wil)),
        [wilayahOptions, initialData?.id_wil]
    );

    const [form, setForm] = useState(() => {
        const sudahBaptisInit = isFlagTrue(initialData?.gerejawi?.status_baptis) || Boolean(initialData?.gerejawi?.tgl_baptis);
        const sudahSidiInit = sudahBaptisInit && (isFlagTrue(initialData?.gerejawi?.status_sidi) || Boolean(initialData?.gerejawi?.tgl_sidi));
        return {
            nik: initialData?.nik || '', nama_lengkap: initialData?.nama_lengkap || '',
            jenis_kelamin: initialData?.jenis_kelamin || '', tempat_lhr: initialData?.tmpt_lhr || initialData?.tempat_lhr || '',
            tgl_lhr: initialData?.tgl_lhr || '', gol_darah: initialData?.gol_darah || '',
            status_jemaat: initialData?.status_jemaat || 'Aktif', hubungan_keluarga: initialData?.hubungan_keluarga || '',
            no_hp: initialData?.no_hp || '', id_wil: initialData?.id_wil || defaultIdWil || '',
            no_kk: initialData?.no_kk || defaultNoKk || '', foto_url: initialData?.foto_url || '',
            foto_path: initialData?.foto_path || '', previous_foto_path: initialData?.foto_path || '',
            bidang_keahlian: initialData?.bidang_keahlian || '', minat_bakat: initialData?.minat_bakat || '',
            catatan: initialData?.catatan || '',
            gerejawi: {
                status_baptis: sudahBaptisInit, tgl_baptis: initialData?.gerejawi?.tgl_baptis || '',
                status_sidi: sudahSidiInit, tgl_sidi: sudahBaptisInit ? (initialData?.gerejawi?.tgl_sidi || '') : '',
                status_pernikahan: initialData?.gerejawi?.status_pernikahan || initialData?.status_nikah || '',
                tgl_pernikahan: initialData?.gerejawi?.tgl_pernikahan || initialData?.tgl_nikah || '',
                status_keaktifan: initialData?.gerejawi?.status_keaktifan || 'Aktif',
            },
            pendidikan: {
                pendidikan_terakhir: initialData?.pendidikan?.pendidikan_terakhir || '',
                nama_sekolah: initialData?.pendidikan?.nama_sekolah || '',
                thn_lulus: initialData?.pendidikan?.thn_lulus ?? '',
            },
            pekerjaan: {
                pekerjaan: initialData?.pekerjaan?.pekerjaan || '',
                instansi: initialData?.pekerjaan?.instansi || '',
                jabatan: initialData?.pekerjaan?.jabatan || '',
                penghasilan: initialData?.pekerjaan?.penghasilan || '',
            },
        };
    });

    useEffect(() => {
        if (!isOpen || isEditing) return undefined;
        let active = true;
        (async () => {
            try {
                const { data: rows, error } = await supabase.from(TABLES.members).select('nik').order('nik', { ascending: false }).limit(50);
                if (!active || error || !Array.isArray(rows)) return;
                const numeric = rows.map((r) => String(r?.nik ?? '').trim()).filter((n) => /^\d+$/.test(n));
                if (numeric.length) setDbMaxNik(numeric.reduce((max, cur) => (BigInt(cur) > BigInt(max) ? cur : max)));
            } catch { /* fallback */ }
        })();
        return () => { active = false; };
    }, [isOpen, isEditing]);

    useEffect(() => {
        if (!photoFile) {
            setPhotoPreviewUrl(resolvePhotoDisplayUrl({ foto_url: form.foto_url, foto_path: form.foto_path }));
            return undefined;
        }
        const url = URL.createObjectURL(photoFile);
        setPhotoPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [photoFile, form.foto_url, form.foto_path]);

    useEffect(() => {
        if (!kkDropdownOpen) return undefined;
        const onOutside = (e) => {
            if (kkComboboxRef.current && !kkComboboxRef.current.contains(e.target)) setKkDropdownOpen(false);
        };
        document.addEventListener('mousedown', onOutside);
        return () => document.removeEventListener('mousedown', onOutside);
    }, [kkDropdownOpen]);

    const lastNikHint = useMemo(() => {
        const candidates = [...existingMembers.map((m) => String(m?.nik ?? '').trim()), dbMaxNik].filter((n) => /^\d+$/.test(n));
        return candidates.length ? candidates.reduce((max, cur) => (BigInt(cur) > BigInt(max) ? cur : max)) : '';
    }, [existingMembers, dbMaxNik]);

    const selectedFamily = useMemo(() => families.find((f) => String(f.no_kk ?? '') === String(form.no_kk)) || null, [families, form.no_kk]);
    const filteredFamilies = useMemo(() => {
        const q = kkSearch.trim().toLowerCase();
        if (!q) return families;
        return families.filter((f) => `${f.no_kk || ''} ${f.nama_kepala_keluarga || ''} ${f.alamat || ''}`.toLowerCase().includes(q));
    }, [families, kkSearch]);

    if (!isOpen) return null;
    const canSidi = Boolean(form.gerejawi.status_baptis || form.gerejawi.tgl_baptis);
    const stepIdx = FORM_STEPS.indexOf(activeTab);

    const openConfirmation = (e) => {
        e.preventDefault();
        const requiredMissing = [];
        if (!form.nik.trim()) requiredMissing.push('NIK (Wajib)');
        if (!form.nama_lengkap.trim()) requiredMissing.push('Nama Lengkap (Wajib)');
        if (!form.id_wil) requiredMissing.push('Wilayah (Wajib)');

        const optionalEmpty = [];
        if (!form.jenis_kelamin) optionalEmpty.push('Jenis Kelamin');
        if (!form.tempat_lhr.trim()) optionalEmpty.push('Tempat Lahir');
        if (!form.tgl_lhr) optionalEmpty.push('Tanggal Lahir');
        if (!form.gol_darah) optionalEmpty.push('Golongan Darah');
        if (!form.no_kk) optionalEmpty.push('No. KK');
        if (!form.hubungan_keluarga) optionalEmpty.push('Hubungan Keluarga');
        if (!form.gerejawi.status_pernikahan) optionalEmpty.push('Status Nikah');
        if (form.gerejawi.status_pernikahan === 'Menikah' && !form.gerejawi.tgl_pernikahan) optionalEmpty.push('Tanggal Nikah');
        if (!form.pendidikan.pendidikan_terakhir) optionalEmpty.push('Pendidikan Terakhir');
        if (!form.pekerjaan.pekerjaan) optionalEmpty.push('Pekerjaan');
        if (!form.bidang_keahlian) optionalEmpty.push('Bidang Keahlian');
        if (!form.minat_bakat) optionalEmpty.push('Minat Bakat');
        if (!photoFile && !form.foto_url.trim() && !form.foto_path.trim()) optionalEmpty.push('Foto Jemaat');
        setPendingConfirm({ requiredMissing, optionalEmpty });
    };

    const executeSave = async () => {
        if (pendingConfirm?.requiredMissing?.length > 0) return;
        setSaving(true);
        try {
            await onSave({ ...form, photoCleared }, isEditing ? initialData.nik : null, photoFile);
            setPendingConfirm(null);
        } catch (err) {
            onNotifyError?.(err?.message || 'Gagal menyimpan data jemaat.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="sas-modal-backdrop" onClick={onClose}>
            <div className="sas-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
                <header className="sas-modal-head">
                    <div>
                        <h3>{isEditing ? `Ubah Data: ${initialData.nama_lengkap}` : 'Tambah Data Jemaat'}</h3>
                        <small className="sas-muted">Field bertanda * wajib diisi; opsi dropdown mengikuti master aktif.</small>
                    </div>
                    <button type="button" onClick={onClose}>x</button>
                </header>
                <div className="sas-modal-tabs">
                    {[['identitas', 'Identitas'], ['keluarga', 'Keluarga'], ['gerejawi', 'Gerejawi'], ['pendidikan_pekerjaan', 'Pendidikan, Kerja & Bakat']].map(([k, lbl]) => (
                        <button key={k} type="button" className={`sas-modal-tab ${activeTab === k ? 'active' : ''}`} onClick={() => setActiveTab(k)}>{lbl}</button>
                    ))}
                </div>
                <form onSubmit={openConfirmation}>
                    <div className="sas-modal-body">
                        {activeTab === 'identitas' && (
                            <div className="sas-form-grid">
                                <label className="sas-field">
                                    <span>NIK * (Wajib)</span>
                                    <input className="sas-input" required disabled={isEditing} value={form.nik} onChange={(e) => setForm({ ...form, nik: e.target.value })} />
                                    {!isEditing && lastNikHint && (
                                        <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                                            <small className="sas-muted">NIK terakhir: <code>{lastNikHint}</code></small>
                                            <button type="button" className="sas-btn-ghost" onClick={() => setForm((p) => ({ ...p, nik: String(BigInt(lastNikHint) + 1n) }))}>Isi saran +1</button>
                                        </div>
                                    )}
                                </label>
                                <label className="sas-field"><span>Nama Lengkap * (Wajib)</span><input className="sas-input" required value={form.nama_lengkap} onChange={(e) => setForm({ ...form, nama_lengkap: e.target.value })} /></label>
                                <label className="sas-field">
                                    <span>Wilayah * (Wajib)</span>
                                    <select className="sas-input" required value={form.id_wil} onChange={(e) => setForm({ ...form, id_wil: e.target.value })}>
                                        <option value="">Pilih Wilayah</option>
                                        {activeWilayahOptions.map((w) => <option key={w.id_wil} value={w.id_wil}>{w.nama_wilayah}</option>)}
                                    </select>
                                </label>
                                <label className="sas-field"><span>Jenis Kelamin</span><select className="sas-input" value={form.jenis_kelamin} onChange={(e) => setForm({ ...form, jenis_kelamin: e.target.value })}><option value="">Pilih</option><option value="Laki-laki">Laki-laki</option><option value="Perempuan">Perempuan</option></select></label>
                                <label className="sas-field"><span>Tempat Lahir</span><input className="sas-input" value={form.tempat_lhr} onChange={(e) => setForm({ ...form, tempat_lhr: e.target.value })} /></label>
                                <label className="sas-field"><span>Tanggal Lahir</span><input className="sas-input" type="date" value={form.tgl_lhr} onChange={(e) => setForm({ ...form, tgl_lhr: e.target.value })} /></label>
                                <label className="sas-field"><span>Golongan Darah</span><select className="sas-input" value={form.gol_darah} onChange={(e) => setForm({ ...form, gol_darah: e.target.value })}><option value="">Pilih</option>{activeGolDarah.map((g) => <option key={g} value={g}>{g}</option>)}</select></label>
                                <label className="sas-field"><span>Status Jemaat</span><select className="sas-input" value={form.status_jemaat} onChange={(e) => setForm({ ...form, status_jemaat: e.target.value })}>{(activeStatusJemaat.length ? activeStatusJemaat : ['Aktif', 'Pasif', 'Simpatisan']).map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
                                <label className="sas-field"><span>No. HP / WA</span><input className="sas-input" value={form.no_hp} onChange={(e) => setForm({ ...form, no_hp: e.target.value })} /></label>
                                <div className="sas-field sas-field-span">
                                    <span>Upload Foto Jemaat (JPG, PNG, WEBP · maks 2 MB)</span>
                                    <div className="sas-photo-uploader">
                                        {photoPreviewUrl ? <img src={photoPreviewUrl} alt="Preview" className="sas-photo-preview" /> : <div className="sas-avatar-fallback">{getInitials(form.nama_lengkap)}</div>}
                                        <div className="sas-photo-meta">
                                            <input type="file" accept="image/jpeg,image/png,image/webp" className="sas-input" onChange={(e) => {
                                                const f = e.target.files?.[0] || null;
                                                if (!f) return setPhotoFile(null);
                                                try { validatePhotoFile(f); setPhotoFile(f); setPhotoCleared(false); }
                                                catch (err) { e.target.value = ''; onNotifyError?.(err.message); }
                                            }} />
                                            {(photoFile || form.foto_url || form.foto_path) && (
                                                <button type="button" className="sas-btn-danger" onClick={() => { setPhotoFile(null); setPhotoCleared(true); setForm((p) => ({ ...p, foto_url: '', foto_path: '' })); setPhotoPreviewUrl(''); }}>Hapus Foto</button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                        {activeTab === 'keluarga' && (
                            <div className="sas-form-grid">
                                <div ref={kkComboboxRef} className="sas-field">
                                    <span>Nomor KK</span>
                                    <input type="search" className="sas-input" placeholder="Ketik No. KK atau kepala keluarga..." value={kkSearch} onFocus={() => setKkDropdownOpen(true)} onChange={(e) => { setKkSearch(e.target.value); setKkDropdownOpen(true); }} />
                                    <small className="sas-muted">{selectedFamily ? `Terpilih: ${selectedFamily.no_kk} — ${selectedFamily.nama_kepala_keluarga}` : 'Belum terikat ke KK.'}</small>
                                    {kkDropdownOpen && (
                                        <div role="listbox" style={{ marginTop: 6, maxHeight: 180, overflowY: 'auto', border: '1px solid #d6c7b8', borderRadius: 8, background: '#fffcf8' }}>
                                            {filteredFamilies.slice(0, 50).map((f) => (
                                                <button key={f.no_kk} type="button" style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px', border: 0, borderBottom: '1px solid #f1e8de', background: '#fffcf8', cursor: 'pointer' }} onClick={() => { setForm((p) => ({ ...p, no_kk: f.no_kk })); setKkSearch(`${f.no_kk} — ${f.nama_kepala_keluarga}`); setKkDropdownOpen(false); }}>
                                                    <strong>{f.no_kk}</strong> — {f.nama_kepala_keluarga}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <label className="sas-field"><span>Hubungan Keluarga</span><select className="sas-input" value={form.hubungan_keluarga} onChange={(e) => setForm({ ...form, hubungan_keluarga: e.target.value })}><option value="">Pilih</option>{HUBUNGAN_KELUARGA_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
                            </div>
                        )}
                        {activeTab === 'gerejawi' && (
                            <div className="sas-form-grid">
                                <label className="sas-field"><span>Status Baptis</span><select className="sas-input" value={form.gerejawi.status_baptis ? 'true' : 'false'} onChange={(e) => { const b = e.target.value === 'true'; setForm((p) => ({ ...p, gerejawi: { ...p.gerejawi, status_baptis: b, status_sidi: b ? p.gerejawi.status_sidi : false, tgl_sidi: b ? p.gerejawi.tgl_sidi : '' } })); }}><option value="false">Belum Baptis</option><option value="true">Sudah Baptis</option></select></label>
                                <label className="sas-field"><span>Status Sidi</span><select className="sas-input" value={form.gerejawi.status_sidi ? 'true' : 'false'} onChange={(e) => setForm((p) => ({ ...p, gerejawi: { ...p.gerejawi, status_sidi: e.target.value === 'true' } }))}><option value="false">Belum Sidi</option><option value="true" disabled={!canSidi}>{canSidi ? 'Sudah Sidi' : 'Sudah Sidi (Wajib Baptis dulu)'}</option></select></label>
                                <label className="sas-field"><span>Status Nikah</span><select className="sas-input" value={form.gerejawi.status_pernikahan} onChange={(e) => setForm((p) => ({ ...p, gerejawi: { ...p.gerejawi, status_pernikahan: e.target.value } }))}><option value="">Pilih</option>{activeStatusNikah.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
                                <label className="sas-field"><span>Tanggal Nikah</span><input className="sas-input" type="date" value={form.gerejawi.tgl_pernikahan} onChange={(e) => setForm((p) => ({ ...p, gerejawi: { ...p.gerejawi, tgl_pernikahan: e.target.value } }))} /></label>
                                <label className="sas-field"><span>Keaktifan Pelayanan</span><select className="sas-input" value={form.gerejawi.status_keaktifan} onChange={(e) => setForm((p) => ({ ...p, gerejawi: { ...p.gerejawi, status_keaktifan: e.target.value } }))}>{(activeKeaktifanPelayanan.length ? activeKeaktifanPelayanan : ['Aktif', 'Pasif', 'Pindah', 'Meninggal']).map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
                                <label className="sas-field sas-field-span"><span>Catatan Tambahan</span><input className="sas-input" value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} /></label>
                            </div>
                        )}
                        {activeTab === 'pendidikan_pekerjaan' && (
                            <div className="sas-form-grid">
                                <label className="sas-field"><span>Pendidikan Terakhir</span><select className="sas-input" value={form.pendidikan.pendidikan_terakhir} onChange={(e) => setForm((p) => ({ ...p, pendidikan: { ...p.pendidikan, pendidikan_terakhir: e.target.value } }))}><option value="">Pilih</option>{activePendidikan.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
                                <label className="sas-field"><span>Pekerjaan</span><select className="sas-input" value={form.pekerjaan.pekerjaan} onChange={(e) => setForm((p) => ({ ...p, pekerjaan: { ...p.pekerjaan, pekerjaan: e.target.value } }))}><option value="">Pilih</option>{activePekerjaan.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
                                <label className="sas-field"><span>Bidang Keahlian</span><select className="sas-input" value={form.bidang_keahlian} onChange={(e) => setForm({ ...form, bidang_keahlian: e.target.value })}><option value="">Pilih</option>{activeBidangKeahlian.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
                                <label className="sas-field"><span>Minat / Bakat</span><select className="sas-input" value={form.minat_bakat} onChange={(e) => setForm({ ...form, minat_bakat: e.target.value })}><option value="">Pilih</option>{activeMinatBakat.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
                            </div>
                        )}
                    </div>
                    <footer className="sas-modal-foot">
                        {stepIdx > 0 && <button type="button" className="sas-btn-ghost" onClick={() => setActiveTab(FORM_STEPS[stepIdx - 1])}>Sebelumnya</button>}
                        <button type="button" className="sas-btn-ghost" onClick={onClose}>Batal</button>
                        {stepIdx < FORM_STEPS.length - 1 && <button type="button" className="sas-btn-soft" onClick={() => setActiveTab(FORM_STEPS[stepIdx + 1])}>Lanjut</button>}
                        <button type="submit" className="sas-btn-primary" disabled={saving}>Simpan</button>
                    </footer>
                </form>

                {pendingConfirm && (
                    <div className="sas-modal-backdrop" onClick={() => setPendingConfirm(null)}>
                        <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
                            <header className="sas-modal-head"><h3>Konfirmasi Penyimpanan Data</h3><button type="button" onClick={() => setPendingConfirm(null)}>x</button></header>
                            <div className="sas-modal-body">
                                {pendingConfirm.requiredMissing.length > 0 ? (
                                    <div className="sas-alert-warn"><strong>Field wajib belum lengkap:</strong> {pendingConfirm.requiredMissing.join(', ')}.</div>
                                ) : (
                                    <>
                                        <p>Simpan data <strong>{form.nama_lengkap}</strong> (NIK: <code>{form.nik}</code>)?</p>
                                        <p className="sas-muted"><strong>Belum diisi (opsional — {pendingConfirm.optionalEmpty.length}):</strong> {pendingConfirm.optionalEmpty.join(', ') || 'Lengkap.'}</p>
                                    </>
                                )}
                            </div>
                            <footer className="sas-modal-foot">
                                <button type="button" className="sas-btn-ghost" disabled={saving} onClick={() => setPendingConfirm(null)}>Kembali Edit</button>
                                {pendingConfirm.requiredMissing.length === 0 && (
                                    <button type="button" className="sas-btn-primary" disabled={saving} onClick={executeSave}>{saving ? 'Menyimpan...' : 'Ya, Simpan Sekarang'}</button>
                                )}
                            </footer>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

