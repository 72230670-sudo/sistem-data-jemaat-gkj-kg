import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import './Login.css';

const GkjHeritageEmblem = () => (
    <svg
        className="gkj-emblem-svg"
        viewBox="0 0 64 64"
        width="44"
        height="44"
        aria-hidden="true"
    >
        <circle cx="32" cy="32" r="30" fill="#fdf8ee" stroke="#c99b42" strokeWidth="1.5" />
        {/* Salib puncak */}
        <path
            d="M32 12v10M27.5 16.5h9"
            stroke="#3f2823"
            strokeWidth="2.4"
            strokeLinecap="round"
        />
        {/* Atap joglo/heritage Kotagede */}
        <path
            d="M14 33L32 21l18 12"
            fill="none"
            stroke="#3f2823"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M19 33v15h26V33"
            fill="none"
            stroke="#3f2823"
            strokeWidth="2.2"
            strokeLinejoin="round"
        />
        {/* Pilar & aksen emas */}
        <path
            d="M27 48V37h10v11"
            fill="none"
            stroke="#b8862d"
            strokeWidth="2"
            strokeLinejoin="round"
        />
    </svg>
);

const IconUser = () => (
    <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
        <circle cx="10" cy="6.5" r="3.2" stroke="currentColor" strokeWidth="1.6" />
        <path
            d="M4 16.5c0-2.8 2.7-4.8 6-4.8s6 2 6 4.8"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
        />
    </svg>
);

const IconCard = () => (
    <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
        <rect x="2.5" y="4.5" width="15" height="11" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <path d="M5.5 9h4M5.5 12h6.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
);

const IconLock = () => (
    <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
        <rect x="4" y="9" width="12" height="7.5" rx="1.8" stroke="currentColor" strokeWidth="1.6" />
        <path
            d="M6.8 9V6.8a3.2 3.2 0 0 1 6.4 0V9"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
        />
    </svg>
);

