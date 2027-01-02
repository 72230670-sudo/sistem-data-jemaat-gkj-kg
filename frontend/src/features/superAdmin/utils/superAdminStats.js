import {
    DEFAULT_DROPDOWN_OPTIONS,
    DEFAULT_WILAYAH_1_TO_6,
    STORAGE_KEYS,
} from '../constants/superAdminConstants';
import { calculateAge, normalizeText, reindexSortOrder } from './superAdminHelpers';

export function getFamilyMembers(members = [], noKk) {
    if (!noKk) return [];
    return (members || []).filter((m) => String(m?.no_kk || '') === String(noKk));
}

export function isFlagTrue(val) {
    if (val === true) return true;
    if (typeof val === 'string') {
        const clean = val.trim().toLowerCase();
        return clean === 'true' || clean === 'sudah' || clean === 'ya';
    }
    return false;
}

export function buildInitialDropdownState() {
    const base = {};
    Object.entries(DEFAULT_DROPDOWN_OPTIONS).forEach(([cat, labels]) => {
        base[cat] = labels.map((label, idx) => ({
            id: `${cat}-${idx + 1}`,
            category: cat,
            label,
            sort_order: idx + 1,
            is_active: true,
        }));
    });

    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.dropdowns) || 'null');
        if (saved && typeof saved === 'object') {
            Object.entries(saved).forEach(([cat, items]) => {
                if (!Array.isArray(items) || !base[cat]) return;
                const existing = base[cat];
                const seen = new Set(existing.map((i) => normalizeText(i.label)));
                const merged = existing.map((i) => ({ ...i }));

                items.forEach((item) => {
                    const norm = normalizeText(item?.label);
                    if (!norm) return;
                    if (seen.has(norm)) {
                        merged.forEach((m) => {
                            if (normalizeText(m.label) === norm && typeof item.is_active === 'boolean') {
                                m.is_active = item.is_active;
                            }
                        });
                    } else {
                        seen.add(norm);
                        merged.push({
                            id: item.id || `${cat}-${merged.length + 1}`,
                            category: cat,
                            label: String(item.label).trim(),
                            sort_order: Number(item.sort_order) || merged.length + 1,
                            is_active: item.is_active !== false,
                        });
                    }
                });
                base[cat] = reindexSortOrder(merged);
            });
        }
    } catch {
        // Abaikan error storage
    }
    return base;
}

export function countOptionUsage(members = [], category, label) {
    const target = normalizeText(label);
    if (!target) return 0;

    let count = 0;
    members.forEach((m) => {
        const g = m?.gerejawi || {};
        const sudahBaptis = isFlagTrue(g.status_baptis) || Boolean(g.tgl_baptis);
        const sudahSidi = isFlagTrue(g.status_sidi) || Boolean(g.tgl_sidi);

        let matched = false;
        switch (category) {
            case 'pekerjaan':
                matched = normalizeText(m?.pekerjaan?.pekerjaan) === target;
                break;
            case 'bidang_keahlian':
                matched = normalizeText(m?.bidang_keahlian) === target;
                break;
            case 'minat_bakat':
                matched = normalizeText(m?.minat_bakat) === target;
                break;
            case 'pendidikan':
                matched = normalizeText(m?.pendidikan?.pendidikan_terakhir) === target;
                break;
            case 'status_nikah':
                matched = normalizeText(g.status_pernikahan || m?.status_nikah) === target;
                break;
            case 'gol_darah':
                matched = normalizeText(m?.gol_darah) === target;
                break;
            case 'status_jemaat':
                matched = normalizeText(m?.status_jemaat) === target;
                break;
            case 'keaktifan_pelayanan':
                matched = normalizeText(g.status_keaktifan || m?.status_jemaat) === target;
                break;
            case 'status_baptis':
                if (target === 'belum baptis') matched = !sudahBaptis;
                else if (target === 'sudah baptis' || target === 'baptis anak' || target === 'baptis dewasa') {
                    matched = sudahBaptis;
                }
                break;
            case 'status_sidi':
                if (target === 'belum sidi') matched = !sudahSidi;
                else if (target === 'sudah sidi') matched = sudahSidi;
                break;
            default:
                matched = false;
        }
        if (matched) count++;
    });
    return count;
}

export function mergeWilayahList(dbRows = [], fallbackRows = DEFAULT_WILAYAH_1_TO_6) {
    const map = new Map();
    const baseList =
        Array.isArray(fallbackRows) && fallbackRows.length >= 6
            ? fallbackRows
            : DEFAULT_WILAYAH_1_TO_6;

    baseList.forEach((w, idx) => {
        const id = Number(w.id_wil ?? idx + 1);
        if (!Number.isFinite(id)) return;
        map.set(id, {
            id_wil: id,
            nama_wilayah: w.nama_wilayah || `Wilayah ${id}`,
            is_active: w.is_active !== false,
        });
    });

    (dbRows || []).forEach((w) => {
        const id = Number(w.id_wil);
        if (!Number.isFinite(id)) return;
        map.set(id, {
            ...w,
            id_wil: id,
            nama_wilayah: w.nama_wilayah || `Wilayah ${id}`,
            is_active: w.is_active !== false,
        });
    });

    return Array.from(map.values()).sort((a, b) => a.id_wil - b.id_wil);
}

