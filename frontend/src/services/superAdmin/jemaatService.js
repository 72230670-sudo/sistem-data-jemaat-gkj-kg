import { supabase } from '../../lib/supabaseClient';
import {
    CHILD_ALLOWED_COLS,
    DEFAULT_WILAYAH_1_TO_6,
    FAMILY_ALLOWED_COLS,
    MEMBER_ALLOWED_COLS,
    TABLES,
} from '../../features/superAdmin/constants/superAdminConstants';
import { mergeWilayahList } from '../../features/superAdmin/utils/superAdminStats';
import {
    removeJemaatPhoto,
    resolvePhotoDisplayUrl,
    uploadJemaatPhoto,
} from './storageService';

export function pickAllowed(obj, allowedSet) {
    if (!obj || typeof obj !== 'object') return {};
    return Object.fromEntries(
        Object.entries(obj).filter(([key]) => allowedSet.has(key))
    );
}

export function normalizeNullableString(val) {
    if (val === null || val === undefined) return null;
    const trimmed = String(val).trim();
    return trimmed === '' ? null : trimmed;
}

export function normalizeRelationObject(rel) {
    if (Array.isArray(rel)) return rel[0] || {};
    return rel && typeof rel === 'object' ? rel : {};
}

export function normalizeMemberRow(row, wilayahMap = {}) {
    const gerejawi = normalizeRelationObject(row.gerejawi);
    const pendidikan = normalizeRelationObject(row.pendidikan);
    const pekerjaan = normalizeRelationObject(row.pekerjaan);
    const wilId = Number(row.id_wil);
    const wilName =
        wilayahMap[wilId] ||
        wilayahMap[row.id_wil] ||
        row.nama_wilayah ||
        (row.id_wil ? `Wilayah ${row.id_wil}` : 'Tanpa Wilayah');

    const resolvedUrl = resolvePhotoDisplayUrl(row);

    return {
        ...row,
        tmpt_lhr: row.tmpt_lhr || '',
        foto_url: resolvedUrl,
        foto_path: row.foto_path || '',
        nama_wilayah: wilName,
        gerejawi: {
            has_record: Boolean(row.gerejawi && (!Array.isArray(row.gerejawi) || row.gerejawi.length > 0)),
            status_baptis: false,
            tgl_baptis: '',
            status_sidi: false,
            tgl_sidi: '',
            status_pernikahan: '',
            tgl_pernikahan: '',
            status_keaktifan: '',
            ...gerejawi,
        },
        pendidikan: {
            pendidikan_terakhir: '',
            nama_sekolah: '',
            thn_lulus: '',
            ...pendidikan,
        },
        pekerjaan: {
            pekerjaan: '',
            instansi: '',
            jabatan: '',
            penghasilan: '',
            ...pekerjaan,
        },
    };
}

export async function fetchSuperAdminMasterData() {
    const [wilRes, famRes, memRes] = await Promise.all([
        supabase.from(TABLES.wilayah).select('*').order('id_wil', { ascending: true }),
        supabase.from(TABLES.families).select('*').order('no_kk', { ascending: true }),
        supabase
            .from(TABLES.members)
            .select(`*, ${TABLES.gerejawi}(*), ${TABLES.pendidikan}(*), ${TABLES.pekerjaan}(*)`)
            .order('nama_lengkap', { ascending: true }),
    ]);

    if (famRes.error) throw famRes.error;
    if (memRes.error) throw memRes.error;

    const dbWilayah = !wilRes.error && Array.isArray(wilRes.data) ? wilRes.data : [];
    const activeWilayah = mergeWilayahList(dbWilayah, DEFAULT_WILAYAH_1_TO_6);
    const wilayahMap = activeWilayah.reduce((acc, w) => {
        acc[w.id_wil] = w.nama_wilayah;
        return acc;
    }, {});

    return {
        wilayahOptions: activeWilayah,
        families: famRes.data || [],
        members: (memRes.data || []).map((row) => normalizeMemberRow(row, wilayahMap)),
    };
}

export async function syncChildTable(tableName, payloadObj, nik) {
    if (!payloadObj || typeof payloadObj !== 'object') return;
    const allowed = CHILD_ALLOWED_COLS[tableName];
    if (!allowed) throw new Error(`Tabel anak tidak dikenal: ${tableName}`);

    const picked = pickAllowed(payloadObj, allowed);
    const sanitized = { ...picked, nik };

    if (tableName === TABLES.gerejawi) {
        sanitized.tgl_baptis = normalizeNullableString(sanitized.tgl_baptis);
        sanitized.tgl_sidi = normalizeNullableString(sanitized.tgl_sidi);
        sanitized.tgl_pernikahan = normalizeNullableString(sanitized.tgl_pernikahan);
        sanitized.status_pernikahan = normalizeNullableString(sanitized.status_pernikahan);
        sanitized.status_keaktifan = normalizeNullableString(sanitized.status_keaktifan);
    }

    if (tableName === TABLES.pendidikan) {
        sanitized.pendidikan_terakhir = normalizeNullableString(sanitized.pendidikan_terakhir);
        sanitized.nama_sekolah = normalizeNullableString(sanitized.nama_sekolah);
        sanitized.thn_lulus =
            sanitized.thn_lulus === '' || sanitized.thn_lulus === null || sanitized.thn_lulus === undefined
                ? null
                : Number(sanitized.thn_lulus);
    }

    if (tableName === TABLES.pekerjaan) {
        sanitized.pekerjaan = normalizeNullableString(sanitized.pekerjaan);
        sanitized.instansi = normalizeNullableString(sanitized.instansi);
        sanitized.jabatan = normalizeNullableString(sanitized.jabatan);
        sanitized.penghasilan = normalizeNullableString(sanitized.penghasilan);
    }

    const { error } = await supabase
        .from(tableName)
        .upsert(sanitized, { onConflict: 'nik' });
    if (error) throw error;
}

