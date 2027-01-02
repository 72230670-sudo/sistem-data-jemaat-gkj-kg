import * as XLSX from 'xlsx';
import { csvEscape, escapeHtml } from '../../features/superAdmin/utils/superAdminHelpers';

function buildBarRowHtml(label, value, total, color) {
    const safeTotal = total > 0 ? total : 0;
    const pct = safeTotal > 0 ? Math.round((value / safeTotal) * 100) : 0;
    const barWidth = Math.max(0, Math.min(100, pct));
    return `
      <tr>
        <td style="padding:4px 6px;border-bottom:1px solid #ece7e1;width:30%;font-size:9.5pt;">${escapeHtml(label)}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #ece7e1;width:48%;">
          <table cellpadding="0" cellspacing="0" width="100%" style="background:#f3efe8;height:10px;">
            <tr>
              <td width="${barWidth}%" style="background:${color};height:10px;line-height:10px;font-size:1px;">&nbsp;</td>
              <td width="${100 - barWidth}%" style="height:10px;line-height:10px;font-size:1px;">&nbsp;</td>
            </tr>
          </table>
        </td>
        <td style="padding:4px 6px;border-bottom:1px solid #ece7e1;width:22%;text-align:right;font-size:9.5pt;white-space:nowrap;"><strong>${value}</strong> (${pct}%)</td>
      </tr>`;
}