export function computeStats(members = [], families = [], wilayahOptions = []) {
    let pria = 0;
    let wanita = 0;
    let aktif = 0;
    let pasif = 0;
    let kosongKeaktifan = 0;
    let simpatisan = 0;
    let missingGerejawi = 0;
    let incompleteDemografi = 0;

    const usia = { anak: 0, remaja: 0, pemuda: 0, dewasa: 0, lansia: 0, tanpaTgl: 0 };
    const baptis = { sidi: 0, baptisSaja: 0, belum: 0 };
    const perWilayah = new Map();

    const resolvedWilayah = mergeWilayahList(wilayahOptions, DEFAULT_WILAYAH_1_TO_6);
    resolvedWilayah.forEach((w) => perWilayah.set(w.nama_wilayah, 0));

    members.forEach((m) => {
        const gender = String(m.jenis_kelamin || '').trim().toLowerCase();
        if (gender === 'laki-laki' || gender === 'l' || gender === 'pria') pria++;
        else if (gender === 'perempuan' || gender === 'p' || gender === 'wanita') wanita++;

        const statusJemaat = String(m.status_jemaat || '').trim().toLowerCase();
        if (statusJemaat === 'simpatisan') simpatisan++;

        const keaktifan = String(m.gerejawi?.status_keaktifan || '').trim();
        if (!keaktifan) {
            kosongKeaktifan++;
            if (statusJemaat === 'pasif') pasif++;
            else aktif++;
        } else if (keaktifan.toLowerCase() === 'aktif') {
            aktif++;
        } else {
            pasif++;
        }

        const u = calculateAge(m.tgl_lhr);
        if (u === null || u < 0) usia.tanpaTgl++;
        else if (u <= 12) usia.anak++;
        else if (u <= 17) usia.remaja++;
        else if (u <= 25) usia.pemuda++;
        else if (u <= 59) usia.dewasa++;
        else usia.lansia++;

        if (!m.gerejawi?.has_record) missingGerejawi++;
        if (
            !m.tgl_lhr ||
            !m.jenis_kelamin ||
            !m.id_wil ||
            !m.pendidikan?.pendidikan_terakhir ||
            !m.pekerjaan?.pekerjaan
        ) {
            incompleteDemografi++;
        }

        const sudahBaptis = isFlagTrue(m.gerejawi?.status_baptis) || Boolean(m.gerejawi?.tgl_baptis);
        const sudahSidi = isFlagTrue(m.gerejawi?.status_sidi) || Boolean(m.gerejawi?.tgl_sidi);
        if (sudahBaptis && sudahSidi) baptis.sidi++;
        else if (sudahBaptis) baptis.baptisSaja++;
        else baptis.belum++;

        const wilLabel = m.nama_wilayah || 'Tanpa Wilayah';
        perWilayah.set(wilLabel, (perWilayah.get(wilLabel) || 0) + 1);
    });

    const wilayahItems = Array.from(perWilayah.entries()).map(([label, value], idx) => ({
        label,
        value,
        color: ['#bf360c', '#8f2607', '#d97706', '#6e473b', '#1b6b3a', '#4b3b34'][idx % 6],
    }));

    const total = members.length;
    const tetap = Math.max(total - simpatisan, 0);

    return {
        total,
        kk: families.length,
        pria,
        wanita,
        aktif,
        pasif,
        kosongKeaktifan,
        tetap,
        simpatisan,
        missingGerejawi,
        incompleteDemografi,
        usia,
        usiaTerdata: total - usia.tanpaTgl,
        baptis,
        wilayahItems,
    };
}

export function buildConclusions(stats, rekapRows) {
    const total = stats.total || 0;
    const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
    const topWilayah = [...rekapRows].sort((a, b) => b.Jiwa - a.Jiwa)[0];
    const totalBaptis = stats.baptis.baptisSaja + stats.baptis.sidi;

    const bullets = [
        `Total tercatat ${total} jiwa dalam ${stats.kk} Kartu Keluarga (${stats.tetap} jemaat tetap GKJ / ${pct(stats.tetap)}% dan ${stats.simpatisan} simpatisan / ${pct(stats.simpatisan)}%).`,
        `Komposisi gender relatif berimbang: ${stats.pria} laki-laki (${pct(stats.pria)}%) dan ${stats.wanita} perempuan (${pct(stats.wanita)}%).`,
        `Cakupan sakramen: ${totalBaptis} jiwa (${pct(totalBaptis)}%) sudah baptis, ${stats.baptis.sidi} jiwa (${pct(stats.baptis.sidi)}%) sudah sidi, dan ${stats.baptis.belum} jiwa (${pct(stats.baptis.belum)}%) belum baptis.`,
        `Kelompok usia dominan berada pada kategori dewasa (26-59: ${stats.usia.dewasa}) dan lansia (60+: ${stats.usia.lansia}), sementara anak-pemuda (0-25) berjumlah ${stats.usia.anak + stats.usia.remaja + stats.usia.pemuda} jiwa.`,
    ];

    if (topWilayah) {
        bullets.push(`Konsentrasi jemaat tertinggi berada di ${topWilayah.Wilayah} (${topWilayah.Jiwa} jiwa / ${topWilayah.KK} KK).`);
    }
    if (stats.missingGerejawi > 0 || stats.usia.tanpaTgl > 0 || stats.incompleteDemografi > 0) {
        bullets.push(
            `Catatan kelengkapan data: ${stats.missingGerejawi} jiwa tanpa baris gerejawi, ${stats.usia.tanpaTgl} tanpa tanggal lahir, dan ${stats.incompleteDemografi} belum lengkap demografi/pendidikan/pekerjaan.`
        );
    }
    return bullets;
}