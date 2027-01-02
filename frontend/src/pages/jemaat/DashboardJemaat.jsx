import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import GkjLogo from '../../components/common/GkjLogo.jsx';
import { supabase } from '../../lib/supabaseClient';
import './DashboardJemaat.css';

const ICON_PATHS = {
    person: 'M20 21v-2a7 7 0 0 0-14 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    family: 'M16 21v-2a5 5 0 0 0-10 0v2M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM20 21v-2a5 5 0 0 0-3-4.6M17 3.4a4 4 0 0 1 0 7.2',
    home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10Zm6 11v-8h6v8',
    lock: 'M5 10h14v11H5V10Zm3 0V7a4 4 0 0 1 8 0v3M12 14v3',
    edit: 'm16 3 5 5-12 12-6 1 1-6L16 3Zm-2 2 5 5',
    church: 'M12 2v7M9 5h6M6 13l6-4 6 4v8H6v-8Zm4 8v-6h4v6M3 21h18',
    book: 'M12 5v16M3 3c4-1 6 0 9 2 3-2 5-3 9-2v16c-4-1-6 0-9 2-3-2-5-3-9-2V3Z',
    work: 'M3 7h18v14H3V7Zm5 0V3h8v4M3 12c6 3 12 3 18 0M12 11v4',
    phone: 'M8 3H4v4c0 7 6 13 13 13h4v-4l-5-2-2 2c-3-1-5-3-6-6l2-2-2-5Z',
    mail: 'M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2Zm0 3 8 5 8-5',
    blood: 'M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z',
    location: 'M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6z',
    calendar: 'M19 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-7 1v4M7 3v4M17 3v4M3 10h18',
    card: 'M3 5h18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm0 4h18M7 15h4',
    check: 'm5 12 4 4L19 6',
    logout: 'M9 3H3v18h6M10 12h11m-4-4 4 4-4 4',
    info: 'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
    upload: 'M12 16V3m-4 4 4-4 4 4M4 16v5h16v-5',
    document: 'M14 2H4v20h16V8l-6-6Zm0 0v6h6M8 12h8M8 16h8',
};

const ALLOWED_JEMAAT_UPDATE_FIELDS = new Set([
    'nama_lengkap',
    'status_jemaat',
    'jenis_kelamin',
    'tmpt_lhr',
    'tgl_lhr',
    'gol_darah',
]);

const ALLOWED_KELUARGA_UPDATE_FIELDS = new Set([
    'alamat',
]);

 // Konstanta untuk pengaturan foto jemaat
            const PHOTO_BUCKET = 'foto-jemaat';
            const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
            const PHOTO_STORAGE_KEY = 'jemaatPhotoOverride';

            // Fungsi untuk membaca dan menulis override foto jemaat di localStorage
            function readPhotoOverride() {
                try {
                    const raw = localStorage.getItem(PHOTO_STORAGE_KEY);
                    return raw ? JSON.parse(raw) : {};
                } catch {
                    return {};
                }
            }

            // Fungsi untuk menulis override foto jemaat di localStorage
            function writePhotoOverride(nik, url) {
                if (!nik) return;
                try {
                    const current = readPhotoOverride();
                    localStorage.setItem(PHOTO_STORAGE_KEY, JSON.stringify({ ...current, [nik]: url }));
                } catch {
                    // Abaikan jika storage full atau error
                }
            }

function localCalendarDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDateId(value) {
    if (!value) return '-';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
    }).format(parsed);
}

function ageFromDate(tglLhr) {
    if (!tglLhr) return '-';
    const birth = new Date(tglLhr);
    if (Number.isNaN(birth.getTime())) return '-';
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
    return age >= 0 ? `${age} tahun` : '-';
}

function getNestedValue(record, key) {
    if (!record || !key) return '';
    return key.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), record);
}

function isRpcMissingError(error) {
    if (!error) return false;
    return (
        error.code === 'PGRST202' ||
        error.code === '42883' ||
        /function .* does not exist/i.test(error.message || '')
    );
}

function formatSupabaseError(err) {
    if (!err) return 'Gagal memuat data jemaat dari Supabase.';
    if (err.code === '42501' || /permission denied/i.test(err.message || '')) {
        return 'Akses ditolak (401/42501): Sesi login tidak memiliki izin akses langsung ke tabel jemaat. Gunakan RPC SECURITY DEFINER atau periksa sesi Auth.';
    }
    return err.message || 'Gagal memuat data jemaat dari Supabase.';
}

