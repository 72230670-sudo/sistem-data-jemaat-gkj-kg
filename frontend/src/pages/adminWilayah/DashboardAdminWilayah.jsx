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

const ICON_PATHS = {
    info: 'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
};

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

function DonutChart({ title, subtitle, totalLabel, segments }) {
    const total = segments.reduce((sum, s) => sum + s.value, 0);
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
                    {total > 0 && segments.map((seg) => {
                        const dash = (seg.value / total) * circumference;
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
                    <text x="72" y="68" textAnchor="middle" className="daw-donut-total">{total}</text>
                    <text x="72" y="86" textAnchor="middle" className="daw-donut-sub">{totalLabel}</text>
                </svg>

                <div className="daw-legend">
                    {segments.map((seg) => {
                        const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
                        return (
                            <div className="daw-legend-row" key={seg.label}>
                                <span className="daw-legend-dot" style={{ backgroundColor: seg.color }} />
                                <span className="daw-legend-label">{seg.label}</span>
                                <strong className="daw-legend-val">{seg.value} ({pct}%)</strong>
                            </div>
                        );
                    })}
                </div>
            </div>
        </article>
    );
}

function ColumnBarChart({ title, subtitle, items, totalRef }) {
    const maxVal = Math.max(...items.map((i) => i.value), 1);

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
                    const pct = Math.round((item.value / maxVal) * 100);
                    const sharePct = totalRef > 0 ? Math.round((item.value / totalRef) * 100) : 0;
                    return (
                        <div className="daw-col-item" key={item.label}>
                            <span className="daw-col-val">
                                {item.value} {totalRef > 0 ? `(${sharePct}%)` : ''}
                            </span>
                            <div className="daw-col-track">
                                <div
                                    className="daw-col-fill"
                                    style={{
                                        height: `${item.value > 0 ? Math.max(pct, 6) : 0}%`,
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
    const totalBaptis = baptisSaja + sidi;
    const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);

    const segments = [
        { label: 'Baptis & Sidi', value: sidi, color: '#1b6b3a' },
        { label: 'Baptis (Blm Sidi)', value: baptisSaja, color: '#d97706' },
        { label: 'Belum Baptis', value: belum, color: '#9ca3af' },
    ];

    return (
        <article className="daw-chart-card">
            <header className="daw-chart-head">
                <h4>Status Baptis &amp; Sidi</h4>
                <span>Sebaran eksklusif {total} jiwa (total sama dengan jemaat wilayah)</span>
            </header>

            <div className="daw-stack-wrap">
                <div className="daw-stack-bar" role="img" aria-label="Sebaran Status Baptis dan Sidi">
                    {segments.map((seg) => (
                        <div
                            key={seg.label}
                            className="daw-stack-seg"
                            style={{
                                width: `${total > 0 ? (seg.value / total) * 100 : 0}%`,
                                backgroundColor: seg.color,
                            }}
                            title={`${seg.label}: ${seg.value} (${pct(seg.value)}%)`}
                        />
                    ))}
                </div>

                <div className="daw-stack-legend">
                    {segments.map((seg) => (
                        <div className="daw-stack-item" key={seg.label}>
                            <span className="daw-legend-dot" style={{ backgroundColor: seg.color }} />
                            <span>{seg.label}</span>
                            <strong>{seg.value} ({pct(seg.value)}%)</strong>
                        </div>
                    ))}
                </div>

                <div className="daw-funnel-metrics">
                    <div className="daw-funnel-row">
                        <span>Kumulatif Sudah Baptis (syarat Sidi)</span>
                        <strong>{totalBaptis} / {total} ({pct(totalBaptis)}%)</strong>
                    </div>
                    <div className="daw-funnel-track">
                        <div
                            className="daw-funnel-fill is-baptis"
                            style={{ width: `${pct(totalBaptis)}%` }}
                        />
                    </div>

                    <div className="daw-funnel-row">
                        <span>Kumulatif Sudah Sidi</span>
                        <strong>{sidi} / {total} ({pct(sidi)}%)</strong>
                    </div>
                    <div className="daw-funnel-track">
                        <div
                            className="daw-funnel-fill is-sidi"
                            style={{ width: `${pct(sidi)}%` }}
                        />
                    </div>
                </div>
            </div>
        </article>
    );
}

export default function DashboardAdminWilayah() {
    const navigate = useNavigate();
    const mountedRef = useRef(true);

    const [currentUserId, setCurrentUserId] = useState(null);
    const [userRole, setUserRole] = useState(null);
    const [userEmail, setUserEmail] = useState('');
    const [adminWilayah, setAdminWilayah] = useState({ id_wil: null, nama_wilayah: 'Wilayah' });

    const [activeMenu, setActiveMenu] = useState('jemaat');
    const [jemaatList, setJemaatList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [notice, setNotice] = useState('');

    // Filter Daftar Jemaat
    const [searchTerm, setSearchTerm] = useState('');
    const [filterGender, setFilterGender] = useState('');
    const [filterKeanggotaan, setFilterKeanggotaan] = useState('');
    const [filterUltah, setFilterUltah] = useState(false);

    // Filter & Modal Kartu Keluarga
    const [kkSearchTerm, setKkSearchTerm] = useState('');
    const [kkSizeFilter, setKkSizeFilter] = useState('all'); // 'all' | '1' | '2-3' | '4+'
    const [selectedKk, setSelectedKk] = useState(null);

    // Modal Detail / Edit / Delete Jemaat
    const [selectedJemaat, setSelectedJemaat] = useState(null);
    const [editingJemaat, setEditingJemaat] = useState(null);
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

    const fetchJemaatByWilayah = useCallback(async (idWil) => {
        const { data, error } = await supabase
            .from('jemaat')
            .select(`
                nik, id_wil, no_kk, id_user, nama_lengkap, jenis_kelamin,
                tmpt_lhr, tgl_lhr, gol_darah, no_hp, status_jemaat, foto,
                keluarga (nama_kepala_keluarga, alamat, rt, rw),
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

            const byNik = new Map((gerejawiRows || []).map((g) => [g.nik, g]));
            setJemaatList(rows.map((r) => ({ ...r, gerejawi: byNik.get(r.nik) || null })));
            return;
        }

        setJemaatList(rows);
    }, []);

    const checkUserAndFetchData = useCallback(async () => {
        setLoading(true);
        setErrorMsg('');

        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !session) {
            navigate('/login', { replace: true });
            return;
        }

        if (!mountedRef.current) return;
        setCurrentUserId(session.user.id);
        setUserEmail(session.user.email || '');

        const { data: userData, error: userError } = await supabase
            .from('users')
            .select('role')
            .eq('id_user', session.user.id)
            .single();

        if (userError || !userData) {
            setErrorMsg('Profil peran pengguna tidak ditemukan.');
            setLoading(false);
            return;
        }

        setUserRole(userData.role);

        if (userData.role === 'superAdmin') {
            setErrorMsg('Akun ini terdaftar sebagai Super Admin. Gunakan halaman /super-admin untuk entry persembahan bulanan dan akses lintas wilayah.');
            setLoading(false);
            return;
        }

        if (userData.role !== 'adminWilayah') {
            setErrorMsg('Akses ditolak: Akun ini tidak memiliki hak akses Admin Wilayah.');
            setLoading(false);
            return;
        }

        const { data: adminProfile, error: profileError } = await supabase
            .from('jemaat')
            .select('id_wil, wilayah (id_wil, nama_wilayah)')
            .eq('id_user', session.user.id)
            .single();

        if (profileError || !adminProfile?.id_wil) {
            setErrorMsg('Wilayah admin belum terpetakan pada akun ini.');
            setLoading(false);
            return;
        }

        const currentIdWil = adminProfile.id_wil;
        setAdminWilayah({
            id_wil: currentIdWil,
            nama_wilayah: adminProfile.wilayah?.nama_wilayah || `Wilayah ${currentIdWil}`,
        });

        await fetchJemaatByWilayah(currentIdWil);
        if (mountedRef.current) setLoading(false);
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

    const getSakramenBucket = (jemaat) => {
        const g = Array.isArray(jemaat?.gerejawi) ? jemaat.gerejawi[0] : jemaat?.gerejawi;
        if (!g) return 'Belum';
        const sudahBaptis = Boolean(g.tgl_baptis || g.status_baptis);
        const sudahSidi = Boolean(g.tgl_sidi || g.status_sidi);
        if (sudahBaptis && sudahSidi) return 'Sudah Sidi';
        if (sudahBaptis) return 'Sudah Baptis';
        if (sudahSidi) return 'Anomali Sidi (Tanpa Baptis)';
        return 'Belum';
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
            const g = Array.isArray(j.gerejawi) ? j.gerejawi[0] : j.gerejawi;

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
                item.no_kk?.toLowerCase().includes(kw);
            const matchGender = filterGender ? item.jenis_kelamin === filterGender : true;
            const matchKeanggotaan =
                filterKeanggotaan === 'simpatisan'
                    ? isSimpatisan(item)
                    : filterKeanggotaan === 'tetap'
                        ? !isSimpatisan(item)
                        : true;
            const matchUltah = filterUltah ? isUlangTahunBulanIni(item.tgl_lhr) : true;
            return matchSearch && matchGender && matchKeanggotaan && matchUltah;
        });
    }, [jemaatList, searchTerm, filterGender, filterKeanggotaan, filterUltah, isUlangTahunBulanIni]);

    const kkList = useMemo(() => {
        const map = jemaatList.reduce((acc, item) => {
            if (!item) return acc;
            const key = item.no_kk || `TANPA-KK-${item.nik}`;
            const curr = acc.get(key) || {
                key,
                no_kk: item.no_kk || '-',
                kepala: item.keluarga?.nama_kepala_keluarga || item.nama_lengkap,
                alamat: getAlamatLengkap(item),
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

    const filteredKkList = useMemo(() => {
        const kw = kkSearchTerm.trim().toLowerCase();
        return kkList.filter((kk) => {
            const matchSize =
                kkSizeFilter === '1'
                    ? kk.jumlah === 1
                    : kkSizeFilter === '2-3'
                        ? kk.jumlah >= 2 && kk.jumlah <= 3
                        : kkSizeFilter === '4+'
                            ? kk.jumlah >= 4
                            : true;

            const matchSearch =
                !kw ||
                kk.no_kk.toLowerCase().includes(kw) ||
                kk.kepala.toLowerCase().includes(kw) ||
                kk.alamat.toLowerCase().includes(kw) ||
                kk.anggota.some(
                    (a) =>
                        a.nama_lengkap?.toLowerCase().includes(kw) ||
                        a.nik?.toLowerCase().includes(kw)
                );

            return matchSize && matchSearch;
        });
    }, [kkList, kkSearchTerm, kkSizeFilter]);

    const stats = useMemo(() => {
        const total = jemaatList.length;
        const kk = new Set(jemaatList.map((j) => j?.no_kk).filter(Boolean)).size;
        const aktif = jemaatList.filter((j) => j?.status_jemaat === 'Aktif').length;
        const pasif = jemaatList.filter((j) => ['Pasif', 'Tidak Aktif'].includes(j?.status_jemaat)).length;
        const simpatisan = jemaatList.filter((j) => isSimpatisan(j)).length;
        const tetapGkj = total - simpatisan;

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
            if (b === 'Sudah Sidi') baptis.sidi++;
            else if (b === 'Sudah Baptis') baptis.baptis++;
            else if (b === 'Anomali Sidi (Tanpa Baptis)') {
                baptis.anomaliSidi++;
                baptis.belum++;
            } else {
                baptis.belum++;
            }
        });

        return { total, kk, aktif, pasif, simpatisan, tetapGkj, usia, baptis };
    }, [jemaatList, hitungUsia]);

    const canMutate = userRole === 'adminWilayah' && Boolean(adminWilayah.id_wil) && !errorMsg;

    const openEditModal = (jemaat) => {
        if (!canMutate) return;
        if (jemaat.id_wil !== adminWilayah.id_wil) {
            setErrorMsg('Aksi ditolak: Data berada di luar wilayah Anda.');
            return;
        }
        setEditingJemaat({ ...jemaat });
    };

    const handleUpdateJemaat = async (e) => {
        e.preventDefault();
        if (!editingJemaat || !canMutate) return;

        const statusAman = ALLOWED_WILAYAH_STATUS.includes(editingJemaat.status_jemaat)
            ? editingJemaat.status_jemaat
            : 'Aktif';

        setSaving(true);
        setErrorMsg('');
        const { error } = await supabase
            .from('jemaat')
            .update({
                nama_lengkap: editingJemaat.nama_lengkap,
                jenis_kelamin: editingJemaat.jenis_kelamin,
                status_jemaat: statusAman,
                no_hp: editingJemaat.no_hp || null,
            })
            .eq('nik', editingJemaat.nik)
            .eq('id_wil', adminWilayah.id_wil);
        setSaving(false);

        if (error) {
            setErrorMsg(`Gagal memperbarui data: ${error.message}`);
            return;
        }
        await fetchJemaatByWilayah(adminWilayah.id_wil);
        setEditingJemaat(null);
        setSelectedKk(null);
        setNotice('Biodata jemaat wilayah berhasil diperbarui.');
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
                        className={`daw-nav-btn ${activeMenu === 'jemaat' ? 'active' : ''}`}
                        onClick={() => setActiveMenu('jemaat')}
                    >
                        <span>Data Jemaat Wilayah</span>
                        <small>{stats.total}</small>
                    </button>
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
                        Mutasi &amp; statistik hanya untuk {adminWilayah.nama_wilayah}. Entry persembahan
                        bulanan ditangani Super Admin.
                    </p>
                </div>

                <div className="daw-sidebar-footer">
                    <span className="daw-email">{userEmail || '-'}</span>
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
                        <h1>Dashboard {adminWilayah.nama_wilayah}</h1>
                    </div>
                    <div className="daw-topbar-meta">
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

                    <section className="daw-kpi-grid" aria-label="Ringkasan Wilayah">
                        <div className="daw-kpi-card is-primary">
                            <span>Total Jemaat</span>
                            <strong>{stats.total}</strong>
                            <small>{adminWilayah.nama_wilayah}</small>
                        </div>
                        <div className="daw-kpi-card">
                            <span>Kepala Keluarga</span>
                            <strong>{stats.kk}</strong>
                            <small>No. KK terdaftar</small>
                        </div>
                        <div className="daw-kpi-card">
                            <span>Jemaat Aktif</span>
                            <strong>{stats.aktif}</strong>
                            <small>Pasif: {stats.pasif}</small>
                        </div>
                        <div className="daw-kpi-card">
                            <span>Tetap GKJ / Simpatisan</span>
                            <strong>{stats.tetapGkj} / {stats.simpatisan}</strong>
                            <small>Cakupan wilayah</small>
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

                    {activeMenu === 'jemaat' && (
                        <section className="daw-panel">
                            <header className="daw-panel-head">
                                <div>
                                    <h2>Daftar Warga Jemaat</h2>
                                    <p>Pencarian dan filter terbatas pada warga {adminWilayah.nama_wilayah}.</p>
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
                                        placeholder="Cari nama, NIK, No. KK..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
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
                                                <th>Keanggotaan</th>
                                                <th>Baptis / Sidi</th>
                                                <th>Alamat / KK</th>
                                                <th>Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredJemaat.map((j) => (
                                                <tr key={j.nik}>
                                                    <td>
                                                        <strong>{j.nama_lengkap}</strong>
                                                        <small>NIK: {j.nik} · {j.jenis_kelamin || '-'}</small>
                                                    </td>
                                                    <td>
                                                        <span className="daw-badge">
                                                            {isSimpatisan(j) ? 'Simpatisan' : 'Jemaat Tetap GKJ'}
                                                        </span>
                                                        <small className="daw-sub-line">{j.status_jemaat || '-'}</small>
                                                    </td>
                                                    <td>{getSakramenBucket(j)}</td>
                                                    <td>{getAlamatLengkap(j)}</td>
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
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    )}

                    {activeMenu === 'statistik' && (
                        <section className="daw-panel">
                            <header className="daw-panel-head">
                                <div>
                                    <h2>Rekap Statistik {adminWilayah.nama_wilayah}</h2>
                                    <p>
                                        Empat grafik operasional wilayah: keaktifan, keanggotaan GKJ, kelompok usia,
                                        dan sebaran status baptis/sidi.
                                    </p>
                                </div>
                            </header>

                            <div className="daw-charts-grid">
                                <DonutChart
                                    title="Keaktifan Jemaat"
                                    subtitle={`Cakupan ${adminWilayah.nama_wilayah}`}
                                    totalLabel="Aktif+Pasif"
                                    segments={[
                                        { label: 'Aktif', value: stats.aktif, color: '#1b6b3a' },
                                        { label: 'Pasif', value: stats.pasif, color: '#d97706' },
                                    ]}
                                />

                                <DonutChart
                                    title="Status Keanggotaan GKJ"
                                    subtitle={`Cakupan ${adminWilayah.nama_wilayah}`}
                                    totalLabel="Total"
                                    segments={[
                                        { label: 'Jemaat Tetap GKJ', value: stats.tetapGkj, color: '#bf360c' },
                                        { label: 'Simpatisan', value: stats.simpatisan, color: '#6e473b' },
                                    ]}
                                />

                                <ColumnBarChart
                                    title="Kelompok Usia Wilayah"
                                    subtitle="Sebaran kebutuhan pembinaan & komisi"
                                    totalRef={stats.total}
                                    items={[
                                        { label: 'Anak', value: stats.usia.anak, color: '#bf360c' },
                                        { label: 'Remaja', value: stats.usia.remaja, color: '#8f2607' },
                                        { label: 'Pemuda', value: stats.usia.pemuda, color: '#b45309' },
                                        { label: 'Dewasa', value: stats.usia.dewasa, color: '#4b3b34' },
                                        { label: 'Lansia', value: stats.usia.lansia, color: '#7c6f64' },
                                    ]}
                                />

                                <SakramenBreakdownCard
                                    total={stats.total}
                                    belum={stats.baptis.belum}
                                    baptisSaja={stats.baptis.baptis}
                                    sidi={stats.baptis.sidi}
                                />
                            </div>
                        </section>
                    )}

                    {activeMenu === 'keluarga' && (
                        <section className="daw-panel">
                            <header className="daw-panel-head">
                                <div>
                                    <h2>Ringkasan Kartu Keluarga Wilayah</h2>
                                    <p>
                                        Rekap KK unik di {adminWilayah.nama_wilayah}. Klik salah satu kartu untuk
                                        melihat rincian anggota keluarga.
                                    </p>
                                </div>

                                <div className="daw-filters">
                                    <button
                                        type="button"
                                        className={`daw-chip-btn ${kkSizeFilter === 'all' ? 'active' : ''}`}
                                        onClick={() => setKkSizeFilter('all')}
                                    >
                                        Semua ({kkList.length})
                                    </button>
                                    <button
                                        type="button"
                                        className={`daw-chip-btn ${kkSizeFilter === '1' ? 'active' : ''}`}
                                        onClick={() => setKkSizeFilter('1')}
                                    >
                                        1 Jiwa
                                    </button>
                                    <button
                                        type="button"
                                        className={`daw-chip-btn ${kkSizeFilter === '2-3' ? 'active' : ''}`}
                                        onClick={() => setKkSizeFilter('2-3')}
                                    >
                                        2–3 Jiwa
                                    </button>
                                    <button
                                        type="button"
                                        className={`daw-chip-btn ${kkSizeFilter === '4+' ? 'active' : ''}`}
                                        onClick={() => setKkSizeFilter('4+')}
                                    >
                                        &ge; 4 Jiwa
                                    </button>
                                    <input
                                        type="search"
                                        className="daw-search"
                                        placeholder="Cari No. KK, kepala, anggota, alamat..."
                                        value={kkSearchTerm}
                                        onChange={(e) => setKkSearchTerm(e.target.value)}
                                    />
                                </div>
                            </header>

                            {filteredKkList.length === 0 ? (
                                <p className="daw-empty">Tidak ada Kartu Keluarga yang cocok dengan pencarian.</p>
                            ) : (
                                <div className="daw-kk-list">
                                    {filteredKkList.map((kk) => (
                                        <button
                                            type="button"
                                            className="daw-kk-item"
                                            key={kk.key}
                                            onClick={() => setSelectedKk(kk)}
                                            style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                                        >
                                            <div>
                                                <strong>No. KK {kk.no_kk}</strong>
                                                <span>{kk.kepala} · {kk.alamat}</span>
                                            </div>
                                            <span className="daw-badge">{kk.jumlah} jiwa · Lihat</span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            <div className="daw-kk-footer-info">
                                <Icon name="info" size={16} />
                                <span>
                                    Untuk perubahan nomor KK atau penambahan anggota baru, hubungi Sekretariat GKJ Kotagede.
                                </span>
                            </div>
                        </section>
                    )}
                </main>
            </div>

            {selectedKk && (
                <div className="daw-modal-backdrop" onClick={() => setSelectedKk(null)}>
                    <div className="daw-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <div>
                                <h3>Rincian KK {selectedKk.no_kk}</h3>
                                <small className="daw-modal-sub">
                                    Kepala: {selectedKk.kepala} · {selectedKk.alamat} ({selectedKk.jumlah} jiwa)
                                </small>
                            </div>
                            <button type="button" onClick={() => setSelectedKk(null)}>x</button>
                        </header>
                        <div className="daw-modal-body">
                            <div className="daw-table-wrap">
                                <table className="daw-table">
                                    <thead>
                                        <tr>
                                            <th>Nama Anggota</th>
                                            <th>NIK</th>
                                            <th>Gender</th>
                                            <th>Status</th>
                                            <th>Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {selectedKk.anggota.map((anggota) => (
                                            <tr key={anggota.nik}>
                                                <td><strong>{anggota.nama_lengkap}</strong></td>
                                                <td>{anggota.nik}</td>
                                                <td>{anggota.jenis_kelamin || '-'}</td>
                                                <td>
                                                    <span className="daw-badge">{anggota.status_jemaat || '-'}</span>
                                                </td>
                                                <td className="daw-actions">
                                                    <button
                                                        type="button"
                                                        className="daw-btn-ghost"
                                                        onClick={() => setSelectedJemaat(anggota)}
                                                    >
                                                        Detail
                                                    </button>
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            className="daw-btn-soft"
                                                            onClick={() => openEditModal(anggota)}
                                                        >
                                                            Ubah
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <footer className="daw-modal-foot">
                            <button type="button" className="daw-btn-primary" onClick={() => setSelectedKk(null)}>
                                Tutup
                            </button>
                        </footer>
                    </div>
                </div>
            )}

            {ultahModalOpen && (
                <div className="daw-modal-backdrop" onClick={() => setUltahModalOpen(false)}>
                    <div className="daw-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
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
                            <button type="button" onClick={() => setUltahModalOpen(false)}>x</button>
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
                    <div className="daw-modal-card" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <h3>Detail Warga Jemaat</h3>
                            <button type="button" onClick={() => setSelectedJemaat(null)}>x</button>
                        </header>
                        <div className="daw-modal-body">
                            <p><strong>Nama:</strong> {selectedJemaat.nama_lengkap}</p>
                            <p><strong>NIK:</strong> {selectedJemaat.nik}</p>
                            <p><strong>No. KK:</strong> {selectedJemaat.no_kk || '-'}</p>
                            <p><strong>No. HP:</strong> {selectedJemaat.no_hp || '-'}</p>
                            <p><strong>Status:</strong> {selectedJemaat.status_jemaat || '-'}</p>
                            <p><strong>Alamat:</strong> {getAlamatLengkap(selectedJemaat)}</p>
                        </div>
                        <footer className="daw-modal-foot">
                            <button type="button" className="daw-btn-primary" onClick={() => setSelectedJemaat(null)}>
                                Tutup
                            </button>
                        </footer>
                    </div>
                </div>
            )}

            {editingJemaat && (
                <div className="daw-modal-backdrop" onClick={() => !saving && setEditingJemaat(null)}>
                    <div className="daw-modal-card" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <h3>Ubah Biodata Wilayah</h3>
                            <button type="button" onClick={() => setEditingJemaat(null)}>x</button>
                        </header>
                        <form onSubmit={handleUpdateJemaat}>
                            <div className="daw-modal-body">
                                <label className="daw-field">
                                    <span>NIK (Terkunci)</span>
                                    <input className="daw-input is-locked" value={editingJemaat.nik} disabled />
                                </label>
                                <label className="daw-field">
                                    <span>Nama Lengkap</span>
                                    <input
                                        className="daw-input"
                                        value={editingJemaat.nama_lengkap || ''}
                                        onChange={(e) => setEditingJemaat({ ...editingJemaat, nama_lengkap: e.target.value })}
                                        required
                                    />
                                </label>
                                <label className="daw-field">
                                    <span>No. HP</span>
                                    <input
                                        className="daw-input"
                                        value={editingJemaat.no_hp || ''}
                                        onChange={(e) => setEditingJemaat({ ...editingJemaat, no_hp: e.target.value })}
                                        placeholder="821xxxxxxxx"
                                    />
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
                            </div>
                            <footer className="daw-modal-foot">
                                <button type="button" className="daw-btn-ghost" onClick={() => setEditingJemaat(null)}>
                                    Batal
                                </button>
                                <button type="submit" className="daw-btn-primary" disabled={saving}>
                                    {saving ? 'Menyimpan...' : 'Simpan'}
                                </button>
                            </footer>
                        </form>
                    </div>
                </div>
            )}

            {pendingDelete && (
                <div className="daw-modal-backdrop" onClick={() => !deleting && setPendingDelete(null)}>
                    <div className="daw-modal-card" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <h3>Konfirmasi Hapus Data Jemaat</h3>
                            <button type="button" disabled={deleting} onClick={() => setPendingDelete(null)}>x</button>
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
                    <div className="daw-modal-card" onClick={(e) => e.stopPropagation()}>
                        <header className="daw-modal-head">
                            <h3>Konfirmasi Keluar</h3>
                            <button
                                type="button"
                                disabled={loggingOut}
                                onClick={() => setLogoutModalOpen(false)}
                            >
                                x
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
