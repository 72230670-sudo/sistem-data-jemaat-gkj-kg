import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { EMPTY_FAMILY_FORM, TABLES } from '../constants/superAdminConstants';
import { maskId, parseKkCode } from '../utils/superAdminHelpers';
import { getFamilyMembers } from '../utils/superAdminStats';

export default function DataKeluargaView({
    data, maskIds, onAddFamily, onUpdateFamily, onDeleteFamily, onAddMemberToKk, onViewMember, onNotifyError,
}) {
    const [search, setSearch] = useState('');
    const [detailFamily, setDetailFamily] = useState(null);
    const [modalMode, setModalMode] = useState(null);
    const [editingFamily, setEditingFamily] = useState(null);
    const [deletingNoKk, setDeletingNoKk] = useState(null);
    const [form, setForm] = useState(EMPTY_FAMILY_FORM);
    const [dbMaxKkByPrefix, setDbMaxKkByPrefix] = useState({});
    const [selectedKkPrefix, setSelectedKkPrefix] = useState('W1');

    useEffect(() => {
        if (modalMode !== 'create') return undefined;
        let active = true;
        (async () => {
            try {
                const { data: rows, error } = await supabase.from(TABLES.families).select('no_kk').order('no_kk', { ascending: false }).limit(500);
                if (!active || error || !Array.isArray(rows)) return;
                const map = {};
                rows.forEach((r) => {
                    const parsed = parseKkCode(r?.no_kk);
                    if (parsed && (!map[parsed.prefix] || parsed.num > map[parsed.prefix].num)) map[parsed.prefix] = parsed;
                });
                setDbMaxKkByPrefix(map);
            } catch { /* fallback */ }
        })();
        return () => { active = false; };
    }, [modalMode]);

    const kkMaxByPrefix = useMemo(() => {
        const map = { ...dbMaxKkByPrefix };
        (data.families || []).forEach((f) => {
            const parsed = parseKkCode(f?.no_kk);
            if (parsed && (!map[parsed.prefix] || parsed.num > map[parsed.prefix].num)) map[parsed.prefix] = parsed;
        });
        return map;
    }, [data.families, dbMaxKkByPrefix]);

    const activeKkPrefix = String(form.no_kk || '').trim().toUpperCase().match(/^(W\d+)/)?.[1] || selectedKkPrefix || 'W1';
    const kkSuggestion = useMemo(() => {
        const cand = kkMaxByPrefix[activeKkPrefix] || { prefix: activeKkPrefix, num: 0n, formatted: `${activeKkPrefix}-0000` };
        return { prefix: activeKkPrefix, last: cand.formatted, next: `${activeKkPrefix}-${String(cand.num + 1n).padStart(4, '0')}` };
    }, [kkMaxByPrefix, activeKkPrefix]);

    const filtered = useMemo(() => {
        const q = search.toLowerCase().trim();
        return data.families.filter((f) => !q || `${f.no_kk || ''} ${f.nama_kepala_keluarga || ''} ${f.alamat || ''}`.toLowerCase().includes(q));
    }, [data.families, search]);

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            if (modalMode === 'create') {
                const rawKk = String(form.no_kk || '').trim().toUpperCase();
                const normalizedKk = parseKkCode(rawKk)?.formatted || rawKk;
                if (!/^W\d+-[0-9]{4}$/.test(normalizedKk)) return onNotifyError?.('Format Nomor KK harus W1-0001 s.d. W99-9999.');
                await onAddFamily({ ...form, no_kk: normalizedKk });
            } else {
                await onUpdateFamily(editingFamily.no_kk, form);
            }
            setModalMode(null);
        } catch (err) {
            onNotifyError?.(err?.message || 'Gagal menyimpan data KK.');
        }
    };

    return (
        <section className="sas-panel">
            <header className="sas-panel-head">
                <div><h2>Master Data Keluarga</h2><p>Klik Detail untuk melihat anggota, menambah jemaat ke KK, atau ubah/hapus KK.</p></div>
                <div className="sas-filters no-print">
                    <input type="search" className="sas-search" placeholder="Cari No. KK, kepala, alamat..." value={search} onChange={(e) => setSearch(e.target.value)} />
                    <button type="button" className="sas-btn-primary" onClick={() => { setEditingFamily(null); setSelectedKkPrefix('W1'); setForm({ ...EMPTY_FAMILY_FORM }); setModalMode('create'); }}>Tambah KK</button>
                </div>
            </header>

            {filtered.length === 0 ? <p className="sas-empty">Tidak ada data Kartu Keluarga.</p> : (
                <div className="sas-kk-list">
                    {filtered.map((fam) => {
                        const members = getFamilyMembers(data.members, fam.no_kk);
                        return (
                            <div key={fam.no_kk} className="sas-kk-item">
                                <div><strong>No. KK {maskIds ? maskId(fam.no_kk) : fam.no_kk}</strong><span>{fam.nama_kepala_keluarga} · {fam.alamat || '-'}</span></div>
                                <div className="sas-actions no-print">
                                    <span className="sas-badge">{members.length} jiwa</span>
                                    <button type="button" className="sas-btn-ghost" onClick={() => setDetailFamily(fam)}>Detail</button>
                                    <button type="button" className="sas-btn-soft" onClick={() => { setEditingFamily(fam); setForm({ ...EMPTY_FAMILY_FORM, ...fam }); setModalMode('edit'); }}>Ubah</button>
                                    <button type="button" className="sas-btn-danger" onClick={() => setDeletingNoKk(fam.no_kk)}>Hapus</button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {detailFamily && (
                <div className="sas-modal-backdrop" onClick={() => setDetailFamily(null)}>
                    <div className="sas-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
                        <header className="sas-modal-head"><h3>Detail KK {maskIds ? maskId(detailFamily.no_kk) : detailFamily.no_kk}</h3><button type="button" onClick={() => setDetailFamily(null)}>x</button></header>
                        <div className="sas-modal-body">
                            <p><strong>Kepala Keluarga:</strong> {detailFamily.nama_kepala_keluarga}</p>
                            <p><strong>Alamat:</strong> {detailFamily.alamat || '-'} (RT {detailFamily.rt || '-'} / RW {detailFamily.rw || '-'})</p>
                            <div className="sas-table-wrap">
                                <table className="sas-table">
                                    <thead><tr><th>Nama</th><th>NIK</th><th>Hubungan</th><th>Wilayah</th><th>Aksi</th></tr></thead>
                                    <tbody>
                                        {getFamilyMembers(data.members, detailFamily.no_kk).map((m) => (
                                            <tr key={m.nik}><td><strong>{m.nama_lengkap}</strong></td><td>{maskIds ? maskId(m.nik) : m.nik}</td><td>{m.hubungan_keluarga || '-'}</td><td>{m.nama_wilayah}</td><td><button type="button" className="sas-btn-ghost" onClick={() => { setDetailFamily(null); onViewMember(m); }}>Detail</button></td></tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <footer className="sas-modal-foot">
                            <button type="button" className="sas-btn-soft" onClick={() => { const t = detailFamily; setDetailFamily(null); onAddMemberToKk?.(t); }}>+ Tambah Jemaat di KK Ini</button>
                            <button type="button" className="sas-btn-primary" onClick={() => setDetailFamily(null)}>Tutup</button>
                        </footer>
                    </div>
                </div>
            )}

            {modalMode && (
                <div className="sas-modal-backdrop" onClick={() => setModalMode(null)}>
                    <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
                        <header className="sas-modal-head"><h3>{modalMode === 'create' ? 'Tambah Kartu Keluarga' : `Ubah KK ${editingFamily?.no_kk}`}</h3><button type="button" onClick={() => setModalMode(null)}>x</button></header>
                        <form onSubmit={handleSave}>
                            <div className="sas-modal-body">
                                <label className="sas-field">
                                    <span>Nomor KK *</span>
                                    <input className="sas-input" required disabled={modalMode === 'edit'} value={form.no_kk} onChange={(e) => setForm({ ...form, no_kk: e.target.value.toUpperCase() })} />
                                    {modalMode === 'create' && (
                                        <small className="sas-muted">Terakhir ({kkSuggestion.prefix}): <code>{kkSuggestion.last}</code> · <button type="button" className="sas-btn-ghost" onClick={() => setForm((p) => ({ ...p, no_kk: kkSuggestion.next }))}>Isi {kkSuggestion.next}</button></small>
                                    )}
                                </label>
                                <label className="sas-field"><span>Nama Kepala Keluarga *</span><input className="sas-input" required value={form.nama_kepala_keluarga} onChange={(e) => setForm({ ...form, nama_kepala_keluarga: e.target.value })} /></label>
                                <label className="sas-field"><span>Alamat</span><input className="sas-input" value={form.alamat || ''} onChange={(e) => setForm({ ...form, alamat: e.target.value })} /></label>
                            </div>
                            <footer className="sas-modal-foot"><button type="button" className="sas-btn-ghost" onClick={() => setModalMode(null)}>Batal</button><button type="submit" className="sas-btn-primary">Simpan</button></footer>
                        </form>
                    </div>
                </div>
            )}

            {deletingNoKk && (
                <div className="sas-modal-backdrop" onClick={() => setDeletingNoKk(null)}>
                    <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
                        <header className="sas-modal-head"><h3>Konfirmasi Hapus KK</h3><button type="button" onClick={() => setDeletingNoKk(null)}>x</button></header>
                        <div className="sas-modal-body"><p>Yakin ingin menghapus Kartu Keluarga <strong>{deletingNoKk}</strong>?</p></div>
                        <footer className="sas-modal-foot">
                            <button type="button" className="sas-btn-ghost" onClick={() => setDeletingNoKk(null)}>Batal</button>
                            <button type="button" className="sas-btn-danger-solid" onClick={async () => {
                                try { await onDeleteFamily(deletingNoKk); setDeletingNoKk(null); }
                                catch (err) { onNotifyError?.(err?.message || 'Gagal menghapus KK.'); }
                            }}>Ya, Hapus</button>
                        </footer>
                    </div>
                </div>
            )}
        </section>
    );
}
