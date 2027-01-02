import { useMemo } from 'react';
import ColumnBarChart from '../../../components/charts/ColumnBarChart';
import DonutChart from '../../../components/charts/DonutChart';
import SakramenBreakdownCard from '../../../components/charts/SakramenBreakdownCard';
import { computeStats } from '../utils/superAdminStats';
import ExecutiveBirthdayPanel from './ExecutiveBirthdayPanel';

export default function StatistikJemaatView({ members = [], families = [], wilayahOptions = [], wilayahLabel = 'Semua Wilayah', onNotify }) {
    const stats = useMemo(() => computeStats(members, families, wilayahOptions), [members, families, wilayahOptions]);

    return (
        <>
            <section className="sas-kpi-grid" aria-label="Ringkasan Super Admin">
                <div className="sas-kpi-card is-primary"><span>Total Jemaat</span><strong>{stats.total}</strong><small>{stats.kk} KK terdaftar</small></div>
                <div className="sas-kpi-card"><span>Kelengkapan Data</span><strong>{stats.total - stats.incompleteDemografi} / {stats.total}</strong><small>Demografi &amp; kerja lengkap</small></div>
                <div className="sas-kpi-card"><span>Jenis Kelamin</span><strong>{stats.pria} L / {stats.wanita} P</strong><small>Pria &amp; Wanita</small></div>
                <div className="sas-kpi-card"><span>Tetap GKJ / Simpatisan</span><strong>{stats.tetap} / {stats.simpatisan}</strong><small>Status keanggotaan</small></div>
            </section>
            {stats.missingGerejawi > 0 && (
                <div className="sas-alert-warn no-print" role="status">
                    Terdapat {stats.missingGerejawi} jemaat tanpa baris di tabel gerejawi. Angka sakramen tetap dihitung aman agar total tetap {stats.total}.
                </div>
            )}
            <ExecutiveBirthdayPanel members={members} wilayahLabel={wilayahLabel} onNotify={onNotify} />
            <section className="sas-panel">
                <header className="sas-panel-head"><div><h2>Rekap &amp; Grafik Lintas Wilayah</h2><p>Lima grafik anti-berulang: kelompok usia, keaktifan, keanggotaan, sebaran wilayah, dan status baptis/sidi.</p></div></header>
                <div className="sas-charts-grid">
                    <ColumnBarChart title="Kelompok Usia Jemaat" subtitle={`Terdata ${stats.usiaTerdata} dari ${stats.total} jiwa`} totalRef={stats.total} scaleMode="percentOfTotal" showAvgLine={false} items={[
                        { label: 'Anak (0-12)', value: stats.usia.anak, color: '#bf360c' },
                        { label: 'Remaja (13-17)', value: stats.usia.remaja, color: '#8f2607' },
                        { label: 'Pemuda (18-25)', value: stats.usia.pemuda, color: '#b45309' },
                        { label: 'Dewasa (26-59)', value: stats.usia.dewasa, color: '#4b3b34' },
                        { label: 'Lansia (60+)', value: stats.usia.lansia, color: '#7c6f64' },
                    ]} />
                    <DonutChart title="Keaktifan Jemaat" subtitle="Status keaktifan pelayanan" totalLabel="Total" segments={[
                        { label: 'Aktif', value: stats.aktif, color: '#1b6b3a' },
                        { label: 'Pasif / Lainnya', value: stats.pasif, color: '#d97706' },
                    ]} />
                    <DonutChart title="Status Keanggotaan" subtitle="Tetap GKJ vs Simpatisan" totalLabel="Total" segments={[
                        { label: 'Jemaat Tetap GKJ', value: stats.tetap, color: '#bf360c' },
                        { label: 'Simpatisan', value: stats.simpatisan, color: '#6e473b' },
                    ]} />
                    <ColumnBarChart title="Sebaran per Wilayah" subtitle="Cakupan seluruh wilayah aktif" totalRef={stats.total} scaleMode="percentOfTotal" showAvgLine={false} items={stats.wilayahItems} />
                    <SakramenBreakdownCard total={stats.total} belum={stats.baptis.belum} baptisSaja={stats.baptis.baptisSaja} sidi={stats.baptis.sidi} missingGerejawi={stats.missingGerejawi} />
                </div>
            </section>
        </>
    );
}
