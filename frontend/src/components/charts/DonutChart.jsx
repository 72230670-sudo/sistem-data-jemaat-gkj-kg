export default function DonutChart({ title, subtitle, totalLabel, segments }) {
    const total = segments.reduce((sum, s) => sum + s.value, 0);
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    return (
        <article className="sas-chart-card">
            <header className="sas-chart-head">
                <h4>{title}</h4>
                <span>{subtitle}</span>
            </header>
            <div className="sas-donut-body">
                <svg width="144" height="144" viewBox="0 0 144 144" aria-label={title}>
                    <circle cx="72" cy="72" r={radius} fill="none" stroke="#ece6dc" strokeWidth="18" />
                    {total > 0 && segments.map((seg) => {
                        const dash = (seg.value / total) * circumference;
                        const el = (
                            <circle
                                key={seg.label}
                                cx="72" cy="72" r={radius} fill="none" stroke={seg.color} strokeWidth="18"
                                strokeDasharray={`${dash} ${circumference}`} strokeDashoffset={-offset}
                                transform="rotate(-90 72 72)"
                            />
                        );
                        offset += dash;
                        return el;
                    })}
                    <text x="72" y="68" textAnchor="middle" className="sas-donut-total">{total}</text>
                    <text x="72" y="86" textAnchor="middle" className="sas-donut-sub">{totalLabel}</text>
                </svg>
                <div className="sas-legend">
                    {segments.map((seg) => {
                        const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
                        return (
                            <div className="sas-legend-row" key={seg.label}>
                                <span className="sas-legend-dot" style={{ backgroundColor: seg.color }} />
                                <span>{seg.label}</span>
                                <strong className="sas-legend-val">{seg.value} ({pct}%)</strong>
                            </div>
                        );
                    })}
                </div>
            </div>
        </article>
    );
}
