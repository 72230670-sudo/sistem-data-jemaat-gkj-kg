export default function ColumnBarChart({
    title,
    subtitle,
    items,
    totalRef,
    scaleMode = 'headroom',
    showAvgLine = true,
}) {
    const isPercentMode = scaleMode === 'percentOfTotal' && totalRef > 0;
    const rawMax = Math.max(...items.map((i) => i.value), 1);
    const scaleMax = isPercentMode ? totalRef : Math.ceil(rawMax * 1.35);
    const avg = items.length > 0 ? totalRef / items.length : 0;
    const avgPct = Math.min(100, Math.round((avg / Math.max(scaleMax, 1)) * 100));

    return (
        <article className="sas-chart-card">
            <header className="sas-chart-head">
                <h4>{title}</h4>
                <span>
                    {subtitle}
                    {isPercentMode ? ` · Skala 0–100% (${totalRef} jiwa)` : showAvgLine ? ` · Rata-rata ${avg.toFixed(1)}` : ''}
                </span>
            </header>
            <div
                className="sas-col-grid"
                style={{ gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))` }}
            >
                {items.map((item) => {
                    const pct = Math.min(100, Math.round((item.value / Math.max(scaleMax, 1)) * 100));
                    const sharePct = totalRef > 0 ? Math.round((item.value / totalRef) * 100) : 0;
                    return (
                        <div className="sas-col-item" key={item.label}>
                            <span className="sas-col-val">{item.value} ({sharePct}%)</span>
                            <div className="sas-col-track">
                                {!isPercentMode && showAvgLine && avg > 0 && (
                                    <div className="sas-col-avg-line" style={{ bottom: `${avgPct}%` }} />
                                )}
                                <div
                                    className="sas-col-fill"
                                    style={{ height: `${item.value > 0 ? Math.max(pct, 4) : 0}%`, backgroundColor: item.color }}
                                />
                            </div>
                            <span className="sas-col-label">{item.label}</span>
                        </div>
                    );
                })}
            </div>
        </article>
    );
}
