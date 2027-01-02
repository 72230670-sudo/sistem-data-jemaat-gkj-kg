import { supabase } from '../../lib/supabaseClient';
import { FOTO_BUCKET } from '../../features/adminWilayah/constants/adminWilayahConstants';
import { validateFotoFile } from '../../features/adminWilayah/utils/adminWilayahHelpers';

export function resolveMemberPhotoUrl(row) {
    if (!row) return '';
    if (row.foto_url && /^https?:\/\//i.test(row.foto_url)) return row.foto_url;
    const rawPath = row.foto_path || row.foto || row.foto_url || '';
    if (!rawPath) return '';
    if (/^https?:\/\//i.test(rawPath)) return rawPath;
    const { data } = supabase.storage.from(FOTO_BUCKET).getPublicUrl(rawPath);
    return data?.publicUrl || '';
}

export function extractStoragePhotoPath(row) {
    if (!row) return '';
    if (row.foto_path) return String(row.foto_path);
    if (row.foto && !/^https?:\/\//i.test(String(row.foto))) return String(row.foto);
    return '';
}

export async function uploadMemberPhoto(file, nik) {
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
}
