export default function SakramenBreakdownCard({ total, belum, baptisSaja, sidi, missingGerejawi }) {
    const totalBaptis = baptisSaja + sidi;
    const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
    const segments = [
        { label: 'Baptis & Sidi', value: sidi, color: '#1b6b3a' },
        { label: 'Baptis (Blm Sidi)', value: baptisSaja, color: '#d97706' },
        { label: 'Belum Baptis', value: belum, color: '#9ca3af' },
    ];

    return (
        <article className="sas-chart-card sas-chart-span-full">
            <header className="sas-chart-head">
                <h4>Status Baptis &amp; Sidi</h4>
                <span>
                    Sebaran eksklusif {total} jiwa lintas wilayah
                    {missingGerejawi > 0 ? ` (${missingGerejawi} belum memiliki baris gerejawi)` : ''}
                </span>
            </header>
            <div className="sas-stack-wrap">
                <div className="sas-stack-bar" role="img" aria-label="Sebaran Status Baptis dan Sidi">
                    {segments.map((seg) => (
                        <div
                            key={seg.label}
                            className="sas-stack-seg"
                            style={{ width: `${total > 0 ? (seg.value / total) * 100 : 0}%`, backgroundColor: seg.color }}
                        />
                    ))}
                </div>
                <div className="sas-stack-legend">
                    {segments.map((seg) => (
                        <div className="sas-stack-item" key={seg.label}>
                            <span className="sas-legend-dot" style={{ backgroundColor: seg.color }} />
                            <span>{seg.label}</span>
                            <strong>{seg.value} ({pct(seg.value)}%)</strong>
                        </div>
                    ))}
                </div>
                <div className="sas-funnel-metrics">
                    <div className="sas-funnel-row"><span>Kumulatif Sudah Baptis</span><strong>{totalBaptis} / {total} ({pct(totalBaptis)}%)</strong></div>
                    <div className="sas-funnel-track"><div className="sas-funnel-fill is-baptis" style={{ width: `${pct(totalBaptis)}%` }} /></div>
                    <div className="sas-funnel-row"><span>Kumulatif Sudah Sidi</span><strong>{sidi} / {total} ({pct(sidi)}%)</strong></div>
                    <div className="sas-funnel-track"><div className="sas-funnel-fill is-sidi" style={{ width: `${pct(sidi)}%` }} /></div>
                </div>
            </div>
        </article>
    );
}