export function buildReportHtmlDocument({
    stats,
    rekapRows,
    rekapTotals,
    conclusions,
    exportYear,
    activeWilayahLabel,
    recordedNotes,
    preset = 'sidang',
    maskIds = true,
}) {
    const printedAt = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
    const total = stats.total || 0;
    const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
    const totalBaptis = stats.baptis.baptisSaja + stats.baptis.sidi;
    const identitasLabel = maskIds ? 'Dimasking' : 'Penuh';
    const presetLabel = String(preset || 'sidang').toUpperCase();

    const rowsHtml = rekapRows
        .map(
            (r) => `<tr>
                <td>${escapeHtml(r.Wilayah)}</td>
                <td style="text-align:right;">${r.KK}</td>
                <td style="text-align:right;"><strong>${r.Jiwa}</strong></td>
                <td style="text-align:right;">${r.Pria}</td>
                <td style="text-align:right;">${r.Wanita}</td>
                <td style="text-align:right;">${r.Tetap_GKJ}</td>
                <td style="text-align:right;">${r.Simpatisan}</td>
                <td style="text-align:right;">${r.Sudah_Baptis}</td>
                <td style="text-align:right;">${r.Sudah_Sidi}</td>
            </tr>`
        )
        .join('');

    const bulletsHtml = conclusions
        .map((c) => `<li style="margin-bottom:5px;line-height:1.45;">${escapeHtml(c)}</li>`)
        .join('');

    const usiaRows = [
        buildBarRowHtml('Anak', stats.usia.anak, total, '#bf360c'),
        buildBarRowHtml('Remaja', stats.usia.remaja, total, '#8f2607'),
        buildBarRowHtml('Pemuda', stats.usia.pemuda, total, '#b45309'),
        buildBarRowHtml('Dewasa', stats.usia.dewasa, total, '#4b3b34'),
        buildBarRowHtml('Lansia', stats.usia.lansia, total, '#7c6f64'),
    ].join('');

    const wilayahBarRows = (stats.wilayahItems || [])
        .map((item) => buildBarRowHtml(item.label, item.value, total, item.color || '#bf360c'))
        .join('');

    const aktifRows = [
        buildBarRowHtml('Aktif', stats.aktif, total, '#1b6b3a'),
        buildBarRowHtml('Pasif / Lainnya', stats.pasif, total, '#d97706'),
    ].join('');

    const keanggotaanRows = [
        buildBarRowHtml('Tetap GKJ', stats.tetap, total, '#bf360c'),
        buildBarRowHtml('Simpatisan', stats.simpatisan, total, '#6e473b'),
    ].join('');

    const sakramenRows = [
        buildBarRowHtml('Sudah Baptis & Sidi', stats.baptis.sidi, total, '#1b6b3a'),
        buildBarRowHtml('Baptis Saja', stats.baptis.baptisSaja, total, '#b45309'),
        buildBarRowHtml('Belum Baptis', stats.baptis.belum, total, '#9ca3af'),
    ].join('');

    return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      lang="id">
<head>
<meta charset="utf-8">
<title>Laporan Pendataan &amp; Perhitungan Jemaat GKJ Kotagede (${escapeHtml(exportYear)})</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body {
    font-family: Arial, Helvetica, sans-serif;
    color: #1f2937;
    margin: 0;
    padding: 0;
    font-size: 10pt;
    line-height: 1.45;
  }
  h2 {
    font-size: 11.5pt;
    color: #7c2d12;
    margin: 14px 0 6px;
    border-bottom: 1.5px solid #c2410c;
    padding-bottom: 3px;
    text-transform: uppercase;
  }
  .kop-table { width: 100%; border-collapse: collapse; border-bottom: 2px solid #9a3412; margin-bottom: 10px; }
  .kop-kicker { font-size: 8.5pt; font-weight: 700; color: #8f2607; text-transform: uppercase; letter-spacing: 0.4px; }
  .kop-title { font-size: 15pt; font-weight: 700; color: #111827; margin: 2px 0 4px; }
  .kop-meta { font-size: 9pt; color: #4b5563; }
  .badge {
    display: inline-block;
    background: #fef3c7;
    color: #92400e;
    border: 1px solid #f59e0b;
    padding: 4px 8px;
    font-size: 8.5pt;
    font-weight: 700;
    white-space: nowrap;
  }
  .kpi-table { width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 4px -6px 8px; }
  .kpi-cell {
    border: 1px solid #d6d3d1;
    background: #fafaf9;
    padding: 7px 8px;
    vertical-align: top;
    width: 20%;
  }
  .kpi-label { font-size: 8pt; color: #57534e; display: block; margin-bottom: 2px; }
  .kpi-val { font-size: 12pt; font-weight: 700; color: #1c1917; }
  .chart-box { width: 100%; border-collapse: collapse; border: 1px solid #d6d3d1; margin-bottom: 8px; }
  .chart-title { background: #f5f2ed; font-weight: 700; font-size: 9.5pt; color: #292524; padding: 5px 8px; border-bottom: 1px solid #d6d3d1; }
  table.data { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 9.5pt; }
  table.data th, table.data td { border: 1px solid #d1d5db; padding: 5px 6px; }
  table.data th { background: #f3efe8; text-align: left; font-weight: 700; }
  tfoot tr { background: #fef3c7; font-weight: 700; }
  .notes { border: 1px solid #d6d3d1; background: #fafaf9; padding: 9px 11px; font-size: 9.5pt; }
  .sign-table { width: 100%; border-collapse: collapse; margin-top: 18px; }
  .sign-table td { width: 50%; vertical-align: top; padding: 6px 10px; font-size: 9.5pt; }
  .sign-line { height: 52px; }
</style>
</head>
<body>
  <table class="kop-table">
    <tr>
      <td style="padding-bottom:8px;vertical-align:top;">
        <div class="kop-kicker">Gereja Kristen Jawa Kotagede (GKJKG)</div>
        <div class="kop-title">Laporan Pendataan &amp; Perhitungan Jemaat Tahun ${escapeHtml(exportYear)}</div>
        <div class="kop-meta">
          Preset: <strong>${escapeHtml(presetLabel)}</strong> &middot;
          Wilayah: <strong>${escapeHtml(activeWilayahLabel)}</strong> &middot;
          Identitas: <strong>${escapeHtml(identitasLabel)}</strong> &middot;
          Dicetak: ${escapeHtml(printedAt)}
        </div>
      </td>
      <td style="padding-bottom:8px;vertical-align:top;text-align:right;">
        <span class="badge">Cut-off 31 Des ${escapeHtml(exportYear)}</span>
      </td>
    </tr>
  </table>

  <h2>1. Ringkasan Angka Utama</h2>
  <table class="kpi-table">
    <tr>
      <td class="kpi-cell"><span class="kpi-label">Total Jiwa</span><span class="kpi-val">${stats.total}</span></td>
      <td class="kpi-cell"><span class="kpi-label">Kartu Keluarga</span><span class="kpi-val">${stats.kk}</span></td>
      <td class="kpi-cell"><span class="kpi-label">Laki-laki / Perempuan</span><span class="kpi-val">${stats.pria} / ${stats.wanita}</span></td>
      <td class="kpi-cell"><span class="kpi-label">Tetap GKJ / Simpatisan</span><span class="kpi-val">${stats.tetap} / ${stats.simpatisan}</span></td>
      <td class="kpi-cell"><span class="kpi-label">Baptis / Sidi</span><span class="kpi-val">${totalBaptis} (${pct(totalBaptis)}%) / ${stats.baptis.sidi} (${pct(stats.baptis.sidi)}%)</span></td>
    </tr>
  </table>

  <h2>2. Kesimpulan &amp; Evaluasi Data</h2>
  <ul style="margin:4px 0 10px 18px;padding:0;">${bulletsHtml}</ul>

  <h2>3. Grafik Perhitungan Jemaat (Ringkasan Visual)</h2>
  <table class="chart-box">
    <tr><td class="chart-title">Kelompok Usia Jemaat</td></tr>
    <tr><td><table width="100%" cellspacing="0" cellpadding="0">${usiaRows}</table></td></tr>
  </table>
  <table class="chart-box">
    <tr><td class="chart-title">Keaktifan Jemaat</td></tr>
    <tr><td><table width="100%" cellspacing="0" cellpadding="0">${aktifRows}</table></td></tr>
  </table>
  <table class="chart-box">
    <tr><td class="chart-title">Status Keanggotaan</td></tr>
    <tr><td><table width="100%" cellspacing="0" cellpadding="0">${keanggotaanRows}</table></td></tr>
  </table>
  <table class="chart-box">
    <tr><td class="chart-title">Sebaran per Wilayah</td></tr>
    <tr><td><table width="100%" cellspacing="0" cellpadding="0">${wilayahBarRows}</table></td></tr>
  </table>
  <table class="chart-box">
    <tr><td class="chart-title">Rincian Sakramen</td></tr>
    <tr><td><table width="100%" cellspacing="0" cellpadding="0">${sakramenRows}</table></td></tr>
  </table>

  <h2>4. Tabel Rekapitulasi Wilayah</h2>
  <table class="data">
    <thead>
      <tr>
        <th>Wilayah</th><th>KK</th><th>Total Jemaat</th><th>L</th><th>P</th>
        <th>Tetap GKJ</th><th>Simpatisan</th><th>Baptis</th><th>Sidi</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td>Total Jemaat</td>
        <td style="text-align:right;">${rekapTotals.KK}</td>
        <td style="text-align:right;">${rekapTotals.Jiwa}</td>
        <td style="text-align:right;">${rekapTotals.Pria}</td>
        <td style="text-align:right;">${rekapTotals.Wanita}</td>
        <td style="text-align:right;">${rekapTotals.Tetap_GKJ}</td>
        <td style="text-align:right;">${rekapTotals.Simpatisan}</td>
        <td style="text-align:right;">${rekapTotals.Sudah_Baptis}</td>
        <td style="text-align:right;">${rekapTotals.Sudah_Sidi}</td>
      </tr>
    </tfoot>
  </table>

  <h2>5. Informasi Tercatat &amp; Pengesahan</h2>
  <div class="notes">${escapeHtml(recordedNotes)}</div>
  <table class="sign-table">
    <tr>
      <td>
        <div>Disusun oleh,</div>
        <div class="sign-line"></div>
        <strong>Super Admin Pendataan</strong>
      </td>
      <td>
        <div>Diperiksa oleh,</div>
        <div class="sign-line"></div>
        <strong>Majelis / Bidang terkait</strong>
      </td>
    </tr>
  </table>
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

export function printSuperAdminReviewNode(node, title = 'Laporan Pendataan & Perhitungan Jemaat') {
    if (!node) return 'fallback';

    const printWin = window.open('', '_blank', 'width=1024,height=760');
    if (!printWin) {
        window.print();
        return 'fallback';
    }

    const stylesHtml = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
        .map((el) => el.outerHTML)
        .join('\n');

    const clone = node.cloneNode(true);
    clone.querySelectorAll('.no-print').forEach((el) => el.remove());

    const sourceTextarea = node.querySelector('textarea.sas-textarea');
    const clonedNotes = clone.querySelector('.sas-recorded-text');
    if (sourceTextarea && clonedNotes) {
        clonedNotes.textContent = sourceTextarea.value;
    }

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
${stylesHtml}
<style>
  @page { size: A4 portrait; margin: 10mm; }
  body { background: #ffffff !important; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sas-review-sheet {
    max-height: none !important;
    overflow: visible !important;
    padding: 0 !important;
    border: none !important;
    box-shadow: none !important;
  }
  .sas-report-section { break-inside: avoid; page-break-inside: avoid; }
</style>
</head>
<body>
  <div class="sas-review-sheet">${clone.innerHTML}</div>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
        try { printWin.print(); } catch { window.print(); }
    }, 350);
    return 'popup';
}

