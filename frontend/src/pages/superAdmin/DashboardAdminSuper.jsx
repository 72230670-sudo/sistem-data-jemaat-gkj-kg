import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import GkjLogo from '../../components/common/GkjLogo.jsx';
import { supabase } from '../../lib/supabaseClient';
import {
  DEFAULT_WILAYAH_1_TO_6,
  STORAGE_KEYS,
} from '../../features/superAdmin/constants/superAdminConstants';
import {
  maskId,
  normalizeText,
  reindexSortOrder,
} from '../../features/superAdmin/utils/superAdminHelpers';
import {
  buildConclusions,
  buildInitialDropdownState,
  computeStats,
  mergeWilayahList,
} from '../../features/superAdmin/utils/superAdminStats';
import {
  deleteSuperAdminJemaat,
  fetchSuperAdminMasterData,
  keluargaService,
  saveSuperAdminJemaat,
} from '../../services/superAdmin/jemaatService';
import {
  deleteDropdownOption,
  insertDropdownOption,
  insertWilayah,
  renameDropdownOption,
  setDropdownOptionActive,
  setWilayahActive,
} from '../../services/superAdmin/masterConfigService';
import {
  buildReportHtmlDocument,
  downloadSuperAdminDocs,
  exportSuperAdminCSV,
  exportSuperAdminExcel,
  printSuperAdminReviewNode,
} from '../../services/superAdmin/reportService';
import DaftarJemaatView from '../../features/superAdmin/components/DaftarJemaatView';
import DataKeluargaView from '../../features/superAdmin/components/DataKeluargaView';
import GroupedExportBar from '../../features/superAdmin/components/GroupedExportBar';
import JemaatFormModal from '../../features/superAdmin/components/JemaatFormModal';
import KelolaDropdownView from '../../features/superAdmin/components/KelolaDropdownView';
import KelolaRoleView from '../../features/superAdmin/components/KelolaRoleView';
import KelolaWilayahView from '../../features/superAdmin/components/KelolaWilayahView';
import MemberDetailModal from '../../features/superAdmin/components/MemberDetailModal';
import ReportReviewModal from '../../features/superAdmin/components/ReportReviewModal';
import StatistikJemaatView from '../../features/superAdmin/components/StatistikJemaatView';
import './DashboardAdminSuper.css';

