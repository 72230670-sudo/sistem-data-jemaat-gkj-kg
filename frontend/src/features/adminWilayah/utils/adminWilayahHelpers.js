import { ALLOWED_FOTO_TYPES, MAX_FOTO_BYTES, NAMA_BULAN } from '../constants/adminWilayahConstants';

export function normalizeRole(role) {
    return String(role || '')
        .trim()
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .toLowerCase();
}

export function isAdminWilayahRole(role) {
    const r = normalizeRole(role);
    return r === 'admin_wilayah' || r === 'adminwilayah';
}

export function isSuperAdminRole(role) {
    const r = normalizeRole(role);
    return r === 'super_admin' || r === 'superadmin';
}

export function parseDateParts(dateStr) {
    if (!dateStr) return null;
    const parts = String(dateStr).split('-');
    if (parts.length < 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
    return { year, month, day };
}

export function formatTanggalIndo(dateStr) {
    const p = parseDateParts(dateStr);
    if (!p) return '-';
    return `${p.day} ${NAMA_BULAN[p.month - 1] || p.month} ${p.year}`;
}

export function maskIdentifier(val, enabled) {
    const raw = String(val || '');
    if (!enabled || raw.length <= 4) return raw || '-';
    return `•••${raw.slice(-4)}`;
}

export function validateFotoFile(file) {
    if (!file) return null;
    if (!ALLOWED_FOTO_TYPES.has(file.type)) {
        return 'Format foto harus JPG, PNG, atau WEBP.';
    }
    if (file.size > MAX_FOTO_BYTES) {
        return 'Ukuran foto maksimal 2 MB.';
    }
    return null;
}

export function suggestNextKkNumber(existingKkList, idWil) {
    const validNos = (existingKkList || [])
        .map((k) => String(k?.no_kk || '').trim())
        .filter((n) => n && n !== '-');

    if (validNos.length === 0) {
        const fallback = idWil ? `W${idWil}-0001` : 'KK-0001';
        return { last: '-', next: fallback };
    }

    const prefixed = validNos
        .map((n) => {
            const m = n.match(/^(.*?)(\d+)$/);
            if (!m) return null;
            return { prefix: m[1], digits: m[2], num: parseInt(m[2], 10) };
        })
        .filter(Boolean);

    if (prefixed.length > 0) {
        prefixed.sort((a, b) => b.num - a.num);
        const top = prefixed[0];
        const nextNum = String(top.num + 1).padStart(top.digits.length, '0');
        return {
            last: top.prefix + top.digits,
            next: `${top.prefix}${nextNum}`,
        };
    }

    return { last: validNos[0], next: `${validNos[0]}-1` };
}

export function suggestNextNik(jemaatList) {
    const nums = (jemaatList || [])
        .map((j) => String(j?.nik || '').replace(/\D/g, ''))
        .filter((n) => n.length >= 6);

    if (nums.length === 0) return { last: '-', next: '2026010001' };
    nums.sort((a, b) => (BigInt(b) > BigInt(a) ? 1 : -1));
    const last = nums[0];
    const next = (BigInt(last) + 1n).toString().padStart(last.length, '0');
    return { last, next };
}

export function normalizeWaPhone(rawPhone) {
    if (!rawPhone) return '';
    const digits = String(rawPhone).replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('62')) return digits;
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    return `62${digits}`;
}

export function buildWaUrl(phone, message) {
    const waPhone = normalizeWaPhone(phone);
    const encoded = encodeURIComponent(message);
    return waPhone
        ? `https://wa.me/${waPhone}?text=${encoded}`
        : `https://wa.me/?text=${encoded}`;
}


