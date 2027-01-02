import { useMemo, useState } from 'react';
import { NAMA_BULAN_ID } from '../constants/superAdminConstants';
import {
    buildWaMessageSuperAdmin,
    buildWhatsAppUrl,
    parseDatePartsSafe,
} from '../utils/superAdminHelpers';

export default function ExecutiveBirthdayPanel({ members, wilayahLabel = 'Semua Wilayah', onNotify }) {
    const [modalOpen, setModalOpen] = useState(false);
    const [scope, setScope] = useState('today');
    const [kind, setKind] = useState('birthday');

    const now = new Date();
    const tahunSekarang = now.getFullYear();
    const bulanSekarang = now.getMonth() + 1;
    const tanggalSekarang = now.getDate();
    const namaBulan = NAMA_BULAN_ID[bulanSekarang - 1];

    const events = useMemo(() => {
        const list = [];
        const seenKkAnniv = new Set();

        members.forEach((m) => {
            if (!m) return;
            const g = m.gerejawi || {};
            const bday = parseDatePartsSafe(m.tgl_lhr);
            if (bday && bday.month === bulanSekarang) {
                list.push({
                    id: `bday-${m.nik}`, kind: 'birthday', name: m.nama_lengkap,
                    wilayah: m.nama_wilayah || '-', day: bday.day, dateStr: `${bday.day} ${namaBulan}`,
                    milestone: Math.max(0, tahunSekarang - bday.year), phone: m.no_hp || '',
                    isToday: bday.day === tanggalSekarang,
                });
            }
            const anniv = parseDatePartsSafe(g.tgl_pernikahan);
            if (anniv && anniv.month === bulanSekarang) {
                const kkKey = m.no_kk || m.nik;
                if (!seenKkAnniv.has(kkKey)) {
                    seenKkAnniv.add(kkKey);
                    list.push({
                        id: `anniv-${kkKey}`, kind: 'anniversary', name: m.nama_lengkap,
                        wilayah: m.nama_wilayah || '-', day: anniv.day, dateStr: `${anniv.day} ${namaBulan}`,
                        milestone: Math.max(0, tahunSekarang - anniv.year), phone: m.no_hp || '',
                        isToday: anniv.day === tanggalSekarang,
                    });
                }
            }
        });
        return list.sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
    }, [members, bulanSekarang, tanggalSekarang, tahunSekarang, namaBulan]);

    const todayBirthdayCount = events.filter((e) => e.isToday && e.kind === 'birthday').length;
    const todayAnniversaryCount = events.filter((e) => e.isToday && e.kind === 'anniversary').length;
    const monthBirthdayCount = events.filter((e) => e.kind === 'birthday').length;
    const monthAnniversaryCount = events.filter((e) => e.kind === 'anniversary').length;
    const visibleEvents = useMemo(
        () => events.filter((e) => e.kind === kind && (scope === 'today' ? e.isToday : true)),
        [events, kind, scope]
    );

    const openModal = (nextKind) => { setKind(nextKind); setScope('today'); setModalOpen(true); };

    const handleCopy = async (ev) => {
        try {
            await navigator.clipboard.writeText(buildWaMessageSuperAdmin(ev, wilayahLabel));
            onNotify?.(`Template ucapan ${ev.kind === 'anniversary' ? 'pernikahan' : 'pribadi'} untuk ${ev.name} disalin.`);
        } catch {
            onNotify?.('Gagal menyalin pesan ke clipboard.', 'error');
        }
    };

    return (
        <>
            <section className="sas-ultah-bar no-print" aria-label="Aksi Ucapan Ulang Tahun">
                <button type="button" className="sas-ultah-trigger is-birthday" onClick={() => openModal('birthday')}>
                    <span>Ultah Pribadi Hari Ini</span><strong>{todayBirthdayCount}</strong>
                </button>
                <button type="button" className="sas-ultah-trigger is-anniversary" onClick={() => openModal('anniversary')}>
                    <span>Ultah Pernikahan Hari Ini</span><strong>{todayAnniversaryCount}</strong>
                </button>
            </section>

            {modalOpen && (
                <div className="sas-modal-backdrop" onClick={() => setModalOpen(false)}>
                    <div className="sas-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
                        <header className="sas-modal-head">
                            <div>
                                <h3>{kind === 'anniversary' ? 'Ucapan Ultah Pernikahan' : 'Ucapan Ultah Pribadi'} — {wilayahLabel}</h3>
                                <small className="sas-muted">Template &amp; tombol WhatsApp lintas wilayah</small>
                            </div>
                            <button type="button" onClick={() => setModalOpen(false)}>x</button>
                        </header>
                        <div className="sas-ultah-toolbar">
                            <div className="sas-seg-group">
                                <button type="button" className={`sas-seg-btn ${scope === 'today' ? 'active' : ''}`} onClick={() => setScope('today')}>
                                    Hari Ini ({kind === 'anniversary' ? todayAnniversaryCount : todayBirthdayCount})
                                </button>
                                <button type="button" className={`sas-seg-btn ${scope === 'month' ? 'active' : ''}`} onClick={() => setScope('month')}>
                                    Bulan {namaBulan} ({kind === 'anniversary' ? monthAnniversaryCount : monthBirthdayCount})
                                </button>
                            </div>
                            <div className="sas-seg-group">
                                <button type="button" className={`sas-seg-btn ${kind === 'birthday' ? 'active' : ''}`} onClick={() => setKind('birthday')}>Ultah Pribadi</button>
                                <button type="button" className={`sas-seg-btn ${kind === 'anniversary' ? 'active' : ''}`} onClick={() => setKind('anniversary')}>Ultah Pernikahan</button>
                            </div>
                        </div>
                        <div className="sas-modal-body sas-ultah-list">
                            {visibleEvents.length === 0 ? (
                                <p className="sas-empty">Tidak ada jadwal ulang tahun pada filter ini.</p>
                            ) : visibleEvents.map((ev) => {
                                const isAnniv = ev.kind === 'anniversary';
                                const waUrl = buildWhatsAppUrl(ev.phone, buildWaMessageSuperAdmin(ev, wilayahLabel), isAnniv);
                                return (
                                    <div className="sas-ultah-row" key={ev.id}>
                                        <div className="sas-ultah-info">
                                            <div className="sas-ultah-title-line">
                                                <strong>{ev.name}</strong>
                                                <span className={`sas-kind-badge is-${ev.kind}`}>{isAnniv ? 'Ultah Pernikahan' : 'Ultah Pribadi'}</span>
                                                {ev.isToday && <span className="sas-today-badge">Hari Ini</span>}
                                            </div>
                                            <small>{ev.wilayah} · {ev.dateStr} · Ke-{ev.milestone} · No. HP: {ev.phone || 'Belum ada'}</small>
                                        </div>
                                        <div className="sas-ultah-actions">
                                            <button type="button" className="sas-btn-ghost" onClick={() => handleCopy(ev)}>
                                                {isAnniv ? 'Salin Pernikahan' : 'Salin Pribadi'}
                                            </button>
                                            {waUrl ? (
                                                <a href={waUrl} target="_blank" rel="noopener noreferrer" className={`sas-btn-wa ${isAnniv ? 'is-anniv' : 'is-bday'}`}>
                                                    {isAnniv ? 'WA Pernikahan' : 'WA Pribadi'}
                                                </a>
                                            ) : (
                                                <button type="button" className="sas-btn-ghost" onClick={() => onNotify?.(`No. HP ${ev.name} belum tercatat.`, 'error')}>
                                                    Tanpa HP
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        <footer className="sas-modal-foot">
                            <button type="button" className="sas-btn-primary" onClick={() => setModalOpen(false)}>Tutup</button>
                        </footer>
                    </div>
                </div>
            )}
        </>
    );
}