export async function saveSuperAdminJemaat({
    payload,
    oldNik = null,
    photoFile = null,
    previousPhotoPath = '',
}) {
    const cleanNik = String(payload.nik || '').trim();
    if (!cleanNik) throw new Error('NIK wajib diisi.');

    const sudahBaptis = Boolean(payload.gerejawi?.status_baptis || payload.gerejawi?.tgl_baptis);
    const sudahSidi = sudahBaptis && Boolean(payload.gerejawi?.status_sidi);
    const photoCleared = Boolean(payload.photoCleared);

    let uploadedPhoto = null;
    let finalFotoUrl = photoCleared ? null : normalizeNullableString(payload.foto_url);
    let finalFotoPath = photoCleared ? null : normalizeNullableString(payload.foto_path);

    if (photoFile) {
        uploadedPhoto = await uploadJemaatPhoto({
            file: photoFile,
            nik: cleanNik,
            idWil: payload.id_wil,
        });
        finalFotoUrl = uploadedPhoto.foto_url;
        finalFotoPath = uploadedPhoto.foto_path;
    }

    const rawMemberRow = {
        nik: cleanNik,
        id_wil: payload.id_wil ? Number(payload.id_wil) : null,
        no_kk: normalizeNullableString(payload.no_kk),
        nama_lengkap: String(payload.nama_lengkap || '').trim(),
        jenis_kelamin: normalizeNullableString(payload.jenis_kelamin),
        tmpt_lhr: normalizeNullableString(payload.tempat_lhr),
        tgl_lhr: normalizeNullableString(payload.tgl_lhr),
        gol_darah: normalizeNullableString(payload.gol_darah),
        status_jemaat: normalizeNullableString(payload.status_jemaat),
        no_hp: normalizeNullableString(payload.no_hp),
        bidang_keahlian: normalizeNullableString(payload.bidang_keahlian),
        minat_bakat: normalizeNullableString(payload.minat_bakat),
        foto_url: finalFotoUrl,
        foto_path: finalFotoPath,
        catatan: normalizeNullableString(payload.catatan),
    };

    const memberRow = pickAllowed(rawMemberRow, MEMBER_ALLOWED_COLS);
    let insertedNewMember = false;

    try {
        if (oldNik) {
            const { error } = await supabase
                .from(TABLES.members)
                .update(memberRow)
                .eq('nik', oldNik);
            if (error) throw error;
        } else {
            const { error } = await supabase
                .from(TABLES.members)
                .insert(memberRow);
            if (error) {
                if (error.code === '23505') {
                    throw new Error(`NIK ${cleanNik} sudah terdaftar. Gunakan menu Ubah jika ingin mengedit data tersebut.`);
                }
                throw error;
            }
            insertedNewMember = true;
        }

        await syncChildTable(
            TABLES.gerejawi,
            {
                ...payload.gerejawi,
                status_baptis: sudahBaptis,
                status_sidi: sudahSidi,
                tgl_sidi: sudahBaptis ? (payload.gerejawi?.tgl_sidi || null) : null,
            },
            cleanNik
        );
        await syncChildTable(TABLES.pendidikan, payload.pendidikan, cleanNik);
        await syncChildTable(TABLES.pekerjaan, payload.pekerjaan, cleanNik);
    } catch (err) {
        if (uploadedPhoto?.foto_path) {
            await removeJemaatPhoto(uploadedPhoto.foto_path);
        }
        if (insertedNewMember) {
            await Promise.allSettled([
                supabase.from(TABLES.gerejawi).delete().eq('nik', cleanNik),
                supabase.from(TABLES.pendidikan).delete().eq('nik', cleanNik),
                supabase.from(TABLES.pekerjaan).delete().eq('nik', cleanNik),
            ]);
            await supabase.from(TABLES.members).delete().eq('nik', cleanNik);
        }
        throw err;
    }

    if (previousPhotoPath) {
        const shouldRemoveOld =
            (uploadedPhoto?.foto_path && previousPhotoPath !== uploadedPhoto.foto_path) ||
            (!uploadedPhoto?.foto_path && photoCleared);
        if (shouldRemoveOld) {
            await removeJemaatPhoto(previousPhotoPath);
        }
    }
}

export async function deleteSuperAdminJemaat(member) {
    const targetNik = member?.nik;
    const targetPath = member?.foto_path || member?.foto_url;

    const childDeletes = await Promise.all([
        supabase.from(TABLES.gerejawi).delete().eq('nik', targetNik),
        supabase.from(TABLES.pendidikan).delete().eq('nik', targetNik),
        supabase.from(TABLES.pekerjaan).delete().eq('nik', targetNik),
    ]);

    const childErr = childDeletes.find((r) => r.error)?.error;
    if (childErr) {
        throw new Error(`Gagal menghapus data anak: ${childErr.message}`);
    }

    const { error } = await supabase.from(TABLES.members).delete().eq('nik', targetNik);
    if (error) throw error;

    if (targetPath) await removeJemaatPhoto(targetPath);
}

export const keluargaService = {
    async add(fam) {
        const row = pickAllowed(fam, FAMILY_ALLOWED_COLS);
        const { error } = await supabase.from(TABLES.families).insert(row);
        if (error) throw error;
    },
    async update(noKk, fam) {
        const row = pickAllowed(fam, FAMILY_ALLOWED_COLS);
        const { error } = await supabase.from(TABLES.families).update(row).eq('no_kk', noKk);
        if (error) throw error;
    },
    async remove(noKk) {
        const { error } = await supabase.from(TABLES.families).delete().eq('no_kk', noKk);
        if (error) throw error;
    },
};

