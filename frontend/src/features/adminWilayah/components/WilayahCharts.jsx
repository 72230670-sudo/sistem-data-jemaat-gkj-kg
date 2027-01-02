export function DonutChart({ title, subtitle, totalLabel, totalRef, segments }) {
    const segSum = segments.reduce((sum, s) => sum + Math.max(0, Number(s.value) || 0), 0);
    const denom = typeof totalRef === 'number' && Number.isFinite(totalRef) && totalRef > 0
        ? totalRef
        : segSum;
    const centerValue = typeof totalRef === 'number' && Number.isFinite(totalRef)
        ? Math.max(0, totalRef)
        : segSum;

    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    return (
        <article className="daw-chart-card">
            <header className="daw-chart-head">
                <h4>{title}</h4>
                <span>{subtitle}</span>
            </header>

            <div className="daw-donut-body">
                <svg width="144" height="144" viewBox="0 0 144 144" aria-label={title}>
                    <circle cx="72" cy="72" r={radius} fill="none" stroke="#ece6dc" strokeWidth="18" />
                    {denom > 0 && segments.map((seg) => {
                        const val = Math.max(0, Number(seg.value) || 0);
                        const dash = (val / denom) * circumference;
                        const el = (
                            <circle
                                key={seg.label}
                                cx="72"
                                cy="72"
                                r={radius}
                                fill="none"
                                stroke={seg.color}
                                strokeWidth="18"
                                strokeDasharray={`${dash} ${circumference}`}
                                strokeDashoffset={-offset}
                                transform="rotate(-90 72 72)"
                            />
                        );
                        offset += dash;
                        return el;
                    })}
                    <text x="72" y="68" textAnchor="middle" className="daw-donut-total">{centerValue}</text>
                    <text x="72" y="86" textAnchor="middle" className="daw-donut-sub">{totalLabel}</text>
                </svg>

                <div className="daw-legend">
                    {segments.map((seg) => {
                        const val = Math.max(0, Number(seg.value) || 0);
                        const pct = denom > 0 ? Math.round((val / denom) * 100) : 0;
                        return (
                            <div className="daw-legend-row" key={seg.label}>
                                <span className="daw-legend-dot" style={{ backgroundColor: seg.color }} />
                                <span className="daw-legend-label">{seg.label}</span>
                                <strong className="daw-legend-val">{val} ({pct}%)</strong>
                            </div>
                        );
                    })}
                </div>
            </div>
        </article>
    );
}

export function ColumnBarChart({ title, subtitle, items, totalRef }) {
    const sumItems = items.reduce((sum, i) => sum + Math.max(0, Number(i.value) || 0), 0);
    const denom = typeof totalRef === 'number' && Number.isFinite(totalRef) && totalRef > 0
        ? totalRef
        : sumItems;

    return (
        <article className="daw-chart-card">
            <header className="daw-chart-head">
                <h4>{title}</h4>
                <span>{subtitle}</span>
            </header>

            <div
                className="daw-col-grid"
                style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
            >
                {items.map((item) => {
                    const val = Math.max(0, Number(item.value) || 0);
                    const ratio = denom > 0 ? val / denom : 0;
                    const pct = Math.round(ratio * 100);
                    const heightPct = Math.min(100, Math.max(0, ratio * 100));

                    return (
                        <div className="daw-col-item" key={item.label}>
                            <span className="daw-col-val">
                                {val} {denom > 0 ? `(${pct}%)` : ''}
                            </span>
                            <div className="daw-col-track">
                                <div
                                    className="daw-col-fill"
                                    style={{
                                        height: `${heightPct}%`,
                                        backgroundColor: item.color,
                                    }}
                                />
                            </div>
                            <span className="daw-col-label">{item.label}</span>
                        </div>
                    );
                })}
            </div>
        </article>
    );
}

export function SakramenBreakdownCard({ total, belum, baptisSaja, sidi }) {
    const denom = Math.max(0, Number(total) || 0);
    const vBelum = Math.max(0, Number(belum) || 0);
    const vBaptis = Math.max(0, Number(baptisSaja) || 0);
    const vSidi = Math.max(0, Number(sidi) || 0);
    const totalBaptis = vBaptis + vSidi;

    const toPct = (n) => (denom > 0 ? Math.round((n / denom) * 100) : 0);
    const toWidthPct = (n) => (denom > 0 ? Math.min(100, Math.max(0, (n / denom) * 100)) : 0);

    const segments = [
        { label: 'Baptis & Sidi', value: vSidi, color: '#1b6b3a' },
        { label: 'Baptis (Blm Sidi)', value: vBaptis, color: '#d97706' },
        { label: 'Belum Baptis', value: vBelum, color: '#9ca3af' },
    ];

    return (
        <article className="daw-chart-card">
            <header className="daw-chart-head">
                <h4>Status Baptis &amp; Sidi</h4>
                <span>Sebaran eksklusif {denom} jiwa (total sama dengan jemaat wilayah)</span>
            </header>

            <div className="daw-stack-wrap">
                <div className="daw-stack-bar" role="img" aria-label="Sebaran Status Baptis dan Sidi">
                    {segments.map((seg) => (
                        <div
                            key={seg.label}
                            className="daw-stack-seg"
                            style={{
                                width: `${toWidthPct(seg.value)}%`,
                                backgroundColor: seg.color,
                            }}
                            title={`${seg.label}: ${seg.value} (${toPct(seg.value)}%)`}
                        />
                    ))}
                </div>

                <div className="daw-stack-legend">
                    {segments.map((seg) => (
                        <div className="daw-stack-item" key={seg.label}>
                            <span className="daw-legend-dot" style={{ backgroundColor: seg.color }} />
                            <span>{seg.label}</span>
                            <strong>{seg.value} ({toPct(seg.value)}%)</strong>
                        </div>
                    ))}
                </div>

                <div className="daw-funnel-metrics">
                    <div className="daw-funnel-row">
                        <span>Kumulatif Sudah Baptis (syarat Sidi)</span>
                        <strong>{totalBaptis} / {denom} ({toPct(totalBaptis)}%)</strong>
                    </div>
                    <div className="daw-funnel-track">
                        <div
                            className="daw-funnel-fill is-baptis"
                            style={{ width: `${toWidthPct(totalBaptis)}%` }}
                        />
                    </div>

                    <div className="daw-funnel-row">
                        <span>Kumulatif Sudah Sidi</span>
                        <strong>{vSidi} / {denom} ({toPct(vSidi)}%)</strong>
                    </div>
                    <div className="daw-funnel-track">
                        <div
                            className="daw-funnel-fill is-sidi"
                            style={{ width: `${toWidthPct(vSidi)}%` }}
                        />
                    </div>
                </div>
            </div>
        </article>
    );
}
