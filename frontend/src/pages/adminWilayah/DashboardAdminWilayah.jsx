import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import GkjLogo from '../../components/common/GkjLogo.jsx';
import { supabase } from '../../lib/supabaseClient';
import './DashboardAdminWilayah.css';

const NAMA_BULAN = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const ALLOWED_WILAYAH_STATUS = ['Aktif', 'Pasif', 'Tidak Aktif', 'Simpatisan'];
const FOTO_BUCKET = 'jemaat-foto';
const MAX_FOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_FOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const ICON_PATHS = {
    info: 'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
};

const PHOTO_MIME_TO_EXT = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

function resolveMemberPhotoUrl(row) {
    if (!row) return '';
    if (row.foto_url && /^https?:\/\//i.test(row.foto_url)) return row.foto_url;
    const rawPath = row.foto_path || row.foto || row.foto_url || '';
    if (!rawPath) return '';
    if (/^https?:\/\//i.test(rawPath)) return rawPath;
    const { data } = supabase.storage.from(FOTO_BUCKET).getPublicUrl(rawPath);
    return data?.publicUrl || '';
}

function extractStoragePhotoPath(row) {
    if (!row) return '';
    if (row.foto_path) return String(row.foto_path);
    if (row.foto && !/^https?:\/\//i.test(String(row.foto))) return String(row.foto);
    return '';
}

function SaveConfirmModal({ open, mode, payload, onCancel, onConfirm, busy }) {
    if (!open) return null;
    return (
        <div className="daw-modal-backdrop" role="dialog" aria-modal="true" aria-label="Konfirmasi Simpan Data Jemaat">
            <div className="daw-modal daw-modal--sm">
                <div className="daw-modal-head">
                    <h3>{mode === 'edit' ? 'Konfirmasi Perubahan Data Jemaat' : 'Konfirmasi Tambah Data Jemaat'}</h3>
                    <button type="button" className="daw-icon-btn" onClick={onCancel} disabled={busy} aria-label="Tutup">×</button>
                </div>
                <div className="daw-modal-body">
                    <p className="daw-muted">
                        Pastikan data berikut sudah sesuai sebelum disimpan ke database:
                    </p>
                    <div className="daw-detail-grid" style={{ marginTop: 12 }}>
                        <div><strong>Nama Lengkap:</strong> {payload?.nama_lengkap || '-'}</div>
                        <div><strong>NIK:</strong> {payload?.nik || '-'}</div>
                        <div><strong>No. KK:</strong> {payload?.no_kk || '-'}</div>
                        <div><strong>Wilayah:</strong> {payload?.id_wil ?? '-'}</div>
                    </div>
                </div>
                <div className="daw-modal-foot">
                    <button type="button" className="daw-btn daw-btn--ghost" onClick={onCancel} disabled={busy}>Batal</button>
                    <button type="button" className="daw-btn daw-btn--primary" onClick={onConfirm} disabled={busy}>
                        {busy ? 'Menyimpan...' : 'Ya, Simpan Data'}
                    </button>
                </div>
            </div>
        </div>
    );
}


function normalizeRole(role) {
    return String(role || '')
        .trim()
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .toLowerCase();
}

function isAdminWilayahRole(role) {
    const r = normalizeRole(role);
    return r === 'admin_wilayah' || r === 'adminwilayah';
}

function isSuperAdminRole(role) {
    const r = normalizeRole(role);
    return r === 'super_admin' || r === 'superadmin';
}

function parseDateParts(dateStr) {
    if (!dateStr) return null;
    const parts = String(dateStr).split('-');
    if (parts.length < 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
    return { year, month, day };
}

function formatTanggalIndo(dateStr) {
    const p = parseDateParts(dateStr);
    if (!p) return '-';
    return `${p.day} ${NAMA_BULAN[p.month - 1] || p.month} ${p.year}`;
}

function maskIdentifier(val, enabled) {
    const raw = String(val || '');
    if (!enabled || raw.length <= 4) return raw || '-';
    return `•••${raw.slice(-4)}`;
}

function validateFotoFile(file) {
    if (!file) return null;
    if (!ALLOWED_FOTO_TYPES.has(file.type)) {
        return 'Format foto harus JPG, PNG, atau WEBP.';
    }
    if (file.size > MAX_FOTO_BYTES) {
        return 'Ukuran foto maksimal 2 MB.';
    }
    return null;
}

function suggestNextKkNumber(existingKkList, idWil) {
    const validNos = (existingKkList || [])
        .map((k) => String(k?.no_kk || '').trim())
        .filter((n) => n && n !== '-');

    if (validNos.length === 0) {
        const fallback = idWil ? `W${idWil}-0001` : 'KK-0001';
        return { last: '-', next: fallback };
    }

    const prefixed = validNos
        .map((n) => {
            const m = n.match(/^(.*?)(\d+)$/);
            if (!m) return null;
            return { prefix: m[1], digits: m[2], num: parseInt(m[2], 10) };
        })
        .filter(Boolean);

    if (prefixed.length > 0) {
        prefixed.sort((a, b) => b.num - a.num);
        const top = prefixed[0];
        const nextNum = String(top.num + 1).padStart(top.digits.length, '0');
        return {
            last: top.prefix + top.digits,
            next: `${top.prefix}${nextNum}`,
        };
    }

    return { last: validNos[0], next: `${validNos[0]}-1` };
}

function suggestNextNik(jemaatList) {
    const nums = (jemaatList || [])
        .map((j) => String(j?.nik || '').replace(/\D/g, ''))
        .filter((n) => n.length >= 6);

    if (nums.length === 0) return { last: '-', next: '2026010001' };
    nums.sort((a, b) => (BigInt(b) > BigInt(a) ? 1 : -1));
    const last = nums[0];
    const next = (BigInt(last) + 1n).toString().padStart(last.length, '0');
    return { last, next };
}

function Icon({ name, size = 16 }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d={ICON_PATHS[name] || ICON_PATHS.info} />
        </svg>
    );
}

function normalizeWaPhone(rawPhone) {
    if (!rawPhone) return '';
    const digits = String(rawPhone).replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('62')) return digits;
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    return `62${digits}`;
}

function buildWaUrl(phone, message) {
    const waPhone = normalizeWaPhone(phone);
    const encoded = encodeURIComponent(message);
    return waPhone
        ? `https://wa.me/${waPhone}?text=${encoded}`
        : `https://wa.me/?text=${encoded}`;
}

function DonutChart({ title, subtitle, totalLabel, totalRef, segments }) {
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

function ColumnBarChart({ title, subtitle, items, totalRef }) {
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

function SakramenBreakdownCard({ total, belum, baptisSaja, sidi }) {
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

const JEMAAT_TABS = ['Identitas', 'Keluarga', 'Gerejawi', 'Pendidikan, Kerja & Bakat'];
const EDIT_JEMAAT_TABS = ['Identitas', 'Keluarga & Status', 'Gerejawi'];

const EMPTY_JEMAAT_FORM = {
    nik: '',
    no_kk: '',
    hubungan_kk: 'Anggota Keluarga',
    nama_lengkap: '',
    jenis_kelamin: 'Laki-laki',
    tmpt_lhr: '',
    tgl_lhr: '',
    gol_darah: '',
    no_hp: '',
    status_jemaat: 'Aktif',
    status_baptis: false,
    tgl_baptis: '',
    status_sidi: false,
    tgl_sidi: '',
    tgl_pernikahan: '',
    pendidikan: '',
    pekerjaan: '',
    bakat_minat: '',
    fotoFile: null,
};

export default function DashboardAdminWilayah() {
    const navigate = useNavigate();
    const mountedRef = useRef(true);
    const fetchSeqRef = useRef(0);

    const [currentUserId, setCurrentUserId] = useState(null);
    const [userRole, setUserRole] = useState(null);
    const [userEmail, setUserEmail] = useState('');
    const [adminProfile, setAdminProfile] = useState({ nama_lengkap: '', is_active: true });
    const [adminWilayah, setAdminWilayah] = useState({ id_wil: null, nama_wilayah: 'Wilayah' });

    const [activeMenu, setActiveMenu] = useState('statistik');
    const [maskIdentifiers, setMaskIdentifiers] = useState(true);

    const [jemaatList, setJemaatList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [notice, setNotice] = useState('');

    // Filter Daftar Jemaat
    const [searchTerm, setSearchTerm] = useState('');
    const [filterGender, setFilterGender] = useState('');
    const [filterKeanggotaan, setFilterKeanggotaan] = useState('');
    const [filterSakramen, setFilterSakramen] = useState('');
    const [filterUltah, setFilterUltah] = useState(false);

    // Filter & Modal Kartu Keluarga
    const [kkSearchTerm, setKkSearchTerm] = useState('');
    const [selectedKk, setSelectedKk] = useState(null);

    // Modal Tambah / Ubah KK
    const [addKkOpen, setAddKkOpen] = useState(false);
    const [editingKkOriginal, setEditingKkOriginal] = useState(null);
    const [newKkForm, setNewKkForm] = useState({
        no_kk: '',
        nama_kepala_keluarga: '',
        alamat: '',
        rt: '',
        rw: '',
    });
    const [savingKk, setSavingKk] = useState(false);
    const [pendingDeleteKk, setPendingDeleteKk] = useState(null);

    // Modal Tambah Anggota Jemaat
    const [addJemaatOpen, setAddJemaatOpen] = useState(false);
    const [addJemaatTab, setAddJemaatTab] = useState(0);
    const [newJemaat, setNewJemaat] = useState(EMPTY_JEMAAT_FORM);
    const [creatingJemaat, setCreatingJemaat] = useState(false);

    // Akun Saya & Ganti Password
    const [accountForm, setAccountForm] = useState({ nama_lengkap: '' });
    const [savingAccount, setSavingAccount] = useState(false);
    const [passwordForm, setPasswordForm] = useState({ newPassword: '', confirmPassword: '' });
    const [savingPassword, setSavingPassword] = useState(false);

    // Modal Detail / Edit / Delete Jemaat
    const [selectedJemaat, setSelectedJemaat] = useState(null);
    const [editingJemaat, setEditingJemaat] = useState(null);
    const [editJemaatTab, setEditJemaatTab] = useState(0);
    const [editingFotoFile, setEditingFotoFile] = useState(null);
    const [saving, setSaving] = useState(false);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    // Modal Ultah
    const [ultahModalOpen, setUltahModalOpen] = useState(false);
    const [ultahScope, setUltahScope] = useState('today');
    const [ultahKind, setUltahKind] = useState('birthday');

    // Modal Konfirmasi Logout
    const [logoutModalOpen, setLogoutModalOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);

    const now = new Date();
    const tahunSekarang = now.getFullYear();
    const bulanSekarang = now.getMonth() + 1;
    const tanggalSekarang = now.getDate();
    const namaBulanSekarang = NAMA_BULAN[bulanSekarang - 1];

    const addPreviewUrl = useMemo(
        () => (newJemaat.fotoFile ? URL.createObjectURL(newJemaat.fotoFile) : ''),
        [newJemaat.fotoFile]
    );
    const editPreviewUrl = useMemo(
        () => (editingFotoFile ? URL.createObjectURL(editingFotoFile) : ''),
        [editingFotoFile]
    );

    useEffect(() => {
        return () => {
            if (addPreviewUrl) URL.revokeObjectURL(addPreviewUrl);
        };
    }, [addPreviewUrl]);

    useEffect(() => {
        return () => {
            if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl);
        };
    }, [editPreviewUrl]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!notice) return;
        const t = setTimeout(() => setNotice(''), 5500);
        return () => clearTimeout(t);
    }, [notice]);

    const uploadFotoJemaat = useCallback(async (file, nik) => {
        if (!file) return null;
        const validationErr = validateFotoFile(file);
        if (validationErr) {
            throw new Error(validationErr);
        }

        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const path = `wilayah/${nik}-${Date.now()}.${ext || 'jpg'}`;

        const { error: upErr } = await supabase.storage
            .from(FOTO_BUCKET)
            .upload(path, file, { upsert: true, contentType: file.type });

        if (upErr) {
            throw new Error(`Gagal mengunggah foto ke Storage: ${upErr.message}`);
        }

        const { data } = supabase.storage.from(FOTO_BUCKET).getPublicUrl(path);
        if (!data?.publicUrl) {
            throw new Error('URL publik foto tidak tersedia setelah unggah.');
        }
        return data.publicUrl;
    }, []);

    const fetchJemaatByWilayah = useCallback(async (idWil) => {
        const { data, error } = await supabase
            .from('jemaat')
            .select(`
                nik, id_wil, no_kk, id_user, nama_lengkap, jenis_kelamin,
                tmpt_lhr, tgl_lhr, gol_darah, no_hp, status_jemaat, foto,
                keluarga!jemaat_no_kk_fkey (nama_kepala_keluarga, alamat, rt, rw),
                gerejawi!gerejawi_nik_fkey (status_baptis, tgl_baptis, status_sidi, tgl_sidi, status_pernikahan, tgl_pernikahan, status_keaktifan)
            `)
            .eq('id_wil', idWil)
            .order('nama_lengkap', { ascending: true });

        if (!mountedRef.current) return;
        if (error) {
            setErrorMsg(`Gagal memuat data wilayah: ${error.message}`);
            setJemaatList([]);
            return;
        }

        const rows = data || [];
        const hasEmbeddedGerejawi = rows.some((r) => {
            const g = Array.isArray(r.gerejawi) ? r.gerejawi[0] : r.gerejawi;
            return g && (
                g.status_baptis !== undefined ||
                g.status_sidi !== undefined ||
                g.tgl_pernikahan !== undefined
            );
        });

        if (!hasEmbeddedGerejawi && rows.length > 0) {
            const nikList = rows.map((r) => r.nik).filter(Boolean);
            const { data: gerejawiRows, error: gErr } = await supabase
                .from('gerejawi')
                .select('nik, status_baptis, tgl_baptis, status_sidi, tgl_sidi, status_pernikahan, tgl_pernikahan, status_keaktifan')
                .in('nik', nikList);

            if (!mountedRef.current) return;
            if (gErr) {
                setErrorMsg(`Data jemaat terbaca, tetapi gerejawi gagal dimuat: ${gErr.message}`);
                setJemaatList(rows);
                return;
            }

            const allowedNik = new Set(nikList);
            const byNik = new Map(
                (gerejawiRows || [])
                    .filter((g) => allowedNik.has(g.nik))
                    .map((g) => [g.nik, g])
            );
            setJemaatList(rows.map((r) => ({ ...r, gerejawi: byNik.get(r.nik) || null })));
            return;
        }

        setJemaatList(rows);
    }, []);

    const checkUserAndFetchData = useCallback(async () => {
        const seq = ++fetchSeqRef.current;
        setLoading(true);
        setErrorMsg('');

        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !session) {
            navigate('/login', { replace: true });
            return;
        }

        if (!mountedRef.current || seq !== fetchSeqRef.current) return;
        const userId = session.user.id;
        setCurrentUserId(userId);
        setUserEmail(session.user.email || '');

        let cachedSession = null;
        try {
            cachedSession = JSON.parse(localStorage.getItem('adminWilayahSession') || 'null');
        } catch {
            cachedSession = null;
        }

        const { data: userData, error: userError } = await supabase
            .from('users')
            .select('role')
            .eq('id_user', userId)
            .maybeSingle();

        const { data: profileRow } = await supabase
            .from('profiles')
            .select('id, email, nama_lengkap, role, id_wil, is_active')
            .eq('id', userId)
            .maybeSingle();

        if (!mountedRef.current || seq !== fetchSeqRef.current) return;

        const dbRole = normalizeRole(userData?.role || profileRow?.role || '');
        const resolvedRole = dbRole || normalizeRole(cachedSession?.role || '');

        if (!resolvedRole && userError) {
            setErrorMsg('Profil peran pengguna tidak ditemukan.');
            setLoading(false);
            return;
        }

        setUserRole(resolvedRole);

        if (isSuperAdminRole(resolvedRole)) {
            setErrorMsg('Akun ini terdaftar sebagai Super Admin. Gunakan halaman /super-admin untuk akses lintas wilayah.');
            setLoading(false);
            return;
        }

        if (!isAdminWilayahRole(resolvedRole)) {
            setErrorMsg('Akses ditolak: Akun ini tidak memiliki hak akses Admin Wilayah.');
            setLoading(false);
            return;
        }

        if (profileRow?.is_active === false) {
            setErrorMsg('Akun Admin Wilayah sedang nonaktif.');
            setLoading(false);
            return;
        }

        let currentIdWil = null;
        let namaWilayah = '';

        // Sumber utama pemetaan wilayah sesuai RLS: tabel admin_wilayah
        const { data: awRow } = await supabase
            .from('admin_wilayah')
            .select('id_wil')
            .eq('id_user', userId)
            .maybeSingle();

        if (!mountedRef.current || seq !== fetchSeqRef.current) return;

        currentIdWil = awRow?.id_wil ?? profileRow?.id_wil ?? null;

        if (currentIdWil) {
            const { data: wilRow } = await supabase
                .from('wilayah')
                .select('id_wil, nama_wilayah')
                .eq('id_wil', currentIdWil)
                .maybeSingle();
            namaWilayah = wilRow?.nama_wilayah || `Wilayah ${currentIdWil}`;
        } else {
            const { data: adminJemaat } = await supabase
                .from('jemaat')
                .select('id_wil, wilayah (id_wil, nama_wilayah)')
                .eq('id_user', userId)
                .maybeSingle();
            currentIdWil = adminJemaat?.id_wil ?? cachedSession?.id_wil ?? null;
            namaWilayah = adminJemaat?.wilayah?.nama_wilayah || (currentIdWil ? `Wilayah ${currentIdWil}` : 'Wilayah');
        }

        if (!mountedRef.current || seq !== fetchSeqRef.current) return;

        if (!currentIdWil) {
            setErrorMsg('Wilayah admin belum terpetakan pada akun ini (id_wil kosong di admin_wilayah, profiles & jemaat).');
            setLoading(false);
            return;
        }

        const numericIdWil = Number(currentIdWil);
        setAdminWilayah({ id_wil: numericIdWil, nama_wilayah: namaWilayah });
        setAdminProfile({
            nama_lengkap: profileRow?.nama_lengkap || cachedSession?.nama_lengkap || '',
            is_active: profileRow?.is_active !== false,
        });
        setAccountForm({
            nama_lengkap: profileRow?.nama_lengkap || cachedSession?.nama_lengkap || '',
        });

        localStorage.setItem(
            'adminWilayahSession',
            JSON.stringify({
                user_id: userId,
                email: profileRow?.email || session.user.email || '',
                nama_lengkap: profileRow?.nama_lengkap || '',
                role: 'admin_wilayah',
                id_wil: numericIdWil,
            })
        );

        await fetchJemaatByWilayah(numericIdWil);
        if (mountedRef.current && seq === fetchSeqRef.current) setLoading(false);
    }, [fetchJemaatByWilayah, navigate]);

    useEffect(() => {
        checkUserAndFetchData();
    }, [checkUserAndFetchData]);

    const handleConfirmLogout = async () => {
        setLoggingOut(true);
        try {
            await supabase.auth.signOut();
        } catch {
            // Tetap bersihkan sesi lokal jika signOut gagal
        }
        localStorage.removeItem('jemaatSession');
        localStorage.removeItem('dummyUserSession');
        localStorage.removeItem('adminWilayahSession');
        if (mountedRef.current) {
            setLoggingOut(false);
            setLogoutModalOpen(false);
        }
        navigate('/login', { replace: true });
    };

    const hitungUsia = useCallback((tglStr) => {
        const p = parseDateParts(tglStr);
        if (!p) return null;
        let usia = tahunSekarang - p.year;
        const dBulan = bulanSekarang - p.month;
        if (dBulan < 0 || (dBulan === 0 && tanggalSekarang < p.day)) usia--;
        return usia;
    }, [tahunSekarang, bulanSekarang, tanggalSekarang]);

    const isUlangTahunBulanIni = useCallback((tglStr) => {
        const p = parseDateParts(tglStr);
        return p ? p.month === bulanSekarang : false;
    }, [bulanSekarang]);

    const isSimpatisan = (j) => String(j?.status_jemaat || '').toLowerCase() === 'simpatisan';

    const getSakramen = (jemaat) => {
        const g = Array.isArray(jemaat?.gerejawi) ? jemaat.gerejawi[0] : jemaat?.gerejawi;
        return g || null;
    };

    const getSakramenBucket = (jemaat) => {
        const g = getSakramen(jemaat);
        if (!g) return 'Belum Baptis';
        const sudahBaptis = Boolean(g.tgl_baptis || g.status_baptis);
        const sudahSidi = Boolean(g.tgl_sidi || g.status_sidi);
        if (sudahBaptis && sudahSidi) return 'Baptis & Sidi';
        if (sudahBaptis) return 'Baptis (Blm Sidi)';
        if (sudahSidi) return 'Anomali Sidi (Tanpa Baptis)';
        return 'Belum Baptis';
    };

    const getAlamatLengkap = useCallback((jemaat) => {
        if (!jemaat?.keluarga) return '-';
        const { alamat, rt, rw } = jemaat.keluarga;
        const rtrw = rt || rw ? ` (RT ${rt || '-'}/RW ${rw || '-'})` : '';
        return `${alamat || '-'}${rtrw}`;
    }, []);

    const jemaatUltahBulanIni = useMemo(
        () => jemaatList.filter((j) => j && isUlangTahunBulanIni(j.tgl_lhr)),
        [jemaatList, isUlangTahunBulanIni]
    );

    const ultahEvents = useMemo(() => {
        const events = [];
        const seenAnnivKk = new Set();

        for (const j of jemaatList) {
            if (!j) continue;
            const g = getSakramen(j);

            const bday = parseDateParts(j.tgl_lhr);
            if (bday && bday.month === bulanSekarang) {
                events.push({
                    id: `bday-${j.nik}`,
                    kind: 'birthday',
                    name: j.nama_lengkap,
                    day: bday.day,
                    dateStr: `${bday.day} ${namaBulanSekarang}`,
                    milestone: Math.max(0, tahunSekarang - bday.year),
                    phone: j.no_hp,
                    isToday: bday.day === tanggalSekarang,
                });
            }

            const anniv = parseDateParts(g?.tgl_pernikahan);
            if (anniv && anniv.month === bulanSekarang) {
                const kkKey = j.no_kk || j.nik;
                if (!seenAnnivKk.has(kkKey)) {
                    seenAnnivKk.add(kkKey);
                    const kkName = j.keluarga?.nama_kepala_keluarga || j.nama_lengkap;
                    events.push({
                        id: `anniv-${kkKey}`,
                        kind: 'anniversary',
                        name: kkName,
                        day: anniv.day,
                        dateStr: `${anniv.day} ${namaBulanSekarang}`,
                        milestone: Math.max(0, tahunSekarang - anniv.year),
                        phone: j.no_hp,
                        isToday: anniv.day === tanggalSekarang,
                    });
                }
            }
        }

        return events.sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
    }, [jemaatList, bulanSekarang, tanggalSekarang, tahunSekarang, namaBulanSekarang]);

    const todayBirthdayCount = useMemo(
        () => ultahEvents.filter((e) => e.isToday && e.kind === 'birthday').length,
        [ultahEvents]
    );

    const todayAnniversaryCount = useMemo(
        () => ultahEvents.filter((e) => e.isToday && e.kind === 'anniversary').length,
        [ultahEvents]
    );

    const monthBirthdayCount = useMemo(
        () => ultahEvents.filter((e) => e.kind === 'birthday').length,
        [ultahEvents]
    );

    const monthAnniversaryCount = useMemo(
        () => ultahEvents.filter((e) => e.kind === 'anniversary').length,
        [ultahEvents]
    );

    const visibleUltahEvents = useMemo(() => {
        return ultahEvents.filter((ev) => {
            const matchScope = ultahScope === 'today' ? ev.isToday : true;
            const matchKind = ev.kind === ultahKind;
            return matchScope && matchKind;
        });
    }, [ultahEvents, ultahScope, ultahKind]);

    const buildPjMessage = (ev) => {
        if (ev.kind === 'anniversary') {
            return (
                `Syalom Keluarga ${ev.name}, kami dari Pelayanan Wilayah ${adminWilayah.nama_wilayah} ` +
                `GKJ Kotagede mengucapkan selamat ulang tahun pernikahan ke-${ev.milestone} (${ev.dateStr}). ` +
                `Kiranya kasih dan kesetiaan Tuhan terus menguatkan rumah tangga.`
            );
        }
        return (
            `Syalom ${ev.name}, kami dari Pelayanan Wilayah ${adminWilayah.nama_wilayah} ` +
            `GKJ Kotagede mengucapkan selamat ulang tahun ke-${ev.milestone} (${ev.dateStr}). ` +
            `Kiranya Tuhan memberkati kesehatan, hikmat, dan penyertaan-Nya senantiasa.`
        );
    };

    const handleCopyMessage = async (ev) => {
        const text = buildPjMessage(ev);
        const label = ev.kind === 'anniversary' ? 'pernikahan' : 'pribadi';
        try {
            await navigator.clipboard.writeText(text);
            setNotice(`Template ucapan ${label} untuk ${ev.name} berhasil disalin.`);
        } catch {
            setErrorMsg('Gagal menyalin pesan otomatis. Silakan salin manual dari draf WhatsApp.');
        }
    };

    const openUltahModal = (kind) => {
        setErrorMsg('');
        setUltahKind(kind);
        setUltahScope('today');
        setUltahModalOpen(true);
    };

    const filteredJemaat = useMemo(() => {
        const kw = searchTerm.trim().toLowerCase();
        return jemaatList.filter((item) => {
            if (!item) return false;
            const matchSearch =
                !kw ||
                item.nama_lengkap?.toLowerCase().includes(kw) ||
                item.nik?.toLowerCase().includes(kw) ||
                item.no_kk?.toLowerCase().includes(kw) ||
                item.no_hp?.toLowerCase().includes(kw);
            const matchGender = filterGender ? item.jenis_kelamin === filterGender : true;
            const matchKeanggotaan =
                filterKeanggotaan === 'simpatisan'
                    ? isSimpatisan(item)
                    : filterKeanggotaan === 'tetap'
                        ? !isSimpatisan(item)
                        : true;
            const matchSakramen = filterSakramen ? getSakramenBucket(item) === filterSakramen : true;
            const matchUltah = filterUltah ? isUlangTahunBulanIni(item.tgl_lhr) : true;
            return matchSearch && matchGender && matchKeanggotaan && matchSakramen && matchUltah;
        });
    }, [jemaatList, searchTerm, filterGender, filterKeanggotaan, filterSakramen, filterUltah, isUlangTahunBulanIni]);

    const kkList = useMemo(() => {
        const map = jemaatList.reduce((acc, item) => {
            if (!item) return acc;
            const key = item.no_kk || `TANPA-KK-${item.nik}`;
            const curr = acc.get(key) || {
                key,
                no_kk: item.no_kk || '-',
                kepala: item.keluarga?.nama_kepala_keluarga || item.nama_lengkap,
                alamat: item.keluarga?.alamat || '-',
                rt: item.keluarga?.rt || '',
                rw: item.keluarga?.rw || '',
                alamatLengkap: getAlamatLengkap(item),
                jumlah: 0,
                anggota: [],
            };
            curr.jumlah += 1;
            curr.anggota.push(item);
            acc.set(key, curr);
            return acc;
        }, new Map());

        return Array.from(map.values()).sort((a, b) => a.no_kk.localeCompare(b.no_kk));
    }, [jemaatList, getAlamatLengkap]);

    const kkSuggestion = useMemo(
        () => suggestNextKkNumber(kkList, adminWilayah.id_wil),
        [kkList, adminWilayah.id_wil]
    );

    const nikSuggestion = useMemo(
        () => suggestNextNik(jemaatList),
        [jemaatList]
    );

    const filteredKkList = useMemo(() => {
        const kw = kkSearchTerm.trim().toLowerCase();
        return kkList.filter((kk) => {
            if (!kw) return true;
            return (
                kk.no_kk.toLowerCase().includes(kw) ||
                kk.kepala.toLowerCase().includes(kw) ||
                kk.alamatLengkap.toLowerCase().includes(kw) ||
                kk.anggota.some(
                    (a) =>
                        a.nama_lengkap?.toLowerCase().includes(kw) ||
                        a.nik?.toLowerCase().includes(kw)
                )
            );
        });
    }, [kkList, kkSearchTerm]);

    const stats = useMemo(() => {
        const total = jemaatList.length;
        const kk = new Set(jemaatList.map((j) => j?.no_kk).filter(Boolean)).size;
        const aktif = jemaatList.filter((j) => j?.status_jemaat === 'Aktif').length;
        const pasif = jemaatList.filter((j) => ['Pasif', 'Tidak Aktif'].includes(j?.status_jemaat)).length;
        const simpatisan = jemaatList.filter((j) => isSimpatisan(j)).length;
        const tetapGkj = total - simpatisan;
        const pria = jemaatList.filter((j) => j?.jenis_kelamin === 'Laki-laki').length;
        const wanita = jemaatList.filter((j) => j?.jenis_kelamin === 'Perempuan').length;

        const usia = { anak: 0, remaja: 0, pemuda: 0, dewasa: 0, lansia: 0 };
        jemaatList.forEach((j) => {
            if (!j) return;
            const u = hitungUsia(j.tgl_lhr);
            if (u === null || u < 0) return;
            if (u <= 12) usia.anak++;
            else if (u <= 17) usia.remaja++;
            else if (u <= 25) usia.pemuda++;
            else if (u <= 59) usia.dewasa++;
            else usia.lansia++;
        });

        const baptis = { belum: 0, baptis: 0, sidi: 0, anomaliSidi: 0 };
        jemaatList.forEach((j) => {
            if (!j) return;
            const b = getSakramenBucket(j);
            if (b === 'Baptis & Sidi') baptis.sidi++;
            else if (b === 'Baptis (Blm Sidi)') baptis.baptis++;
            else if (b === 'Anomali Sidi (Tanpa Baptis)') {
                baptis.anomaliSidi++;
                baptis.belum++;
            } else {
                baptis.belum++;
            }
        });

        return { total, kk, aktif, pasif, simpatisan, tetapGkj, pria, wanita, usia, baptis };
    }, [jemaatList, hitungUsia]);

    const statsView = useMemo(() => {
        const totalWilayah = Math.max(0, Number(stats?.total) || 0);
        const aktif = Math.max(0, Number(stats?.aktif) || 0);
        const pasif = Math.max(0, Number(stats?.pasif) || 0);
        const keaktifanBelumTerisi = Math.max(0, totalWilayah - (aktif + pasif));

        const tetapGkj = Math.max(0, Number(stats?.tetapGkj) || 0);
        const simpatisan = Math.max(0, Number(stats?.simpatisan) || 0);
        const keanggotaanBelumTerisi = Math.max(0, totalWilayah - (tetapGkj + simpatisan));

        const usiaItems = [
            { label: 'Anak', value: Math.max(0, Number(stats?.usia?.anak) || 0), color: '#bf360c' },
            { label: 'Remaja', value: Math.max(0, Number(stats?.usia?.remaja) || 0), color: '#8f2607' },
            { label: 'Pemuda', value: Math.max(0, Number(stats?.usia?.pemuda) || 0), color: '#b45309' },
            { label: 'Dewasa', value: Math.max(0, Number(stats?.usia?.dewasa) || 0), color: '#4b3b34' },
            { label: 'Lansia', value: Math.max(0, Number(stats?.usia?.lansia) || 0), color: '#7c6f64' },
        ];
        const totalUsia = usiaItems.reduce((sum, item) => sum + item.value, 0);

        const belumBaptis = Math.max(0, Number(stats?.baptis?.belum) || 0);
        const baptisSaja = Math.max(0, Number(stats?.baptis?.baptis) || 0);
        const sidi = Math.max(0, Number(stats?.baptis?.sidi) || 0);

        const keaktifanSegments = [
            { label: 'Aktif', value: aktif, color: '#1b6b3a' },
            { label: 'Pasif', value: pasif, color: '#d97706' },
            ...(keaktifanBelumTerisi > 0
                ? [{ label: 'Belum Terisi / Lainnya', value: keaktifanBelumTerisi, color: '#9ca3af' }]
                : []),
        ];

        const keanggotaanSegments = [
            { label: 'Jemaat Tetap GKJ', value: tetapGkj, color: '#bf360c' },
            { label: 'Simpatisan', value: simpatisan, color: '#6e473b' },
            ...(keanggotaanBelumTerisi > 0
                ? [{ label: 'Belum Terisi / Lainnya', value: keanggotaanBelumTerisi, color: '#9ca3af' }]
                : []),
        ];

        return {
            totalWilayah,
            totalUsia,
            usiaItems,
            belumBaptis,
            baptisSaja,
            sidi,
            keaktifanSegments,
            keanggotaanSegments,
            skalaLabel: `Skala 0–100% (${totalWilayah} jiwa)`,
        };
    }, [stats]);

    const canMutate = isAdminWilayahRole(userRole) && Boolean(adminWilayah.id_wil);
    const canDeleteKk = isSuperAdminRole(userRole);

    const openAddKkModal = () => {
        setErrorMsg('');
        setEditingKkOriginal(null);
        setNewKkForm({
            no_kk: '',
            nama_kepala_keluarga: '',
            alamat: '',
            rt: '',
            rw: '',
        });
        setAddKkOpen(true);
    };

    const openEditKkModal = (kk) => {
        setErrorMsg('');
        setEditingKkOriginal(kk.no_kk);
        setNewKkForm({
            no_kk: kk.no_kk,
            nama_kepala_keluarga: kk.kepala || '',
            alamat: kk.alamat || '',
            rt: kk.rt || '',
            rw: kk.rw || '',
        });
        setAddKkOpen(true);
    };

    const openAddAnggotaModal = (presetNoKk = '') => {
        setErrorMsg('');
        setAddJemaatTab(0);
        setNewJemaat({
            ...EMPTY_JEMAAT_FORM,
            no_kk: presetNoKk || '',
        });
        setAddJemaatOpen(true);
    };

    const handleCreateOrUpdateKk = async (e) => {
        e.preventDefault();
        if (!canMutate) return;
        const cleanKk = newKkForm.no_kk.trim();
        if (cleanKk.length < 3) {
            setErrorMsg('No. KK wajib diisi minimal 3 karakter.');
            return;
        }
        if (!newKkForm.nama_kepala_keluarga.trim()) {
            setErrorMsg('Nama Kepala Keluarga wajib diisi.');
            return;
        }

        setSavingKk(true);
        setErrorMsg('');
        const { error } = await supabase
            .from('keluarga')
            .upsert(
                {
                    no_kk: cleanKk,
                    nama_kepala_keluarga: newKkForm.nama_kepala_keluarga.trim(),
                    alamat: newKkForm.alamat.trim() || '-',
                    rt: newKkForm.rt.trim() || null,
                    rw: newKkForm.rw.trim() || null,
                },
                { onConflict: 'no_kk' }
            );
        setSavingKk(false);

        if (error) {
            setErrorMsg(`Gagal menyimpan Kartu Keluarga: ${error.message}`);
            return;
        }

        const wasEditing = Boolean(editingKkOriginal);
        setAddKkOpen(false);
        await fetchJemaatByWilayah(adminWilayah.id_wil);
        if (wasEditing) {
            setNotice(`Kartu Keluarga ${cleanKk} berhasil diperbarui.`);
        } else {
            setNotice(`Kartu Keluarga ${cleanKk} berhasil disimpan.`);
            openAddAnggotaModal(cleanKk);
        }
    };

    const handleConfirmDeleteKk = async () => {
        if (!pendingDeleteKk || !canDeleteKk) return;
        const target = pendingDeleteKk;
        if (target.jumlah > 0) {
            setErrorMsg(`KK ${target.no_kk} masih memiliki ${target.jumlah} anggota. Pindahkan atau hapus anggota terlebih dahulu.`);
            setPendingDeleteKk(null);
            return;
        }

        setSavingKk(true);
        const { error } = await supabase.from('keluarga').delete().eq('no_kk', target.no_kk);
        setSavingKk(false);
        if (error) {
            setErrorMsg(`Gagal menghapus KK ${target.no_kk}: ${error.message}`);
            return;
        }
        setPendingDeleteKk(null);
        await fetchJemaatByWilayah(adminWilayah.id_wil);
        setNotice(`Kartu Keluarga ${target.no_kk} berhasil dihapus.`);
    };

    const handleCreateJemaat = async (e) => {
        e.preventDefault();
        if (!canMutate) return;

        const cleanNik = newJemaat.nik.replace(/\D/g, '').trim();
        const cleanKk = newJemaat.no_kk.trim();

        if (cleanNik.length < 6 || cleanKk.length < 3) {
            setErrorMsg('NIK minimal 6 digit angka dan No. KK wajib dipilih/diisi.');
            setAddJemaatTab(0);
            return;
        }
        if (!newJemaat.nama_lengkap.trim()) {
            setErrorMsg('Nama lengkap jemaat wajib diisi.');
            setAddJemaatTab(0);
            return;
        }
        if (newJemaat.status_sidi && !newJemaat.status_baptis && !newJemaat.tgl_baptis) {
            setErrorMsg('Status Sidi memerlukan catatan atau tanggal Baptis.');
            setAddJemaatTab(2);
            return;
        }

        const fotoErr = validateFotoFile(newJemaat.fotoFile);
        if (fotoErr) {
            setErrorMsg(fotoErr);
            setAddJemaatTab(0);
            return;
        }

        setCreatingJemaat(true);
        setErrorMsg('');

        try {
            const fotoUrl = await uploadFotoJemaat(newJemaat.fotoFile, cleanNik);

            const { error: jErr } = await supabase
                .from('jemaat')
                .insert({
                    nik: cleanNik,
                    id_wil: adminWilayah.id_wil,
                    no_kk: cleanKk,
                    nama_lengkap: newJemaat.nama_lengkap.trim(),
                    jenis_kelamin: newJemaat.jenis_kelamin,
                    tmpt_lhr: newJemaat.tmpt_lhr.trim() || null,
                    tgl_lhr: newJemaat.tgl_lhr || null,
                    gol_darah: newJemaat.gol_darah || null,
                    no_hp: newJemaat.no_hp.trim() || null,
                    status_jemaat: ALLOWED_WILAYAH_STATUS.includes(newJemaat.status_jemaat)
                        ? newJemaat.status_jemaat
                        : 'Aktif',
                    foto: fotoUrl,
                });
            if (jErr) throw new Error(`Gagal menambah jemaat: ${jErr.message}`);

            const { error: gErr } = await supabase
                .from('gerejawi')
                .upsert(
                    {
                        nik: cleanNik,
                        status_baptis: Boolean(newJemaat.status_baptis),
                        tgl_baptis: newJemaat.tgl_baptis || null,
                        status_sidi: Boolean(newJemaat.status_sidi),
                        tgl_sidi: newJemaat.tgl_sidi || null,
                        tgl_pernikahan: newJemaat.tgl_pernikahan || null,
                    },
                    { onConflict: 'nik' }
                );
            if (gErr) throw new Error(`Data jemaat tersimpan, tetapi gerejawi gagal: ${gErr.message}`);

            await fetchJemaatByWilayah(adminWilayah.id_wil);
            setNewJemaat(EMPTY_JEMAAT_FORM);
            setAddJemaatTab(0);
            setAddJemaatOpen(false);
            setSelectedKk(null);
            setNotice(`Anggota jemaat ${cleanNik} berhasil ditambahkan ke KK ${cleanKk} (${adminWilayah.nama_wilayah}).`);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal menambah data jemaat.');
        } finally {
            setCreatingJemaat(false);
        }
    };

    const openEditModal = (jemaat) => {
        if (!canMutate) return;
        if (jemaat.id_wil !== adminWilayah.id_wil) {
            setErrorMsg('Aksi ditolak: Data berada di luar wilayah Anda.');
            return;
        }
        setErrorMsg('');
        const g = getSakramen(jemaat);
        setEditJemaatTab(0);
        setEditingFotoFile(null);
        setEditingJemaat({
            ...jemaat,
            tgl_baptis: g?.tgl_baptis || '',
            tgl_sidi: g?.tgl_sidi || '',
            tgl_pernikahan: g?.tgl_pernikahan || '',
            status_baptis: Boolean(g?.status_baptis || g?.tgl_baptis),
            status_sidi: Boolean(g?.status_sidi || g?.tgl_sidi),
        });
    };

    const handleUpdateJemaat = async (e) => {
        e.preventDefault();
        if (!editingJemaat || !canMutate) return;

        if (editingJemaat.status_sidi && !editingJemaat.status_baptis && !editingJemaat.tgl_baptis) {
            setErrorMsg('Status Sidi memerlukan catatan atau tanggal Baptis.');
            setEditJemaatTab(2);
            return;
        }

        const fotoErr = validateFotoFile(editingFotoFile);
        if (fotoErr) {
            setErrorMsg(fotoErr);
            setEditJemaatTab(0);
            return;
        }

        const statusAman = ALLOWED_WILAYAH_STATUS.includes(editingJemaat.status_jemaat)
            ? editingJemaat.status_jemaat
            : 'Aktif';

        setSaving(true);
        setErrorMsg('');

        let fotoFinal = editingJemaat.foto || null;
        if (editingFotoFile) {
            try {
                fotoFinal = await uploadFotoJemaat(editingFotoFile, editingJemaat.nik);
            } catch (err) {
                setSaving(false);
                setErrorMsg(err?.message || 'Gagal mengunggah foto jemaat.');
                return;
            }
        }

        const { error } = await supabase
            .from('jemaat')
            .update({
                nama_lengkap: editingJemaat.nama_lengkap,
                jenis_kelamin: editingJemaat.jenis_kelamin,
                no_kk: editingJemaat.no_kk || null,
                tmpt_lhr: editingJemaat.tmpt_lhr || null,
                tgl_lhr: editingJemaat.tgl_lhr || null,
                gol_darah: editingJemaat.gol_darah || null,
                status_jemaat: statusAman,
                no_hp: editingJemaat.no_hp || null,
                foto: fotoFinal,
            })
            .eq('nik', editingJemaat.nik)
            .eq('id_wil', adminWilayah.id_wil);
        setSaving(false);

        if (error) {
            setErrorMsg(`Gagal memperbarui data: ${error.message}`);
            return;
        }

        const { error: gErr } = await supabase
            .from('gerejawi')
            .upsert(
                {
                    nik: editingJemaat.nik,
                    status_baptis: Boolean(editingJemaat.status_baptis),
                    tgl_baptis: editingJemaat.tgl_baptis || null,
                    status_sidi: Boolean(editingJemaat.status_sidi),
                    tgl_sidi: editingJemaat.tgl_sidi || null,
                    tgl_pernikahan: editingJemaat.tgl_pernikahan || null,
                },
                { onConflict: 'nik' }
            );
        if (gErr) {
            setErrorMsg(`Biodata tersimpan, tetapi gerejawi gagal diperbarui: ${gErr.message}`);
        }

        await fetchJemaatByWilayah(adminWilayah.id_wil);
        setEditingJemaat(null);
        setEditingFotoFile(null);
        setSelectedKk(null);
        setNotice('Biodata & foto jemaat wilayah berhasil diperbarui.');
    };

    const requestDeleteJemaat = (jemaat) => {
        if (!canMutate) return;
        if (jemaat.id_user && jemaat.id_user === currentUserId) {
            setErrorMsg('Tidak dapat menghapus data akun Admin Wilayah sendiri.');
            return;
        }
        if (jemaat.id_wil !== adminWilayah.id_wil) {
            setErrorMsg('Aksi ditolak: Data berada di luar wilayah Anda.');
            return;
        }
        setErrorMsg('');
        setPendingDelete(jemaat);
    };

    const handleConfirmDeleteJemaat = async () => {
        if (!pendingDelete || !canMutate) return;
        const target = pendingDelete;

        setDeleting(true);
        setErrorMsg('');
        const { error } = await supabase
            .from('jemaat')
            .delete()
            .eq('nik', target.nik)
            .eq('id_wil', adminWilayah.id_wil);
        setDeleting(false);

        if (error) {
            setErrorMsg(`Gagal menghapus data "${target.nama_lengkap}": ${error.message}`);
            return;
        }

        await fetchJemaatByWilayah(adminWilayah.id_wil);
        setPendingDelete(null);
        setSelectedKk(null);
        setNotice(`Notifikasi: Data "${target.nama_lengkap}" (NIK ${target.nik}) berhasil dihapus dari ${adminWilayah.nama_wilayah}.`);
    };

    const handleSaveAccountProfile = async (e) => {
        e.preventDefault();
        if (!currentUserId) return;
        setSavingAccount(true);
        setErrorMsg('');

        const { error } = await supabase
            .from('profiles')
            .update({ nama_lengkap: accountForm.nama_lengkap.trim() })
            .eq('id', currentUserId);
        setSavingAccount(false);

        if (error) {
            setErrorMsg(`Gagal memperbarui profil akun: ${error.message}`);
            return;
        }

        setAdminProfile((prev) => ({ ...prev, nama_lengkap: accountForm.nama_lengkap.trim() }));
        setNotice('Profil akun Admin Wilayah berhasil diperbarui.');
    };

    const handleChangePassword = async (e) => {
        e.preventDefault();
        if (passwordForm.newPassword.length < 8) {
            setErrorMsg('Kata sandi baru minimal 8 karakter.');
            return;
        }
        if (passwordForm.newPassword !== passwordForm.confirmPassword) {
            setErrorMsg('Konfirmasi kata sandi baru tidak sama.');
            return;
        }

        setSavingPassword(true);
        setErrorMsg('');
        const { error } = await supabase.auth.updateUser({ password: passwordForm.newPassword });
        setSavingPassword(false);

        if (error) {
            setErrorMsg(`Gagal mengubah kata sandi: ${error.message}`);
            return;
        }
        setPasswordForm({ newPassword: '', confirmPassword: '' });
        setNotice('Kata sandi akun berhasil diperbarui.');
    };

    const detailSakramen = selectedJemaat ? getSakramen(selectedJemaat) : null;

    return (
        <div className="daw-root">
            <aside className="daw-sidebar" aria-label="Navigasi Admin Wilayah">
                <div className="daw-brand">
                    <GkjLogo size={38} />
                    <div>
                        <strong>GKJ KOTAGEDE</strong>
                        <span>{adminWilayah.nama_wilayah}</span>
                    </div>
                </div>

                <div className="daw-role-chip">Admin Wilayah · Terbatas</div>

                <nav className="daw-nav">
                    <button
                        type="button"
                        className={`daw-nav-btn ${activeMenu === 'statistik' ? 'active' : ''}`}
                        onClick={() => setActiveMenu('statistik')}
                    >
                        <span>Rekap &amp; Grafik</span>
                        <small>4</small>
                    </button>
                    <button
                        type="button"
                        className={`daw-nav-btn ${activeMenu === 'jemaat' ? 'active' : ''}`}
                        onClick={() => setActiveMenu('jemaat')}
                    >
                        <span>Data Jemaat</span>
                        <small>{stats.total}</small>
                    </button>
                    <button
                        type="button"
                        className={`daw-nav-btn ${activeMenu === 'keluarga' ? 'active' : ''}`}
                        onClick={() => setActiveMenu('keluarga')}
                    >
                        <span>Kartu Keluarga</span>
                        <small>{stats.kk}</small>
                    </button>
                </nav>

                <div className="daw-sidebar-note">
                    <strong>Batas Peran Wilayah</strong>
                    <p>
                        Pendataan warga, KK, foto, dan statistik terbatas pada {adminWilayah.nama_wilayah}.
                    </p>
                </div>

                <div className="daw-sidebar-footer">
                    <span className="daw-email">{userEmail || '-'}</span>
                    <button
                        type="button"
                        className={`daw-btn-ghost ${activeMenu === 'akun' ? 'active' : ''}`}
                        onClick={() => setActiveMenu('akun')}
                    >
                        Akun Saya
                    </button>
                    <button
                        type="button"
                        className="daw-btn-logout"
                        onClick={() => setLogoutModalOpen(true)}
                    >
                        Keluar
                    </button>
                </div>
            </aside>

            <div className="daw-main-wrap">
                <header className="daw-topbar">
                    <div>
                        <span className="daw-kicker">Portal Pelayanan Wilayah</span>
                        <h1>
                            {activeMenu === 'jemaat'
                                ? `Data Jemaat ${adminWilayah.nama_wilayah}`
                                : activeMenu === 'keluarga'
                                    ? `Kartu Keluarga ${adminWilayah.nama_wilayah}`
                                    : activeMenu === 'akun'
                                        ? 'Akun Saya'
                                        : `Rekap & Grafik ${adminWilayah.nama_wilayah}`}
                        </h1>
                    </div>
                    <div className="daw-topbar-meta">
                        <label className="daw-mask-toggle">
                            <input
                                type="checkbox"
                                checked={maskIdentifiers}
                                onChange={(e) => setMaskIdentifiers(e.target.checked)}
                            />
                            Masking NIK &amp; KK
                        </label>
                        <span className="daw-status-pill">Aktif</span>
                    </div>
                </header>

                <main className="daw-container">
                    {errorMsg && <div className="daw-alert-error" role="alert">{errorMsg}</div>}
                    {notice && <div className="daw-alert-notice" role="status">{notice}</div>}
                    {stats.baptis.anomaliSidi > 0 && (
                        <div className="daw-alert-error" role="alert">
                            Ditemukan {stats.baptis.anomaliSidi} data dengan status Sidi tanpa catatan Baptis.
                            Lengkapi data baptis agar konsisten dengan aturan gerejawi.
                        </div>
                    )}

                    {activeMenu === 'statistik' && (
                        <>
                            <section className="daw-kpi-grid" aria-label="Ringkasan Wilayah">
                                <div className="daw-kpi-card is-primary">
                                    <span>Total Jemaat</span>
                                    <strong>{stats.total}</strong>
                                    <small>{stats.kk} KK terdaftar</small>
                                </div>
                                <div className="daw-kpi-card">
                                    <span>Jemaat Aktif</span>
                                    <strong>{stats.aktif}</strong>
                                    <small>Pasif: {stats.pasif}</small>
                                </div>
                                <div className="daw-kpi-card">
                                    <span>Jenis Kelamin</span>
                                    <strong>{stats.pria} L / {stats.wanita} P</strong>
                                    <small>Pria &amp; Wanita</small>
                                </div>
                                <div className="daw-kpi-card">
                                    <span>Tetap GKJ / Simpatisan</span>
                                    <strong>{stats.tetapGkj} / {stats.simpatisan}</strong>
                                    <small>Status keanggotaan</small>
                                </div>
                            </section>

                            <section className="daw-ultah-bar" aria-label="Aksi Ucapan Ulang Tahun PJ Ibadah">
                                <button
                                    type="button"
                                    className="daw-ultah-trigger is-birthday"
                                    onClick={() => openUltahModal('birthday')}
                                >
                                    <span>Ultah Pribadi Hari Ini</span>
                                    <strong>{todayBirthdayCount}</strong>
                                </button>
                                <button
                                    type="button"
                                    className="daw-ultah-trigger is-anniversary"
                                    onClick={() => openUltahModal('anniversary')}
                                >
                                    <span>Ultah Pernikahan Hari Ini</span>
                                    <strong>{todayAnniversaryCount}</strong>
                                </button>
                            </section>

                            <section className="daw-panel">
                                <header className="daw-panel-head">
                                    <div>
                                        <h2>Rekap &amp; Grafik {adminWilayah.nama_wilayah}</h2>
                                        <p>
                                            Empat grafik operasional wilayah ({statsView.skalaLabel}): keaktifan,
                                            keanggotaan GKJ, kelompok usia, dan sebaran status baptis/sidi.
                                        </p>
                                        {statsView.totalWilayah > 0 && statsView.totalUsia !== statsView.totalWilayah && (
                                            <p className="daw-alert-inline" role="status">
                                                Selisih data usia: {statsView.totalUsia} dari {statsView.totalWilayah} jiwa terpetakan.
                                            </p>
                                        )}
                                    </div>
                                </header>

                                <div className="daw-charts-grid">
                                    <DonutChart
                                        title="Keaktifan Jemaat"
                                        subtitle={`Cakupan ${adminWilayah.nama_wilayah} · ${statsView.skalaLabel}`}
                                        totalLabel="Total"
                                        totalRef={statsView.totalWilayah}
                                        segments={statsView.keaktifanSegments}
                                    />

                                    <DonutChart
                                        title="Status Keanggotaan GKJ"
                                        subtitle={`Cakupan ${adminWilayah.nama_wilayah} · ${statsView.skalaLabel}`}
                                        totalLabel="Total"
                                        totalRef={statsView.totalWilayah}
                                        segments={statsView.keanggotaanSegments}
                                    />

                                    <ColumnBarChart
                                        title="Kelompok Usia Wilayah"
                                        subtitle={`Sebaran kebutuhan pembinaan & komisi · ${statsView.skalaLabel}`}
                                        totalRef={statsView.totalWilayah}
                                        items={statsView.usiaItems}
                                    />

                                    <SakramenBreakdownCard
                                        total={statsView.totalWilayah}
                                        belum={statsView.belumBaptis}
                                        baptisSaja={statsView.baptisSaja}
                                        sidi={statsView.sidi}
                                    />
                                </div>
                            </section>
                        </>
                    )}

                    {activeMenu === 'jemaat' && (
                        <section className="daw-panel">
                            <header className="daw-panel-head">
                                <div>
                                    <h2>Data Jemaat Wilayah</h2>
                                    <p>
                                        Menampilkan {filteredJemaat.length} dari {jemaatList.length} jemaat di {adminWilayah.nama_wilayah}.
                                    </p>
                                </div>

                                <div className="daw-filters">
                                    <button
                                        type="button"
                                        className={`daw-chip-btn ${filterUltah ? 'active' : ''}`}
                                        onClick={() => setFilterUltah((v) => !v)}
                                    >
                                        Ultah {namaBulanSekarang} ({jemaatUltahBulanIni.length})
                                    </button>
                                    <select
                                        className="daw-select"
                                        value={filterKeanggotaan}
                                        onChange={(e) => setFilterKeanggotaan(e.target.value)}
                                    >
                                        <option value="">Semua Keanggotaan</option>
                                        <option value="tetap">Jemaat Tetap GKJ</option>
                                        <option value="simpatisan">Simpatisan</option>
                                    </select>
                                    <select
                                        className="daw-select"
                                        value={filterSakramen}
                                        onChange={(e) => setFilterSakramen(e.target.value)}
                                    >
                                        <option value="">Semua Sakramen</option>
                                        <option value="Baptis & Sidi">Baptis &amp; Sidi</option>
                                        <option value="Baptis (Blm Sidi)">Baptis (Blm Sidi)</option>
                                        <option value="Belum Baptis">Belum Baptis</option>
                                        <option value="Anomali Sidi (Tanpa Baptis)">Anomali Sidi</option>
                                    </select>
                                    <select
                                        className="daw-select"
                                        value={filterGender}
                                        onChange={(e) => setFilterGender(e.target.value)}
                                    >
                                        <option value="">Semua Gender</option>
                                        <option value="Laki-laki">Laki-laki</option>
                                        <option value="Perempuan">Perempuan</option>
                                    </select>
                                    <input
                                        type="search"
                                        className="daw-search"
                                        placeholder="Cari nama, NIK, No. KK, HP..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        className="daw-btn-primary"
                                        disabled={!canMutate}
                                        onClick={() => openAddAnggotaModal('')}
                                    >
                                        Tambah Jemaat
                                    </button>
                                </div>
                            </header>

                            {loading ? (
                                <p className="daw-empty">Memuat data wilayah dari Supabase...</p>
                            ) : filteredJemaat.length === 0 ? (
                                <p className="daw-empty">Tidak ada data jemaat yang cocok dengan filter.</p>
                            ) : (
                                <div className="daw-table-wrap">
                                    <table className="daw-table">
                                        <thead>
                                            <tr>
                                                <th>Warga Jemaat</th>
                                                <th>TTL &amp; Usia</th>
                                                <th>Wilayah &amp; KK</th>
                                                <th>Keanggotaan</th>
                                                <th>Baptis / Sidi</th>
                                                <th>Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredJemaat.map((j) => {
                                                const usia = hitungUsia(j.tgl_lhr);
                                                return (
                                                    <tr key={j.nik}>
                                                        <td>
                                                            <div className="daw-member-cell">
                                                                {j.foto ? (
                                                                    <img
                                                                        src={j.foto}
                                                                        alt={j.nama_lengkap}
                                                                        className="daw-avatar"
                                                                    />
                                                                ) : (
                                                                    <span className="daw-avatar-fallback">
                                                                        {(j.nama_lengkap || 'J').slice(0, 2).toUpperCase()}
                                                                    </span>
                                                                )}
                                                                <div>
                                                                    <strong>{j.nama_lengkap}</strong>
                                                                    <small>
                                                                        NIK: {maskIdentifier(j.nik, maskIdentifiers)} · {j.jenis_kelamin || '-'}
                                                                    </small>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td>
                                                            <strong>{formatTanggalIndo(j.tgl_lhr)}</strong>
                                                            <small>{usia !== null ? `${usia} tahun` : '-'}</small>
                                                        </td>
                                                        <td>
                                                            <strong>{adminWilayah.nama_wilayah}</strong>
                                                            <small>KK: {maskIdentifier(j.no_kk, maskIdentifiers)}</small>
                                                        </td>
                                                        <td>
                                                            <span className="daw-badge">
                                                                {isSimpatisan(j) ? 'Simpatisan' : 'Jemaat Tetap GKJ'}
                                                            </span>
                                                            <small>{j.status_jemaat || '-'}</small>
                                                        </td>
                                                        <td>{getSakramenBucket(j)}</td>
                                                        <td className="daw-actions">
                                                            <button
                                                                type="button"
                                                                className="daw-btn-ghost"
                                                                onClick={() => setSelectedJemaat(j)}
                                                            >
                                                                Detail
                                                            </button>
                                                            {canMutate && (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        className="daw-btn-soft"
                                                                        onClick={() => openEditModal(j)}
                                                                    >
                                                                        Ubah
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="daw-btn-danger"
                                                                        disabled={j.id_user === currentUserId}
                                                                        onClick={() => requestDeleteJemaat(j)}
                                                                    >
                                                                        Hapus
                                                                    </button>
                                                                </>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    )}

                    {activeMenu === 'keluarga' && (
                        <section className="daw-panel">
                            <header className="daw-panel-head">
                                <div>
                                    <h2>Kartu Keluarga Wilayah</h2>
                                    <p>
                                        Klik Detail untuk melihat anggota, menambah jemaat ke KK, atau mengubah data KK.
                                    </p>
                                </div>

                                <div className="daw-filters">
                                    <input
                                        type="search"
                                        className="daw-search"
                                        placeholder="Cari No. KK, kepala, alamat..."
                                        value={kkSearchTerm}
                                        onChange={(e) => setKkSearchTerm(e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        className="daw-btn-primary"
                                        disabled={!canMutate}
                                        onClick={openAddKkModal}
                                    >
                                        Tambah KK
                                    </button>
                                </div>
                            </header>

                            {filteredKkList.length === 0 ? (
                                <p className="daw-empty">Tidak ada Kartu Keluarga yang cocok dengan pencarian.</p>
                            ) : (
                                <div className="daw-kk-list">
                                    {filteredKkList.map((kk) => (
                                        <div className="daw-kk-item" key={kk.key}>
                                            <div>
                                                <strong>No. KK {maskIdentifier(kk.no_kk, maskIdentifiers)}</strong>
                                                <span>{kk.kepala} · {kk.alamatLengkap}</span>
                                            </div>
                                            <div className="daw-actions">
                                                <span className="daw-badge">{kk.jumlah} jiwa</span>
                                                <button
                                                    type="button"
                                                    className="daw-btn-ghost"
                                                    onClick={() => setSelectedKk(kk)}
                                                >
                                                    Detail
                                                </button>
                                                {canMutate && (
                                                    <button
                                                        type="button"
                                                        className="daw-btn-soft"
                                                        onClick={() => openEditKkModal(kk)}
                                                    >
                                                        Ubah
                                                    </button>
                                                )}
                                                {canDeleteKk && (
                                                    <button
                                                        type="button"
                                                        className="daw-btn-danger"
                                                        onClick={() => setPendingDeleteKk(kk)}
                                                    >
                                                        Hapus
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="daw-kk-footer-info">
                                <Icon name="info" size={16} />
                                <span>
                                    No. KK terakhir ({adminWilayah.nama_wilayah}): <strong>{kkSuggestion.last}</strong> · Saran +1: <strong>{kkSuggestion.next}</strong> · Penghapusan KK dibatasi untuk Super Admin.
                                </span>
                            </div>
                        </section>
                    )}

                    {activeMenu === 'akun' && (
                        <section className="daw-panel">
                            <header className="daw-panel-head">
                                <div>
                                    <h2>Akun Saya</h2>
                                    <p>Lihat identitas akun Admin Wilayah, perbarui profil, dan ganti kata sandi.</p>
                                </div>
                            </header>

                            <div className="daw-modal-body">
                                <div className="daw-detail-grid">
                                    <div className="daw-kv"><span>Email</span><strong>{userEmail || '-'}</strong></div>
                                    <div className="daw-kv"><span>Role</span><strong>{userRole || 'admin_wilayah'}</strong></div>
                                    <div className="daw-kv"><span>Wilayah</span><strong>{adminWilayah.nama_wilayah} (ID: {adminWilayah.id_wil || '-'})</strong></div>
                                    <div className="daw-kv"><span>Status Akun</span><strong>{adminProfile.is_active ? 'Aktif' : 'Nonaktif'}</strong></div>
                                </div>

                                <div className="daw-account-forms">
                                    <form className="daw-account-card" onSubmit={handleSaveAccountProfile}>
                                        <div className="daw-account-card-body">
                                            <label className="daw-field">
                                                <span>Nama Lengkap</span>
                                                <input
                                                    className="daw-input"
                                                    value={accountForm.nama_lengkap}
                                                    onChange={(e) => setAccountForm((p) => ({ ...p, nama_lengkap: e.target.value }))}
                                                    required
                                                />
                                            </label>
                                        </div>
                                        <div className="daw-modal-foot">
                                            <button type="submit" className="daw-btn-primary" disabled={savingAccount}>
                                                {savingAccount ? 'Menyimpan...' : 'Simpan Profil'}
                                            </button>
                                        </div>
                                    </form>

                                    <form className="daw-account-card" onSubmit={handleChangePassword}>
                                        <div className="daw-account-card-body">
                                            <div className="daw-form-grid">
                                                <label className="daw-field">
                                                    <span>Kata Sandi Baru (min. 8 karakter)</span>
                                                    <input
                                                        type="password"
                                                        className="daw-input"
                                                        value={passwordForm.newPassword}
                                                        onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                                                        required
                                                    />
                                                </label>
                                                <label className="daw-field">
                                                    <span>Konfirmasi Kata Sandi Baru</span>
                                                    <input
                                                        type="password"
                                                        className="daw-input"
                                                        value={passwordForm.confirmPassword}
                                                        onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                                                        required
                                                    />
                                                </label>
                                            </div>
                                        </div>
                                        <div className="daw-modal-foot">
                                            <button type="submit" className="daw-btn-soft" disabled={savingPassword}>
                                                {savingPassword ? 'Mengubah...' : 'Ubah Kata Sandi'}
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            </div>
                        </section>
                    )}
                </main>
            </div>

            {addKkOpen && (
                <div className="daw-modal-backdrop" onClick={() => !savingKk && setAddKkOpen(false)}>
                    <div className="daw-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <div>
                                <h3>{editingKkOriginal ? 'Ubah Kartu Keluarga' : 'Tambah Kartu Keluarga'}</h3>
                                <small className="daw-modal-sub">{adminWilayah.nama_wilayah}</small>
                            </div>
                            <button type="button" disabled={savingKk} onClick={() => setAddKkOpen(false)}>×</button>
                        </header>
                        <form onSubmit={handleCreateOrUpdateKk}>
                            <div className="daw-modal-body">
                                <div className="daw-form-grid">
                                    <label className="daw-field daw-field-span">
                                        <span>Nomor KK *</span>
                                        <div className="daw-chip-row">
                                            <span className="daw-badge">{adminWilayah.nama_wilayah} (Terkunci)</span>
                                        </div>
                                        <input
                                            className="daw-input"
                                            placeholder="Contoh: W1-0001"
                                            value={newKkForm.no_kk}
                                            disabled={Boolean(editingKkOriginal)}
                                            onChange={(e) => setNewKkForm((p) => ({ ...p, no_kk: e.target.value }))}
                                            required
                                        />
                                        {!editingKkOriginal && (
                                            <small className="daw-modal-sub">
                                                No. KK terakhir ({adminWilayah.nama_wilayah}): <code>{kkSuggestion.last}</code>{' '}
                                                <button
                                                    type="button"
                                                    className="daw-btn-ghost"
                                                    onClick={() => setNewKkForm((p) => ({ ...p, no_kk: kkSuggestion.next }))}
                                                >
                                                    Isi saran +1 ({kkSuggestion.next})
                                                </button>
                                            </small>
                                        )}
                                    </label>
                                    <label className="daw-field daw-field-span">
                                        <span>Nama Kepala Keluarga *</span>
                                        <input
                                            className="daw-input"
                                            value={newKkForm.nama_kepala_keluarga}
                                            onChange={(e) => setNewKkForm((p) => ({ ...p, nama_kepala_keluarga: e.target.value }))}
                                            required
                                        />
                                    </label>
                                    <label className="daw-field daw-field-span">
                                        <span>Alamat</span>
                                        <input
                                            className="daw-input"
                                            value={newKkForm.alamat}
                                            onChange={(e) => setNewKkForm((p) => ({ ...p, alamat: e.target.value }))}
                                        />
                                    </label>
                                    <label className="daw-field">
                                        <span>RT</span>
                                        <input
                                            className="daw-input"
                                            placeholder="RT"
                                            value={newKkForm.rt}
                                            onChange={(e) => setNewKkForm((p) => ({ ...p, rt: e.target.value }))}
                                        />
                                    </label>
                                    <label className="daw-field">
                                        <span>RW</span>
                                        <input
                                            className="daw-input"
                                            placeholder="RW"
                                            value={newKkForm.rw}
                                            onChange={(e) => setNewKkForm((p) => ({ ...p, rw: e.target.value }))}
                                        />
                                    </label>
                                </div>
                            </div>
                            <footer className="daw-modal-foot">
                                <button type="button" className="daw-btn-ghost" disabled={savingKk} onClick={() => setAddKkOpen(false)}>Batal</button>
                                <button type="submit" className="daw-btn-primary" disabled={savingKk}>
                                    {savingKk ? 'Menyimpan...' : 'Simpan'}
                                </button>
                            </footer>
                        </form>
                    </div>
                </div>
            )}

            {addJemaatOpen && (
                <div className="daw-modal-backdrop" onClick={() => !creatingJemaat && setAddJemaatOpen(false)}>
                    <div className="daw-modal-card is-wide" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <div>
                                <h3>Tambah Data Jemaat</h3>
                                <small className="daw-modal-sub">
                                    Field bertanda * wajib diisi; wilayah terkunci ke {adminWilayah.nama_wilayah}.
                                </small>
                            </div>
                            <button type="button" disabled={creatingJemaat} onClick={() => setAddJemaatOpen(false)}>×</button>
                        </header>

                        <div className="daw-modal-tabs" role="tablist" aria-label="Bagian Form Jemaat">
                            {JEMAAT_TABS.map((label, idx) => (
                                <button
                                    key={label}
                                    type="button"
                                    role="tab"
                                    aria-selected={addJemaatTab === idx}
                                    className={`daw-modal-tab ${addJemaatTab === idx ? 'active' : ''}`}
                                    onClick={() => setAddJemaatTab(idx)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        <form onSubmit={handleCreateJemaat}>
                            <div className="daw-modal-body">
                                <div className="daw-form-grid">
                                    {addJemaatTab === 0 && (
                                        <>
                                            <div className="daw-photo-uploader daw-field-span">
                                                {addPreviewUrl ? (
                                                    <img src={addPreviewUrl} alt="Pratinjau foto" className="daw-photo-preview" />
                                                ) : (
                                                    <div className="daw-avatar-fallback" style={{ width: 64, height: 64, borderRadius: 12 }}>
                                                        {(newJemaat.nama_lengkap || 'JM').slice(0, 2).toUpperCase()}
                                                    </div>
                                                )}
                                                <div className="daw-photo-meta">
                                                    <span className="daw-field">Upload Foto Jemaat (JPG, PNG, WEBP · maks 2 MB)</span>
                                                    <div className="daw-photo-actions">
                                                        <input
                                                            type="file"
                                                            accept="image/jpeg,image/png,image/webp"
                                                            className="daw-input"
                                                            onChange={(e) => {
                                                                const f = e.target.files?.[0] || null;
                                                                const err = validateFotoFile(f);
                                                                if (err) {
                                                                    setErrorMsg(err);
                                                                    e.target.value = '';
                                                                    return;
                                                                }
                                                                setNewJemaat((p) => ({ ...p, fotoFile: f }));
                                                            }}
                                                        />
                                                        {newJemaat.fotoFile && (
                                                            <button
                                                                type="button"
                                                                className="daw-btn-ghost"
                                                                onClick={() => setNewJemaat((p) => ({ ...p, fotoFile: null }))}
                                                            >
                                                                Hapus File
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <label className="daw-field">
                                                <span>NIK * (Wajib)</span>
                                                <input
                                                    className="daw-input"
                                                    value={newJemaat.nik}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, nik: e.target.value }))}
                                                    required
                                                />
                                                <small className="daw-modal-sub">
                                                    NIK numerik terakhir: <code>{nikSuggestion.last}</code>{' '}
                                                    <button
                                                        type="button"
                                                        className="daw-btn-ghost"
                                                        onClick={() => setNewJemaat((p) => ({ ...p, nik: nikSuggestion.next }))}
                                                    >
                                                        Isi saran +1
                                                    </button>
                                                </small>
                                            </label>
                                            <label className="daw-field">
                                                <span>Nama Lengkap * (Wajib)</span>
                                                <input
                                                    className="daw-input"
                                                    value={newJemaat.nama_lengkap}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, nama_lengkap: e.target.value }))}
                                                    required
                                                />
                                            </label>
                                            <label className="daw-field">
                                                <span>Wilayah * (Terkunci)</span>
                                                <input className="daw-input is-locked" value={adminWilayah.nama_wilayah} disabled />
                                            </label>
                                            <label className="daw-field">
                                                <span>Jenis Kelamin</span>
                                                <select
                                                    className="daw-input"
                                                    value={newJemaat.jenis_kelamin}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, jenis_kelamin: e.target.value }))}
                                                >
                                                    <option value="Laki-laki">Laki-laki</option>
                                                    <option value="Perempuan">Perempuan</option>
                                                </select>
                                            </label>
                                            <label className="daw-field">
                                                <span>Tempat Lahir</span>
                                                <input
                                                    className="daw-input"
                                                    placeholder="Contoh: Yogyakarta"
                                                    value={newJemaat.tmpt_lhr}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, tmpt_lhr: e.target.value }))}
                                                />
                                            </label>
                                            <label className="daw-field">
                                                <span>Tanggal Lahir</span>
                                                <input
                                                    type="date"
                                                    className="daw-input"
                                                    value={newJemaat.tgl_lhr}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, tgl_lhr: e.target.value }))}
                                                />
                                            </label>
                                            <label className="daw-field">
                                                <span>Golongan Darah</span>
                                                <select
                                                    className="daw-input"
                                                    value={newJemaat.gol_darah}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, gol_darah: e.target.value }))}
                                                >
                                                    <option value="">Pilih</option>
                                                    <option value="A">A</option>
                                                    <option value="B">B</option>
                                                    <option value="AB">AB</option>
                                                    <option value="O">O</option>
                                                </select>
                                            </label>
                                            <label className="daw-field">
                                                <span>Status Jemaat</span>
                                                <select
                                                    className="daw-input"
                                                    value={newJemaat.status_jemaat}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, status_jemaat: e.target.value }))}
                                                >
                                                    {ALLOWED_WILAYAH_STATUS.map((st) => (
                                                        <option key={st} value={st}>{st}</option>
                                                    ))}
                                                </select>
                                            </label>
                                            <label className="daw-field daw-field-span">
                                                <span>No. HP / WA</span>
                                                <input
                                                    className="daw-input"
                                                    placeholder="08..."
                                                    value={newJemaat.no_hp}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, no_hp: e.target.value }))}
                                                />
                                            </label>
                                        </>
                                    )}

                                    {addJemaatTab === 1 && (
                                        <>
                                            <label className="daw-field">
                                                <span>Kartu Keluarga (No. KK) *</span>
                                                <select
                                                    className="daw-input"
                                                    value={newJemaat.no_kk}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, no_kk: e.target.value }))}
                                                    required
                                                >
                                                    <option value="">-- Pilih No. KK Terdaftar --</option>
                                                    {kkList.map((kk) => (
                                                        <option key={kk.key} value={kk.no_kk}>
                                                            {kk.no_kk} — {kk.kepala} ({kk.alamatLengkap})
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                            <label className="daw-field">
                                                <span>Hubungan dalam Keluarga (Opsional / Belum tersimpan ke DB)</span>
                                                <select
                                                    className="daw-input"
                                                    value={newJemaat.hubungan_kk}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, hubungan_kk: e.target.value }))}
                                                >
                                                    <option value="Kepala Keluarga">Kepala Keluarga</option>
                                                    <option value="Istri">Istri</option>
                                                    <option value="Anak">Anak</option>
                                                    <option value="Anggota Keluarga">Anggota Keluarga</option>
                                                </select>
                                            </label>
                                        </>
                                    )}

                                    {addJemaatTab === 2 && (
                                        <>
                                            <label className="daw-field">
                                                <span className="daw-inline-check">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(newJemaat.status_baptis)}
                                                        onChange={(e) => setNewJemaat((p) => ({
                                                            ...p,
                                                            status_baptis: e.target.checked,
                                                            status_sidi: e.target.checked ? p.status_sidi : false,
                                                        }))}
                                                    />
                                                    Sudah Baptis
                                                </span>
                                                <input
                                                    type="date"
                                                    className="daw-input"
                                                    value={newJemaat.tgl_baptis}
                                                    onChange={(e) => setNewJemaat((p) => ({
                                                        ...p,
                                                        tgl_baptis: e.target.value,
                                                        status_baptis: e.target.value ? true : p.status_baptis,
                                                    }))}
                                                />
                                            </label>
                                            <label className="daw-field">
                                                <span className="daw-inline-check">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(newJemaat.status_sidi)}
                                                        onChange={(e) => setNewJemaat((p) => ({
                                                            ...p,
                                                            status_sidi: e.target.checked,
                                                            status_baptis: e.target.checked ? true : p.status_baptis,
                                                        }))}
                                                    />
                                                    Sudah Sidi
                                                </span>
                                                <input
                                                    type="date"
                                                    className="daw-input"
                                                    value={newJemaat.tgl_sidi}
                                                    onChange={(e) => setNewJemaat((p) => ({
                                                        ...p,
                                                        tgl_sidi: e.target.value,
                                                        status_sidi: e.target.value ? true : p.status_sidi,
                                                        status_baptis: e.target.value ? true : p.status_baptis,
                                                    }))}
                                                />
                                            </label>
                                            <label className="daw-field daw-field-span">
                                                <span>Tanggal Pernikahan</span>
                                                <input
                                                    type="date"
                                                    className="daw-input"
                                                    value={newJemaat.tgl_pernikahan}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, tgl_pernikahan: e.target.value }))}
                                                />
                                            </label>
                                        </>
                                    )}

                                    {addJemaatTab === 3 && (
                                        <>
                                            <label className="daw-field">
                                                <span>Pendidikan Terakhir (Belum tersimpan ke DB)</span>
                                                <input
                                                    className="daw-input"
                                                    value={newJemaat.pendidikan}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, pendidikan: e.target.value }))}
                                                />
                                            </label>
                                            <label className="daw-field">
                                                <span>Pekerjaan (Belum tersimpan ke DB)</span>
                                                <input
                                                    className="daw-input"
                                                    value={newJemaat.pekerjaan}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, pekerjaan: e.target.value }))}
                                                />
                                            </label>
                                            <label className="daw-field daw-field-span">
                                                <span>Bakat / Minat Pelayanan (Belum tersimpan ke DB)</span>
                                                <input
                                                    className="daw-input"
                                                    value={newJemaat.bakat_minat}
                                                    onChange={(e) => setNewJemaat((p) => ({ ...p, bakat_minat: e.target.value }))}
                                                />
                                            </label>
                                        </>
                                    )}
                                </div>
                            </div>

                            <footer className="daw-modal-foot">
                                <button type="button" className="daw-btn-ghost" disabled={creatingJemaat} onClick={() => setAddJemaatOpen(false)}>Batal</button>
                                {addJemaatTab > 0 && (
                                    <button
                                        type="button"
                                        className="daw-btn-ghost"
                                        disabled={creatingJemaat}
                                        onClick={() => setAddJemaatTab((t) => Math.max(0, t - 1))}
                                    >
                                        Kembali
                                    </button>
                                )}
                                {addJemaatTab < JEMAAT_TABS.length - 1 && (
                                    <button
                                        type="button"
                                        className="daw-btn-soft"
                                        onClick={() => setAddJemaatTab((t) => Math.min(JEMAAT_TABS.length - 1, t + 1))}
                                    >
                                        Lanjut
                                    </button>
                                )}
                                <button type="submit" className="daw-btn-primary" disabled={creatingJemaat}>
                                    {creatingJemaat ? 'Menyimpan...' : 'Simpan'}
                                </button>
                            </footer>
                        </form>
                    </div>
                </div>
            )}

            {selectedKk && (
                <div className="daw-modal-backdrop" onClick={() => setSelectedKk(null)}>
                    <div className="daw-modal-card is-wide" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <div>
                                <h3>Detail KK {maskIdentifier(selectedKk.no_kk, maskIdentifiers)}</h3>
                                <small className="daw-modal-sub">
                                    <strong>Kepala Keluarga:</strong> {selectedKk.kepala} · <strong>Alamat:</strong> {selectedKk.alamatLengkap} ({selectedKk.jumlah} jiwa)
                                </small>
                            </div>
                            <button type="button" onClick={() => setSelectedKk(null)}>×</button>
                        </header>
                        <div className="daw-modal-body">
                            <div className="daw-table-wrap">
                                <table className="daw-table">
                                    <thead>
                                        <tr>
                                            <th>Nama</th>
                                            <th>NIK</th>
                                            <th>Hubungan</th>
                                            <th>Wilayah</th>
                                            <th>Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {selectedKk.anggota.map((anggota) => (
                                            <tr key={anggota.nik}>
                                                <td><strong>{anggota.nama_lengkap}</strong></td>
                                                <td>{maskIdentifier(anggota.nik, maskIdentifiers)}</td>
                                                <td>-</td>
                                                <td>{adminWilayah.nama_wilayah}</td>
                                                <td className="daw-actions">
                                                    <button
                                                        type="button"
                                                        className="daw-btn-ghost"
                                                        onClick={() => setSelectedJemaat(anggota)}
                                                    >
                                                        Detail
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <footer className="daw-modal-foot">
                            {canMutate && (
                                <button
                                    type="button"
                                    className="daw-btn-soft"
                                    onClick={() => openAddAnggotaModal(selectedKk.no_kk)}
                                >
                                    + Tambah Jemaat di KK Ini
                                </button>
                            )}
                            <button type="button" className="daw-btn-primary" onClick={() => setSelectedKk(null)}>
                                Tutup
                            </button>
                        </footer>
                    </div>
                </div>
            )}

            {ultahModalOpen && (
                <div className="daw-modal-backdrop" onClick={() => setUltahModalOpen(false)}>
                    <div className="daw-modal-card is-wide" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <div>
                                <h3>
                                    {ultahKind === 'anniversary'
                                        ? 'Ucapan Ultah Pernikahan'
                                        : 'Ucapan Ultah Pribadi'} — {adminWilayah.nama_wilayah}
                                </h3>
                                <small className="daw-modal-sub">
                                    Template &amp; tombol WhatsApp khusus PJ Ibadah
                                </small>
                            </div>
                            <button type="button" onClick={() => setUltahModalOpen(false)}>×</button>
                        </header>

                        <div className="daw-ultah-toolbar">
                            <div className="daw-seg-group" role="tablist" aria-label="Rentang tanggal">
                                <button
                                    type="button"
                                    className={`daw-seg-btn ${ultahScope === 'today' ? 'active' : ''}`}
                                    onClick={() => setUltahScope('today')}
                                >
                                    Hari Ini ({ultahKind === 'anniversary' ? todayAnniversaryCount : todayBirthdayCount})
                                </button>
                                <button
                                    type="button"
                                    className={`daw-seg-btn ${ultahScope === 'month' ? 'active' : ''}`}
                                    onClick={() => setUltahScope('month')}
                                >
                                    Bulan {namaBulanSekarang} ({ultahKind === 'anniversary' ? monthAnniversaryCount : monthBirthdayCount})
                                </button>
                            </div>

                            <div className="daw-seg-group" role="tablist" aria-label="Jenis ulang tahun">
                                <button
                                    type="button"
                                    className={`daw-seg-btn ${ultahKind === 'birthday' ? 'active' : ''}`}
                                    onClick={() => setUltahKind('birthday')}
                                >
                                    Ultah Pribadi
                                </button>
                                <button
                                    type="button"
                                    className={`daw-seg-btn ${ultahKind === 'anniversary' ? 'active' : ''}`}
                                    onClick={() => setUltahKind('anniversary')}
                                >
                                    Ultah Pernikahan
                                </button>
                            </div>
                        </div>

                        <div className="daw-modal-body daw-ultah-list">
                            {visibleUltahEvents.length === 0 ? (
                                <p className="daw-empty">
                                    Tidak ada jadwal ulang tahun pada filter ini.
                                </p>
                            ) : (
                                visibleUltahEvents.map((ev) => {
                                    const isAnniv = ev.kind === 'anniversary';
                                    const waUrl = buildWaUrl(ev.phone, buildPjMessage(ev));
                                    return (
                                        <div className="daw-ultah-row" key={ev.id}>
                                            <div className="daw-ultah-info">
                                                <div className="daw-ultah-title-line">
                                                    <strong>{ev.name}</strong>
                                                    <span className={`daw-kind-badge is-${ev.kind}`}>
                                                        {isAnniv ? 'Ultah Pernikahan' : 'Ultah Pribadi'}
                                                    </span>
                                                    {ev.isToday && (
                                                        <span className="daw-today-badge">Hari Ini</span>
                                                    )}
                                                </div>
                                                <small>
                                                    {ev.dateStr} · Ke-{ev.milestone} · No. HP: {ev.phone || 'Belum ada'}
                                                </small>
                                            </div>

                                            <div className="daw-ultah-actions">
                                                <button
                                                    type="button"
                                                    className="daw-btn-ghost"
                                                    onClick={() => handleCopyMessage(ev)}
                                                >
                                                    {isAnniv ? 'Salin Pernikahan' : 'Salin Pribadi'}
                                                </button>
                                                <a
                                                    href={waUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className={isAnniv ? 'daw-btn-wa is-anniv' : 'daw-btn-wa is-bday'}
                                                >
                                                    {isAnniv ? 'WA Pernikahan' : 'WA Pribadi'}
                                                </a>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        <footer className="daw-modal-foot">
                            <button
                                type="button"
                                className="daw-btn-primary"
                                onClick={() => setUltahModalOpen(false)}
                            >
                                Tutup
                            </button>
                        </footer>
                    </div>
                </div>
            )}

            {selectedJemaat && (
                <div className="daw-modal-backdrop" onClick={() => setSelectedJemaat(null)}>
                    <div className="daw-modal-card daw-detail-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <div>
                                <h3>Detail Warga Jemaat</h3>
                                <small className="daw-modal-sub">{adminWilayah.nama_wilayah}</small>
                            </div>
                            <button type="button" onClick={() => setSelectedJemaat(null)}>×</button>
                        </header>

                        <div className="daw-modal-body">
                            <div className="daw-profile-hero">
                                <div className="daw-profile-left">
                                    {selectedJemaat.foto ? (
                                        <img
                                            src={selectedJemaat.foto}
                                            alt={selectedJemaat.nama_lengkap}
                                            className="daw-avatar-img"
                                        />
                                    ) : (
                                        <div className="daw-avatar-fallback" style={{ width: 62, height: 62, borderRadius: 14 }}>
                                            {(selectedJemaat.nama_lengkap || 'J').slice(0, 2).toUpperCase()}
                                        </div>
                                    )}
                                    <div>
                                        <h4 className="daw-profile-name">{selectedJemaat.nama_lengkap}</h4>
                                        <div className="daw-chip-row">
                                            <span className="daw-chip daw-chip--ok">{selectedJemaat.status_jemaat || '-'}</span>
                                            <span className="daw-chip daw-chip--warm">{getSakramenBucket(selectedJemaat)}</span>
                                            <span className="daw-chip daw-chip--neutral">
                                                {isSimpatisan(selectedJemaat) ? 'Simpatisan' : 'Jemaat Tetap GKJ'}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="daw-profile-meta">
                                    <span>NIK: <strong>{maskIdentifier(selectedJemaat.nik, maskIdentifiers)}</strong></span>
                                    <span>KK: <strong>{maskIdentifier(selectedJemaat.no_kk, maskIdentifiers)}</strong></span>
                                </div>
                            </div>

                            <div className="daw-detail-grid">
                                <div className="daw-kv"><span>Wilayah</span><strong>{adminWilayah.nama_wilayah}</strong></div>
                                <div className="daw-kv"><span>Jenis Kelamin</span><strong>{selectedJemaat.jenis_kelamin || '-'}</strong></div>
                                <div className="daw-kv"><span>TTL</span><strong>{selectedJemaat.tmpt_lhr || '-'}, {formatTanggalIndo(selectedJemaat.tgl_lhr)}</strong></div>
                                <div className="daw-kv"><span>Usia</span><strong>{hitungUsia(selectedJemaat.tgl_lhr) ?? '-'} th</strong></div>
                                <div className="daw-kv"><span>Gol. Darah</span><strong>{selectedJemaat.gol_darah || '-'}</strong></div>
                                <div className="daw-kv"><span>No. HP</span><strong>{selectedJemaat.no_hp || '-'}</strong></div>
                                <div className="daw-kv">
                                    <span>Baptis / Sidi</span>
                                    <strong>
                                        {detailSakramen?.tgl_baptis ? formatTanggalIndo(detailSakramen.tgl_baptis) : '-'} /{' '}
                                        {detailSakramen?.tgl_sidi ? formatTanggalIndo(detailSakramen.tgl_sidi) : '-'}
                                    </strong>
                                </div>
                                <div className="daw-kv">
                                    <span>Pernikahan</span>
                                    <strong>
                                        {detailSakramen?.tgl_pernikahan ? formatTanggalIndo(detailSakramen.tgl_pernikahan) : '-'}
                                    </strong>
                                </div>
                                <div className="daw-kv daw-field-span"><span>Alamat KK</span><strong>{getAlamatLengkap(selectedJemaat)}</strong></div>
                            </div>

                            <div className="daw-detail-extra">
                                <div className="daw-extra-row">
                                    <span>Kepala Keluarga:</span>
                                    <strong>{selectedJemaat.keluarga?.nama_kepala_keluarga || '-'}</strong>
                                </div>
                                <div className="daw-extra-row">
                                    <span>Status Keaktifan Gerejawi:</span>
                                    <strong>{detailSakramen?.status_keaktifan || selectedJemaat.status_jemaat || '-'}</strong>
                                </div>
                            </div>
                        </div>

                        <footer className="daw-modal-foot">
                            {canMutate && (
                                <button
                                    type="button"
                                    className="daw-btn-soft"
                                    onClick={() => {
                                        const target = selectedJemaat;
                                        setSelectedJemaat(null);
                                        openEditModal(target);
                                    }}
                                >
                                    Ubah Data
                                </button>
                            )}
                            <button type="button" className="daw-btn-primary" onClick={() => setSelectedJemaat(null)}>
                                Tutup
                            </button>
                        </footer>
                    </div>
                </div>
            )}

            {editingJemaat && (
                <div className="daw-modal-backdrop" onClick={() => !saving && setEditingJemaat(null)}>
                    <div className="daw-modal-card is-wide" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <div>
                                <h3>Ubah Biodata Wilayah</h3>
                                <small className="daw-modal-sub">
                                    NIK terkunci · {adminWilayah.nama_wilayah}
                                </small>
                            </div>
                            <button type="button" disabled={saving} onClick={() => setEditingJemaat(null)}>×</button>
                        </header>

                        <div className="daw-modal-tabs" role="tablist" aria-label="Bagian Edit Jemaat">
                            {EDIT_JEMAAT_TABS.map((label, idx) => (
                                <button
                                    key={label}
                                    type="button"
                                    role="tab"
                                    aria-selected={editJemaatTab === idx}
                                    className={`daw-modal-tab ${editJemaatTab === idx ? 'active' : ''}`}
                                    onClick={() => setEditJemaatTab(idx)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        <form onSubmit={handleUpdateJemaat}>
                            <div className="daw-modal-body">
                                <div className="daw-form-grid">
                                    {editJemaatTab === 0 && (
                                        <>
                                            <div className="daw-photo-uploader daw-field-span">
                                                {editPreviewUrl ? (
                                                    <img
                                                        src={editPreviewUrl}
                                                        alt="Pratinjau foto baru"
                                                        className="daw-photo-preview"
                                                    />
                                                ) : editingJemaat.foto ? (
                                                    <img
                                                        src={editingJemaat.foto}
                                                        alt={editingJemaat.nama_lengkap}
                                                        className="daw-photo-preview"
                                                    />
                                                ) : (
                                                    <div className="daw-avatar-fallback" style={{ width: 64, height: 64, borderRadius: 12 }}>
                                                        {(editingJemaat.nama_lengkap || 'J').slice(0, 2).toUpperCase()}
                                                    </div>
                                                )}
                                                <div className="daw-photo-meta">
                                                    <span className="daw-field">Ganti Foto Jemaat (JPG, PNG, WEBP · maks 2 MB)</span>
                                                    <div className="daw-photo-actions">
                                                        <input
                                                            type="file"
                                                            accept="image/jpeg,image/png,image/webp"
                                                            className="daw-input"
                                                            onChange={(e) => {
                                                                const f = e.target.files?.[0] || null;
                                                                const err = validateFotoFile(f);
                                                                if (err) {
                                                                    setErrorMsg(err);
                                                                    e.target.value = '';
                                                                    return;
                                                                }
                                                                setEditingFotoFile(f);
                                                            }}
                                                        />
                                                        {editingFotoFile && (
                                                            <button
                                                                type="button"
                                                                className="daw-btn-ghost"
                                                                onClick={() => setEditingFotoFile(null)}
                                                            >
                                                                Batal File
                                                            </button>
                                                        )}
                                                        {editingJemaat.foto && !editingFotoFile && (
                                                            <button
                                                                type="button"
                                                                className="daw-btn-danger"
                                                                onClick={() => setEditingJemaat((p) => ({ ...p, foto: null }))}
                                                            >
                                                                Hapus Foto
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <label className="daw-field">
                                                <span>NIK (Terkunci)</span>
                                                <input className="daw-input is-locked" value={editingJemaat.nik} disabled />
                                            </label>
                                            <label className="daw-field">
                                                <span>Nama Lengkap *</span>
                                                <input
                                                    className="daw-input"
                                                    value={editingJemaat.nama_lengkap || ''}
                                                    onChange={(e) => setEditingJemaat({ ...editingJemaat, nama_lengkap: e.target.value })}
                                                    required
                                                />
                                            </label>
                                            <label className="daw-field">
                                                <span>Jenis Kelamin</span>
                                                <select
                                                    className="daw-input"
                                                    value={editingJemaat.jenis_kelamin || 'Laki-laki'}
                                                    onChange={(e) => setEditingJemaat({ ...editingJemaat, jenis_kelamin: e.target.value })}
                                                >
                                                    <option value="Laki-laki">Laki-laki</option>
                                                    <option value="Perempuan">Perempuan</option>
                                                </select>
                                            </label>
                                            <label className="daw-field">
                                                <span>Golongan Darah</span>
                                                <select
                                                    className="daw-input"
                                                    value={editingJemaat.gol_darah || ''}
                                                    onChange={(e) => setEditingJemaat({ ...editingJemaat, gol_darah: e.target.value })}
                                                >
                                                    <option value="">Pilih</option>
                                                    <option value="A">A</option>
                                                    <option value="B">B</option>
                                                    <option value="AB">AB</option>
                                                    <option value="O">O</option>
                                                </select>
                                            </label>
                                            <label className="daw-field">
                                                <span>Tempat Lahir</span>
                                                <input
                                                    className="daw-input"
                                                    value={editingJemaat.tmpt_lhr || ''}
                                                    onChange={(e) => setEditingJemaat({ ...editingJemaat, tmpt_lhr: e.target.value })}
                                                />
                                            </label>
                                            <label className="daw-field">
                                                <span>Tanggal Lahir</span>
                                                <input
                                                    type="date"
                                                    className="daw-input"
                                                    value={editingJemaat.tgl_lhr || ''}
                                                    onChange={(e) => setEditingJemaat({ ...editingJemaat, tgl_lhr: e.target.value })}
                                                />
                                            </label>
                                        </>
                                    )}

                                    {editJemaatTab === 1 && (
                                        <>
                                            <label className="daw-field">
                                                <span>Kartu Keluarga (No. KK)</span>
                                                <select
                                                    className="daw-input"
                                                    value={editingJemaat.no_kk || ''}
                                                    onChange={(e) => setEditingJemaat({ ...editingJemaat, no_kk: e.target.value })}
                                                >
                                                    <option value="">-- Pilih No. KK Terdaftar --</option>
                                                    {kkList.map((kk) => (
                                                        <option key={kk.key} value={kk.no_kk}>
                                                            {kk.no_kk} — {kk.kepala}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                            <label className="daw-field">
                                                <span>Status Jemaat</span>
                                                <select
                                                    className="daw-input"
                                                    value={
                                                        ALLOWED_WILAYAH_STATUS.includes(editingJemaat.status_jemaat)
                                                            ? editingJemaat.status_jemaat
                                                            : 'Aktif'
                                                    }
                                                    onChange={(e) => setEditingJemaat({ ...editingJemaat, status_jemaat: e.target.value })}
                                                >
                                                    <option value="Aktif">Aktif</option>
                                                    <option value="Pasif">Pasif</option>
                                                    <option value="Tidak Aktif">Tidak Aktif</option>
                                                    <option value="Simpatisan">Simpatisan</option>
                                                </select>
                                            </label>
                                            <label className="daw-field daw-field-span">
                                                <span>No. HP / WA</span>
                                                <input
                                                    className="daw-input"
                                                    value={editingJemaat.no_hp || ''}
                                                    onChange={(e) => setEditingJemaat({ ...editingJemaat, no_hp: e.target.value })}
                                                    placeholder="08xxxxxxxx"
                                                />
                                            </label>
                                        </>
                                    )}

                                    {editJemaatTab === 2 && (
                                        <>
                                            <label className="daw-field">
                                                <span className="daw-inline-check">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(editingJemaat.status_baptis)}
                                                        onChange={(e) => setEditingJemaat((p) => ({
                                                            ...p,
                                                            status_baptis: e.target.checked,
                                                            status_sidi: e.target.checked ? p.status_sidi : false,
                                                        }))}
                                                    />
                                                    Sudah Baptis
                                                </span>
                                                <input
                                                    type="date"
                                                    className="daw-input"
                                                    value={editingJemaat.tgl_baptis || ''}
                                                    onChange={(e) => setEditingJemaat((p) => ({
                                                        ...p,
                                                        tgl_baptis: e.target.value,
                                                        status_baptis: e.target.value ? true : p.status_baptis,
                                                    }))}
                                                />
                                            </label>
                                            <label className="daw-field">
                                                <span className="daw-inline-check">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(editingJemaat.status_sidi)}
                                                        onChange={(e) => setEditingJemaat((p) => ({
                                                            ...p,
                                                            status_sidi: e.target.checked,
                                                            status_baptis: e.target.checked ? true : p.status_baptis,
                                                        }))}
                                                    />
                                                    Sudah Sidi
                                                </span>
                                                <input
                                                    type="date"
                                                    className="daw-input"
                                                    value={editingJemaat.tgl_sidi || ''}
                                                    onChange={(e) => setEditingJemaat((p) => ({
                                                        ...p,
                                                        tgl_sidi: e.target.value,
                                                        status_sidi: e.target.value ? true : p.status_sidi,
                                                        status_baptis: e.target.value ? true : p.status_baptis,
                                                    }))}
                                                />
                                            </label>
                                            <label className="daw-field daw-field-span">
                                                <span>Tanggal Pernikahan</span>
                                                <input
                                                    type="date"
                                                    className="daw-input"
                                                    value={editingJemaat.tgl_pernikahan || ''}
                                                    onChange={(e) => setEditingJemaat((p) => ({ ...p, tgl_pernikahan: e.target.value }))}
                                                />
                                            </label>
                                        </>
                                    )}
                                </div>
                            </div>
                            <footer className="daw-modal-foot">
                                <button type="button" className="daw-btn-ghost" disabled={saving} onClick={() => setEditingJemaat(null)}>
                                    Batal
                                </button>
                                {editJemaatTab > 0 && (
                                    <button
                                        type="button"
                                        className="daw-btn-ghost"
                                        disabled={saving}
                                        onClick={() => setEditJemaatTab((t) => Math.max(0, t - 1))}
                                    >
                                        Kembali
                                    </button>
                                )}
                                {editJemaatTab < EDIT_JEMAAT_TABS.length - 1 && (
                                    <button
                                        type="button"
                                        className="daw-btn-soft"
                                        onClick={() => setEditJemaatTab((t) => Math.min(EDIT_JEMAAT_TABS.length - 1, t + 1))}
                                    >
                                        Lanjut
                                    </button>
                                )}
                                <button type="submit" className="daw-btn-primary" disabled={saving}>
                                    {saving ? 'Menyimpan...' : 'Simpan'}
                                </button>
                            </footer>
                        </form>
                    </div>
                </div>
            )}

            {pendingDeleteKk && (
                <div className="daw-modal-backdrop" onClick={() => !savingKk && setPendingDeleteKk(null)}>
                    <div className="daw-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <h3>Konfirmasi Hapus Kartu Keluarga</h3>
                            <button type="button" disabled={savingKk} onClick={() => setPendingDeleteKk(null)}>×</button>
                        </header>
                        <div className="daw-modal-body">
                            <p>
                                Yakin ingin menghapus KK <strong>{pendingDeleteKk.no_kk}</strong> ({pendingDeleteKk.kepala})?
                            </p>
                        </div>
                        <footer className="daw-modal-foot">
                            <button type="button" className="daw-btn-ghost" disabled={savingKk} onClick={() => setPendingDeleteKk(null)}>Batal</button>
                            <button type="button" className="daw-btn-danger-solid" disabled={savingKk} onClick={handleConfirmDeleteKk}>
                                {savingKk ? 'Menghapus...' : 'Ya, Hapus'}
                            </button>
                        </footer>
                    </div>
                </div>
            )}

            {pendingDelete && (
                <div className="daw-modal-backdrop" onClick={() => !deleting && setPendingDelete(null)}>
                    <div className="daw-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <h3>Konfirmasi Hapus Data Jemaat</h3>
                            <button type="button" disabled={deleting} onClick={() => setPendingDelete(null)}>×</button>
                        </header>
                        <div className="daw-modal-body">
                            <p>
                                Yakin ingin menghapus <strong>{pendingDelete.nama_lengkap}</strong> (NIK:{' '}
                                <code>{pendingDelete.nik}</code>) dari <strong>{adminWilayah.nama_wilayah}</strong>?
                            </p>
                            <small className="daw-modal-sub">
                                Tindakan ini akan menghapus data dari database wilayah dan tidak dapat dibatalkan otomatis.
                            </small>
                        </div>
                        <footer className="daw-modal-foot">
                            <button
                                type="button"
                                className="daw-btn-ghost"
                                disabled={deleting}
                                onClick={() => setPendingDelete(null)}
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                className="daw-btn-danger-solid"
                                disabled={deleting}
                                onClick={handleConfirmDeleteJemaat}
                            >
                                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
                            </button>
                        </footer>
                    </div>
                </div>
            )}

            {logoutModalOpen && (
                <div className="daw-modal-backdrop" onClick={() => !loggingOut && setLogoutModalOpen(false)}>
                    <div className="daw-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <h3>Konfirmasi Keluar</h3>
                            <button
                                type="button"
                                disabled={loggingOut}
                                onClick={() => setLogoutModalOpen(false)}
                            >
                                ×
                            </button>
                        </header>
                        <div className="daw-modal-body">
                            <p>
                                Yakin ingin keluar dari akun <strong>{userEmail || 'Admin Wilayah'}</strong>?
                            </p>
                            <small className="daw-modal-sub">
                                Anda perlu masuk kembali untuk mengakses Dashboard {adminWilayah.nama_wilayah}.
                            </small>
                        </div>
                        <footer className="daw-modal-foot">
                            <button
                                type="button"
                                className="daw-btn-ghost"
                                disabled={loggingOut}
                                onClick={() => setLogoutModalOpen(false)}
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                className="daw-btn-danger-solid"
                                disabled={loggingOut}
                                onClick={handleConfirmLogout}
                            >
                                {loggingOut ? 'Keluar...' : 'Ya, Keluar'}
                            </button>
                        </footer>
                    </div>
                </div>
            )}
        </div>
    );
}