function readStoredSession() {
    try {
        const raw = localStorage.getItem('jemaatSession');
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

function writeStoredSession(patch) {
    try {
        const current = readStoredSession();
        if (!current) return;
        localStorage.setItem('jemaatSession', JSON.stringify({ ...current, ...patch }));
    } catch {
        // Abaikan kegagalan storage
    }
}

export function Icon({ name, size = 18 }) {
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

function Avatar({ member, photoUrl, large = false }) {
    const resolvedPhoto = photoUrl || member?.foto || '';
    const initials = (member?.nama_lengkap || 'GJ')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();

    return (
        <span className={`dj-avatar${large ? ' is-lg' : ''}`}>
            {resolvedPhoto ? (
                <img src={resolvedPhoto} alt={`Foto ${member?.nama_lengkap || 'jemaat'}`} />
            ) : (
                initials
            )}
        </span>
    );
}

function LockedTag({ text = 'ID/NIK Terkunci', tooltipText }) {
    const [open, setOpen] = useState(false);

    return (
        <div
            className="dj-locked-wrap"
            onMouseEnter={() => setOpen(true)}
            onMouseLeave={() => setOpen(false)}
            onClick={(e) => {
                e.stopPropagation();
                setOpen((prev) => !prev);
            }}
        >
            <span className="dj-locked-tag" title={tooltipText}>
                <Icon name="lock" size={12} />
                <span>{text}</span>
            </span>
            {open && (
                <div className="dj-locked-popover" role="tooltip">
                    {tooltipText}
                </div>
            )}
        </div>
    );
}


export function MemberCard({ member, family, self, photoUrl, uploadingPhoto, onPhotoChange }) {
    const fileInputRef = useRef(null);
    const [imgBroken, setImgBroken] = useState(false);
    const resolvedPhoto = photoUrl || member?.foto || '';

    useEffect(() => {
        setImgBroken(false);
    }, [resolvedPhoto, member?.nik]);

    const initials = (member?.nama_lengkap || 'GJ')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();
    
    return (
        <section className="dj-digital-card" aria-label="Kartu jemaat digital">
            <div className="dj-card-head">
                <div className="dj-card-logo-wrap">
                    <GkjLogo size={34} />
                    <div>
                        <strong>GKJ KOTAGEDE</strong>
                        <span>Gereja Kristen Jawa · Yogyakarta</span>
                    </div>
                </div>
                <Icon name="church" size={22} />
            </div>

            <div className="dj-card-label">KARTU JEMAAT DIGITAL</div>

            <div className="dj-card-nik">
                <span className="dj-card-caption">Nomor anggota · NIK</span>
                <strong>{member?.nik || '-'}</strong>
            </div>

            <div className="dj-card-name-row">
                <div>
                    <span className="dj-card-caption">NAMA LENGKAP</span>
                    <h2>{member?.nama_lengkap || '-'}</h2>
                </div>
                <div className="dj-card-right">
                    <span className="dj-card-caption">WILAYAH</span>
                    <p className="dj-card-wilayah">
                        {member?.nama_wilayah || (member?.id_wil != null ? `Wilayah ${member.id_wil}` : '-')}
                    </p>
                </div>
            </div>

            <div className="dj-card-photo-slot">
                <div className="dj-card-photo-frame" aria-label="Foto profil jemaat">
                    {resolvedPhoto && !imgBroken ? (
                    <img 
                        src={resolvedPhoto} 
                        alt={`Foto ${member?.nama_lengkap || 'jemaat'}`} 
                        onError={() => setImgBroken(true)} />
                    ) : (
                        <div className="dj-card-photo-placeholder">
                            <span>{initials}</span>
                        </div>
                    )}
                </div>
            </div>

            {onPhotoChange && (
                <>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="dj-sr-only"
                        onChange={ (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) onPhotoChange(file);
                        }}
                    />
                    <button
                        type="button"
                        className="dj-card-photo-btn"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingPhoto}
                    >
                        <Icon name="upload" size={12} />
                        <span>{uploadingPhoto ? 'Mengunggah...' : 'Unggah foto baru'}</span>
                    </button>
                </>
            )}

            <div className="dj-card-footer">
                <span className="dj-badge-active">
                    <span className="dj-dot-active" />
                    {member?.status_jemaat || '-'}
                </span>
                <span>
                    {self ? 'Profil saya' : 'Anggota keluarga'}
                    {family?.nama_kepala_keluarga ? ` · Kel. ${family.nama_kepala_keluarga}` : ''}
                </span>
            </div>
        </section>
    );
}

export function ProfileSection({ section, record, editing, draft, error, onEdit, onChange, onSave, onCancel, editDisabled }) {
    const heading = `section-${section.id}`;
    const today = useMemo(() => localCalendarDate(), []);

    return (
        <section className="dj-section-panel dj-section-panel--legacy" aria-labelledby={heading}>
            <header className="dj-section-head">
                <div className="dj-sec-icon">
                    <Icon name={section.icon} />
                </div>
                <div>
                    <h3 id={heading}>{section.title}</h3>
                    <p>{section.subtitle}</p>
                </div>
                {!editing && (
                    <button className="dj-btn-secondary" type="button" onClick={onEdit} disabled={editDisabled}>
                        <Icon name="edit" size={14} /> Ubah
                    </button>
                )}
            </header>

            {editing ? (
                <form onSubmit={onSave}>
                    <div className="dj-dl-grid">
                        {section.fields.map((field) => (
                            <label key={field.key} className="dj-modal-label">
                                <span>{field.label}</span>
                                {field.options ? (
                                    <select className="dj-modal-input" name={field.key} value={draft[field.key] ?? ''} onChange={onChange}>
                                        {field.options.map((opt) => (
                                            <option key={opt} value={opt}>{opt}</option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        className="dj-modal-input"
                                        name={field.key}
                                        type={field.type || 'text'}
                                        value={draft[field.key] ?? ''}
                                        onChange={onChange}
                                        required={field.required}
                                        max={field.type === 'date' ? today : undefined}
                                    />
                                )}
                            </label>
                        ))}
                    </div>
                    {error && <p className="dj-alert-error" role="alert">{error}</p>}
                    <div className="dj-modal-footer">
                        <button type="button" className="dj-btn-secondary" onClick={onCancel}>Batal</button>
                        <button type="submit" className="dj-btn-primary"><Icon name="check" size={14} /> Simpan</button>
                    </div>
                </form>
            ) : (
                <dl className="dj-dl-grid">
                    {section.fields.map((field) => {
                        const rawVal = getNestedValue(record, field.key);
                        return (
                            <div key={field.key}>
                                <dt>{field.label}</dt>
                                <dd>{rawVal ? (field.type === 'date' ? formatDateId(rawVal) : rawVal) : '-'}</dd>
                            </div>
                        );
                    })}
                </dl>
            )}
        </section>
    );
}

export function ReadOnlyRecords({ member }) {
    const records = Array.isArray(member?.riwayat_pelayanan) ? member.riwayat_pelayanan : [];
    return (
        <section className="dj-section-panel dj-section-panel--legacy">
            <header className="dj-section-head">
                <div className="dj-sec-icon">
                    <Icon name="document" />
                </div>
                <div>
                    <h3>Catatan keanggotaan</h3>
                    <p>Data pelayanan dan dokumen tercatat oleh gereja</p>
                </div>
                <span className="dj-pill-readonly">Hanya baca</span>
            </header>
            <ul className="dj-record-list">
                {records.length === 0 ? (
                    <li><span>Belum ada catatan pelayanan di database.</span></li>
                ) : (
                    records.map((item) => (
                        <li key={item.id_pelayanan}>
                            <strong>{item.nama_pelayanan}</strong>
                            <span>{item.thn_mulai} - {item.thn_berakhir || 'sekarang'}</span>
                        </li>
                    ))
                )}
            </ul>
        </section>
    );
}

export default function DashboardJemaat({ userSession }) {
    const navigate = useNavigate();
    const session = useMemo(
        () => (userSession?.nik ? userSession : readStoredSession()),
        [userSession]
    );

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [notice, setNotice] = useState('');
    const [activeTab, setActiveTab] = useState('peserta');

    const [actor, setActor] = useState(null);
    const [relatives, setRelatives] = useState([]);
    const [selectedNik, setSelectedNik] = useState('');
    const [member, setMember] = useState(null);
    const [family, setFamily] = useState(null);
    const [wilayahLabel, setWilayahLabel] = useState('-');

    const [modalOpen, setModalOpen] = useState(false);
    const [modalTarget, setModalTarget] = useState({
        key: '',
        label: '',
        value: '',
        type: 'text',
        options: null,
        table: 'jemaat',
    });
    const [modalError, setModalError] = useState('');

    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    // State untuk mengelola override foto jemaat di localStorage
    const [photoOverrides, setPhotoOverrides] = useState(() => readPhotoOverride());
    const [uploadingPhoto, setUploadingPhoto] = useState(false);

    const handleUploadPhoto = useCallback(async (file) => {
        if (!member?.nik || !file) return;
        if (!file.type.startsWith('image/')) {
        setNotice('Pilih file gambar (JPG, PNG, atau WebP).');
        return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
        setNotice('Ukuran foto maksimal 2 MB.');
        return;
    }

    setUploadingPhoto(true);
    try {
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const filePath = `${member.nik}/profil-${Date.now()}.${ext || 'jpg'}`;

        const { error: uploadError } = await supabase.storage
            .from(PHOTO_BUCKET)
            .upload(filePath, file, { upsert: true, contentType: file.type });

        let finalUrl = '';
        if (!uploadError) {
            const { data: publicData } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(filePath);
            finalUrl = publicData?.publicUrl || '';
         } else {
            finalUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(reader.error || new Error('Gagal membaca file gambar.'));
                reader.readAsDataURL(file);
            });
        }

        if (!finalUrl) throw new Error('URL foto tidak berhasil dibuat.');

        const nikKey = String(member.nik);
        writePhotoOverride(nikKey, finalUrl);
        setPhotoOverrides((prev) => ({ ...prev, [nikKey]: finalUrl }));
        setMember((prev) => (prev ? { ...prev, foto: finalUrl } : prev));
        setRelatives((prev) => 
            prev.map((item) => (String(item.nik) === nikKey ? { ...item, foto: finalUrl } : item))
        );
        if (actor && String(actor.nik) === nikKey) {
            setActor((prev) => (prev ? { ...prev, foto: finalUrl } : prev));
        }

        setNotice(
            uploadError
                ? 'Foto berhasil diunggah ke localStorage, tetapi gagal diunggah ke Supabase Storage.'
                : 'Foto profil jemaat berhasil diperbarui.'
        );
    } catch (err) {
        setNotice(formatSupabaseError(err));
    } finally {
        setUploadingPhoto(false);
    }
}, [member, actor]);

    const resolveWilayahLabel = useCallback(async (idWil) => {
        if (idWil === null || idWil === undefined || idWil === '') return '-';
        try {
            const { data, error } = await supabase
                .from('wilayah')
                .select('nama_wilayah')
                .eq('id_wil', idWil)
                .maybeSingle();
            if (!error && data?.nama_wilayah) return data.nama_wilayah;
        } catch {
            // Fallback ke label id_wil bila tabel wilayah tidak dapat dibaca
        }
        return `Wilayah ${idWil}`;
    }, []);

    const fetchKkBundleViaRpc = useCallback(async (nikTarget, tglLhr) => {
        const nikClean = String(nikTarget).trim();

        const { data: rows, error } = await supabase.rpc('get_kk_members_by_nik_tgl', {
            p_nik: nikClean,
            p_tgl_lhr: tglLhr,
        });

        if (error) {
            if (isRpcMissingError(error)) return null;
            throw error;
        }

        const list = Array.isArray(rows) ? rows : rows ? [rows] : [];
        if (list.length === 0) return null;

        const first = list[0];
        const kkRow = first.no_kk
            ? {
                no_kk: first.no_kk,
                alamat: first.alamat ?? null,
                rt: first.rt ?? null,
                rw: first.rw ?? null,
                desa: first.desa ?? null,
                kecamatan: first.kecamatan ?? null,
                kabupaten: first.kabupaten ?? null,
                kode_pos: first.kode_pos ?? null,
            }
            : null;

        return {
            members: list.map((r) => ({
                ...r,
                nama_wilayah: r.nama_wilayah || (r.id_wil != null ? `Wilayah ${r.id_wil}` : '-'),
            })),
            family: kkRow,
        };
    }, []);

    const loadMemberFromSupabase = useCallback(
        async (nikTarget, { asActor = false, tglLhr = '' } = {}) => {
            const nikClean = String(nikTarget).trim();
            const effectiveTglLhr = tglLhr || readStoredSession()?.tgl_lhr || '';

            if (effectiveTglLhr) {
                const bundle = await fetchKkBundleViaRpc(nikClean, effectiveTglLhr);
                if (bundle && bundle.members.length > 0) {
                    const targetMember =
                        bundle.members.find((m) => String(m.nik).trim() === nikClean) || bundle.members[0];
                    const wilText = targetMember.nama_wilayah || '-';

                    if (!mountedRef.current) return targetMember;
                    if (asActor) setActor(targetMember);
                    setMember(targetMember);
                    setSelectedNik(String(targetMember.nik));
                    setFamily(bundle.family);
                    setRelatives(bundle.members);
                    setWilayahLabel(wilText);
                    return targetMember;
                }
            }

            const { data: { session: authSession } } = await supabase.auth.getSession();
            if (!authSession) {
                throw new Error(
                    'Sesi login NIK + Tanggal Lahir tidak lengkap atau sesi Auth tidak aktif. Silakan login ulang.'
                );
            }

            const { data: row, error } = await supabase
                .from('jemaat')
                .select('nik, nama_lengkap, id_wil, no_kk, status_jemaat, jenis_kelamin, tmpt_lhr, tgl_lhr, gol_darah')
                .eq('nik', nikClean)
                .maybeSingle();

            if (error) throw error;
            if (!row) return null;

            let kkRow = null;
            let kkMembers = [row];

            if (row.no_kk) {
                const [kkRes, membersRes] = await Promise.all([
                    supabase
                        .from('keluarga')
                        .select('no_kk, alamat, rt, rw, desa, kecamatan, kabupaten, kode_pos')
                        .eq('no_kk', row.no_kk)
                        .maybeSingle(),
                    supabase
                        .from('jemaat')
                        .select('nik, nama_lengkap, id_wil, no_kk, status_jemaat, jenis_kelamin, tmpt_lhr, tgl_lhr, gol_darah')
                        .eq('no_kk', row.no_kk),
                ]);

                if (!kkRes.error && kkRes.data) kkRow = kkRes.data;
                if (!membersRes.error && Array.isArray(membersRes.data) && membersRes.data.length > 0) {
                    kkMembers = membersRes.data;
                }
            }

            const wilText = await resolveWilayahLabel(row.id_wil);
            const enrichedMember = { ...row, nama_wilayah: wilText };

            if (!mountedRef.current) return enrichedMember;
            if (asActor) setActor(enrichedMember);
            setMember(enrichedMember);
            setSelectedNik(String(row.nik));
            setFamily(kkRow);
            setRelatives(kkMembers.map((m) => ({ ...m, nama_wilayah: wilText })));
            setWilayahLabel(wilText);
            return enrichedMember;
        },
        [fetchKkBundleViaRpc, resolveWilayahLabel]
    );

    useEffect(() => {
        let cancelled = false;

        async function hydrate() {
            setLoading(true);
            setErrorMsg('');

            const targetNik = session?.nik;
            if (!targetNik) {
                if (!cancelled) {
                    setErrorMsg('Sesi login jemaat tidak ditemukan. Silakan masuk kembali.');
                    setLoading(false);
                }
                return;
            }

            try {
                const loaded = await loadMemberFromSupabase(targetNik, {
                    asActor: true,
                    tglLhr: session?.tgl_lhr || '',
                });
                if (cancelled) return;
                if (!loaded) {
                    setErrorMsg(`Data jemaat dengan NIK ${targetNik} tidak ditemukan di database.`);
                }
            } catch (err) {
                if (cancelled) return;
                setErrorMsg(formatSupabaseError(err));
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        hydrate();
        return () => {
            cancelled = true;
        };
    }, [session?.nik, session?.tgl_lhr, loadMemberFromSupabase]);

    useEffect(() => {
        if (!notice) return;
        const timer = setTimeout(() => setNotice(''), 4500);
        return () => clearTimeout(timer);
    }, [notice]);

    async function handleLogout() {
        try {
            await supabase.auth.signOut({ scope: 'local' });
        } catch {
            // Abaikan error signOut lokal agar sesi tetap dibersihkan
        }
        localStorage.removeItem('jemaatSession');
        localStorage.removeItem('dummyUserSession');
        navigate('/login', { replace: true });
    }

    async function handleSwitchMember(nikTarget) {
        if (!nikTarget) return;
        const targetKey = String(nikTarget).trim();
        setErrorMsg('');

        const cached = relatives.find((item) => String(item.nik).trim() === targetKey);
        if (cached) {
            setMember(cached);
            setSelectedNik(targetKey);
            setWilayahLabel(cached.nama_wilayah || wilayahLabel);
            setActiveTab('peserta');
            return;
        }

        const effectiveTglLhr = session?.tgl_lhr || readStoredSession()?.tgl_lhr || '';
        const { data: { session: authSession } } = await supabase.auth.getSession();
        if (!effectiveTglLhr && !authSession) {
            setNotice('Sesi NIK + tanggal lahir belum lengkap untuk memuat ulang profil. Silakan login ulang jika perlu.');
            setActiveTab('peserta');
            return;
        }

        setLoading(true);
        try {
            await loadMemberFromSupabase(targetKey, { tglLhr: effectiveTglLhr });
            setActiveTab('peserta');
        } catch (err) {
            setNotice(formatSupabaseError(err));
            setActiveTab('peserta');
        } finally {
            setLoading(false);
        }
    }

    function openEditModal(key, label, currentValue, type = 'text', options = null, table = 'jemaat') {
        if (['nik', 'no_kk', 'id_wil'].includes(key)) {
            setNotice('Field identitas/wilayah terkunci otomatis. Hubungi sekretariat GKJ Kotagede untuk perubahan.');
            return;
        }
        setModalTarget({ key, label, value: currentValue ?? '', type, options, table });
        setModalError('');
        setModalOpen(true);
    }

    async function handleSaveModal(e) {
        e.preventDefault();
        if (!member?.nik) return;

        setSaving(true);
        setModalError('');
        try {
            const fieldKey = modalTarget.key;
            const { data: { session: authSession } } = await supabase.auth.getSession();

            if (modalTarget.table === 'keluarga') {
                if (!ALLOWED_KELUARGA_UPDATE_FIELDS.has(fieldKey)) {
                    throw new Error('Field keluarga tidak diizinkan untuk diubah.');
                }
                if (!member.no_kk) throw new Error('Nomor KK tidak tersedia pada data jemaat.');

                if (authSession?.user) {
                    const { error } = await supabase
                        .from('keluarga')
                        .update({ [fieldKey]: modalTarget.value })
                        .eq('no_kk', member.no_kk);
                    if (error) throw error;
                } else {
                    throw new Error(
                        'Perubahan alamat KK untuk sesi NIK + Tanggal Lahir memerlukan RPC SECURITY DEFINER di Supabase.'
                    );
                }

                setFamily((prev) => ({ ...(prev || { no_kk: member.no_kk }), [fieldKey]: modalTarget.value }));
            } else {
                if (!ALLOWED_JEMAAT_UPDATE_FIELDS.has(fieldKey)) {
                    throw new Error('Field jemaat tidak diizinkan untuk diubah.');
                }

                let nextValue = modalTarget.value;

                if (authSession?.user) {
                    const { error } = await supabase
                        .from('jemaat')
                        .update({ [fieldKey]: nextValue })
                        .eq('nik', String(member.nik));
                    if (error) throw error;
                } else {
                    const authTglLhr = actor?.tgl_lhr || session?.tgl_lhr || readStoredSession()?.tgl_lhr || member.tgl_lhr;
                    if (!authTglLhr) {
                        throw new Error('Tanggal lahir sesi tidak ditemukan. Silakan login ulang.');
                    }

                    if (fieldKey === 'tmpt_lhr') {
                        const { data: rpcRows, error } = await supabase.rpc('update_jemaat_tmpt_lhr_by_nik_tgl', {
                            p_nik: String(member.nik),
                            p_tgl_lhr: authTglLhr,
                            p_tmpt_lhr: nextValue,
                        });
                        if (error) throw error;
                        const updated = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
                        if (updated && Object.prototype.hasOwnProperty.call(updated, 'tmpt_lhr')) {
                            nextValue = updated.tmpt_lhr ?? '';
                        }
                    } else {
                        throw new Error(
                            `Perubahan ${modalTarget.label} untuk sesi NIK + Tanggal Lahir belum tersedia di RPC. Gunakan RPC SECURITY DEFINER atau login Auth.`
                        );
                    }
                }

                setMember((prev) => (prev ? { ...prev, [fieldKey]: nextValue } : prev));
                if (actor?.nik === member.nik) {
                    setActor((prev) => (prev ? { ...prev, [fieldKey]: nextValue } : prev));
                    if (fieldKey === 'tgl_lhr') {
                        writeStoredSession({ tgl_lhr: nextValue });
                    }
                }
                setRelatives((prev) =>
                    prev.map((item) => (item.nik === member.nik ? { ...item, [fieldKey]: nextValue } : item))
                );
            }

            setModalOpen(false);
            setNotice(`Data ${modalTarget.label} berhasil diperbarui di Supabase.`);
        } catch (err) {
            setModalError(formatSupabaseError(err));
        } finally {
            setSaving(false);
        }
    }

    if (loading) {
        return <div className="dj-loading">Memuat data jemaat dari Supabase...</div>;
    }

    if (errorMsg || !member) {
        return (
            <div className="dj-loading">
                <div className="dj-modal-card">
                    <div className="dj-modal-header">
                        <h3>Data Jemaat Tidak Tersedia</h3>
                    </div>
                    <div className="dj-modal-body">
                        <p className="dj-alert-error" role="alert">
                            {errorMsg || 'Data jemaat tidak ditemukan di Supabase.'}
                        </p>
                    </div>
                    <div className="dj-modal-footer">
                        <button type="button" className="dj-btn-primary" onClick={handleLogout}>
                            Kembali ke Login
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const isSelf = member.nik === actor?.nik;

    return (
        <div className="dj-root">
            <header className="dj-navbar">
                <div className="dj-nav-container">
                    <div className="dj-nav-brand">
                        <GkjLogo size={40} />
                        <div>
                            <span className="dj-brand-title">GKJ KOTAGEDE</span>
                            <span className="dj-brand-sub">Sistem Informasi Data Jemaat</span>
                        </div>
                    </div>

                    <nav className="dj-nav-tabs" aria-label="Navigasi Utama">
                        <button
                            type="button"
                            className={`dj-nav-tab-btn ${activeTab === 'peserta' ? 'active' : ''}`}
                            onClick={() => setActiveTab('peserta')}
                        >
                            <Icon name="person" size={16} />
                            <span>Keanggotaan Terdaftar (Profil)</span>
                        </button>
                        <button
                            type="button"
                            className={`dj-nav-tab-btn ${activeTab === 'kk' ? 'active' : ''}`}
                            onClick={() => setActiveTab('kk')}
                        >
                            <Icon name="family" size={16} />
                            <span>Nomor Kartu Keluarga ({relatives.length})</span>
                        </button>
                    </nav>

                    <div className="dj-nav-user">
                        <Avatar member={actor || member} />
                        <div className="dj-nav-user-info">
                            <strong className="dj-nav-user-name">{actor?.nama_lengkap || member.nama_lengkap}</strong>
                            <span className="dj-nav-user-role">{actor?.status_jemaat || 'Warga Jemaat'}</span>
                        </div>
                        <button type="button" className="dj-btn-logout" onClick={handleLogout}>
                            <Icon name="logout" size={16} />
                            <span>Keluar</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="dj-container">
                {notice && (
                    <div className="dj-toast" role="status">
                        <Icon name="info" size={18} />
                        <span>{notice}</span>
                        <button type="button" onClick={() => setNotice('')}>x</button>
                    </div>
                )}

                {activeTab === 'peserta' ? (
                    <div className="dj-profile-grid">
                        <aside className="dj-sidebar">
                            <MemberCard 
                                member={member} 
                                family={family} 
                                self={isSelf}
                                photoUrl={photoOverrides[String(member.nik)] || member.foto || ''}
                                uploadingPhoto={uploadingPhoto}
                                onPhotoChange={handleUploadPhoto}
                            />

                            <div className="dj-sidebar-card">
                                <div className="dj-sidebar-card-head">
                                    <Icon name="family" size={16} />
                                    <h3>Anggota Keluarga (1 KK)</h3>
                                </div>
                                <p className="dj-sidebar-desc">
                                    Pilih anggota keluarga untuk melihat dan memperbarui profilnya:
                                </p>

                                <select
                                    className="dj-select"
                                    value={selectedNik}
                                    onChange={(e) => handleSwitchMember(e.target.value)}
                                >
                                    {relatives.map((item) => (
                                        <option key={item.nik} value={item.nik}>
                                            {item.nama_lengkap} {item.nik === actor?.nik ? '(Saya)' : ''}
                                        </option>
                                    ))}
                                </select>

                                <div className="dj-family-list">
                                    {relatives.map((item) => {
                                        const isCurrent = item.nik === member.nik;
                                        return (
                                            <button
                                                type="button"
                                                key={item.nik}
                                                className={`dj-family-pill ${isCurrent ? 'active' : ''}`}
                                                onClick={() => handleSwitchMember(item.nik)}
                                            >
                                                <Avatar member={item} />
                                                <div className="dj-pill-info">
                                                    <strong>{item.nama_lengkap}</strong>
                                                    <span>{item.jenis_kelamin || '-'} · {ageFromDate(item.tgl_lhr)}</span>
                                                </div>
                                                <span className={`dj-pill-status ${isCurrent ? 'active' : ''}`}>
                                                    {isCurrent ? 'Aktif' : 'Pilih'}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </aside>

                        <section className="dj-profile-main">
                            <div className="dj-main-banner">
                                <div>
                                    <span className="dj-badge-view-status">
                                        {isSelf ? 'Profil Pribadi Saya' : `Anggota Keluarga · KK ${member.no_kk || '-'}`}
                                    </span>
                                    <h2>{member.nama_lengkap}</h2>
                                    <p>
                                        No. KK: <strong>{family?.no_kk || member.no_kk || '-'}</strong> · Wilayah:{' '}
                                        <strong>{wilayahLabel}</strong>
                                    </p>
                                </div>
                                <div className="dj-banner-badge">
                                    <span className="dj-dot-active" />
                                    {member.status_jemaat || '-'}
                                </div>
                            </div>

                            <div className="dj-section-panel">
                                <div className="dj-section-head">
                                    <div className="dj-sec-icon"><Icon name="person" /></div>
                                    <div>
                                        <h3>Identitas Pribadi</h3>
                                        <span>Data kependudukan &amp; keanggotaan dari public.jemaat</span>
                                    </div>
                                </div>
                                <div className="dj-row-list">
                                    <div className="dj-row is-locked" onClick={() => openEditModal('nik', 'NIK', member.nik)}>
                                        <div className="dj-row-icon"><Icon name="card" /></div>
                                        <div className="dj-row-body">
                                            <span className="dj-row-label">Nomor Induk Keanggotaan (NIK)</span>
                                            <strong className="dj-row-val is-highlight">{member.nik || '-'}</strong>
                                        </div>
                                        <LockedTag
                                            text="ID/NIK Terkunci"
                                            tooltipText="NIK terkunci otomatis oleh sistem. Hubungi administrator gereja jika ada kesalahan data."
                                        />
                                    </div>

                                    <button type="button" className="dj-row" onClick={() => openEditModal('nama_lengkap', 'Nama Lengkap', member.nama_lengkap)}>
                                        <div className="dj-row-icon"><Icon name="person" /></div>
                                        <div className="dj-row-body">
                                            <span className="dj-row-label">Nama Lengkap</span>
                                            <strong className="dj-row-val">{member.nama_lengkap || '-'}</strong>
                                        </div>
                                        <span className="dj-row-edit">Ubah</span>
                                    </button>

                                    <button
                                        type="button"
                                        className="dj-row"
                                        onClick={() => openEditModal('jenis_kelamin', 'Jenis Kelamin', member.jenis_kelamin, 'select', ['Laki-laki', 'Perempuan'])}
                                    >
                                        <div className="dj-row-icon"><Icon name="person" /></div>
                                        <div className="dj-row-body">
                                            <span className="dj-row-label">Jenis Kelamin</span>
                                            <strong className="dj-row-val">{member.jenis_kelamin || '-'}</strong>
                                        </div>
                                        <span className="dj-row-edit">Ubah</span>
                                    </button>

                                    <button type="button" className="dj-row" onClick={() => openEditModal('tmpt_lhr', 'Tempat Lahir', member.tmpt_lhr)}>
                                        <div className="dj-row-icon"><Icon name="location" /></div>
                                        <div className="dj-row-body">
                                            <span className="dj-row-label">Tempat Lahir</span>
                                            <strong className="dj-row-val">{member.tmpt_lhr || '-'}</strong>
                                        </div>
                                        <span className="dj-row-edit">Ubah</span>
                                    </button>

                                    <button type="button" className="dj-row" onClick={() => openEditModal('tgl_lhr', 'Tanggal Lahir', member.tgl_lhr, 'date')}>
                                        <div className="dj-row-icon"><Icon name="calendar" /></div>
                                        <div className="dj-row-body">
                                            <span className="dj-row-label">Tanggal Lahir &amp; Usia</span>
                                            <strong className="dj-row-val">
                                                {formatDateId(member.tgl_lhr)} ({ageFromDate(member.tgl_lhr)})
                                            </strong>
                                        </div>
                                        <span className="dj-row-edit">Ubah</span>
                                    </button>

                                    <button
                                        type="button"
                                        className="dj-row"
                                        onClick={() => openEditModal('gol_darah', 'Golongan Darah', member.gol_darah, 'select', ['Belum diketahui', 'A', 'B', 'AB', 'O'])}
                                    >
                                        <div className="dj-row-icon"><Icon name="blood" /></div>
                                        <div className="dj-row-body">
                                            <span className="dj-row-label">Golongan Darah</span>
                                            <strong className="dj-row-val is-highlight">{member.gol_darah || '-'}</strong>
                                        </div>
                                        <span className="dj-row-edit">Ubah</span>
                                    </button>
                                </div>
                            </div>

                            <div className="dj-section-panel">
                                <div className="dj-section-head">
                                    <div className="dj-sec-icon"><Icon name="home" /></div>
                                    <div>
                                        <h3>Alamat Surat &amp; Domisili Keluarga</h3>
                                        <span>Berlaku untuk seluruh anggota dalam 1 Kartu Keluarga (public.keluarga)</span>
                                    </div>
                                </div>
                                <div className="dj-row-list">
                                    <button
                                        type="button"
                                        className="dj-row"
                                        onClick={() => openEditModal('alamat', 'Alamat Surat', family?.alamat, 'text', null, 'keluarga')}
                                    >
                                        <div className="dj-row-icon"><Icon name="home" /></div>
                                        <div className="dj-row-body">
                                            <span className="dj-row-label">Alamat Surat (Keluarga)</span>
                                            <strong className="dj-row-val is-highlight">{family?.alamat || '-'}</strong>
                                            <span className="dj-row-sub">
                                                RT {family?.rt || '-'}/RW {family?.rw || '-'}, {family?.desa || '-'}, {family?.kecamatan || '-'}
                                            </span>
                                        </div>
                                        <span className="dj-row-edit">Ubah</span>
                                    </button>

                                    <div className="dj-row is-locked">
                                        <div className="dj-row-icon"><Icon name="church" /></div>
                                        <div className="dj-row-body">
                                            <span className="dj-row-label">Wilayah Pelayanan Gereja</span>
                                            <strong className="dj-row-val">{wilayahLabel}</strong>
                                        </div>
                                        <LockedTag
                                            text="Tetap / Terkunci"
                                            tooltipText="Wilayah pelayanan dikelola oleh Majelis / Admin Wilayah."
                                        />
                                    </div>
                                </div>
                            </div>
                        </section>
                    </div>
                ) : (
                    <div className="dj-kk-layout">
                        <div className="dj-kk-banner">
                            <div className="dj-kk-banner-left">
                                <div className="dj-sec-icon"><Icon name="home" size={24} /></div>
                                <div>
                                    <span className="dj-kk-pill">KARTU KELUARGA (KK)</span>
                                    <h2>No. KK {family?.no_kk || member.no_kk || '-'}</h2>
                                    <p className="dj-kk-addr">
                                        {family?.alamat || '-'}, RT {family?.rt || '-'}/RW {family?.rw || '-'}, {family?.desa || '-'}
                                    </p>
                                </div>
                            </div>
                            <div className="dj-kk-banner-right">
                                <span className="dj-card-caption">Anggota Terdaftar</span>
                                <strong className="dj-card-nik">{relatives.length} Orang</strong>
                            </div>
                        </div>

                        <div className="dj-kk-cards-grid">
                            {relatives.map((item) => {
                                const isSelected = item.nik === member.nik;
                                return (
                                    <div key={item.nik} className={`dj-family-card ${isSelected ? 'selected' : ''}`}>
                                        <div className="dj-fam-head">
                                            <Avatar member={item} large />
                                            <div>
                                                <h4>{item.nama_lengkap}</h4>
                                                <div className="dj-fam-badges">
                                                    {item.nik === actor?.nik && <span>Saya</span>}
                                                    <span>{item.jenis_kelamin || '-'}</span>
                                                    <span>{ageFromDate(item.tgl_lhr)}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="dj-fam-body">
                                            <div className="dj-fam-prop">
                                                <span>NIK</span>
                                                <strong>{item.nik}</strong>
                                            </div>
                                            <div className="dj-fam-prop">
                                                <span>Status Jemaat</span>
                                                <strong>{item.status_jemaat || '-'}</strong>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            className="dj-btn-view-member"
                                            onClick={() => handleSwitchMember(item.nik)}
                                        >
                                            Lihat &amp; Perbarui Profil
                                        </button>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="dj-kk-footer-info">
                            <Icon name="info" size={16} />
                            <span>Untuk perubahan nomor KK atau penambahan anggota baru, hubungi Sekretariat GKJ Kotagede.</span>
                        </div>
                    </div>
                )}
            </main>

            {modalOpen && (
                <div className="dj-modal-backdrop" onClick={() => !saving && setModalOpen(false)}>
                    <div className="dj-modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="dj-modal-header">
                            <h3>Ubah {modalTarget.label}</h3>
                            <button type="button" className="dj-modal-close" onClick={() => setModalOpen(false)}>x</button>
                        </div>
                        <form onSubmit={handleSaveModal}>
                            <div className="dj-modal-body">
                                <label className="dj-modal-label">
                                    <span>{modalTarget.label}</span>
                                    {modalTarget.options ? (
                                        <select
                                            className="dj-modal-input"
                                            value={modalTarget.value}
                                            onChange={(e) => setModalTarget((prev) => ({ ...prev, value: e.target.value }))}
                                            autoFocus
                                        >
                                            {modalTarget.options.map((opt) => (
                                                <option key={opt} value={opt}>{opt}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <input
                                            type={modalTarget.type || 'text'}
                                            className="dj-modal-input"
                                            value={modalTarget.value}
                                            onChange={(e) => setModalTarget((prev) => ({ ...prev, value: e.target.value }))}
                                            autoFocus
                                            required
                                        />
                                    )}
                                </label>

                                {modalTarget.table === 'keluarga' && (
                                    <p className="dj-modal-hint">
                                        <Icon name="info" size={14} /> Perubahan alamat berlaku untuk seluruh anggota dalam 1 KK.
                                    </p>
                                )}
                                {modalError && <p className="dj-alert-error" role="alert">{modalError}</p>}
                            </div>
                            <div className="dj-modal-footer">
                                <button type="button" className="dj-btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
                                    Batal
                                </button>
                                <button type="submit" className="dj-btn-primary" disabled={saving}>
                                    {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