const IconEye = ({ open }) => (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
        <path
            d="M2.2 10s2.8-5 7.8-5 7.8 5 7.8 5-2.8 5-7.8 5-7.8-5-7.8-5Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
        />
        <circle cx="10" cy="10" r="2.3" stroke="currentColor" strokeWidth="1.6" />
        {!open && (
            <path d="M3.5 16.5L16.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        )}
    </svg>
);

function isValidCalendarDate(yyyyMmDd) {
    const match = yyyyMmDd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    return (
        dt.getUTCFullYear() === year &&
        dt.getUTCMonth() === month - 1 &&
        dt.getUTCDate() === day
    );
}

// Konversi input tanggal lahir ke format PostgreSQL date (YYYY-MM-DD)
function formatTanggalLahir(input) {
    const clean = String(input || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

    const dashMatch = clean.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    if (dashMatch) {
        return `${dashMatch[3]}-${dashMatch[2]}-${dashMatch[1]}`;
    }

    if (/^\d{8}$/.test(clean)) {
        if (clean.startsWith('19') || clean.startsWith('20')) {
            return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
        }
        return `${clean.slice(4, 8)}-${clean.slice(2, 4)}-${clean.slice(0, 2)}`;
    }
    return clean;
}

export default function Login() {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('pengguna');
    const [formData, setFormData] = useState({
        username: '',
        password: '',
        nik: '',
        tanggalLahir: ''
    });

    const [showPassword, setShowPassword] = useState(false);
    const [showTanggalLahir, setShowTanggalLahir] = useState(false);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const handleChange = (e) => {
        if (errorMsg) setErrorMsg('');
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setErrorMsg('');

        if (activeTab === 'pengguna') {
            try {
                const { data, error } = await supabase.auth.signInWithPassword({
                    email: formData.username.trim(),
                    password: formData.password
                });

                if (error) throw error;

                const { data: userProfile, error: roleError } = await supabase
                    .from('users')
                    .select('role')
                    .eq('id_user', data.user.id)
                    .maybeSingle();

                if (roleError || !userProfile) {
                    throw new Error('Data role akun tidak ditemukan di tabel users.');
                }

                const normalizedRole = String(userProfile.role || '').trim().toLowerCase();

                localStorage.removeItem('jemaatSession');
                localStorage.removeItem('dummyUserSession');
                localStorage.removeItem('adminWilayahSession');

                if (normalizedRole === 'admin_wilayah' || normalizedRole === 'adminwilayah') {
                    const { data: profileRow } = await supabase
                        .from('profiles')
                        .select('id, email, nama_lengkap, role, id_wil, is_active')
                        .eq('id', data.user.id)
                        .maybeSingle();

                    if (profileRow?.is_active === false) {
                        throw new Error('Akun admin wilayah sedang nonaktif.');
                    }

                    localStorage.setItem(
                        'adminWilayahSession',
                        JSON.stringify({
                            user_id: data.user.id,
                            email: profileRow?.email || data.user.email,
                            nama_lengkap: profileRow?.nama_lengkap || '',
                            role: 'admin_wilayah',
                            id_wil: profileRow?.id_wil ?? null,
                        })
                    );

                    navigate('/admin-wilayah', { replace: true });
                } else if (normalizedRole === 'super_admin' || normalizedRole === 'superadmin') {
                    navigate('/super-admin', { replace: true });
                } else if (normalizedRole === 'jemaat') {
                    const { data: jemaatRow } = await supabase
                        .from('jemaat')
                        .select('nik, nama_lengkap, id_wil, no_kk, status_jemaat, tgl_lhr')
                        .eq('id_user', data.user.id)
                        .maybeSingle();

                    if (jemaatRow?.nik) {
                        localStorage.setItem('jemaatSession', JSON.stringify(jemaatRow));
                    }
                    navigate('/DashboardJemaat', { replace: true });
                } else {
                    throw new Error(`Role "${userProfile.role}" tidak dikenali.`);
                }
            } catch (error) {
                setErrorMsg('Gagal login: ' + (error?.message || 'Terjadi kesalahan.'));
            } finally {
                setLoading(false);
            }
        } else {
            try {
                const cleanNik = formData.nik.replace(/\D/g, '').trim();
                const formattedDate = formatTanggalLahir(formData.tanggalLahir);

                if (cleanNik.length < 6) {
                    throw new Error('Nomor/NIK Jemaat wajib diisi (minimal 6 digit angka).');
                }

                if (!isValidCalendarDate(formattedDate)) {
                    throw new Error(
                        'Format atau nilai Tanggal Lahir tidak valid. Gunakan YYYYMMDD, DD-MM-YYYY, atau YYYY-MM-DD.'
                    );
                }

                // Bersihkan sesi Supabase Auth (mis. sesi Admin Wilayah) agar tidak bentrok dengan mode Jemaat
                try {
                    await supabase.auth.signOut({ scope: 'local' });
                } catch {
                    // Lanjutkan bila tidak ada sesi aktif
                }
                localStorage.removeItem('dummyUserSession');
                localStorage.removeItem('adminWilayahSession');

                // Coba RPC utama sesuai DashboardJemaat, lalu fallback ke login_jemaat bila belum ada
                let rpcResult = await supabase.rpc('get_jemaat_kk_by_nik_tgl', {
                    p_nik: cleanNik,
                    p_tgl_lhr: formattedDate
                });

                if (rpcResult.error && (rpcResult.error.code === 'PGRST202' || rpcResult.error.code === '42883')) {
                    rpcResult = await supabase.rpc('login_jemaat', {
                        p_nik: cleanNik,
                        p_tgl_lhr: formattedDate
                    });
                }

                if (rpcResult.error) {
                    throw new Error(rpcResult.error.message || 'Gagal memeriksa data jemaat.');
                }

                const jemaat = Array.isArray(rpcResult.data) ? rpcResult.data[0] : rpcResult.data;
                if (!jemaat?.nik) {
                    throw new Error('NIK atau Tanggal Lahir tidak terdaftar.');
                }

                const sessionPayload = {
                    ...jemaat,
                    nik: String(jemaat.nik).trim(),
                    tgl_lhr: jemaat.tgl_lhr || formattedDate,
                };

                localStorage.setItem('jemaatSession', JSON.stringify(sessionPayload));
                navigate('/DashboardJemaat', { replace: true });
            } catch (error) {
                setErrorMsg('Login Jemaat Gagal: ' + (error?.message || 'Terjadi kesalahan.'));
            } finally {
                setLoading(false);
            }
        }
    };

    return (
        <div className="auth-container">
            <div className="auth-card" role="main">
                <div className="auth-header">
                    <div className="auth-emblem-wrap">
                        <GkjHeritageEmblem />
                    </div>
                    <span className="auth-eyebrow">GKJ Kotagede · Yogyakarta</span>
                    <h2>Sistem Data Jemaat</h2>
                    <p>Pilih jenis akun untuk masuk ke portal pelayanan</p>
                </div>

                <div className="auth-tabs" role="tablist" aria-label="Jenis Akun">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'pengguna'}
                        className={`tab-btn ${activeTab === 'pengguna' ? 'active' : ''}`}
                        onClick={() => {
                            setActiveTab('pengguna');
                            setErrorMsg('');
                        }}
                    >
                        <IconUser />
                        <span>Pengguna</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'jemaat'}
                        className={`tab-btn ${activeTab === 'jemaat' ? 'active' : ''}`}
                        onClick={() => {
                            setActiveTab('jemaat');
                            setErrorMsg('');
                        }}
                    >
                        <IconCard />
                        <span>Jemaat (NIK)</span>
                    </button>
                </div>

                {errorMsg && (
                    <div className="auth-error" role="alert">
                        {errorMsg}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="auth-form">
                    {activeTab === 'pengguna' ? (
                        <>
                            <div className="input-group">
                                <label htmlFor="login-email">Email Pengguna / Admin</label>
                                <div className="input-field-wrapper">
                                    <span className="input-icon">
                                        <IconUser />
                                    </span>
                                    <input
                                        id="login-email"
                                        type="email"
                                        name="username"
                                        autoComplete="email"
                                        placeholder="nama@gkjkotagede.org"
                                        value={formData.username}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="input-group">
                                <label htmlFor="login-password">Kata Sandi</label>
                                <div className="input-field-wrapper">
                                    <span className="input-icon">
                                        <IconLock />
                                    </span>
                                    <input
                                        id="login-password"
                                        type={showPassword ? 'text' : 'password'}
                                        name="password"
                                        autoComplete="current-password"
                                        placeholder="Masukkan kata sandi"
                                        value={formData.password}
                                        onChange={handleChange}
                                        required
                                    />
                                    <button
                                        type="button"
                                        className="eye-btn"
                                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                                        onClick={() => setShowPassword((prev) => !prev)}
                                    >
                                        <IconEye open={showPassword} />
                                    </button>
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="input-group">
                                <label htmlFor="login-nik">NIK / Nomor Jemaat</label>
                                <div className="input-field-wrapper">
                                    <span className="input-icon">
                                        <IconCard />
                                    </span>
                                    <input
                                        id="login-nik"
                                        type="text"
                                        name="nik"
                                        inputMode="numeric"
                                        placeholder="Masukkan NIK / nomor jemaat terdaftar"
                                        value={formData.nik}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="input-group">
                                <label htmlFor="login-tgl">Tanggal Lahir (Verifikasi)</label>
                                <div className="input-field-wrapper">
                                    <span className="input-icon">
                                        <IconLock />
                                    </span>
                                    <input
                                        id="login-tgl"
                                        type={showTanggalLahir ? 'text' : 'password'}
                                        name="tanggalLahir"
                                        placeholder="YYYYMMDD (contoh: 19900517)"
                                        value={formData.tanggalLahir}
                                        onChange={handleChange}
                                        required
                                    />
                                    <button
                                        type="button"
                                        className="eye-btn"
                                        aria-label={showTanggalLahir ? 'Sembunyikan tanggal lahir' : 'Tampilkan tanggal lahir'}
                                        onClick={() => setShowTanggalLahir((prev) => !prev)}
                                    >
                                        <IconEye open={showTanggalLahir} />
                                    </button>
                                </div>
                                <small className="input-hint">
                                    Gunakan format YYYYMMDD, DD-MM-YYYY, atau YYYY-MM-DD sesuai data gerejawi.
                                </small>
                            </div>
                        </>
                    )}

                    <button type="submit" className="submit-btn" disabled={loading}>
                        {loading ? 'Memproses...' : 'Masuk'}
                    </button>
                </form>

                <footer className="auth-footer">
                    <span>Pelayanan Administrasi Wilayah · GKJ Kotagede</span>
                </footer>
            </div>
        </div>
    );
}
