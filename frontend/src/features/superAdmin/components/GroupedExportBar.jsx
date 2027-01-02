import { useState } from 'react';

export default function GroupedExportBar({
    year, onYearChange, wilayahFilter, onWilayahChange, wilayahOptions,
    preset, onPresetChange, maskIds, onMaskIdsChange,
    onOpenDocReview, onExportExcel, onExportCSV,
}) {
    const [openMenu, setOpenMenu] = useState(null);

    return (
        <section className="sas-export-bar no-print" aria-label="Kontrol Laporan & Ekspor">
            <div className="sas-export-meta">
                <label className="sas-inline-field">
                    Cut-off:
                    <select className="sas-select" value={year} onChange={(e) => onYearChange(e.target.value)}>
                        <option value="2026">2026</option>
                        <option value="2025">2025</option>
                    </select>
                </label>
                <label className="sas-inline-field">
                    Wilayah:
                    <select className="sas-select" value={wilayahFilter} onChange={(e) => onWilayahChange(e.target.value)}>
                        <option value="Semua">Semua Wilayah</option>
                        {wilayahOptions.map((w) => (
                            <option key={w.id_wil} value={w.id_wil}>
                                {w.nama_wilayah} {w.is_active === false ? '(Nonaktif)' : ''}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="sas-inline-field">
                    Preset:
                    <select className="sas-select" value={preset} onChange={(e) => onPresetChange(e.target.value)}>
                        <option value="publikasi">Publikasi Jemaat</option>
                        <option value="sidang">Sidang / Majelis</option>
                        <option value="audit">Audit / Nominatif</option>
                    </select>
                </label>
                <label className="sas-check">
                    <input type="checkbox" checked={maskIds} onChange={(e) => onMaskIdsChange(e.target.checked)} />
                    Masking NIK &amp; KK
                </label>
            </div>
            <div className="sas-export-actions">
                <div className="sas-dropdown">
                    <button type="button" className="sas-btn-primary" onClick={() => setOpenMenu((m) => (m === 'doc' ? null : 'doc'))}>
                        Laporan (PDF / Docs) ▾
                    </button>
                    {openMenu === 'doc' && (
                        <div className="sas-dropdown-menu" role="menu">
                            <button type="button" onClick={() => { setOpenMenu(null); onOpenDocReview('pdf'); }}>Review &amp; Cetak PDF</button>
                            <button type="button" onClick={() => { setOpenMenu(null); onOpenDocReview('docs'); }}>Review &amp; Unduh Docs (.doc)</button>
                        </div>
                    )}
                </div>
                <div className="sas-dropdown">
                    <button type="button" className="sas-btn-ghost" onClick={() => setOpenMenu((m) => (m === 'data' ? null : 'data'))}>
                        Data (Excel / CSV) ▾
                    </button>
                    {openMenu === 'data' && (
                        <div className="sas-dropdown-menu" role="menu">
                            <button type="button" onClick={() => { setOpenMenu(null); onExportExcel(); }}>Excel (.xlsx) — Multi-Sheet</button>
                            <button type="button" onClick={() => { setOpenMenu(null); onExportCSV(); }}>CSV (.csv) — Tabel Mentah</button>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
