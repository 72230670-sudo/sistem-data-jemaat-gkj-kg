import { supabase } from '../../lib/supabaseClient';
import { FOTO_BUCKET } from '../../features/adminWilayah/constants/adminWilayahConstants';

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
