import { useRef } from 'react';
import ColumnBarChart from '../../../components/charts/ColumnBarChart';
import DonutChart from '../../../components/charts/DonutChart';
import SakramenBreakdownCard from '../../../components/charts/SakramenBreakdownCard';

export default function ReportReviewModal({
    isOpen, mode, onModeChange, onClose, onConfirmPrintPDF, onConfirmDownloadDocs,
    year, wilayahFilter, preset, maskIds, stats, rekapRows, rekapTotals,
    conclusions, recordedNotes, onRecordedNotesChange,
}) {
    const sheetRef = useRef(null);
    if (!isOpen) return null;
    const printedAt = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });

    return (
        <div className="sas-modal-backdrop sas-review-backdrop" onClick={onClose}>
            <div className="sas-modal-card sas-review-card" onClick={(e) => e.stopPropagation()}>
                <header className="sas-modal-head no-print">
                    <div>
                        <h3>Review Laporan Akhir Tahun — {mode === 'pdf' ? 'PDF (Cetak)' : 'Docs (.doc)'}</h3>
                        <small className="sas-muted">Periksa kesimpulan, 5 grafik, total jemaat, dan informasi tercatat sebelum ekspor.</small>
                    </div>
                    <div className="sas-export-actions">
                        <button type="button" className={mode === 'pdf' ? 'sas-btn-primary' : 'sas-btn-ghost'} onClick={() => onModeChange('pdf')}>Mode PDF</button>
                        <button type="button" className={mode === 'docs' ? 'sas-btn-primary' : 'sas-btn-ghost'} onClick={() => onModeChange('docs')}>Mode Docs</button>
                        <button type="button" onClick={onClose}>x</button>
                    </div>
                </header>

                <div ref={sheetRef} className="sas-modal-body sas-review-sheet">
                    <div className="sas-report-kop">
                        <div>
                            <span className="sas-kicker">Gereja Kristen Jawa Kotagede (GKJKG)</span>
                            <h2>Laporan Pendataan &amp; Perhitungan Jemaat Tahun {year}</h2>
                            <p>Preset: <strong>{preset.toUpperCase()}</strong> · Wilayah: <strong>{wilayahFilter}</strong> · Identitas: <strong>{maskIds ? 'Dimasking' : 'Penuh'}</strong> · Dicetak: {printedAt}</p>
                        </div>
                        <span className="sas-badge">Cut-off 31 Des {year}</span>
                    </div>

                    <section className="sas-report-section">
                        <h4>1. Ringkasan Angka Utama</h4>
                        <div className="sas-report-kpi-row">
                            <div><span>Total Jiwa</span><strong>{stats.total}</strong></div>
                            <div><span>Kartu Keluarga</span><strong>{stats.kk}</strong></div>
                            <div><span>Laki-laki / Perempuan</span><strong>{stats.pria} / {stats.wanita}</strong></div>
                            <div><span>Tetap GKJ / Simpatisan</span><strong>{stats.tetap} / {stats.simpatisan}</strong></div>
                            <div><span>Baptis / Sidi</span><strong>{stats.baptis.baptisSaja + stats.baptis.sidi} / {stats.baptis.sidi}</strong></div>
                        </div>
                    </section>

                    <section className="sas-report-section">
                        <h4>2. Kesimpulan &amp; Evaluasi Data</h4>
                        <ul className="sas-report-bullets">{conclusions.map((c, idx) => <li key={idx}>{c}</li>)}</ul>
                    </section>

                    <section className="sas-report-section">
                        <h4>3. Grafik Perhitungan Jemaat</h4>
                        <div className="sas-charts-grid sas-charts-grid--compact">
                            <ColumnBarChart title="Kelompok Usia Jemaat" subtitle="5 kategori pembinaan" totalRef={stats.total} scaleMode="percentOfTotal" showAvgLine={false} items={[
                                { label: 'Anak', value: stats.usia.anak, color: '#bf360c' },
                                { label: 'Remaja', value: stats.usia.remaja, color: '#8f2607' },
                                { label: 'Pemuda', value: stats.usia.pemuda, color: '#b45309' },
                                { label: 'Dewasa', value: stats.usia.dewasa, color: '#4b3b34' },
                                { label: 'Lansia', value: stats.usia.lansia, color: '#7c6f64' },
                            ]} />
                            <DonutChart title="Keaktifan Jemaat" subtitle="Aktif vs Pasif" totalLabel="Jiwa" segments={[
                                { label: 'Aktif', value: stats.aktif, color: '#1b6b3a' },
                                { label: 'Pasif / Lainnya', value: stats.pasif, color: '#d97706' },
                            ]} />
                            <DonutChart title="Status Keanggotaan" subtitle="Tetap GKJ vs Simpatisan" totalLabel="Jiwa" segments={[
                                { label: 'Tetap GKJ', value: stats.tetap, color: '#bf360c' },
                                { label: 'Simpatisan', value: stats.simpatisan, color: '#6e473b' },
                            ]} />
                            <ColumnBarChart title="Sebaran per Wilayah" subtitle="Semua wilayah aktif" totalRef={stats.total} scaleMode="percentOfTotal" showAvgLine={false} items={stats.wilayahItems} />
                            <SakramenBreakdownCard total={stats.total} belum={stats.baptis.belum} baptisSaja={stats.baptis.baptisSaja} sidi={stats.baptis.sidi} missingGerejawi={stats.missingGerejawi} />
                        </div>
                    </section>

                    <section className="sas-report-section">
                        <h4>4. Tabel Rekapitulasi Wilayah</h4>
                        <div className="sas-table-wrap">
                            <table className="sas-table">
                                <thead><tr><th>Wilayah</th><th>KK</th><th>Total Jemaat</th><th>L</th><th>P</th><th>Tetap</th><th>Simpatisan</th><th>Baptis</th><th>Sidi</th></tr></thead>
                                <tbody>
                                    {rekapRows.map((r) => (
                                        <tr key={r.Wilayah}><td>{r.Wilayah}</td><td>{r.KK}</td><td><strong>{r.Jiwa}</strong></td><td>{r.Pria}</td><td>{r.Wanita}</td><td>{r.Tetap_GKJ}</td><td>{r.Simpatisan}</td><td>{r.Sudah_Baptis}</td><td>{r.Sudah_Sidi}</td></tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="sas-table-total-row">
                                        <td><strong>Total Jemaat</strong></td><td><strong>{rekapTotals.KK}</strong></td><td><strong>{rekapTotals.Jiwa}</strong></td><td><strong>{rekapTotals.Pria}</strong></td><td><strong>{rekapTotals.Wanita}</strong></td><td><strong>{rekapTotals.Tetap_GKJ}</strong></td><td><strong>{rekapTotals.Simpatisan}</strong></td><td><strong>{rekapTotals.Sudah_Baptis}</strong></td><td><strong>{rekapTotals.Sudah_Sidi}</strong></td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </section>

                    <section className="sas-report-section">
                        <h4>5. Informasi Tercatat &amp; Pengesahan</h4>
                        <label className="sas-field no-print">
                            <span>Catatan Verifikasi / Tindak Lanjut (ikut tercetak di laporan)</span>
                            <textarea className="sas-textarea" rows={3} value={recordedNotes} onChange={(e) => onRecordedNotesChange(e.target.value)} />
                        </label>
                        <p className="sas-recorded-text">{recordedNotes}</p>
                        <div className="sas-sign-grid">
                            <div><span>Disusun oleh,</span><strong>Super Admin Pendataan</strong></div>
                            <div><span>Diperiksa oleh,</span><strong>Majelis / Bidang terkait</strong></div>
                        </div>
                    </section>
                </div>

                <footer className="sas-modal-foot no-print">
                    <button type="button" className="sas-btn-ghost" onClick={onClose}>Tutup Review</button>
                    <button
                        type="button"
                        className="sas-btn-primary"
                        onClick={mode === 'pdf' ? () => onConfirmPrintPDF(sheetRef.current) : onConfirmDownloadDocs}
                    >
                        {mode === 'pdf' ? 'Cetak / Simpan PDF' : 'Unduh Docs (.doc)'}
                    </button>
                </footer>
            </div>
        </div>
    );
}
