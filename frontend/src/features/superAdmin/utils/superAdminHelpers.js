import { NAMA_BULAN_ID } from '../constants/superAdminConstants';

export function normalizeRole(role) {
    return String(role || '').trim().toLowerCase();
}

export function formatRoleBadge(role) {
    const norm = normalizeRole(role);
    return norm ? norm.toUpperCase() : 'JEMAAT';
}

export function calculateAge(dateStr) {
    if (!dateStr) return null;
    const parts = String(dateStr).split('-');
    if (parts.length < 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if ([year, month, day].some(Number.isNaN)) return null;

    const today = new Date();
    let age = today.getFullYear() - year;
    const mDiff = today.getMonth() - month;
    if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
        age--;
    }
    return age;
}

export function formatIndonesianDate(dateStr) {
    if (!dateStr) return '-';
    const parts = String(dateStr).split('-');
    if (parts.length < 3) return String(dateStr);
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    if ([year, month, day].some(Number.isNaN) || month < 1 || month > 12) {
        return String(dateStr);
    }
    return `${day} ${NAMA_BULAN_ID[month - 1]} ${year}`;
}

export function normalizeText(val) {
    return String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function reindexSortOrder(list) {
    return list.map((item, idx) => ({ ...item, sort_order: idx + 1 }));
}

export function escapeHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function parseKkCode(raw) {
    const match = String(raw || '')
        .trim()
        .toUpperCase()
        .match(/^(W\d+)-(\d+)$/);
    if (!match) return null;
    return {
        prefix: match[1],
        num: BigInt(match[2]),
        formatted: `${match[1]}-${match[2].padStart(4, '0')}`,
    };
}

export function maskId(value, visibleTail = 4) {
    const str = String(value || '').trim();
    if (!str) return '-';
    if (str.length <= visibleTail) return '•••';
    return `•••${str.slice(-visibleTail)}`;
}

export function csvEscape(val) {
    const s = String(val ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function normalizeWaDigits(rawPhone) {
    const digits = String(rawPhone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('62')) return digits;
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    return digits;
}

export function buildWhatsAppUrl(rawPhone, customMessage = '', allowBroadcastFallback = false) {
    const phone = normalizeWaDigits(rawPhone);
    if (!phone) {
        if (!allowBroadcastFallback) return null;
        if (!customMessage) return 'https://wa.me/';
        return `https://wa.me/?text=${encodeURIComponent(customMessage)}`;
    }
    if (!customMessage) return `https://wa.me/${phone}`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(customMessage)}`;
}

export function parseDatePartsSafe(dateStr) {
    if (!dateStr) return null;
    const parts = String(dateStr).split('-');
    if (parts.length < 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
    return { year, month, day };
}

export function buildWaMessageSuperAdmin(ev, wilayahLabel) {
    if (ev.kind === 'anniversary') {
        return (
            `Syalom Keluarga ${ev.name}, kami dari GKJ Kotagede (${wilayahLabel}) ` +
            `mengucapkan selamat ulang tahun pernikahan ke-${ev.milestone} (${ev.dateStr}). ` +
            `Kiranya kasih dan kesetiaan Tuhan terus menguatkan rumah tangga.`
        );
    }
    return (
        `Syalom ${ev.name}, kami dari GKJ Kotagede (${wilayahLabel}) ` +
        `mengucapkan selamat ulang tahun ke-${ev.milestone} (${ev.dateStr}). ` +
        `Kiranya Tuhan memberkati kesehatan, hikmat, dan penyertaan-Nya senantiasa.`
    );
}

export function getAgeCategoryLabel(age) {
    if (age === null || age < 0) return 'Usia belum terdata';
    if (age <= 12) return 'Anak';
    if (age <= 17) return 'Remaja';
    if (age <= 25) return 'Pemuda';
    if (age <= 59) return 'Dewasa';
    return 'Lansia';
}

export function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'GK';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}