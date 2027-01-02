import { useMemo, useState } from 'react';
import { normalizeText } from '../utils/superAdminHelpers';

export default function KelolaWilayahView({ wilayahOptions, members, onAddRegion, onToggleRegion }) {
    const [newName, setNewName] = useState('');
    const [newActive, setNewActive] = useState(true);
    const [feedback, setFeedback] = useState('');

    const countByWil = useMemo(() => {
        const map = new Map();
        members.forEach((m) => { const k = String(m.id_wil || ''); map.set(k, (map.get(k) || 0) + 1); });
        return map;
    }, [members]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFeedback('');
        const trimmed = newName.trim();
        if (!trimmed) return setFeedback('Nama wilayah baru tidak boleh kosong.');
        if (wilayahOptions.some((w) => normalizeText(w.nama_wilayah) === normalizeText(trimmed))) return setFeedback(`Wilayah "${trimmed}" sudah terdaftar.`);
        const nextId = wilayahOptions.reduce((max, w) => Math.max(max, Number(w.id_wil) || 0), 0) + 1;
        try {
            await onAddRegion({ id_wil: nextId, nama_wilayah: trimmed, is_active: newActive });
            setNewName(''); setNewActive(true); setFeedback(`Wilayah "${trimmed}" ditambahkan (ID: ${nextId}).`);
        } catch (err) {
            setFeedback(err?.message || 'Gagal menambah wilayah.');
        }
    };

    return (
        <section className="sas-panel">
            <header className="sas-panel-head"><div><h2>Kelola Wilayah</h2><p>Tambah wilayah baru tanpa mengubah data historis.</p></div></header>
            <form onSubmit={handleSubmit} className="sas-inline-add-form no-print">
                <input className="sas-input" placeholder="Nama wilayah baru (contoh: Wilayah 7)" value={newName} onChange={(e) => setNewName(e.target.value)} />
                <label className="sas-check"><input type="checkbox" checked={newActive} onChange={(e) => setNewActive(e.target.checked)} />Aktif</label>
                <button type="submit" className="sas-btn-primary">+ Tambah Wilayah</button>
            </form>
            {feedback && <div className="sas-alert-warn">{feedback}</div>}
            <div className="sas-table-wrap">
                <table className="sas-table">
                    <thead><tr><th>ID</th><th>Nama Wilayah</th><th>Jumlah Jemaat</th><th>Status</th><th className="no-print">Aksi</th></tr></thead>
                    <tbody>
                        {wilayahOptions.map((w) => (
                            <tr key={w.id_wil}>
                                <td>{w.id_wil}</td><td><strong>{w.nama_wilayah}</strong></td><td>{countByWil.get(String(w.id_wil)) || 0}</td>
                                <td><span className="sas-badge">{w.is_active !== false ? 'Aktif' : 'Nonaktif'}</span></td>
                                <td className="no-print"><button type="button" className="sas-btn-ghost" onClick={() => onToggleRegion(w)}>{w.is_active !== false ? 'Nonaktifkan' : 'Aktifkan'}</button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
