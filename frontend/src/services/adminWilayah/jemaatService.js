import { supabase } from '../../lib/supabaseClient';
import { ALLOWED_WILAYAH_STATUS } from '../../features/adminWilayah/constants/adminWilayahConstants';

const GEREJAWI_COLUMNS = 'nik, status_baptis, tgl_baptis, status_sidi, tgl_sidi, status_pernikahan, tgl_pernikahan, status_keaktifan';

export async function fetchJemaatByWilayah(idWil) {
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

    if (error) {
        return { rows: [], errorMsg: `Gagal memuat data wilayah: ${error.message}`, isFatal: true };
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
            .select(GEREJAWI_COLUMNS)
            .in('nik', nikList);

        if (gErr) {
            return {
                rows,
                errorMsg: `Data jemaat terbaca, tetapi gerejawi gagal dimuat: ${gErr.message}`,
                isFatal: false,
            };
        }

        const allowedNik = new Set(nikList);
        const byNik = new Map(
            (gerejawiRows || [])
                .filter((g) => allowedNik.has(g.nik))
                .map((g) => [g.nik, g])
        );
        return {
            rows: rows.map((r) => ({ ...r, gerejawi: byNik.get(r.nik) || null })),
            errorMsg: '',
            isFatal: false,
        };
    }

    return { rows, errorMsg: '', isFatal: false };
}

export async function deleteKeluargaByNoKk(noKk) {
    const { error } = await supabase
        .from('keluarga')
        .delete()
        .eq('no_kk', noKk);

    return { error: error || null };
}

export async function deleteJemaatInWilayah(nik, idWil) {
    const { error } = await supabase
        .from('jemaat')
        .delete()
        .eq('nik', nik)
        .eq('id_wil', idWil);

    return { error: error || null };
}


export async function upsertKeluarga(payload) {
    const { error } = await supabase
        .from('keluarga')
        .upsert(payload, { onConflict: 'no_kk' });

    return { error: error || null };
}

export async function createJemaatWithGerejawi({ jemaatPayload, gerejawiPayload }) {
    const normalizedStatus = ALLOWED_WILAYAH_STATUS.includes(jemaatPayload.status_jemaat)
        ? jemaatPayload.status_jemaat
        : 'Aktif';

    const { error: jErr } = await supabase
        .from('jemaat')
        .insert({
            ...jemaatPayload,
            status_jemaat: normalizedStatus,
        });

    if (jErr) {
        throw new Error(`Gagal menambah jemaat: ${jErr.message}`);
    }

    const { error: gErr } = await supabase
        .from('gerejawi')
        .upsert(gerejawiPayload, { onConflict: 'nik' });

    if (gErr) {
        throw new Error(`Data jemaat tersimpan, tetapi gerejawi gagal: ${gErr.message}`);
    }
}

export async function updateJemaatWithGerejawi({ nik, idWil, jemaatPayload, gerejawiPayload }) {
    const { error } = await supabase
        .from('jemaat')
        .update(jemaatPayload)
        .eq('nik', nik)
        .eq('id_wil', idWil);

    if (error) {
        throw new Error(`Gagal memperbarui data jemaat: ${error.message}`);
    }

    const { error: gErr } = await supabase
        .from('gerejawi')
        .upsert(gerejawiPayload, { onConflict: 'nik' });

    if (gErr) {
        throw new Error(`Data jemaat terupdate, tetapi gerejawi gagal: ${gErr.message}`);
    }
}

export async function updateAccountProfile(userId, namaLengkap) {
    const { error } = await supabase
        .from('profiles')
        .update({ nama_lengkap: namaLengkap })
        .eq('id', userId);

    return { error: error || null };
}
