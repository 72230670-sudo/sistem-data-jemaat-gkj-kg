import * as XLSX from 'xlsx';
import { csvEscape, escapeHtml } from '../features/superAdmin/utils/superAdminHelpers';

export function buildReportHtmlDocument({
    stats,
    rekapRows,
    rekapTotals,
    conclusions,
    exportYear,
    activeWilayahLabel,
    recordedNotes,
}) {
    const printedAt = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
    const total = stats.total || 0;
    const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
    const totalBaptis = stats.baptis.baptisSaja + stats.baptis.sidi;

    const rowsHtml = rekapRows
        .map(
            (r) => `<tr><td>${escapeHtml(r.Wilayah)}</td><td style="text-align:right;">${r.KK}</td><td style="text-align:right;">${r.Jiwa}</td><td style="text-align:right;">${r.Pria}</td><td style="text-align:right;">${r.Wanita}</td><td style="text-align:right;">${r.Tetap_GKJ}</td><td style="text-align:right;">${r.Simpatisan}</td><td style="text-align:right;">${r.Sudah_Baptis}</td><td style="text-align:right;">${r.Sudah_Sidi}</td></tr>`
        )
        .join('');

    const bulletsHtml = conclusions
        .map((c) => `<li style="margin-bottom:4px;line-height:1.45;">${escapeHtml(c)}</li>`)
        .join('');

    return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Laporan Pendataan &amp; Perhitungan Jemaat GKJ Kotagede (${escapeHtml(exportYear)})</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1f2937; margin: 0; padding: 14px; font-size: 11.5px; }
  h1 { margin: 3px 0; font-size: 17px; color: #111827; }
  h2 { font-size: 12.5px; color: #7c2d12; margin: 14px 0 6px; border-bottom: 1px solid #e5e7eb; padding-bottom: 3px; }
  table.data { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10.5px; }
  table.data th, table.data td { border: 1px solid #d1d5db; padding: 5px 6px; }
  table.data th { background: #f3efe8; text-align: left; }
  tfoot tr { background: #fef3c7; font-weight: 700; }
  .notes { border: 1px solid #e5e7eb; background: #fafaf9; border-radius: 6px; padding: 9px 11px; line-height: 1.5; }
</style>
</head>
<body>
  <div style="font-size:10px;font-weight:700;color:#8f2607;text-transform:uppercase;">Gereja Kristen Jawa Kotagede (GKJKG)</div>
  <h1>Laporan Pendataan &amp; Perhitungan Jemaat Tahun ${escapeHtml(exportYear)}</h1>
  <div style="color:#4b5563;font-size:10.5px;margin-bottom:10px;">Wilayah: <strong>${escapeHtml(activeWilayahLabel)}</strong> · Dicetak: ${escapeHtml(printedAt)}</div>
  <h2>1. Ringkasan Angka Utama</h2>
  <p>Total Jiwa: <strong>${stats.total}</strong> · KK: <strong>${stats.kk}</strong> · L/P: <strong>${stats.pria}/${stats.wanita}</strong> · Tetap/Simpatisan: <strong>${stats.tetap}/${stats.simpatisan}</strong> · Baptis/Sidi: <strong>${totalBaptis} (${pct(totalBaptis)}%)/${stats.baptis.sidi} (${pct(stats.baptis.sidi)}%)</strong></p>
  <h2>2. Kesimpulan &amp; Evaluasi Data</h2>
  <ul>${bulletsHtml}</ul>
  <h2>3. Tabel Rekapitulasi Wilayah</h2>
  <table class="data">
    <thead><tr><th>Wilayah</th><th>KK</th><th>Total Jemaat</th><th>L</th><th>P</th><th>Tetap GKJ</th><th>Simpatisan</th><th>Baptis</th><th>Sidi</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot><tr><td>Total Jemaat</td><td style="text-align:right;">${rekapTotals.KK}</td><td style="text-align:right;">${rekapTotals.Jiwa}</td><td style="text-align:right;">${rekapTotals.Pria}</td><td style="text-align:right;">${rekapTotals.Wanita}</td><td style="text-align:right;">${rekapTotals.Tetap_GKJ}</td><td style="text-align:right;">${rekapTotals.Simpatisan}</td><td style="text-align:right;">${rekapTotals.Sudah_Baptis}</td><td style="text-align:right;">${rekapTotals.Sudah_Sidi}</td></tr></tfoot>
  </table>
  <h2>4. Informasi Tercatat</h2>
  <div class="notes">${escapeHtml(recordedNotes)}</div>
</body>
</html>`;
}

function triggerBlobDownload(content, filename, mimeType) {
    const blob = new Blob(content, { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

export function exportSuperAdminCSV({ exportPreset, exportYear, nominatifRows, rekapRows }) {
    const rows = exportPreset === 'audit' ? nominatifRows : rekapRows;
    const headers = Object.keys(rows[0] || { Wilayah: '' });
    const lines = [
        headers.map(csvEscape).join(','),
        ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(',')),
    ];
    triggerBlobDownload(
        ['\uFEFF' + lines.join('\n')],
        `gkjkg-${exportPreset}-${exportYear}.csv`,
        'text/csv;charset=utf-8;'
    );
}

export function exportSuperAdminExcel({
    exportPreset,
    exportYear,
    rekapRows,
    rekapTotals,
    conclusions,
    recordedNotes,
    nominatifRows,
}) {
    const wb = XLSX.utils.book_new();
    const rekapWithTotal = [...rekapRows, { Tahun_Cutoff: exportYear, Wilayah: 'Total Jemaat', ...rekapTotals }];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rekapWithTotal), `Rekap_${exportYear}`);

    const infoRows = [
        ...conclusions.map((c, idx) => ({ Bagian: 'Kesimpulan', No: idx + 1, Keterangan: c })),
        { Bagian: 'Informasi Tercatat', No: 1, Keterangan: recordedNotes },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(infoRows), 'Kesimpulan_&_Info');

    if (exportPreset === 'sidang' || exportPreset === 'audit') {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(nominatifRows), 'Jemaat');
    }
    XLSX.writeFile(wb, `gkjkg-laporan-${exportYear}-${exportPreset}.xlsx`);
}

export function downloadSuperAdminDocs(html, exportYear, exportPreset) {
    triggerBlobDownload(
        ['\uFEFF', html],
        `gkjkg-laporan-${exportYear}-${exportPreset}.doc`,
        'application/msword;charset=utf-8'
    );
}

export function printSuperAdminReportHtml(html) {
    const printWin = window.open('', '_blank', 'width=960,height=720');
    if (printWin) {
        printWin.document.open();
        printWin.document.write(html);
        printWin.document.close();
        printWin.focus();
        setTimeout(() => {
            try { printWin.print(); } catch { window.print(); }
        }, 350);
        return 'popup';
    }
    window.print();
    return 'fallback';
}
