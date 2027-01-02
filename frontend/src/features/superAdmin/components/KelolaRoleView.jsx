import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { EDGE_FUNCTIONS, ROLE_OPTIONS, STORAGE_KEYS, TABLES } from '../constants/superAdminConstants';
import { formatRoleBadge, isValidEmail, maskId, normalizeRole, normalizeText } from '../utils/superAdminHelpers';

export default function KelolaRoleView({ members, wilayahOptions, onNotify }) {
    const [profiles, setProfiles] = useState([]);
    const [accounts, setAccounts] = useState([]);
    const [logs, setLogs] = useState(() => {
        try { return JSON.parse(localStorage.getItem(STORAGE_KEYS.roleLogs) || '[]'); }
        catch { return []; }
    });
    const [search, setSearch] = useState('');
    const [filterAccount, setFilterAccount] = useState('all');
    const [editingAccount, setEditingAccount] = useState(null);
    const [nextRole, setNextRole] = useState('JEMAAT');
    const [accountEmail, setAccountEmail] = useState('');
    const [initialPassword, setInitialPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [forcePasswordChange, setForcePasswordChange] = useState(true);
    const [reason, setReason] = useState('');
    const [formError, setFormError] = useState('');
    const [submittingRole, setSubmittingRole] = useState(false);

    const fetchProfiles = useCallback(async () => {
        try {
            const { data: rows, error } = await supabase
                .from(TABLES.profiles)
                .select('id, email, nama_lengkap, role, id_wil, nik, must_change_password')
                .limit(300);
            if (!error && Array.isArray(rows)) setProfiles(rows);
        } catch { /* fallback */ }
    }, []);

    useEffect(() => { fetchProfiles(); }, [fetchProfiles]);

    useEffect(() => {
        let localMap = {};
        try { localMap = JSON.parse(localStorage.getItem(STORAGE_KEYS.localRoles) || '{}'); }
        catch { localMap = {}; }

        const memberByNik = new Map();
        const memberByUserId = new Map();
        (members || []).forEach((m) => {
            if (m.nik) memberByNik.set(String(m.nik), m);
            if (m.id_user) memberByUserId.set(String(m.id_user), m);
        });

        const combined = [];
        const seenIds = new Set();

        profiles.forEach((r) => {
            const id = String(r.id);
            seenIds.add(id);
            const linked = (r.nik && memberByNik.get(String(r.nik))) || memberByUserId.get(id) || null;
            const rawRole = normalizeRole(localMap[id]?.role || r.role || 'jemaat');
            combined.push({
                id, nik: r.nik || linked?.nik || '',
                nama: r.nama_lengkap || linked?.nama_lengkap || r.email || id,
                email: r.email || '', contactLabel: r.email || linked?.no_hp || `nik:${r.nik || id}`,
                id_wil: r.id_wil || linked?.id_wil || '', role: formatRoleBadge(rawRole),
                hasAuthAccount: true, mustChangePassword: Boolean(r.must_change_password),
            });
        });

        (members || []).slice(0, 120).forEach((m, idx) => {
            const linkedId = m.id_user ? String(m.id_user) : `jemaat-${m.nik}`;
            if (seenIds.has(linkedId)) return;
            seenIds.add(linkedId);
            const localOverride = localMap[linkedId] || localMap[m.nik];
            const rawRole = normalizeRole(localOverride?.role || (idx === 0 && combined.length === 0 ? 'super_admin' : 'jemaat'));
            combined.push({
                id: linkedId, nik: m.nik, nama: m.nama_lengkap, email: localOverride?.email || '',
                contactLabel: localOverride?.email || m.no_hp || `nik:${m.nik}`,
                id_wil: m.id_wil || '', role: formatRoleBadge(rawRole),
                hasAuthAccount: Boolean(m.id_user), mustChangePassword: false,
            });
        });

        setAccounts(combined);
    }, [profiles, members]);

    const superAdminCount = useMemo(() => accounts.filter((a) => normalizeRole(a.role) === 'super_admin').length, [accounts]);
    const filtered = useMemo(() => {
        const q = normalizeText(search);
        return accounts.filter((a) => {
            if (filterAccount === 'auth' && !a.hasAuthAccount) return false;
            if (filterAccount === 'no-auth' && a.hasAuthAccount) return false;
            return !q || `${a.nama} ${a.email} ${a.contactLabel} ${a.nik} ${a.role}`.toLowerCase().includes(q);
        });
    }, [accounts, search, filterAccount]);

    const wilMap = useMemo(() => Object.fromEntries(wilayahOptions.map((w) => [w.id_wil, w.nama_wilayah])), [wilayahOptions]);
    const requiresCredentials = editingAccount && normalizeRole(nextRole) !== 'jemaat' && (!editingAccount.hasAuthAccount || !editingAccount.email);
    const isBlockingDowngrade = normalizeRole(editingAccount?.role) === 'super_admin' && normalizeRole(nextRole) !== 'super_admin' && superAdminCount <= 1;

    const handleSaveRole = async (e) => {
        e.preventDefault();
        if (!editingAccount || isBlockingDowngrade) return;
        setFormError('');
        const cleanEmail = accountEmail.trim().toLowerCase();
        const targetRole = normalizeRole(nextRole) || 'jemaat';
        const targetBadge = formatRoleBadge(targetRole);

        if (requiresCredentials) {
            if (!isValidEmail(cleanEmail)) return setFormError('Masukkan alamat email yang valid.');
            if (initialPassword.length < 8) return setFormError('Password awal minimal 8 karakter.');
            if (initialPassword !== confirmPassword) return setFormError('Konfirmasi password tidak sama.');
        } else if (cleanEmail && !isValidEmail(cleanEmail)) {
            return setFormError('Format email tidak valid.');
        }

        setSubmittingRole(true);
        const oldRole = formatRoleBadge(editingAccount.role);
        try {
            let ok = false;
            let edgeMessage = '';
            if (requiresCredentials) {
                const { data: fnData, error: fnError } = await supabase.functions.invoke(EDGE_FUNCTIONS.provisionRole, {
                    body: { email: cleanEmail, password: initialPassword, role: targetRole, nama_lengkap: editingAccount.nama, full_name: editingAccount.nama, nik: editingAccount.nik || null, id_wil: editingAccount.id_wil || null, must_change_password: forcePasswordChange, reason: reason.trim() || null },
                });
                if (fnError) edgeMessage = fnError.message || 'Edge Function gagal.';
                else if (fnData?.ok === false) edgeMessage = fnData.error || 'Gagal membuat akun Auth.';
                else ok = true;
            } else if (editingAccount.hasAuthAccount) {
                const { error: updErr } = await supabase.from(TABLES.profiles).update({ role: targetRole, ...(cleanEmail ? { email: cleanEmail } : {}) }).eq('id', editingAccount.id);
                if (!updErr) ok = true;
                else edgeMessage = updErr.message;
            }

            if (ok) {
                try {
                    const localMap = JSON.parse(localStorage.getItem(STORAGE_KEYS.localRoles) || '{}');
                    localMap[editingAccount.id] = { role: targetRole, email: cleanEmail || editingAccount.email || '' };
                    localStorage.setItem(STORAGE_KEYS.localRoles, JSON.stringify(localMap));
                } catch { /* ignore */ }
                await fetchProfiles();
            }

            const newLog = { id: `role-${Date.now()}`, target: editingAccount.nama, email: cleanEmail || editingAccount.email || '-', oldRole, newRole: targetBadge, status: ok ? 'OK' : 'FAILED', reason: reason.trim() || (ok ? '-' : edgeMessage), at: new Date().toLocaleString('id-ID') };
            setLogs((prev) => {
                const updated = [newLog, ...prev].slice(0, 30);
                try { localStorage.setItem(STORAGE_KEYS.roleLogs, JSON.stringify(updated)); } catch { /* ignore */ }
                return updated;
            });

            if (ok) {
                onNotify?.(`Role ${editingAccount.nama} diperbarui menjadi ${targetBadge}.`);
                setEditingAccount(null);
            } else {
                setFormError(edgeMessage || 'Gagal memproses perubahan role.');
                onNotify?.(`Akun Auth belum dibuat (${edgeMessage}).`, 'error');
            }
        } catch (err) {
            setFormError(err?.message || 'Gagal memproses perubahan role.');
        } finally {
            setSubmittingRole(false);
        }
    };

    return (
        <section className="sas-panel">
            <header className="sas-panel-head">
                <div><h2>Kelola Jemaat &amp; Ubah Role</h2><p>Aktivasi akun admin diproses melalui Edge Function <code>{EDGE_FUNCTIONS.provisionRole}</code>.</p></div>
                <div className="sas-filters no-print">
                    <div className="sas-seg-group">
                        <button type="button" className={`sas-seg-btn ${filterAccount === 'all' ? 'active' : ''}`} onClick={() => setFilterAccount('all')}>Semua</button>
                        <button type="button" className={`sas-seg-btn ${filterAccount === 'auth' ? 'active' : ''}`} onClick={() => setFilterAccount('auth')}>Punya Akun</button>
                        <button type="button" className={`sas-seg-btn ${filterAccount === 'no-auth' ? 'active' : ''}`} onClick={() => setFilterAccount('no-auth')}>Belum Punya Akun</button>
                    </div>
                    <input type="search" className="sas-search" placeholder="Cari nama, email, NIK, atau role..." value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
            </header>

            <div className="sas-table-wrap">
                <table className="sas-table">
                    <thead><tr><th>Nama / Akun</th><th>Email / Kontak</th><th>Wilayah</th><th>Status Login</th><th>Role Saat Ini</th><th className="no-print">Aksi</th></tr></thead>
                    <tbody>
                        {filtered.map((acc) => (
                            <tr key={acc.id}>
                                <td><strong>{acc.nama}</strong>{acc.nik && <small>NIK: {maskId(acc.nik)}</small>}</td>
                                <td>{acc.email || acc.contactLabel}</td>
                                <td>{wilMap[acc.id_wil] || '-'}</td>
                                <td><span className="sas-badge">{acc.hasAuthAccount ? 'Akun Auth Aktif' : 'Belum Punya Akun'}</span></td>
                                <td><span className="sas-badge">{acc.role}</span></td>
                                <td className="no-print">
                                    <button type="button" className="sas-btn-soft" onClick={() => { setEditingAccount(acc); setNextRole(formatRoleBadge(acc.role)); setAccountEmail(acc.email || ''); setInitialPassword(''); setConfirmPassword(''); setForcePasswordChange(true); setReason(''); setFormError(''); }}>
                                        {acc.hasAuthAccount ? 'Ubah Role' : 'Aktivasi & Role'}
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {logs.length > 0 && (
                <div style={{ marginTop: 18 }}>
                    <h3>Riwayat Perubahan &amp; Aktivasi Role</h3>
                    <div className="sas-table-wrap">
                        <table className="sas-table">
                            <thead><tr><th>Waktu</th><th>Akun</th><th>Email</th><th>Perubahan</th><th>Status</th><th>Catatan</th></tr></thead>
                            <tbody>{logs.map((l) => <tr key={l.id}><td>{l.at}</td><td>{l.target}</td><td>{l.email || '-'}</td><td>{l.oldRole} → {l.newRole}</td><td><span className="sas-badge">{l.status}</span></td><td>{l.reason}</td></tr>)}</tbody>
                        </table>
                    </div>
                </div>
            )}

            {editingAccount && (
                <div className="sas-modal-backdrop" onClick={() => setEditingAccount(null)}>
                    <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
                        <header className="sas-modal-head"><h3>{requiresCredentials ? 'Aktivasi Akun & Ubah Role' : 'Ubah Role'} — {editingAccount.nama}</h3><button type="button" onClick={() => setEditingAccount(null)}>x</button></header>
                        <form onSubmit={handleSaveRole}>
                            <div className="sas-modal-body">
                                <label className="sas-field"><span>Role Baru</span><select className="sas-input" value={nextRole} onChange={(e) => setNextRole(e.target.value)}>{ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
                                {(requiresCredentials || editingAccount.hasAuthAccount) && (
                                    <label className="sas-field"><span>Email Login</span><input type="email" className="sas-input" required={Boolean(requiresCredentials)} value={accountEmail} onChange={(e) => setAccountEmail(e.target.value)} /></label>
                                )}
                                {requiresCredentials && (
                                    <>
                                        <label className="sas-field"><span>Password Awal *</span><input type="password" className="sas-input" required minLength={8} value={initialPassword} onChange={(e) => setInitialPassword(e.target.value)} /></label>
                                        <label className="sas-field"><span>Konfirmasi Password Awal *</span><input type="password" className="sas-input" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></label>
                                        <label className="sas-check"><input type="checkbox" checked={forcePasswordChange} onChange={(e) => setForcePasswordChange(e.target.checked)} />Wajib ganti password saat login pertama</label>
                                    </>
                                )}
                                <label className="sas-field"><span>Catatan Audit</span><input className="sas-input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                                {formError && <div className="sas-alert-warn">{formError}</div>}
                                {isBlockingDowngrade && <div className="sas-alert-warn">Tidak bisa menurunkan SUPER_ADMIN terakhir.</div>}
                            </div>
                            <footer className="sas-modal-foot">
                                <button type="button" className="sas-btn-ghost" disabled={submittingRole} onClick={() => setEditingAccount(null)}>Batal</button>
                                <button type="submit" className="sas-btn-primary" disabled={isBlockingDowngrade || submittingRole}>{submittingRole ? 'Memproses...' : 'Simpan Role'}</button>
                            </footer>
                        </form>
                    </div>
                </div>
            )}
        </section>
    );
}
