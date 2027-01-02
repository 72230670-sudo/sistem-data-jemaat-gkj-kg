import { supabase } from '../../lib/supabaseClient';
import { TABLES } from '../../features/superAdmin/constants/superAdminConstants';

function assertNonEmpty(value, fieldName) {
    if (value === null || value === undefined || String(value).trim() === '') {
        throw new Error(`${fieldName} wajib diisi.`);
    }
}

export async function insertDropdownOption({ category, label, sortOrder, isActive }) {
    assertNonEmpty(category, 'Kategori dropdown');
    assertNonEmpty(label, 'Label opsi');

    const { data, error } = await supabase
        .from(TABLES.dropdowns)
        .insert({
            category: String(category).trim(),
            label: String(label).trim(),
            sort_order: Number(sortOrder) || 1,
            is_active: Boolean(isActive),
        })
        .select()
        .maybeSingle();

    if (error) throw error;
    return data;
}

export async function renameDropdownOption({ category, oldLabel, nextLabel }) {
    assertNonEmpty(category, 'Kategori dropdown');
    assertNonEmpty(oldLabel, 'Label lama');
    assertNonEmpty(nextLabel, 'Label baru');

    const { error } = await supabase
        .from(TABLES.dropdowns)
        .update({ label: String(nextLabel).trim() })
        .eq('category', String(category).trim())
        .eq('label', String(oldLabel).trim());

    if (error) throw error;
}

export async function setDropdownOptionActive({ category, label, isActive }) {
    assertNonEmpty(category, 'Kategori dropdown');
    assertNonEmpty(label, 'Label opsi');

    const { error } = await supabase
        .from(TABLES.dropdowns)
        .update({ is_active: Boolean(isActive) })
        .eq('category', String(category).trim())
        .eq('label', String(label).trim());

    if (error) throw error;
}

export async function deleteDropdownOption({ category, label }) {
    assertNonEmpty(category, 'Kategori dropdown');
    assertNonEmpty(label, 'Label opsi');

    const { error } = await supabase
        .from(TABLES.dropdowns)
        .delete()
        .eq('category', String(category).trim())
        .eq('label', String(label).trim());

    if (error) throw error;
}

export async function insertWilayah({ idWil, namaWilayah, isActive }) {
    if (!Number.isFinite(Number(idWil)) || Number(idWil) <= 0) {
        throw new Error('ID wilayah tidak valid.');
    }
    assertNonEmpty(namaWilayah, 'Nama wilayah');

    const payload = {
        id_wil: Number(idWil),
        nama_wilayah: String(namaWilayah).trim(),
    };
    if (typeof isActive === 'boolean') {
        payload.is_active = isActive;
    }

    const { data, error } = await supabase
        .from(TABLES.wilayah)
        .insert(payload)
        .select()
        .maybeSingle();

    if (error) throw error;
    return data;
}

export async function setWilayahActive({ idWil, isActive }) {
    if (!Number.isFinite(Number(idWil)) || Number(idWil) <= 0) {
        throw new Error('ID wilayah tidak valid.');
    }

    const { error } = await supabase
        .from(TABLES.wilayah)
        .update({ is_active: Boolean(isActive) })
        .eq('id_wil', Number(idWil));

    if (error) throw error;
}

