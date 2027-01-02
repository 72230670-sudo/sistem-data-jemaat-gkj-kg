import { useMemo, useState } from 'react';
import { DROPDOWN_CATEGORY_META } from '../constants/superAdminConstants';
import { normalizeText } from '../utils/superAdminHelpers';
import { countOptionUsage } from '../utils/superAdminStats';

function DropdownOptionRow({ opt, category, members, onRenameOption, onToggleOption, onDeleteOption }) {
    const [isEditing, setIsEditing] = useState(false);
    const [draftLabel, setDraftLabel] = useState(opt.label);
    const usageCount = useMemo(() => countOptionUsage(members, category, opt.label), [members, category, opt.label]);
    const inUse = usageCount > 0;

    const commitEdit = () => {
        const trimmed = draftLabel.trim();
        if (!trimmed) return;
        if (normalizeText(trimmed) === normalizeText(opt.label)) return setIsEditing(false);
        if (inUse && !window.confirm(`Opsi "${opt.label}" dipakai ${usageCount} data jemaat. Lanjutkan?`)) return;
        if (onRenameOption(category, opt.id, trimmed) !== false) setIsEditing(false);
    };

    return (
        <tr>
            <td>{opt.sort_order}</td>
            <td>
                {isEditing ? (
                    <input type="text" className="sas-input" value={draftLabel} autoFocus onChange={(e) => setDraftLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitEdit(); } if (e.key === 'Escape') { setDraftLabel(opt.label); setIsEditing(false); } }} />
                ) : (
                    <><strong>{opt.label}</strong><small>{inUse ? `Dipakai ${usageCount} data jemaat` : 'Belum dipakai data jemaat'}</small></>
                )}
            </td>
            <td><span className="sas-badge">{opt.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
            <td className="no-print">
                <div className="sas-actions">
                    {isEditing ? (
                        <>
                            <button type="button" className="sas-btn-primary" onClick={commitEdit}>Simpan</button>
                            <button type="button" className="sas-btn-ghost" onClick={() => { setDraftLabel(opt.label); setIsEditing(false); }}>Batal</button>
                        </>
                    ) : (
                        <>
                            <button type="button" className="sas-btn-soft" onClick={() => { setDraftLabel(opt.label); setIsEditing(true); }}>Ubah</button>
                            <button type="button" className="sas-btn-ghost" onClick={() => onToggleOption(category, opt.id)}>{opt.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                            <button type="button" className="sas-btn-danger" disabled={inUse} onClick={() => { if (window.confirm(`Hapus permanen opsi "${opt.label}"?`)) onDeleteOption(category, opt.id); }}>Hapus</button>
                        </>
                    )}
                </div>
            </td>
        </tr>
    );
}

export default function KelolaDropdownView({ dropdownOptions, members = [], onAddOption, onRenameOption, onToggleOption, onDeleteOption }) {
    const [groupFilter, setGroupFilter] = useState('Semua');
    const [category, setCategory] = useState('pekerjaan');
    const [searchQuery, setSearchQuery] = useState('');
    const [newLabel, setNewLabel] = useState('');
    const [newActive, setNewActive] = useState(true);
    const [feedback, setFeedback] = useState('');

    const categoryEntries = useMemo(() => {
        const entries = Object.entries(DROPDOWN_CATEGORY_META);
        return groupFilter === 'Semua' ? entries : entries.filter(([, m]) => m.group === groupFilter);
    }, [groupFilter]);

    const activeMeta = DROPDOWN_CATEGORY_META[category] || DROPDOWN_CATEGORY_META.pekerjaan;
    const items = useMemo(() => {
        const raw = dropdownOptions[category] || [];
        const q = normalizeText(searchQuery);
        return q ? raw.filter((opt) => normalizeText(opt.label).includes(q)) : raw;
    }, [dropdownOptions, category, searchQuery]);

    const handleSubmit = (e) => {
        e.preventDefault();
        setFeedback('');
        const trimmed = newLabel.trim();
        if (!trimmed) return setFeedback('Label opsi baru tidak boleh kosong.');
        if ((dropdownOptions[category] || []).some((i) => normalizeText(i.label) === normalizeText(trimmed))) {
            return setFeedback(`Opsi "${trimmed}" sudah ada.`);
        }
        onAddOption(category, trimmed, newActive);
        setNewLabel('');
        setNewActive(true);
        setFeedback(`Opsi "${trimmed}" ditambahkan ke ${activeMeta.label}.`);
    };

    return (
        <section className="sas-panel">
            <header className="sas-panel-head">
                <div><h2>Kelola Dropdown Form Tambah Data</h2><p>Opsi yang dipakai jemaat dikunci dari hapus permanen.</p></div>
                <div className="sas-filters no-print">
                    <div className="sas-seg-group">
                        {['Semua', 'Umum', 'Gerejawi'].map((grp) => <button key={grp} type="button" className={`sas-seg-btn ${groupFilter === grp ? 'active' : ''}`} onClick={() => setGroupFilter(grp)}>{grp}</button>)}
                    </div>
                    <select className="sas-select" value={category} onChange={(e) => { setCategory(e.target.value); setFeedback(''); }}>
                        {categoryEntries.map(([k, m]) => <option key={k} value={k}>{m.label} ({m.group})</option>)}
                    </select>
                    <input type="search" className="sas-search" placeholder="Cari opsi..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
            </header>

            <form onSubmit={handleSubmit} className="sas-inline-add-form no-print">
                <input className="sas-input" placeholder={`Tambah opsi baru (${activeMeta.placeholder})`} value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
                <label className="sas-check"><input type="checkbox" checked={newActive} onChange={(e) => setNewActive(e.target.checked)} />Aktif di Form</label>
                <button type="submit" className="sas-btn-primary">+ Tambah Opsi</button>
            </form>
            {feedback && <div className="sas-alert-warn">{feedback}</div>}

            <div className="sas-table-wrap">
                <table className="sas-table">
                    <thead><tr><th>Urutan</th><th>Opsi ({activeMeta.group})</th><th>Status</th><th className="no-print">Aksi</th></tr></thead>
                    <tbody>
                        {items.length === 0 ? <tr><td colSpan={4} className="sas-empty">Belum ada opsi yang cocok.</td></tr> : items.map((opt) => (
                            <DropdownOptionRow key={opt.id} opt={opt} category={category} members={members} onRenameOption={onRenameOption} onToggleOption={onToggleOption} onDeleteOption={onDeleteOption} />
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