export default function DashboardAdminSuper() {
  const navigate = useNavigate();
  const [data, setData] = useState({ members: [], families: [] });
  const [wilayahOptions, setWilayahOptions] = useState(() => mergeWilayahList([], DEFAULT_WILAYAH_1_TO_6));
  const [dropdownOptions, setDropdownOptions] = useState(() => buildInitialDropdownState());
  const [loading, setLoading] = useState(true);
  const [activeMenu, setActiveMenu] = useState('dashboard');
  const [exportYear, setExportYear] = useState('2026');
  const [exportWilayah, setExportWilayah] = useState('Semua');
  const [exportPreset, setExportPreset] = useState('sidang');
  const [maskIds, setMaskIds] = useState(true);
  const [reviewModal, setReviewModal] = useState({ open: false, mode: 'pdf' });
  const [recordedNotes, setRecordedNotes] = useState(
    'Data dicatat berdasarkan rekap pendataan jemaat GKJ Kotagede per cut-off akhir tahun. Verifikasi lanjutan mutasi/atestasi dan kelengkapan baris gerejawi dilakukan bersama koordinator wilayah.'
  );
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [defaultKkForModal, setDefaultKkForModal] = useState({ no_kk: '', id_wil: '' });
  const [viewingMember, setViewingMember] = useState(null);
  const [deletingMember, setDeletingMember] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => () => { if (toastTimerRef.current) clearTimeout(toastTimerRef.current); }, []);

  const persistDropdownsLocal = useCallback((nextState) => {
    try { localStorage.setItem(STORAGE_KEYS.dropdowns, JSON.stringify(nextState)); } catch { /* ignore */ }
  }, []);

  const fetchMasterData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSuperAdminMasterData();
      setWilayahOptions(res.wilayahOptions);
      setData({ families: res.families, members: res.members });
    } catch (err) {
      showToast(err.message || 'Gagal memuat data dari Supabase.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchMasterData(); }, [fetchMasterData]);

  const handleAddDropdownOption = useCallback(async (category, label, isActive) => {
    const prevState = dropdownOptions;
    const current = prevState[category] || [];
    const nextOrder = current.reduce((max, item) => Math.max(max, item.sort_order || 0), 0) + 1;
    const updated = {
      ...prevState,
      [category]: reindexSortOrder([
        ...current,
        { id: `${category}-${Date.now()}`, category, label, sort_order: nextOrder, is_active: isActive },
      ]),
    };

    setDropdownOptions(updated);
    persistDropdownsLocal(updated);

    try {
      await insertDropdownOption({ category, label, sortOrder: nextOrder, isActive });
      showToast(`Opsi "${label}" ditambahkan.`);
    } catch (err) {
      setDropdownOptions(prevState);
      persistDropdownsLocal(prevState);
      showToast(err.message || 'Gagal menyimpan opsi dropdown ke server.', 'error');
    }
  }, [dropdownOptions, persistDropdownsLocal, showToast]);

  const handleRenameDropdownOption = useCallback(async (category, optionId, nextLabel) => {
    const prevState = dropdownOptions;
    const current = prevState[category] || [];
    if (current.some((opt) => opt.id !== optionId && normalizeText(opt.label) === normalizeText(nextLabel))) {
      showToast(`Opsi "${nextLabel}" sudah ada di kategori ini.`, 'error');
      return;
    }

    const target = current.find((opt) => opt.id === optionId);
    if (!target) return;

    const updated = {
      ...prevState,
      [category]: current.map((opt) => (opt.id === optionId ? { ...opt, label: nextLabel } : opt)),
    };

    setDropdownOptions(updated);
    persistDropdownsLocal(updated);

    try {
      await renameDropdownOption({ category, oldLabel: target.label, nextLabel });
      showToast(`Opsi diubah menjadi "${nextLabel}".`);
    } catch (err) {
      setDropdownOptions(prevState);
      persistDropdownsLocal(prevState);
      showToast(err.message || 'Gagal mengubah opsi dropdown di server.', 'error');
    }
  }, [dropdownOptions, persistDropdownsLocal, showToast]);

  const handleToggleDropdownOption = useCallback(async (category, optionId) => {
    const prevState = dropdownOptions;
    const current = prevState[category] || [];
    const target = current.find((opt) => opt.id === optionId);
    if (!target) return;

    const nextActive = !target.is_active;
    const updated = {
      ...prevState,
      [category]: current.map((opt) => (opt.id === optionId ? { ...opt, is_active: nextActive } : opt)),
    };

    setDropdownOptions(updated);
    persistDropdownsLocal(updated);

    try {
      await setDropdownOptionActive({ category, label: target.label, isActive: nextActive });
    } catch (err) {
      setDropdownOptions(prevState);
      persistDropdownsLocal(prevState);
      showToast(err.message || 'Gagal memperbarui status opsi dropdown.', 'error');
    }
  }, [dropdownOptions, persistDropdownsLocal, showToast]);

  const handleDeleteDropdownOption = useCallback(async (category, optionId) => {
    const prevState = dropdownOptions;
    const current = prevState[category] || [];
    const removed = current.find((opt) => opt.id === optionId);
    if (!removed) return;

    const updated = {
      ...prevState,
      [category]: reindexSortOrder(current.filter((opt) => opt.id !== optionId)),
    };

    setDropdownOptions(updated);
    persistDropdownsLocal(updated);

    try {
      await deleteDropdownOption({ category, label: removed.label });
      showToast(`Opsi "${removed.label}" dihapus.`);
    } catch (err) {
      setDropdownOptions(prevState);
      persistDropdownsLocal(prevState);
      showToast(err.message || 'Gagal menghapus opsi dropdown di server.', 'error');
    }
  }, [dropdownOptions, persistDropdownsLocal, showToast]);

  const activeWilayahLabel = useMemo(() => {
    if (exportWilayah === 'Semua') return 'Semua Wilayah';
    return wilayahOptions.find((w) => String(w.id_wil) === String(exportWilayah))?.nama_wilayah || `Wilayah ${exportWilayah}`;
  }, [exportWilayah, wilayahOptions]);

  const scopedData = useMemo(() => {
    const members = exportWilayah === 'Semua' ? data.members : data.members.filter((m) => String(m.id_wil) === String(exportWilayah));
    const kkSet = new Set(members.map((m) => m.no_kk).filter(Boolean));
    const families = exportWilayah === 'Semua' ? data.families : data.families.filter((f) => kkSet.has(f.no_kk));
    return { members, families };
  }, [data, exportWilayah]);

  const stats = useMemo(
    () => computeStats(scopedData.members, scopedData.families, wilayahOptions),
    [scopedData, wilayahOptions]
  );

  const rekapRows = useMemo(() => wilayahOptions
    .filter((w) => exportWilayah === 'Semua' || String(w.id_wil) === String(exportWilayah))
    .map((w) => {
      const wMembers = data.members.filter((m) => String(m.id_wil) === String(w.id_wil));
      const simpatisan = wMembers.filter((m) => String(m.status_jemaat || '').toLowerCase() === 'simpatisan').length;
      return {
        Tahun_Cutoff: exportYear, Wilayah: w.nama_wilayah,
        KK: new Set(wMembers.map((m) => m.no_kk).filter(Boolean)).size,
        Jiwa: wMembers.length,
        Pria: wMembers.filter((m) => ['laki-laki', 'l', 'pria'].includes(String(m.jenis_kelamin || '').toLowerCase())).length,
        Wanita: wMembers.filter((m) => ['perempuan', 'p', 'wanita'].includes(String(m.jenis_kelamin || '').toLowerCase())).length,
        Tetap_GKJ: Math.max(wMembers.length - simpatisan, 0), Simpatisan: simpatisan,
        Sudah_Baptis: wMembers.filter((m) => (m.gerejawi?.status_baptis) || Boolean(m.gerejawi?.tgl_baptis)).length,
        Sudah_Sidi: wMembers.filter((m) => (m.gerejawi?.status_sidi) || Boolean(m.gerejawi?.tgl_sidi)).length,
      };
    }), [wilayahOptions, exportWilayah, exportYear, data.members]);

  const rekapTotals = useMemo(() => rekapRows.reduce((acc, r) => ({
    KK: acc.KK + r.KK, Jiwa: acc.Jiwa + r.Jiwa, Pria: acc.Pria + r.Pria, Wanita: acc.Wanita + r.Wanita,
    Tetap_GKJ: acc.Tetap_GKJ + r.Tetap_GKJ, Simpatisan: acc.Simpatisan + r.Simpatisan,
    Sudah_Baptis: acc.Sudah_Baptis + r.Sudah_Baptis, Sudah_Sidi: acc.Sudah_Sidi + r.Sudah_Sidi,
  }), { KK: 0, Jiwa: 0, Pria: 0, Wanita: 0, Tetap_GKJ: 0, Simpatisan: 0, Sudah_Baptis: 0, Sudah_Sidi: 0 }), [rekapRows]);

  const conclusions = useMemo(() => buildConclusions(stats, rekapRows), [stats, rekapRows]);

  const nominatifRows = useMemo(() => scopedData.members.map((m) => ({
    Tahun_Cutoff: exportYear, Wilayah: m.nama_wilayah,
    NIK: maskIds ? maskId(m.nik) : m.nik, No_KK: maskIds ? maskId(m.no_kk) : (m.no_kk || ''),
    Nama_Lengkap: m.nama_lengkap, Jenis_Kelamin: m.jenis_kelamin || '', Usia: calculateAgeSafe(m.tgl_lhr),
    Status_Jemaat: m.status_jemaat || '', Keaktifan: m.gerejawi?.status_keaktifan || '',
    Baptis: (m.gerejawi?.status_baptis) || Boolean(m.gerejawi?.tgl_baptis) ? 'Ya' : 'Tidak',
    Sidi: (m.gerejawi?.status_sidi) || Boolean(m.gerejawi?.tgl_sidi) ? 'Ya' : 'Tidak',
    Pendidikan: m.pendidikan?.pendidikan_terakhir || '', Pekerjaan: m.pekerjaan?.pekerjaan || '',
  })), [scopedData.members, exportYear, maskIds]);

  const reportHtml = useMemo(() => buildReportHtmlDocument({
    stats,
    rekapRows,
    rekapTotals,
    conclusions,
    exportYear,
    activeWilayahLabel,
    recordedNotes,
    preset: exportPreset,
    maskIds,
  }), [stats, rekapRows, rekapTotals, conclusions, exportYear, activeWilayahLabel, recordedNotes, exportPreset, maskIds]);

  const handleSaveJemaat = async (payload, oldNik = null, photoFile = null) => {
    await saveSuperAdminJemaat({
      payload,
      oldNik,
      photoFile,
      previousPhotoPath: editingMember?.foto_path || '',
    });
    await fetchMasterData();
    showToast(oldNik ? `Data ${payload.nama_lengkap} diperbarui.` : `Data ${payload.nama_lengkap} ditambahkan.`);
    setEditingMember(null);
    setDefaultKkForModal({ no_kk: '', id_wil: '' });
    setFormModalOpen(false);
  };

  return (
    <div className={`sas-root ${reviewModal.open ? 'is-reviewing' : ''}`}>
      <aside className="sas-sidebar no-print" aria-label="Navigasi Super Admin">
        <div className="sas-brand"><GkjLogo size={38} /><div><strong>GKJ KOTAGEDE</strong><span>Master Data Jemaat</span></div></div>
        <nav className="sas-nav">
          <button type="button" className={`sas-nav-btn ${activeMenu === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveMenu('dashboard')}><span>Rekap &amp; Grafik</span><small>5</small></button>
          <button type="button" className={`sas-nav-btn ${activeMenu === 'daftar' ? 'active' : ''}`} onClick={() => setActiveMenu('daftar')}><span>Data Jemaat</span><small>{scopedData.members.length}</small></button>
          <button type="button" className={`sas-nav-btn ${activeMenu === 'keluarga' ? 'active' : ''}`} onClick={() => setActiveMenu('keluarga')}><span>Kartu Keluarga</span><small>{scopedData.families.length}</small></button>
          <button type="button" className={`sas-nav-btn ${activeMenu === 'roles' ? 'active' : ''}`} onClick={() => setActiveMenu('roles')}><span>Kelola Jemaat &amp; Role</span><small>RBAC</small></button>
          <div className="sas-nav-divider">Kelola Form &amp; Wilayah</div>
          <button type="button" className={`sas-nav-btn ${activeMenu === 'dropdowns' ? 'active' : ''}`} onClick={() => setActiveMenu('dropdowns')}><span>Kelola Dropdown</span><small>+</small></button>
          <button type="button" className={`sas-nav-btn ${activeMenu === 'wilayah' ? 'active' : ''}`} onClick={() => setActiveMenu('wilayah')}><span>Kelola Wilayah</span><small>{wilayahOptions.length}</small></button>
        </nav>
        <div className="sas-sidebar-note"><strong>Akses Master Data</strong><p>Opsi yang dipakai jemaat dikunci dari hapus permanen agar data historis tidak rusak.</p></div>
        <div className="sas-sidebar-footer">
          <span className="sas-email">Super Administrator</span>
          <button type="button" className="sas-btn-logout" onClick={async () => {
            localStorage.removeItem('dummyUserSession'); localStorage.removeItem('jemaatSession');
            localStorage.removeItem(STORAGE_KEYS.localRoles); localStorage.removeItem(STORAGE_KEYS.roleLogs);
            await supabase.auth.signOut().catch(() => { });
            navigate('/login', { replace: true });
          }}>Keluar</button>
        </div>
      </aside>

      <div className="sas-main-wrap">
        <header className="sas-topbar no-print">
          <div>
            <span className="sas-kicker">Portal Eksekutif Master Data Gereja</span>
            <h1>
              {activeMenu === 'dashboard' && 'Rekap & Grafik Lintas Wilayah'}
              {activeMenu === 'daftar' && 'Master Data Jemaat'}
              {activeMenu === 'keluarga' && 'Kartu Keluarga Lintas Wilayah'}
              {activeMenu === 'roles' && 'Kelola Data Jemaat & Ubah Role'}
              {activeMenu === 'dropdowns' && 'Kelola Opsi Dropdown (Tambah Data)'}
              {activeMenu === 'wilayah' && 'Kelola Wilayah'}
            </h1>
          </div>
          <span className="sas-status-pill">Aktif · {exportYear}</span>
        </header>

        <main className="sas-container no-print">
          <GroupedExportBar
            year={exportYear} onYearChange={setExportYear} wilayahFilter={exportWilayah} onWilayahChange={setExportWilayah}
            wilayahOptions={wilayahOptions} preset={exportPreset} onPresetChange={setExportPreset}
            maskIds={maskIds} onMaskIdsChange={setMaskIds}
            onOpenDocReview={(mode) => setReviewModal({ open: true, mode })}
            onExportExcel={() => { exportSuperAdminExcel({ exportPreset, exportYear, rekapRows, rekapTotals, conclusions, recordedNotes, nominatifRows }); showToast('Ekspor Excel (.xlsx) multi-sheet diunduh.'); }}
            onExportCSV={() => { exportSuperAdminCSV({ exportPreset, exportYear, nominatifRows, rekapRows }); showToast(`Ekspor CSV (${exportPreset}) diunduh.`); }}
          />
          {loading ? <p className="sas-empty">Memuat data dari Supabase...</p> : (
            <>
              {activeMenu === 'dashboard' && <StatistikJemaatView members={scopedData.members} families={scopedData.families} wilayahOptions={wilayahOptions} wilayahLabel={activeWilayahLabel} onNotify={showToast} />}
              {activeMenu === 'daftar' && <DaftarJemaatView data={scopedData} wilayahOptions={wilayahOptions} maskIds={maskIds} onAddJemaat={() => { setEditingMember(null); setDefaultKkForModal({ no_kk: '', id_wil: '' }); setFormModalOpen(true); }} onViewJemaat={setViewingMember} onEditJemaat={(m) => { setEditingMember(m); setFormModalOpen(true); }} onDeleteJemaat={setDeletingMember} />}
              {activeMenu === 'keluarga' && (
                <DataKeluargaView
                  data={scopedData} maskIds={maskIds} onNotifyError={(msg) => showToast(msg, 'error')}
                  onAddFamily={async (fam) => { await keluargaService.add(fam); await fetchMasterData(); showToast(`KK ${fam.no_kk} ditambahkan.`); }}
                  onUpdateFamily={async (noKk, fam) => { await keluargaService.update(noKk, fam); await fetchMasterData(); showToast(`KK ${noKk} diperbarui.`); }}
                  onDeleteFamily={async (noKk) => { await keluargaService.remove(noKk); await fetchMasterData(); showToast(`KK ${noKk} dihapus.`); }}
                  onAddMemberToKk={(fam) => { setEditingMember(null); setDefaultKkForModal({ no_kk: fam.no_kk, id_wil: fam.id_wil || '' }); setFormModalOpen(true); }}
                  onViewMember={setViewingMember}
                />
              )}
              {activeMenu === 'roles' && <KelolaRoleView members={data.members} wilayahOptions={wilayahOptions} onNotify={showToast} />}
              {activeMenu === 'dropdowns' && (
                <KelolaDropdownView
                  dropdownOptions={dropdownOptions}
                  members={data.members}
                  onAddOption={handleAddDropdownOption}
                  onRenameOption={handleRenameDropdownOption}
                  onToggleOption={handleToggleDropdownOption}
                  onDeleteOption={handleDeleteDropdownOption}
                />
              )}
              {activeMenu === 'wilayah' && (
                <KelolaWilayahView
                  wilayahOptions={wilayahOptions}
                  members={data.members}
                  onAddRegion={async (newRegion) => {
                    try {
                      await insertWilayah({ idWil: newRegion.id_wil, namaWilayah: newRegion.nama_wilayah });
                      await fetchMasterData();
                      showToast(`Wilayah ${newRegion.nama_wilayah} ditambahkan.`);
                    } catch (err) {
                      setWilayahOptions((p) => mergeWilayahList([...p, newRegion], DEFAULT_WILAYAH_1_TO_6));
                      showToast(err.message || 'Gagal menyimpan wilayah ke server (disimpan lokal).', 'error');
                    }
                  }}
                  onToggleRegion={async (region) => {
                    const prevWilayah = wilayahOptions;
                    const nextActive = region.is_active === false;
                    setWilayahOptions((p) => p.map((w) => (w.id_wil === region.id_wil ? { ...w, is_active: nextActive } : w)));
                    try {
                      await setWilayahActive({ idWil: region.id_wil, isActive: nextActive });
                      showToast(`Status ${region.nama_wilayah} diubah ke ${nextActive ? 'Aktif' : 'Nonaktif'}.`);
                    } catch (err) {
                      setWilayahOptions(prevWilayah);
                      showToast(err.message || 'Gagal mengubah status wilayah di server.', 'error');
                    }
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      <ReportReviewModal
        isOpen={reviewModal.open} mode={reviewModal.mode} onModeChange={(mode) => setReviewModal((m) => ({ ...m, mode }))}
        onClose={() => setReviewModal((m) => ({ ...m, open: false }))}
        onConfirmPrintPDF={(reviewNode) => {
          const mode = printSuperAdminReviewNode(
            reviewNode,
            `Laporan Pendataan & Perhitungan Jemaat GKJ Kotagede (${exportYear})`
          );
          showToast(mode === 'popup' ? 'Jendela cetak PDF dibuka.' : 'Dialog cetak PDF dibuka.');
        }}
        onConfirmDownloadDocs={() => { downloadSuperAdminDocs(reportHtml, exportYear, exportPreset); setReviewModal((m) => ({ ...m, open: false })); showToast('Dokumen Docs (.doc) diunduh.'); }}
        year={exportYear} wilayahFilter={activeWilayahLabel} preset={exportPreset} maskIds={maskIds}
        stats={stats} rekapRows={rekapRows} rekapTotals={rekapTotals} conclusions={conclusions}
        recordedNotes={recordedNotes} onRecordedNotesChange={setRecordedNotes}
      />

      {formModalOpen && (
        <JemaatFormModal
          key={editingMember?.nik || `new-${defaultKkForModal.no_kk}-${defaultKkForModal.id_wil}`}
          isOpen={formModalOpen} initialData={editingMember} defaultNoKk={defaultKkForModal.no_kk} defaultIdWil={defaultKkForModal.id_wil}
          families={data.families} existingMembers={data.members} wilayahOptions={wilayahOptions} dropdownOptions={dropdownOptions}
          onClose={() => { setFormModalOpen(false); setEditingMember(null); }} onSave={handleSaveJemaat} onNotifyError={(msg) => showToast(msg, 'error')}
        />
      )}

      <MemberDetailModal member={viewingMember} families={data.families} maskIds={maskIds} onClose={() => setViewingMember(null)} onEditMember={(m) => { setEditingMember(m); setFormModalOpen(true); }} onNotify={showToast} />

      {deletingMember && (
        <div className="sas-modal-backdrop" onClick={() => setDeletingMember(null)}>
          <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
            <header className="sas-modal-head"><h3>Konfirmasi Hapus Data</h3><button type="button" onClick={() => setDeletingMember(null)}>x</button></header>
            <div className="sas-modal-body"><p>Hapus <strong>{deletingMember.nama_lengkap}</strong> (NIK: {maskIds ? maskId(deletingMember.nik) : deletingMember.nik})?</p></div>
            <footer className="sas-modal-foot">
              <button type="button" className="sas-btn-ghost" onClick={() => setDeletingMember(null)}>Batal</button>
              <button type="button" className="sas-btn-danger-solid" onClick={async () => {
                try { await deleteSuperAdminJemaat(deletingMember); await fetchMasterData(); showToast(`Data ${deletingMember.nama_lengkap} dihapus.`); setDeletingMember(null); }
                catch (err) { showToast(err.message || 'Gagal menghapus data.', 'error'); }
              }}>Ya, Hapus</button>
            </footer>
          </div>
        </div>
      )}

      {toast && <div className={`sas-toast ${toast.type === 'error' ? 'is-error' : ''}`}>{toast.message}</div>}
    </div>
  );
}

function calculateAgeSafe(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length < 3) return '';
  const y = Number(parts[0]), m = Number(parts[1]) - 1, d = Number(parts[2]);
  if ([y, m, d].some(Number.isNaN)) return '';
  const today = new Date();
  let age = today.getFullYear() - y;
  const diff = today.getMonth() - m;
  if (diff < 0 || (diff === 0 && today.getDate() < d)) age--;
  return age >= 0 ? age : '';
}

