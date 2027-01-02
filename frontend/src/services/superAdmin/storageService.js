import { supabase } from '../../lib/supabaseClient';
import {
    PHOTO_BUCKET,
    PHOTO_MAX_BYTES,
    PHOTO_MIME_TO_EXT,
} from '../../features/superAdmin/constants/superAdminConstants';

export function resolvePhotoDisplayUrl(row) {
    const direct = String(row?.foto_url || '').trim();
    if (/^https?:\/\//i.test(direct) || direct.startsWith('data:') || direct.startsWith('blob:')) {
        return direct;
    }
    const objectPath = String(row?.foto_path || direct || '')
        .replace(/^\/+/, '')
        .replace(new RegExp(`^${PHOTO_BUCKET}/`), '');
    if (!objectPath) return '';
    const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(objectPath);
    return data?.publicUrl || '';
}

export function validatePhotoFile(file) {
    if (!file) return null;
    const ext = PHOTO_MIME_TO_EXT[file.type];
    if (!ext) {
        throw new Error('Format foto harus JPG, PNG, atau WEBP.');
    }
    if (file.size > PHOTO_MAX_BYTES) {
        throw new Error('Ukuran foto maksimal 2 MB.');
    }
    return ext;
}

export async function uploadJemaatPhoto({ file, nik, idWil }) {
    const ext = validatePhotoFile(file);
    const cleanNik = String(nik || '').replace(/\D/g, '') || 'unknown';
    const wilFolder = idWil ? `wilayah-${idWil}` : 'umum';
    const objectPath = `${wilFolder}/${cleanNik}-${Date.now()}.${ext}`;

    const { error } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(objectPath, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type,
        });

    if (error) throw error;

    const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(objectPath);
    return {
        foto_path: objectPath,
        foto_url: data?.publicUrl || '',
    };
}

export async function removeJemaatPhoto(objectPath) {
    if (!objectPath) return;
    const cleanPath = String(objectPath)
        .replace(/^\/+/, '')
        .replace(new RegExp(`^${PHOTO_BUCKET}/`), '');
    if (!cleanPath || /^https?:\/\//i.test(cleanPath)) return;
    const { error } = await supabase.storage.from(PHOTO_BUCKET).remove([cleanPath]);
    if (error) {
        console.warn('Gagal menghapus file foto di storage:', error.message);
    }
}
