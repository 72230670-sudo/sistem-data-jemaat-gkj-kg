import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import GkjLogo from '../../components/common/GkjLogo.jsx';
import { supabase } from '../../lib/supabaseClient';
import './DashboardAdminSuper.css';

const TABLES = {
  families: 'keluarga',
  members: 'jemaat',
  gerejawi: 'gerejawi',
  pendidikan: 'pendidikan',
  pekerjaan: 'pekerjaan',
  wilayah: 'wilayah',
  dropdowns: 'master_dropdown_options',
  profiles: 'profiles',
};

const EDGE_FUNCTIONS = {
  provisionRole: 'admin-provision-role',
};

const STORAGE_KEYS = {
  dropdowns: 'gkjkg_super_admin_dropdowns_v1',
  roleLogs: 'gkjkg_super_admin_role_logs_v1',
  localRoles: 'gkjkg_super_admin_local_roles_v1',
};

const PHOTO_BUCKET = 'jemaat-foto';
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const PHOTO_MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MEMBER_ALLOWED_COLS = new Set([
  'nik',
  'id_wil',
  'no_kk',
  'id_user',
  'nama_lengkap',
  'jenis_kelamin',
  'tmpt_lhr',
  'tgl_lhr',
  'gol_darah',
  'status_jemaat',
  'foto',
  'no_hp',
  'bidang_keahlian',
  'minat_bakat',
  'foto_url',
  'foto_path',
  'catatan',
]);

const CHILD_ALLOWED_COLS = {
  gerejawi: new Set([
    'nik',
    'status_baptis',
    'tgl_baptis',
    'status_sidi',
    'tgl_sidi',
    'status_pernikahan',
    'tgl_pernikahan',
    'status_keaktifan',
  ]),
  pendidikan: new Set([
    'nik',
    'pendidikan_terakhir',
    'nama_sekolah',
    'thn_lulus',
  ]),
  pekerjaan: new Set([
    'nik',
    'pekerjaan',
    'instansi',
    'jabatan',
    'penghasilan',
  ]),
};

const FAMILY_ALLOWED_COLS = new Set([
  'no_kk',
  'nama_kepala_keluarga',
  'alamat',
  'rt',
  'rw',
  'desa',
  'dusun',
  'kecamatan',
  'kabupaten',
  'provinsi',
  'kode_pos',
  'kepala_keluarga_nik',
  'no_kk_legacy',
]);

const FORM_STEPS = ['identitas', 'keluarga', 'gerejawi', 'pendidikan_pekerjaan'];

const NAMA_BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const HUBUNGAN_KELUARGA_OPTIONS = [
  'Kepala Keluarga',
  'Istri',
  'Anak',
  'Orang Tua',
  'Mertua',
  'Saudara',
  'Famili Lain',
];

const DEFAULT_WILAYAH_1_TO_6 = [
  { id_wil: 1, nama_wilayah: 'Wilayah 1', is_active: true },
  { id_wil: 2, nama_wilayah: 'Wilayah 2', is_active: true },
  { id_wil: 3, nama_wilayah: 'Wilayah 3', is_active: true },
  { id_wil: 4, nama_wilayah: 'Wilayah 4', is_active: true },
  { id_wil: 5, nama_wilayah: 'Wilayah 5', is_active: true },
  { id_wil: 6, nama_wilayah: 'Wilayah 6', is_active: true },
];

const DEFAULT_DROPDOWN_OPTIONS = {
  pendidikan: [
    'Belum / Tidak Sekolah',
    'PAUD / TK',
    'SD / Sederajat',
    'SMP / Sederajat',
    'SMA / SMK / Sederajat',
    'Diploma (D1-D3)',
    'Sarjana (S1 / D4)',
    'Magister (S2)',
    'Doktor (S3)',
  ],
  pekerjaan: [
    'Pelajar / Mahasiswa',
    'Ibu Rumah Tangga',
    'ASN / PNS / TNI / Polri',
    'Karyawan Swasta',
    'Wiraswasta / Pedagang',
    'Petani / Peternak',
    'Tenaga Kesehatan',
    'Pendidik / Dosen',
    'Pensiunan',
    'Belum / Tidak Bekerja',
    'Lainnya',
  ],
  bidang_keahlian: [
    'Administrasi & Keuangan',
    'Teknologi Informasi & Multimedia',
    'Musik & Liturgi',
    'Pendidikan & Pelatihan',
    'Kesehatan & Konseling',
    'Pertukangan & Teknik',
    'Kuliner & UMKM',
    'Hukum & Sosial',
    'Umum / Lainnya',
  ],
  minat_bakat: [
    'Paduan Suara / Musik Gereja',
    'Pelayanan Anak & Remaja',
    'Diakonia & Sosial',
    'Multimedia / Desain / Foto',
    'Pengajaran / Katekisasi',
    'Olahraga & Komunitas',
    'Penulisan & Jurnalistik',
    'Belum Teridentifikasi',
  ],
  status_nikah: ['Belum Menikah', 'Menikah', 'Cerai Hidup', 'Cerai Mati'],
  gol_darah: ['A', 'B', 'AB', 'O', 'Tidak Tahu'],
  status_jemaat: ['Aktif', 'Pasif', 'Simpatisan'],
  status_baptis: ['Belum Baptis', 'Baptis Anak', 'Baptis Dewasa'],
  status_sidi: ['Belum Sidi', 'Katekisasi', 'Sudah Sidi'],
  keaktifan_pelayanan: ['Aktif', 'Pasif', 'Pindah', 'Meninggal'],
};

const DROPDOWN_CATEGORY_META = {
  pekerjaan: { label: 'Pekerjaan', group: 'Umum', placeholder: 'Contoh: Karyawan Swasta, Wiraswasta' },
  bidang_keahlian: { label: 'Bidang Keahlian', group: 'Umum', placeholder: 'Contoh: Teknologi Informasi & Multimedia' },
  minat_bakat: { label: 'Minat / Bakat', group: 'Umum', placeholder: 'Contoh: Paduan Suara / Musik Gereja' },
  pendidikan: { label: 'Pendidikan Terakhir', group: 'Umum', placeholder: 'Contoh: Sarjana (S1 / D4)' },
  status_nikah: { label: 'Status Nikah', group: 'Umum', placeholder: 'Contoh: Menikah, Belum Menikah' },
  gol_darah: { label: 'Golongan Darah', group: 'Umum', placeholder: 'Contoh: A, B, AB, O' },
  status_jemaat: { label: 'Status Jemaat', group: 'Umum', placeholder: 'Contoh: Aktif, Pasif, Simpatisan' },
  status_baptis: { label: 'Status Baptis', group: 'Gerejawi', placeholder: 'Contoh: Belum Baptis, Sudah Baptis' },
  status_sidi: { label: 'Status Sidi', group: 'Gerejawi', placeholder: 'Contoh: Belum Sidi, Sudah Sidi' },
  keaktifan_pelayanan: { label: 'Keaktifan Pelayanan', group: 'Gerejawi', placeholder: 'Contoh: Aktif, Pasif, Pindah, Meninggal' },
};

const ROLE_OPTIONS = ['JEMAAT', 'ADMIN_WILAYAH', 'SUPER_ADMIN'];

const EMPTY_FAMILY_FORM = {
  no_kk: '',
  nama_kepala_keluarga: '',
  alamat: '',
  rt: '01',
  rw: '01',
  desa: 'Prenggan',
  dusun: 'Prenggan',
  kecamatan: 'Kotagede',
  kabupaten: 'Kota Yogyakarta',
  provinsi: 'DI Yogyakarta',
  kode_pos: '55172',
  kepala_keluarga_nik: '',
  no_kk_legacy: '',
};

function normalizeRole(role) {
  return String(role || '').trim().toLowerCase();
}

function formatRoleBadge(role) {
  const norm = normalizeRole(role);
  return norm ? norm.toUpperCase() : 'JEMAAT';
}

function calculateAge(dateStr) {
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

function formatIndonesianDate(dateStr) {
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

function getFamilyMembers(members = [], noKk) {
  if (!noKk) return [];
  return (members || []).filter((m) => String(m?.no_kk || '') === String(noKk));
}

function normalizeText(val) {
  return String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function reindexSortOrder(list) {
  return list.map((item, idx) => ({ ...item, sort_order: idx + 1 }));
}

function buildInitialDropdownState() {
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

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseKkCode(raw) {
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

function pickAllowed(obj, allowedSet) {
  if (!obj || typeof obj !== 'object') return {};
  return Object.fromEntries(
    Object.entries(obj).filter(([key]) => allowedSet.has(key))
  );
}

function normalizeNullableString(val) {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  return trimmed === '' ? null : trimmed;
}

function mergeWilayahList(dbRows = [], fallbackRows = DEFAULT_WILAYAH_1_TO_6) {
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

function isFlagTrue(val) {
  if (val === true) return true;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    return clean === 'true' || clean === 'sudah' || clean === 'ya';
  }
  return false;
}

function normalizeRelationObject(rel) {
  if (Array.isArray(rel)) return rel[0] || {};
  return rel && typeof rel === 'object' ? rel : {};
}

function resolvePhotoDisplayUrl(row) {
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

function validatePhotoFile(file) {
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

async function uploadJemaatPhoto({ file, nik, idWil }) {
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

async function removeJemaatPhoto(objectPath) {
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

function normalizeMemberRow(row, wilayahMap = {}) {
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

function maskId(value, visibleTail = 4) {
  const str = String(value || '').trim();
  if (!str) return '-';
  if (str.length <= visibleTail) return '•••';
  return `•••${str.slice(-visibleTail)}`;
}

function csvEscape(val) {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function normalizeWaDigits(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

function buildWhatsAppUrl(rawPhone, customMessage = '', allowBroadcastFallback = false) {
  const phone = normalizeWaDigits(rawPhone);
  if (!phone) {
    if (!allowBroadcastFallback) return null;
    if (!customMessage) return 'https://wa.me/';
    return `https://wa.me/?text=${encodeURIComponent(customMessage)}`;
  }
  if (!customMessage) return `https://wa.me/${phone}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(customMessage)}`;
}

function parseDatePartsSafe(dateStr) {
  if (!dateStr) return null;
  const parts = String(dateStr).split('-');
  if (parts.length < 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
  return { year, month, day };
}

function buildWaMessageSuperAdmin(ev, wilayahLabel) {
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

function getAgeCategoryLabel(age) {
  if (age === null || age < 0) return 'Usia belum terdata';
  if (age <= 12) return 'Anak';
  if (age <= 17) return 'Remaja';
  if (age <= 25) return 'Pemuda';
  if (age <= 59) return 'Dewasa';
  return 'Lansia';
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function countOptionUsage(members = [], category, label) {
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

function computeStats(members = [], families = [], wilayahOptions = []) {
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

function buildConclusions(stats, rekapRows) {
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

function DonutChart({ title, subtitle, totalLabel, segments }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <article className="sas-chart-card">
      <header className="sas-chart-head">
        <h4>{title}</h4>
        <span>{subtitle}</span>
      </header>
      <div className="sas-donut-body">
        <svg width="144" height="144" viewBox="0 0 144 144" aria-label={title}>
          <circle cx="72" cy="72" r={radius} fill="none" stroke="#ece6dc" strokeWidth="18" />
          {total > 0 && segments.map((seg) => {
            const dash = (seg.value / total) * circumference;
            const el = (
              <circle
                key={seg.label}
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 72 72)"
              />
            );
            offset += dash;
            return el;
          })}
          <text x="72" y="68" textAnchor="middle" className="sas-donut-total">{total}</text>
          <text x="72" y="86" textAnchor="middle" className="sas-donut-sub">{totalLabel}</text>
        </svg>

        <div className="sas-legend">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
            return (
              <div className="sas-legend-row" key={seg.label}>
                <span className="sas-legend-dot" style={{ backgroundColor: seg.color }} />
                <span>{seg.label}</span>
                <strong className="sas-legend-val">{seg.value} ({pct}%)</strong>
              </div>
            );
          })}
        </div>
      </div>
    </article>
  );
}

function ColumnBarChart({ title, subtitle, items, totalRef, scaleMode = 'headroom', showAvgLine = true }) {
  const isPercentMode = scaleMode === 'percentOfTotal' && totalRef > 0;
  const rawMax = Math.max(...items.map((i) => i.value), 1);
  const scaleMax = isPercentMode ? totalRef : Math.ceil(rawMax * 1.35);
  const avg = items.length > 0 ? totalRef / items.length : 0;
  const avgPct = Math.min(100, Math.round((avg / Math.max(scaleMax, 1)) * 100));

  return (
    <article className="sas-chart-card">
      <header className="sas-chart-head">
        <h4>{title}</h4>
        <span>
          {subtitle}
          {isPercentMode ? ` · Skala 0–100% (${totalRef} jiwa)` : showAvgLine ? ` · Rata-rata ${avg.toFixed(1)}` : ''}
        </span>
      </header>
      <div
        className="sas-col-grid"
        style={{ gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const pct = Math.min(100, Math.round((item.value / Math.max(scaleMax, 1)) * 100));
          const sharePct = totalRef > 0 ? Math.round((item.value / totalRef) * 100) : 0;
          return (
            <div className="sas-col-item" key={item.label}>
              <span className="sas-col-val">{item.value} ({sharePct}%)</span>
              <div className="sas-col-track">
                {!isPercentMode && showAvgLine && avg > 0 && (
                  <div className="sas-col-avg-line" style={{ bottom: `${avgPct}%` }} />
                )}
                <div
                  className="sas-col-fill"
                  style={{
                    height: `${item.value > 0 ? Math.max(pct, 4) : 0}%`,
                    backgroundColor: item.color,
                  }}
                />
              </div>
              <span className="sas-col-label">{item.label}</span>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function SakramenBreakdownCard({ total, belum, baptisSaja, sidi, missingGerejawi }) {
  const totalBaptis = baptisSaja + sidi;
  const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const segments = [
    { label: 'Baptis & Sidi', value: sidi, color: '#1b6b3a' },
    { label: 'Baptis (Blm Sidi)', value: baptisSaja, color: '#d97706' },
    { label: 'Belum Baptis', value: belum, color: '#9ca3af' },
  ];

  return (
    <article className="sas-chart-card sas-chart-span-full">
      <header className="sas-chart-head">
        <h4>Status Baptis &amp; Sidi</h4>
        <span>
          Sebaran eksklusif {total} jiwa lintas wilayah
          {missingGerejawi > 0 ? ` (${missingGerejawi} belum memiliki baris gerejawi)` : ''}
        </span>
      </header>
      <div className="sas-stack-wrap">
        <div className="sas-stack-bar" role="img" aria-label="Sebaran Status Baptis dan Sidi">
          {segments.map((seg) => (
            <div
              key={seg.label}
              className="sas-stack-seg"
              style={{ width: `${total > 0 ? (seg.value / total) * 100 : 0}%`, backgroundColor: seg.color }}
            />
          ))}
        </div>
        <div className="sas-stack-legend">
          {segments.map((seg) => (
            <div className="sas-stack-item" key={seg.label}>
              <span className="sas-legend-dot" style={{ backgroundColor: seg.color }} />
              <span>{seg.label}</span>
              <strong>{seg.value} ({pct(seg.value)}%)</strong>
            </div>
          ))}
        </div>
        <div className="sas-funnel-metrics">
          <div className="sas-funnel-row">
            <span>Kumulatif Sudah Baptis</span>
            <strong>{totalBaptis} / {total} ({pct(totalBaptis)}%)</strong>
          </div>
          <div className="sas-funnel-track">
            <div className="sas-funnel-fill is-baptis" style={{ width: `${pct(totalBaptis)}%` }} />
          </div>
          <div className="sas-funnel-row">
            <span>Kumulatif Sudah Sidi</span>
            <strong>{sidi} / {total} ({pct(sidi)}%)</strong>
          </div>
          <div className="sas-funnel-track">
            <div className="sas-funnel-fill is-sidi" style={{ width: `${pct(sidi)}%` }} />
          </div>
        </div>
      </div>
    </article>
  );
}

function ExecutiveBirthdayPanel({ members, wilayahLabel = 'Semua Wilayah', onNotify }) {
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
          id: `bday-${m.nik}`,
          kind: 'birthday',
          name: m.nama_lengkap,
          wilayah: m.nama_wilayah || '-',
          day: bday.day,
          dateStr: `${bday.day} ${namaBulan}`,
          milestone: Math.max(0, tahunSekarang - bday.year),
          phone: m.no_hp || '',
          isToday: bday.day === tanggalSekarang,
        });
      }

      const anniv = parseDatePartsSafe(g.tgl_pernikahan);
      if (anniv && anniv.month === bulanSekarang) {
        const kkKey = m.no_kk || m.nik;
        if (!seenKkAnniv.has(kkKey)) {
          seenKkAnniv.add(kkKey);
          list.push({
            id: `anniv-${kkKey}`,
            kind: 'anniversary',
            name: m.nama_lengkap,
            wilayah: m.nama_wilayah || '-',
            day: anniv.day,
            dateStr: `${anniv.day} ${namaBulan}`,
            milestone: Math.max(0, tahunSekarang - anniv.year),
            phone: m.no_hp || '',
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

  const openModal = (nextKind) => {
    setKind(nextKind);
    setScope('today');
    setModalOpen(true);
  };

  const handleCopy = async (ev) => {
    try {
      await navigator.clipboard.writeText(buildWaMessageSuperAdmin(ev, wilayahLabel));
      onNotify?.(
        `Template ucapan ${ev.kind === 'anniversary' ? 'pernikahan' : 'pribadi'} untuk ${ev.name} disalin.`
      );
    } catch {
      onNotify?.('Gagal menyalin pesan ke clipboard.', 'error');
    }
  };

  return (
    <>
      <section className="sas-ultah-bar no-print" aria-label="Aksi Ucapan Ulang Tahun">
        <button
          type="button"
          className="sas-ultah-trigger is-birthday"
          onClick={() => openModal('birthday')}
        >
          <span>Ultah Pribadi Hari Ini</span>
          <strong>{todayBirthdayCount}</strong>
        </button>
        <button
          type="button"
          className="sas-ultah-trigger is-anniversary"
          onClick={() => openModal('anniversary')}
        >
          <span>Ultah Pernikahan Hari Ini</span>
          <strong>{todayAnniversaryCount}</strong>
        </button>
      </section>

      {modalOpen && (
        <div className="sas-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="sas-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
            <header className="sas-modal-head">
              <div>
                <h3>
                  {kind === 'anniversary' ? 'Ucapan Ultah Pernikahan' : 'Ucapan Ultah Pribadi'} — {wilayahLabel}
                </h3>
                <small className="sas-muted">Template &amp; tombol WhatsApp lintas wilayah</small>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Tutup">x</button>
            </header>

            <div className="sas-ultah-toolbar">
              <div className="sas-seg-group" role="tablist">
                <button
                  type="button"
                  className={`sas-seg-btn ${scope === 'today' ? 'active' : ''}`}
                  onClick={() => setScope('today')}
                >
                  Hari Ini ({kind === 'anniversary' ? todayAnniversaryCount : todayBirthdayCount})
                </button>
                <button
                  type="button"
                  className={`sas-seg-btn ${scope === 'month' ? 'active' : ''}`}
                  onClick={() => setScope('month')}
                >
                  Bulan {namaBulan} ({kind === 'anniversary' ? monthAnniversaryCount : monthBirthdayCount})
                </button>
              </div>

              <div className="sas-seg-group" role="tablist">
                <button
                  type="button"
                  className={`sas-seg-btn ${kind === 'birthday' ? 'active' : ''}`}
                  onClick={() => setKind('birthday')}
                >
                  Ultah Pribadi
                </button>
                <button
                  type="button"
                  className={`sas-seg-btn ${kind === 'anniversary' ? 'active' : ''}`}
                  onClick={() => setKind('anniversary')}
                >
                  Ultah Pernikahan
                </button>
              </div>
            </div>

            <div className="sas-modal-body sas-ultah-list">
              {visibleEvents.length === 0 ? (
                <p className="sas-empty">Tidak ada jadwal ulang tahun pada filter ini.</p>
              ) : (
                visibleEvents.map((ev) => {
                  const isAnniv = ev.kind === 'anniversary';
                  const msg = buildWaMessageSuperAdmin(ev, wilayahLabel);
                  const waUrl = buildWhatsAppUrl(ev.phone, msg, isAnniv);
                  return (
                    <div className="sas-ultah-row" key={ev.id}>
                      <div className="sas-ultah-info">
                        <div className="sas-ultah-title-line">
                          <strong>{ev.name}</strong>
                          <span className={`sas-kind-badge is-${ev.kind}`}>
                            {isAnniv ? 'Ultah Pernikahan' : 'Ultah Pribadi'}
                          </span>
                          {ev.isToday && <span className="sas-today-badge">Hari Ini</span>}
                        </div>
                        <small>
                          {ev.wilayah} · {ev.dateStr} · Ke-{ev.milestone} · No. HP: {ev.phone || 'Belum ada'}
                        </small>
                      </div>

                      <div className="sas-ultah-actions">
                        <button type="button" className="sas-btn-ghost" onClick={() => handleCopy(ev)}>
                          {isAnniv ? 'Salin Pernikahan' : 'Salin Pribadi'}
                        </button>
                        {waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`sas-btn-wa ${isAnniv ? 'is-anniv' : 'is-bday'}`}
                          >
                            {isAnniv ? 'WA Pernikahan' : 'WA Pribadi'}
                          </a>
                        ) : (
                          <button
                            type="button"
                            className="sas-btn-ghost"
                            onClick={() => onNotify?.(`No. HP ${ev.name} belum tercatat.`, 'error')}
                          >
                            Tanpa HP
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <footer className="sas-modal-foot">
              <button type="button" className="sas-btn-primary" onClick={() => setModalOpen(false)}>
                Tutup
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}

function GroupedExportBar({
  year,
  onYearChange,
  wilayahFilter,
  onWilayahChange,
  wilayahOptions,
  preset,
  onPresetChange,
  maskIds,
  onMaskIdsChange,
  onOpenDocReview,
  onExportExcel,
  onExportCSV,
}) {
  const [openMenu, setOpenMenu] = useState(null);

  return (
    <section className="sas-export-bar no-print" aria-label="Kontrol Laporan & Ekspor">
      <div className="sas-export-meta">
        <label className="sas-inline-field">
          Cut-off:
          <select className="sas-select" value={year} onChange={(e) => onYearChange(e.target.value)}>
            <option value="2026">2026</option>
            <option value="2025">2025</option>
          </select>
        </label>
        <label className="sas-inline-field">
          Wilayah:
          <select className="sas-select" value={wilayahFilter} onChange={(e) => onWilayahChange(e.target.value)}>
            <option value="Semua">Semua Wilayah</option>
            {wilayahOptions.map((w) => (
              <option key={w.id_wil} value={w.id_wil}>
                {w.nama_wilayah} {w.is_active === false ? '(Nonaktif)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="sas-inline-field">
          Preset:
          <select className="sas-select" value={preset} onChange={(e) => onPresetChange(e.target.value)}>
            <option value="publikasi">Publikasi Jemaat</option>
            <option value="sidang">Sidang / Majelis</option>
            <option value="audit">Audit / Nominatif</option>
          </select>
        </label>
        <label className="sas-check">
          <input type="checkbox" checked={maskIds} onChange={(e) => onMaskIdsChange(e.target.checked)} />
          Masking NIK &amp; KK
        </label>
      </div>

      <div className="sas-export-actions">
        <div className="sas-dropdown">
          <button
            type="button"
            className="sas-btn-primary"
            onClick={() => setOpenMenu((m) => (m === 'doc' ? null : 'doc'))}
          >
            Laporan (PDF / Docs) ▾
          </button>
          {openMenu === 'doc' && (
            <div className="sas-dropdown-menu" role="menu">
              <button type="button" onClick={() => { setOpenMenu(null); onOpenDocReview('pdf'); }}>
                Review &amp; Cetak PDF
              </button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenDocReview('docs'); }}>
                Review &amp; Unduh Docs (.doc)
              </button>
            </div>
          )}
        </div>

        <div className="sas-dropdown">
          <button
            type="button"
            className="sas-btn-ghost"
            onClick={() => setOpenMenu((m) => (m === 'data' ? null : 'data'))}
          >
            Data (Excel / CSV) ▾
          </button>
          {openMenu === 'data' && (
            <div className="sas-dropdown-menu" role="menu">
              <button type="button" onClick={() => { setOpenMenu(null); onExportExcel(); }}>
                Excel (.xlsx) — Multi-Sheet
              </button>
              <button type="button" onClick={() => { setOpenMenu(null); onExportCSV(); }}>
                CSV (.csv) — Tabel Mentah
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ReportReviewModal({
  isOpen,
  mode,
  onModeChange,
  onClose,
  onConfirmPrintPDF,
  onConfirmDownloadDocs,
  year,
  wilayahFilter,
  preset,
  maskIds,
  stats,
  rekapRows,
  rekapTotals,
  conclusions,
  recordedNotes,
  onRecordedNotesChange,
}) {
  if (!isOpen) return null;

  const printedAt = new Date().toLocaleString('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

  return (
    <div className="sas-modal-backdrop sas-review-backdrop" onClick={onClose}>
      <div className="sas-modal-card sas-review-card" onClick={(e) => e.stopPropagation()}>
        <header className="sas-modal-head no-print">
          <div>
            <h3>Review Laporan Akhir Tahun — {mode === 'pdf' ? 'PDF (Cetak)' : 'Docs (.doc)'}</h3>
            <small className="sas-muted">Periksa kesimpulan, 5 grafik, total jemaat, dan informasi tercatat sebelum ekspor.</small>
          </div>
          <div className="sas-export-actions">
            <button type="button" className={mode === 'pdf' ? 'sas-btn-primary' : 'sas-btn-ghost'} onClick={() => onModeChange('pdf')}>
              Mode PDF
            </button>
            <button type="button" className={mode === 'docs' ? 'sas-btn-primary' : 'sas-btn-ghost'} onClick={() => onModeChange('docs')}>
              Mode Docs
            </button>
            <button type="button" onClick={onClose} aria-label="Tutup">x</button>
          </div>
        </header>

        <div className="sas-modal-body sas-review-sheet">
          <div className="sas-report-kop">
            <div>
              <span className="sas-kicker">Gereja Kristen Jawa Kotagede (GKJKG)</span>
              <h2>Laporan Pendataan &amp; Perhitungan Jemaat Tahun {year}</h2>
              <p>
                Preset: <strong>{preset.toUpperCase()}</strong> · Wilayah: <strong>{wilayahFilter}</strong> ·
                Identitas: <strong>{maskIds ? 'Dimasking' : 'Penuh'}</strong> · Dicetak: {printedAt}
              </p>
            </div>
            <span className="sas-badge">Cut-off 31 Des {year}</span>
          </div>

          <section className="sas-report-section">
            <h4>1. Ringkasan Angka Utama</h4>
            <div className="sas-report-kpi-row">
              <div><span>Total Jiwa</span><strong>{stats.total}</strong></div>
              <div><span>Kartu Keluarga</span><strong>{stats.kk}</strong></div>
              <div><span>Laki-laki / Perempuan</span><strong>{stats.pria} / {stats.wanita}</strong></div>
              <div><span>Tetap GKJ / Simpatisan</span><strong>{stats.tetap} / {stats.simpatisan}</strong></div>
              <div><span>Baptis / Sidi</span><strong>{stats.baptis.baptisSaja + stats.baptis.sidi} / {stats.baptis.sidi}</strong></div>
            </div>
          </section>

          <section className="sas-report-section">
            <h4>2. Kesimpulan &amp; Evaluasi Data</h4>
            <ul className="sas-report-bullets">
              {conclusions.map((c, idx) => <li key={idx}>{c}</li>)}
            </ul>
          </section>

          <section className="sas-report-section">
            <h4>3. Grafik Perhitungan Jemaat</h4>
            <div className="sas-charts-grid sas-charts-grid--compact">
              <ColumnBarChart
                title="Kelompok Usia Jemaat"
                subtitle="5 kategori pembinaan"
                totalRef={stats.total}
                scaleMode="percentOfTotal"
                showAvgLine={false}
                items={[
                  { label: 'Anak', value: stats.usia.anak, color: '#bf360c' },
                  { label: 'Remaja', value: stats.usia.remaja, color: '#8f2607' },
                  { label: 'Pemuda', value: stats.usia.pemuda, color: '#b45309' },
                  { label: 'Dewasa', value: stats.usia.dewasa, color: '#4b3b34' },
                  { label: 'Lansia', value: stats.usia.lansia, color: '#7c6f64' },
                ]}
              />
              <DonutChart
                title="Keaktifan Jemaat"
                subtitle="Aktif vs Pasif"
                totalLabel="Jiwa"
                segments={[
                  { label: 'Aktif', value: stats.aktif, color: '#1b6b3a' },
                  { label: 'Pasif / Lainnya', value: stats.pasif, color: '#d97706' },
                ]}
              />
              <DonutChart
                title="Status Keanggotaan"
                subtitle="Tetap GKJ vs Simpatisan"
                totalLabel="Jiwa"
                segments={[
                  { label: 'Tetap GKJ', value: stats.tetap, color: '#bf360c' },
                  { label: 'Simpatisan', value: stats.simpatisan, color: '#6e473b' },
                ]}
              />
              <ColumnBarChart
                title="Sebaran per Wilayah"
                subtitle="Semua wilayah aktif"
                totalRef={stats.total}
                scaleMode="percentOfTotal"
                showAvgLine={false}
                items={stats.wilayahItems}
              />
              <SakramenBreakdownCard
                total={stats.total}
                belum={stats.baptis.belum}
                baptisSaja={stats.baptis.baptisSaja}
                sidi={stats.baptis.sidi}
                missingGerejawi={stats.missingGerejawi}
              />
            </div>
          </section>

          <section className="sas-report-section">
            <h4>4. Tabel Rekapitulasi Wilayah</h4>
            <div className="sas-table-wrap">
              <table className="sas-table">
                <thead>
                  <tr>
                    <th>Wilayah</th><th>KK</th><th>Total Jemaat</th><th>L</th><th>P</th>
                    <th>Tetap</th><th>Simpatisan</th><th>Baptis</th><th>Sidi</th>
                  </tr>
                </thead>
                <tbody>
                  {rekapRows.map((r) => (
                    <tr key={r.Wilayah}>
                      <td>{r.Wilayah}</td><td>{r.KK}</td><td><strong>{r.Jiwa}</strong></td><td>{r.Pria}</td><td>{r.Wanita}</td>
                      <td>{r.Tetap_GKJ}</td><td>{r.Simpatisan}</td><td>{r.Sudah_Baptis}</td><td>{r.Sudah_Sidi}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="sas-table-total-row">
                    <td><strong>Total Jemaat</strong></td>
                    <td><strong>{rekapTotals.KK}</strong></td>
                    <td><strong>{rekapTotals.Jiwa}</strong></td>
                    <td><strong>{rekapTotals.Pria}</strong></td>
                    <td><strong>{rekapTotals.Wanita}</strong></td>
                    <td><strong>{rekapTotals.Tetap_GKJ}</strong></td>
                    <td><strong>{rekapTotals.Simpatisan}</strong></td>
                    <td><strong>{rekapTotals.Sudah_Baptis}</strong></td>
                    <td><strong>{rekapTotals.Sudah_Sidi}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          <section className="sas-report-section">
            <h4>5. Informasi Tercatat &amp; Pengesahan</h4>
            <label className="sas-field no-print">
              <span>Catatan Verifikasi / Tindak Lanjut (ikut tercetak di laporan)</span>
              <textarea
                className="sas-textarea"
                rows={3}
                value={recordedNotes}
                onChange={(e) => onRecordedNotesChange(e.target.value)}
              />
            </label>
            <p className="sas-recorded-text">{recordedNotes}</p>
            <div className="sas-sign-grid">
              <div><span>Disusun oleh,</span><strong>Super Admin Pendataan</strong></div>
              <div><span>Diperiksa oleh,</span><strong>Majelis / Bidang terkait</strong></div>
            </div>
          </section>
        </div>

        <footer className="sas-modal-foot no-print">
          <button type="button" className="sas-btn-ghost" onClick={onClose}>Tutup Review</button>
          {mode === 'pdf' ? (
            <button type="button" className="sas-btn-primary" onClick={onConfirmPrintPDF}>
              Cetak / Simpan PDF
            </button>
          ) : (
            <button type="button" className="sas-btn-primary" onClick={onConfirmDownloadDocs}>
              Unduh Docs (.doc)
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

function MemberDetailModal({ member, families, maskIds, onClose, onEditMember, onNotify }) {
  const [auditHistory, setAuditHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    let active = true;
    if (!member?.nik) return undefined;

    setLoadingHistory(true);
    setAuditHistory([]);

    (async () => {
      try {
        const { data: logs, error } = await supabase
          .from('audit_log')
          .select('*')
          .eq('target_key', member.nik)
          .order('created_at', { ascending: false })
          .limit(8);

        if (!active) return;
        if (!error && Array.isArray(logs) && logs.length > 0) {
          setAuditHistory(logs);
        }
      } catch {
        // Fallback ke metadata baris
      } finally {
        if (active) setLoadingHistory(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [member?.nik]);

  if (!member) return null;

  const family = families.find((f) => String(f.no_kk) === String(member.no_kk)) || {};
  const age = calculateAge(member.tgl_lhr);
  const sudahBaptis = isFlagTrue(member.gerejawi?.status_baptis) || Boolean(member.gerejawi?.tgl_baptis);
  const sudahSidi = isFlagTrue(member.gerejawi?.status_sidi) || Boolean(member.gerejawi?.tgl_sidi);
  const sakramenChip =
    sudahBaptis && sudahSidi ? 'Sudah Sidi' : sudahBaptis ? 'Sudah Baptis' : 'Belum Baptis';
  const keaktifanChip = member.gerejawi?.status_keaktifan || member.status_jemaat || 'Aktif';
  const waUrl = buildWhatsAppUrl(member.no_hp);
  const photoDisplayUrl = resolvePhotoDisplayUrl(member);

  const fullAddress = [
    family.alamat || member.alamat,
    family.rt ? `RT ${family.rt}` : '',
    family.rw ? `RW ${family.rw}` : '',
    family.dusun || '',
    family.desa || '',
    family.kecamatan || '',
    family.kabupaten || '',
    family.provinsi || '',
    family.kode_pos || '',
  ]
    .map((x) => String(x || '').trim())
    .filter(Boolean)
    .join(', ');

  const handleCopyNik = async () => {
    try {
      await navigator.clipboard.writeText(String(member.nik || ''));
      onNotify?.('NIK disalin ke clipboard.');
    } catch {
      onNotify?.('Gagal menyalin NIK.', 'error');
    }
  };

  return (
    <div className="sas-modal-backdrop" onClick={onClose}>
      <div className="sas-modal-card sas-detail-card" onClick={(e) => e.stopPropagation()}>
        <header className="sas-modal-head">
          <h3>Detail Demografi Lengkap Jemaat</h3>
          <button type="button" onClick={onClose} aria-label="Tutup detail">x</button>
        </header>

        <div className="sas-modal-body sas-detail-body">
          <section className="sas-profile-hero">
            <div className="sas-profile-left">
              {photoDisplayUrl ? (
                <img src={photoDisplayUrl} alt={member.nama_lengkap} className="sas-avatar-img" />
              ) : (
                <div className="sas-avatar-fallback" aria-hidden="true">
                  {getInitials(member.nama_lengkap)}
                </div>
              )}
              <div>
                <h4 className="sas-profile-name">{member.nama_lengkap}</h4>
                <div className="sas-chip-row">
                  <span className="sas-chip sas-chip--ok">{keaktifanChip}</span>
                  <span className="sas-chip sas-chip--warm">{sakramenChip}</span>
                  <span className="sas-chip sas-chip--neutral">{getAgeCategoryLabel(age)}</span>
                </div>
              </div>
            </div>

            <div className="sas-profile-actions">
              <button type="button" className="sas-btn-ghost" onClick={handleCopyNik}>Salin NIK</button>
              {waUrl && (
                <a href={waUrl} target="_blank" rel="noreferrer" className="sas-btn-wa">
                  WhatsApp
                </a>
              )}
            </div>
          </section>

          <section className="sas-detail-grid">
            <div className="sas-detail-col">
              <div className="sas-kv"><span>Nomor ID</span><strong>: {member.id_jemaat || maskId(member.nik, 6)}</strong></div>
              <div className="sas-kv"><span>NIK</span><strong>: {maskIds ? maskId(member.nik) : member.nik}</strong></div>
              <div className="sas-kv"><span>No. KK</span><strong>: {maskIds ? maskId(member.no_kk) : (member.no_kk || '-')}</strong></div>
              <div className="sas-kv"><span>Jenis Kelamin</span><strong>: {member.jenis_kelamin || '-'}</strong></div>
              <div className="sas-kv"><span>Tempat Lahir</span><strong>: {member.tmpt_lhr || member.tempat_lhr || '-'}</strong></div>
              <div className="sas-kv"><span>Tanggal Lahir</span><strong>: {member.tgl_lhr ? formatIndonesianDate(member.tgl_lhr) : '-'}</strong></div>
              <div className="sas-kv"><span>Usia</span><strong>: {age !== null && age >= 0 ? `${age} Tahun` : '-'}</strong></div>
              <div className="sas-kv"><span>Golongan Darah</span><strong>: {member.gol_darah || '-'}</strong></div>
            </div>

            <div className="sas-detail-col">
              <div className="sas-kv"><span>Wilayah</span><strong>: {member.nama_wilayah || '-'}</strong></div>
              <div className="sas-kv"><span>Status Keluarga</span><strong>: {member.hubungan_keluarga || '-'}</strong></div>
              <div className="sas-kv"><span>Status Nikah</span><strong>: {member.gerejawi?.status_pernikahan || member.status_nikah || '-'}</strong></div>
              <div className="sas-kv"><span>Tgl. Nikah</span><strong>: {member.gerejawi?.tgl_pernikahan ? formatIndonesianDate(member.gerejawi.tgl_pernikahan) : '-'}</strong></div>
              <div className="sas-kv"><span>No. WhatsApp</span><strong>: {member.no_hp || '-'}</strong></div>
              <div className="sas-kv"><span>Pendidikan</span><strong>: {member.pendidikan?.pendidikan_terakhir || '-'}</strong></div>
              <div className="sas-kv"><span>Pekerjaan</span><strong>: {member.pekerjaan?.pekerjaan || '-'}</strong></div>
              <div className="sas-kv"><span>Bidang Keahlian</span><strong>: {member.bidang_keahlian || member.pekerjaan?.bidang_keahlian || '-'}</strong></div>
            </div>
          </section>

          <section className="sas-detail-extra">
            <div className="sas-extra-row"><span>Alamat KK:</span><strong>{fullAddress || '-'}</strong></div>
            <div className="sas-extra-row"><span>Minat / Bakat:</span><strong>{member.minat_bakat || '-'}</strong></div>
            <div className="sas-extra-row">
              <span>Baptis / Sidi:</span>
              <strong>
                Baptis: {sudahBaptis ? (member.gerejawi?.tgl_baptis || 'Ya') : 'Belum'} · Sidi: {sudahSidi ? (member.gerejawi?.tgl_sidi || 'Ya') : 'Belum'}
              </strong>
            </div>
            <div className="sas-extra-row"><span>Path Storage:</span><strong>{member.foto_path || '-'}</strong></div>
            <div className="sas-extra-row"><span>URL Foto:</span><strong>{photoDisplayUrl || '-'}</strong></div>
            <div className="sas-extra-row"><span>Catatan:</span><strong>{member.catatan || '-'}</strong></div>
          </section>

          <section className="sas-history-box">
            <strong>Riwayat Pencatatan</strong>
            {loadingHistory ? (
              <p className="sas-muted">Memuat riwayat...</p>
            ) : auditHistory.length > 0 ? (
              <ul className="sas-history-list">
                {auditHistory.map((log, i) => (
                  <li key={log.id || i}>
                    {log.summary || `${log.action || 'UPDATE'} pada ${log.table_name || 'jemaat'}`} ({log.actor_role || log.actor_user_id || 'sistem'} · {log.created_at || '-'})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sas-muted">
                Terdaftar di wilayah {member.nama_wilayah}
                {member.updated_at ? ` · Pembaruan terakhir: ${member.updated_at}` : ' · Belum ada entri audit_log khusus untuk NIK ini.'}
              </p>
            )}
          </section>
        </div>

        <footer className="sas-modal-foot">
          <button
            type="button"
            className="sas-btn-soft"
            onClick={() => {
              const target = member;
              onClose();
              onEditMember?.(target);
            }}
          >
            Ubah Data
          </button>
          <button type="button" className="sas-btn-primary" onClick={onClose}>Tutup</button>
        </footer>
      </div>
    </div>
  );
}

function JemaatFormModal({
  isOpen,
  onClose,
  onSave,
  initialData,
  defaultNoKk = '',
  defaultIdWil = '',
  families,
  existingMembers = [],
  wilayahOptions,
  dropdownOptions,
  onNotifyError,
}) {
  const isEditing = Boolean(initialData && initialData.nik);
  const [activeTab, setActiveTab] = useState('identitas');
  const [kkSearch, setKkSearch] = useState('');
  const [kkDropdownOpen, setKkDropdownOpen] = useState(false);
  const kkComboboxRef = useRef(null);

  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dbMaxNik, setDbMaxNik] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoCleared, setPhotoCleared] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState(() => resolvePhotoDisplayUrl(initialData));

  const activePendidikan = useMemo(
    () => (dropdownOptions?.pendidikan || []).filter((o) => o.is_active).map((o) => o.label),
    [dropdownOptions]
  );
  const activePekerjaan = useMemo(
    () => (dropdownOptions?.pekerjaan || []).filter((o) => o.is_active).map((o) => o.label),
    [dropdownOptions]
  );
  const activeGolDarah = useMemo(
    () => (dropdownOptions?.gol_darah || []).filter((o) => o.is_active).map((o) => o.label),
    [dropdownOptions]
  );
  const activeStatusJemaat = useMemo(
    () => (dropdownOptions?.status_jemaat || []).filter((o) => o.is_active).map((o) => o.label),
    [dropdownOptions]
  );
  const activeStatusNikah = useMemo(
    () => (dropdownOptions?.status_nikah || []).filter((o) => o.is_active).map((o) => o.label),
    [dropdownOptions]
  );
  const activeKeaktifanPelayanan = useMemo(
    () => (dropdownOptions?.keaktifan_pelayanan || []).filter((o) => o.is_active).map((o) => o.label),
    [dropdownOptions]
  );
  const activeBidangKeahlian = useMemo(
    () => (dropdownOptions?.bidang_keahlian || []).filter((o) => o.is_active).map((o) => o.label),
    [dropdownOptions]
  );
  const activeMinatBakat = useMemo(
    () => (dropdownOptions?.minat_bakat || []).filter((o) => o.is_active).map((o) => o.label),
    [dropdownOptions]
  );
  const activeWilayahOptions = useMemo(
    () => wilayahOptions.filter((w) => w.is_active !== false || String(w.id_wil) === String(initialData?.id_wil)),
    [wilayahOptions, initialData?.id_wil]
  );

  const [form, setForm] = useState(() => {
    const sudahBaptisInit = isFlagTrue(initialData?.gerejawi?.status_baptis) || Boolean(initialData?.gerejawi?.tgl_baptis);
    const sudahSidiInit = sudahBaptisInit && (isFlagTrue(initialData?.gerejawi?.status_sidi) || Boolean(initialData?.gerejawi?.tgl_sidi));
    return {
      nik: initialData?.nik || '',
      nama_lengkap: initialData?.nama_lengkap || '',
      jenis_kelamin: initialData?.jenis_kelamin || '',
      tempat_lhr: initialData?.tmpt_lhr || initialData?.tempat_lhr || '',
      tgl_lhr: initialData?.tgl_lhr || '',
      gol_darah: initialData?.gol_darah || '',
      status_jemaat: initialData?.status_jemaat || 'Aktif',
      hubungan_keluarga: initialData?.hubungan_keluarga || '',
      no_hp: initialData?.no_hp || '',
      id_wil: initialData?.id_wil || defaultIdWil || '',
      no_kk: initialData?.no_kk || defaultNoKk || '',
      foto_url: initialData?.foto_url || '',
      foto_path: initialData?.foto_path || '',
      previous_foto_path: initialData?.foto_path || '',
      bidang_keahlian: initialData?.bidang_keahlian || '',
      minat_bakat: initialData?.minat_bakat || '',
      catatan: initialData?.catatan || '',
      gerejawi: {
        status_baptis: sudahBaptisInit,
        tgl_baptis: initialData?.gerejawi?.tgl_baptis || '',
        status_sidi: sudahSidiInit,
        tgl_sidi: sudahBaptisInit ? (initialData?.gerejawi?.tgl_sidi || '') : '',
        status_pernikahan: initialData?.gerejawi?.status_pernikahan || initialData?.status_nikah || '',
        tgl_pernikahan: initialData?.gerejawi?.tgl_pernikahan || initialData?.tgl_nikah || '',
        status_keaktifan: initialData?.gerejawi?.status_keaktifan || 'Aktif',
      },
      pendidikan: {
        pendidikan_terakhir: initialData?.pendidikan?.pendidikan_terakhir || '',
        nama_sekolah: initialData?.pendidikan?.nama_sekolah || '',
        thn_lulus: initialData?.pendidikan?.thn_lulus ?? '',
      },
      pekerjaan: {
        pekerjaan: initialData?.pekerjaan?.pekerjaan || '',
        instansi: initialData?.pekerjaan?.instansi || '',
        jabatan: initialData?.pekerjaan?.jabatan || '',
        penghasilan: initialData?.pekerjaan?.penghasilan || '',
      },
    };
  });

  useEffect(() => {
    if (!isOpen || isEditing) return undefined;
    let active = true;

    (async () => {
      try {
        const { data: rows, error } = await supabase
          .from(TABLES.members)
          .select('nik')
          .order('nik', { ascending: false })
          .limit(50);

        if (!active || error || !Array.isArray(rows)) return;
        const numeric = rows
          .map((r) => String(r?.nik ?? '').trim())
          .filter((n) => /^\d+$/.test(n));
        if (!numeric.length) return;

        const maxRow = numeric.reduce((max, cur) => (BigInt(cur) > BigInt(max) ? cur : max));
        setDbMaxNik(maxRow);
      } catch {
        // Fallback ke existingMembers
      }
    })();

    return () => {
      active = false;
    };
  }, [isOpen, isEditing]);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(resolvePhotoDisplayUrl({ foto_url: form.foto_url, foto_path: form.foto_path }));
      return undefined;
    }
    const objectUrl = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photoFile, form.foto_url, form.foto_path]);

  useEffect(() => {
    if (!kkDropdownOpen) return undefined;
    const handleOutside = (event) => {
      if (kkComboboxRef.current && !kkComboboxRef.current.contains(event.target)) {
        setKkDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [kkDropdownOpen]);

  const lastNikHint = useMemo(() => {
    const candidates = [
      ...(existingMembers || []).map((m) => String(m?.nik ?? '').trim()),
      dbMaxNik,
    ].filter((nik) => /^\d+$/.test(nik));
    if (!candidates.length) return '';
    return candidates.reduce((max, cur) => (BigInt(cur) > BigInt(max) ? cur : max));
  }, [existingMembers, dbMaxNik]);

  const selectedFamily = useMemo(
    () => families.find((f) => String(f.no_kk ?? f.noKk ?? '') === String(form.no_kk)) || null,
    [families, form.no_kk]
  );

  const filteredFamilies = useMemo(() => {
    const q = kkSearch.trim().toLowerCase();
    if (!q) return families;
    return families.filter((f) => {
      const kk = String(f.no_kk ?? f.noKk ?? '').toLowerCase();
      const kepala = String(f.nama_kepala_keluarga ?? f.kepala_keluarga ?? '').toLowerCase();
      const alamat = String(f.alamat ?? '').toLowerCase();
      return kk.includes(q) || kepala.includes(q) || alamat.includes(q);
    });
  }, [families, kkSearch]);

  const statusJemaatChoices = useMemo(() => {
    const base = activeStatusJemaat.length > 0 ? activeStatusJemaat : ['Aktif', 'Pasif', 'Simpatisan'];
    const current = form.status_jemaat;
    if (current && !base.includes(current)) return [current, ...base];
    return base;
  }, [activeStatusJemaat, form.status_jemaat]);

  const keaktifanChoices = useMemo(() => {
    const base = activeKeaktifanPelayanan.length > 0 ? activeKeaktifanPelayanan : ['Aktif', 'Pasif', 'Pindah', 'Meninggal'];
    const current = form.gerejawi.status_keaktifan;
    if (current && !base.includes(current)) return [current, ...base];
    return base;
  }, [activeKeaktifanPelayanan, form.gerejawi.status_keaktifan]);

  if (!isOpen) return null;

  const canSidi = Boolean(form.gerejawi.status_baptis || form.gerejawi.tgl_baptis);
  const stepIdx = FORM_STEPS.indexOf(activeTab);

  const handleBaptisChange = (checked) => {
    setForm((prev) => ({
      ...prev,
      gerejawi: {
        ...prev.gerejawi,
        status_baptis: checked,
        status_sidi: checked ? prev.gerejawi.status_sidi : false,
        tgl_sidi: checked ? prev.gerejawi.tgl_sidi : '',
      },
    }));
  };

  const handlePhotoFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setPhotoFile(null);
      return;
    }
    try {
      validatePhotoFile(file);
      setPhotoFile(file);
      setPhotoCleared(false);
    } catch (err) {
      e.target.value = '';
      setPhotoFile(null);
      onNotifyError?.(err.message);
    }
  };

  const handleClearPhoto = () => {
    setPhotoFile(null);
    setPhotoCleared(true);
    setForm((prev) => ({ ...prev, foto_url: '', foto_path: '' }));
    setPhotoPreviewUrl('');
  };

  const computeMissingFields = () => {
    const requiredMissing = [];
    if (!form.nik.trim()) requiredMissing.push('NIK (Wajib)');
    if (!form.nama_lengkap.trim()) requiredMissing.push('Nama Lengkap (Wajib)');
    if (!form.id_wil) requiredMissing.push('Wilayah (Wajib)');

    const optionalEmpty = [];
    if (!form.jenis_kelamin) optionalEmpty.push('Jenis Kelamin');
    if (!form.tempat_lhr.trim()) optionalEmpty.push('Tempat Lahir');
    if (!form.tgl_lhr) optionalEmpty.push('Tanggal Lahir');
    if (!form.gol_darah) optionalEmpty.push('Golongan Darah');
    if (!form.no_kk) optionalEmpty.push('No. KK');
    if (!form.hubungan_keluarga) optionalEmpty.push('Hubungan Keluarga');
    if (!form.gerejawi.status_pernikahan) optionalEmpty.push('Status Nikah');
    if (form.gerejawi.status_pernikahan === 'Menikah' && !form.gerejawi.tgl_pernikahan) optionalEmpty.push('Tanggal Nikah');
    if (!form.pendidikan.pendidikan_terakhir) optionalEmpty.push('Pendidikan Terakhir');
    if (!form.pekerjaan.pekerjaan) optionalEmpty.push('Pekerjaan');
    if (!form.bidang_keahlian) optionalEmpty.push('Bidang Keahlian');
    if (!form.minat_bakat) optionalEmpty.push('Minat Bakat');
    if (!photoFile && !form.foto_url.trim() && !form.foto_path.trim()) optionalEmpty.push('Foto Jemaat');

    return { requiredMissing, optionalEmpty };
  };

  const openConfirmation = (e) => {
    e.preventDefault();
    setPendingConfirm(computeMissingFields());
  };

  const executeSave = async () => {
    if (pendingConfirm?.requiredMissing?.length > 0) return;
    setSaving(true);
    try {
      await onSave(
        { ...form, photoCleared },
        isEditing ? initialData.nik : null,
        photoFile
      );
      setPendingConfirm(null);
    } catch (err) {
      onNotifyError?.(err?.message || 'Gagal menyimpan data jemaat.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sas-modal-backdrop" onClick={onClose}>
      <div className="sas-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
        <header className="sas-modal-head">
          <div>
            <h3>{isEditing ? `Ubah Data: ${initialData.nama_lengkap}` : 'Tambah Data Jemaat'}</h3>
            <small className="sas-muted">Field bertanda * wajib diisi; opsi dropdown mengikuti master aktif.</small>
          </div>
          <button type="button" onClick={onClose}>x</button>
        </header>

        <div className="sas-modal-tabs">
          {[
            ['identitas', 'Identitas'],
            ['keluarga', 'Keluarga'],
            ['gerejawi', 'Gerejawi'],
            ['pendidikan_pekerjaan', 'Pendidikan, Kerja & Bakat'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`sas-modal-tab ${activeTab === key ? 'active' : ''}`}
              onClick={() => setActiveTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={openConfirmation}>
          <div className="sas-modal-body">
            {activeTab === 'identitas' && (
              <div className="sas-form-grid">
                <label className="sas-field">
                  <span>NIK * (Wajib)</span>
                  <input className="sas-input" required disabled={isEditing} value={form.nik} onChange={(e) => setForm({ ...form, nik: e.target.value })} />
                  {!isEditing && lastNikHint && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                      <small className="sas-muted">NIK numerik terakhir: <code>{lastNikHint}</code></small>
                      <button
                        type="button"
                        className="sas-btn-ghost"
                        onClick={() => setForm((prev) => ({ ...prev, nik: String(BigInt(lastNikHint) + 1n) }))}
                      >
                        Isi saran +1
                      </button>
                    </div>
                  )}
                </label>
                <label className="sas-field">
                  <span>Nama Lengkap * (Wajib)</span>
                  <input className="sas-input" required value={form.nama_lengkap} onChange={(e) => setForm({ ...form, nama_lengkap: e.target.value })} />
                </label>
                <label className="sas-field">
                  <span>Wilayah * (Wajib)</span>
                  <select className="sas-input" required value={form.id_wil} onChange={(e) => setForm({ ...form, id_wil: e.target.value })}>
                    <option value="">Pilih Wilayah</option>
                    {activeWilayahOptions.map((w) => (
                      <option key={w.id_wil} value={w.id_wil}>
                        {w.nama_wilayah} {w.is_active === false ? '(Arsip)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="sas-field">
                  <span>Jenis Kelamin (Opsional)</span>
                  <select className="sas-input" value={form.jenis_kelamin} onChange={(e) => setForm({ ...form, jenis_kelamin: e.target.value })}>
                    <option value="">Pilih</option>
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </label>
                <label className="sas-field">
                  <span>Tempat Lahir (Opsional)</span>
                  <input className="sas-input" placeholder="Contoh: Yogyakarta" value={form.tempat_lhr} onChange={(e) => setForm({ ...form, tempat_lhr: e.target.value })} />
                </label>
                <label className="sas-field">
                  <span>Tanggal Lahir (Opsional)</span>
                  <input className="sas-input" type="date" value={form.tgl_lhr} onChange={(e) => setForm({ ...form, tgl_lhr: e.target.value })} />
                </label>
                <label className="sas-field">
                  <span>Golongan Darah (Opsional)</span>
                  <select className="sas-input" value={form.gol_darah} onChange={(e) => setForm({ ...form, gol_darah: e.target.value })}>
                    <option value="">Pilih</option>
                    {activeGolDarah.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
                <label className="sas-field">
                  <span>Status Jemaat (Opsional)</span>
                  <select className="sas-input" value={form.status_jemaat} onChange={(e) => setForm({ ...form, status_jemaat: e.target.value })}>
                    {statusJemaatChoices.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="sas-field">
                  <span>No. HP / WA (Opsional)</span>
                  <input className="sas-input" placeholder="08..." value={form.no_hp} onChange={(e) => setForm({ ...form, no_hp: e.target.value })} />
                </label>

                <div className="sas-field sas-field-span">
                  <span>Upload Foto Jemaat (Opsional — JPG, PNG, WEBP · maks 2 MB)</span>
                  <div className="sas-photo-uploader">
                    {photoPreviewUrl ? (
                      <img src={photoPreviewUrl} alt="Preview foto jemaat" className="sas-photo-preview" />
                    ) : (
                      <div className="sas-avatar-fallback" aria-hidden="true">
                        {getInitials(form.nama_lengkap)}
                      </div>
                    )}
                    <div className="sas-photo-meta">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sas-input"
                        onChange={handlePhotoFileChange}
                      />
                      <small className="sas-muted">
                        {photoFile
                          ? `File baru dipilih: ${photoFile.name} (${Math.ceil(photoFile.size / 1024)} KB)`
                          : form.foto_url
                            ? `URL tersimpan: ${form.foto_url}`
                            : 'Belum ada foto terunggah.'}
                      </small>
                      {(photoFile || form.foto_url || form.foto_path) && (
                        <div>
                          <button type="button" className="sas-btn-danger" onClick={handleClearPhoto}>
                            Hapus Foto
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'keluarga' && (
              <div className="sas-form-grid">
                <div ref={kkComboboxRef} className="sas-field">
                  <span>Nomor KK (Opsional / Khusus Simpatisan)</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="search"
                      className="sas-input"
                      autoComplete="off"
                      placeholder="Ketik No. KK, nama kepala keluarga, atau alamat..."
                      value={kkSearch}
                      onFocus={() => setKkDropdownOpen(true)}
                      onChange={(e) => {
                        setKkSearch(e.target.value);
                        setKkDropdownOpen(true);
                      }}
                    />
                    {(form.no_kk || kkSearch) && (
                      <button
                        type="button"
                        className="sas-btn-ghost"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, no_kk: '' }));
                          setKkSearch('');
                          setKkDropdownOpen(false);
                        }}
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>

                  <small className="sas-muted">
                    {selectedFamily
                      ? `Terpilih: ${selectedFamily.no_kk} — ${selectedFamily.nama_kepala_keluarga}`
                      : 'Belum terikat ke Kartu Keluarga (opsional).'}
                  </small>

                  {kkDropdownOpen && (
                    <div
                      role="listbox"
                      aria-label="Daftar Kartu Keluarga"
                      style={{
                        marginTop: 6,
                        maxHeight: 180,
                        overflowY: 'auto',
                        border: '1px solid #d6c7b8',
                        borderRadius: 8,
                        background: '#fffcf8',
                        colorScheme: 'light',
                      }}
                    >
                      <button
                        type="button"
                        style={{
                          display: 'block',
                          width: '100%',
                          textAlign: 'left',
                          padding: '8px 12px',
                          color: '#4b3b34',
                          background: form.no_kk === '' ? '#f5ece2' : '#fffcf8',
                          border: 0,
                          borderBottom: '1px solid #eadfd3',
                          cursor: 'pointer',
                        }}
                        onClick={() => {
                          setForm((prev) => ({ ...prev, no_kk: '' }));
                          setKkSearch('');
                          setKkDropdownOpen(false);
                        }}
                      >
                        -- Pilih / Kosongkan --
                      </button>
                      {filteredFamilies.slice(0, 50).map((f) => {
                        const kkVal = f.no_kk ?? f.noKk ?? '';
                        const kepalaVal = f.nama_kepala_keluarga ?? f.kepala_keluarga ?? '-';
                        const isSelected = String(kkVal) === String(form.no_kk);
                        return (
                          <button
                            key={kkVal}
                            type="button"
                            style={{
                              display: 'block',
                              width: '100%',
                              textAlign: 'left',
                              padding: '8px 12px',
                              color: isSelected ? '#7c2d12' : '#1f2937',
                              background: isSelected ? '#fbe8dc' : '#fffcf8',
                              border: 0,
                              borderBottom: '1px solid #f1e8de',
                              cursor: 'pointer',
                            }}
                            onClick={() => {
                              setForm((prev) => ({ ...prev, no_kk: kkVal }));
                              setKkSearch(`${kkVal} — ${kepalaVal}`);
                              setKkDropdownOpen(false);
                            }}
                          >
                            <strong style={{ color: '#7c2d12' }}>{kkVal}</strong> — {kepalaVal}
                            {f.alamat ? ` (${f.alamat})` : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <label className="sas-field">
                  <span>Hubungan Keluarga (Opsional)</span>
                  <select
                    className="sas-input"
                    value={form.hubungan_keluarga}
                    onChange={(e) => setForm({ ...form, hubungan_keluarga: e.target.value })}
                  >
                    <option value="">Pilih</option>
                    {HUBUNGAN_KELUARGA_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
              </div>
            )}

            {activeTab === 'gerejawi' && (
              <div className="sas-form-grid">
                <label className="sas-field">
                  <span>Status Baptis (Opsional)</span>
                  <select
                    className="sas-input"
                    value={form.gerejawi.status_baptis ? 'true' : 'false'}
                    onChange={(e) => handleBaptisChange(e.target.value === 'true')}
                  >
                    <option value="false">Belum Baptis</option>
                    <option value="true">Sudah Baptis</option>
                  </select>
                </label>
                <label className="sas-field">
                  <span>Status Sidi (Opsional)</span>
                  <select
                    className="sas-input"
                    value={form.gerejawi.status_sidi ? 'true' : 'false'}
                    onChange={(e) => setForm({ ...form, gerejawi: { ...form.gerejawi, status_sidi: e.target.value === 'true' } })}
                  >
                    <option value="false">Belum Sidi</option>
                    <option value="true" disabled={!canSidi}>
                      {canSidi ? 'Sudah Sidi' : 'Sudah Sidi (Wajib Baptis dulu)'}
                    </option>
                  </select>
                </label>
                <label className="sas-field">
                  <span>Status Nikah (Opsional)</span>
                  <select
                    className="sas-input"
                    value={form.gerejawi.status_pernikahan}
                    onChange={(e) => setForm({ ...form, gerejawi: { ...form.gerejawi, status_pernikahan: e.target.value } })}
                  >
                    <option value="">Pilih</option>
                    {activeStatusNikah.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="sas-field">
                  <span>Tanggal Nikah (Opsional)</span>
                  <input
                    className="sas-input"
                    type="date"
                    value={form.gerejawi.tgl_pernikahan}
                    onChange={(e) => setForm({ ...form, gerejawi: { ...form.gerejawi, tgl_pernikahan: e.target.value } })}
                  />
                </label>
                <label className="sas-field">
                  <span>Keaktifan Pelayanan (Opsional)</span>
                  <select
                    className="sas-input"
                    value={form.gerejawi.status_keaktifan}
                    onChange={(e) => setForm({ ...form, gerejawi: { ...form.gerejawi, status_keaktifan: e.target.value } })}
                  >
                    {keaktifanChoices.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </label>
                <label className="sas-field sas-field-span">
                  <span>Catatan Tambahan (Opsional)</span>
                  <input className="sas-input" value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} />
                </label>
              </div>
            )}

            {activeTab === 'pendidikan_pekerjaan' && (
              <div className="sas-form-grid">
                <label className="sas-field">
                  <span>Pendidikan Terakhir (Opsional)</span>
                  <select
                    className="sas-input"
                    value={form.pendidikan.pendidikan_terakhir}
                    onChange={(e) => setForm({ ...form, pendidikan: { ...form.pendidikan, pendidikan_terakhir: e.target.value } })}
                  >
                    <option value="">Pilih Pendidikan</option>
                    {activePendidikan.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="sas-field">
                  <span>Pekerjaan (Opsional)</span>
                  <select
                    className="sas-input"
                    value={form.pekerjaan.pekerjaan}
                    onChange={(e) => setForm({ ...form, pekerjaan: { ...form.pekerjaan, pekerjaan: e.target.value } })}
                  >
                    <option value="">Pilih Pekerjaan</option>
                    {activePekerjaan.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="sas-field">
                  <span>Bidang Keahlian (Opsional)</span>
                  <select
                    className="sas-input"
                    value={form.bidang_keahlian}
                    onChange={(e) => setForm({ ...form, bidang_keahlian: e.target.value })}
                  >
                    <option value="">Pilih Bidang Keahlian</option>
                    {activeBidangKeahlian.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </label>
                <label className="sas-field">
                  <span>Minat / Bakat (Opsional)</span>
                  <select
                    className="sas-input"
                    value={form.minat_bakat}
                    onChange={(e) => setForm({ ...form, minat_bakat: e.target.value })}
                  >
                    <option value="">Pilih Minat / Bakat</option>
                    {activeMinatBakat.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </label>
              </div>
            )}
          </div>

          <footer className="sas-modal-foot">
            {stepIdx > 0 && (
              <button type="button" className="sas-btn-ghost" onClick={() => setActiveTab(FORM_STEPS[stepIdx - 1])}>
                Sebelumnya
              </button>
            )}
            <button type="button" className="sas-btn-ghost" onClick={onClose}>Batal</button>
            {stepIdx < FORM_STEPS.length - 1 && (
              <button type="button" className="sas-btn-soft" onClick={() => setActiveTab(FORM_STEPS[stepIdx + 1])}>
                Lanjut
              </button>
            )}
            <button type="submit" className="sas-btn-primary" disabled={saving}>Simpan</button>
          </footer>
        </form>

        {pendingConfirm && (
          <div className="sas-modal-backdrop" onClick={() => setPendingConfirm(null)}>
            <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
              <header className="sas-modal-head">
                <h3>Konfirmasi Penyimpanan Data</h3>
                <button type="button" onClick={() => setPendingConfirm(null)}>x</button>
              </header>
              <div className="sas-modal-body">
                {pendingConfirm.requiredMissing.length > 0 ? (
                  <div className="sas-alert-warn">
                    <strong>Field wajib belum lengkap:</strong> {pendingConfirm.requiredMissing.join(', ')}.
                  </div>
                ) : (
                  <>
                    <p>
                      Simpan data <strong>{form.nama_lengkap}</strong> (NIK: <code>{form.nik}</code>)?
                    </p>
                    <p className="sas-muted">
                      <strong>Belum diisi (opsional — {pendingConfirm.optionalEmpty.length}):</strong>{' '}
                      {pendingConfirm.optionalEmpty.length > 0
                        ? pendingConfirm.optionalEmpty.join(', ')
                        : 'Semua field sudah terisi.'}
                    </p>
                  </>
                )}
              </div>
              <footer className="sas-modal-foot">
                <button type="button" className="sas-btn-ghost" disabled={saving} onClick={() => setPendingConfirm(null)}>
                  Kembali Edit
                </button>
                {pendingConfirm.requiredMissing.length === 0 && (
                  <button type="button" className="sas-btn-primary" disabled={saving} onClick={executeSave}>
                    {saving ? 'Mengunggah & Menyimpan...' : 'Ya, Simpan Sekarang'}
                  </button>
                )}
              </footer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function KelolaRoleView({ members, wilayahOptions, onNotify }) {
  const [accounts, setAccounts] = useState([]);
  const [logs, setLogs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.roleLogs) || '[]');
    } catch {
      return [];
    }
  });
  const [search, setSearch] = useState('');
  const [filterAccount, setFilterAccount] = useState('all');
  const [editingAccount, setEditingAccount] = useState(null);
  const [nextRole, setNextRole] = useState('JEMAAT');
  const [accountEmail, setAccountEmail] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forcePasswordChange, setForcePasswordChange] = useState(true);
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const [submittingRole, setSubmittingRole] = useState(false);

  const loadAccounts = useCallback(async () => {
    let localMap = {};
    try {
      localMap = JSON.parse(localStorage.getItem(STORAGE_KEYS.localRoles) || '{}');
    } catch {
      localMap = {};
    }

    const memberByNik = new Map();
    const memberByUserId = new Map();
    (members || []).forEach((m) => {
      if (m.nik) memberByNik.set(String(m.nik), m);
      if (m.id_user) memberByUserId.set(String(m.id_user), m);
    });

    const combined = [];
    const seenIds = new Set();

    try {
      const { data: rows, error } = await supabase
        .from(TABLES.profiles)
        .select('id, email, nama_lengkap, role, id_wil, nik, must_change_password')
        .limit(300);

      if (!error && Array.isArray(rows)) {
        rows.forEach((r) => {
          const id = String(r.id);
          seenIds.add(id);
          const linkedMember =
            (r.nik && memberByNik.get(String(r.nik))) ||
            memberByUserId.get(id) ||
            null;
          const localOverride = localMap[id];
          const rawRole = normalizeRole(localOverride?.role || r.role || 'jemaat');

          combined.push({
            id,
            nik: r.nik || linkedMember?.nik || '',
            nama: r.nama_lengkap || linkedMember?.nama_lengkap || r.email || id,
            email: r.email || '',
            contactLabel: r.email || linkedMember?.no_hp || `nik:${r.nik || id}`,
            id_wil: r.id_wil || linkedMember?.id_wil || '',
            role: formatRoleBadge(rawRole),
            hasAuthAccount: true,
            mustChangePassword: Boolean(r.must_change_password),
          });
        });
      }
    } catch {
      // Fallback ke jemaat bila profiles belum tersedia
    }

    (members || []).slice(0, 120).forEach((m, idx) => {
      const linkedId = m.id_user ? String(m.id_user) : `jemaat-${m.nik}`;
      if (seenIds.has(linkedId)) return;
      seenIds.add(linkedId);

      const localOverride = localMap[linkedId] || localMap[m.nik];
      const defaultRole = idx === 0 && combined.length === 0 ? 'super_admin' : 'jemaat';
      const rawRole = normalizeRole(localOverride?.role || defaultRole);
      combined.push({
        id: linkedId,
        nik: m.nik,
        nama: m.nama_lengkap,
        email: localOverride?.email || '',
        contactLabel: localOverride?.email || m.no_hp || `nik:${m.nik}`,
        id_wil: m.id_wil || '',
        role: formatRoleBadge(rawRole),
        hasAuthAccount: Boolean(m.id_user),
        mustChangePassword: false,
      });
    });

    setAccounts(combined);
  }, [members]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const superAdminCount = useMemo(
    () => accounts.filter((a) => normalizeRole(a.role) === 'super_admin').length,
    [accounts]
  );

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return accounts.filter((a) => {
      if (filterAccount === 'auth' && !a.hasAuthAccount) return false;
      if (filterAccount === 'no-auth' && a.hasAuthAccount) return false;
      if (!q) return true;
      return (
        normalizeText(a.nama).includes(q) ||
        normalizeText(a.email).includes(q) ||
        normalizeText(a.contactLabel).includes(q) ||
        normalizeText(a.nik).includes(q) ||
        normalizeText(a.role).includes(q)
      );
    });
  }, [accounts, search, filterAccount]);

  const wilMap = useMemo(() => {
    const map = {};
    wilayahOptions.forEach((w) => {
      map[w.id_wil] = w.nama_wilayah;
    });
    return map;
  }, [wilayahOptions]);

  const requiresCredentials =
    editingAccount &&
    normalizeRole(nextRole) !== 'jemaat' &&
    (!editingAccount.hasAuthAccount || !editingAccount.email);

  const isBlockingDowngrade =
    normalizeRole(editingAccount?.role) === 'super_admin' &&
    normalizeRole(nextRole) !== 'super_admin' &&
    superAdminCount <= 1;

  const openRoleModal = (acc) => {
    setEditingAccount(acc);
    setNextRole(formatRoleBadge(acc.role));
    setAccountEmail(acc.email || '');
    setInitialPassword('');
    setConfirmPassword('');
    setForcePasswordChange(true);
    setReason('');
    setFormError('');
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    if (!editingAccount || isBlockingDowngrade) return;
    setFormError('');

    const cleanEmail = accountEmail.trim().toLowerCase();
    const targetRole = normalizeRole(nextRole) || 'jemaat';
    const targetBadge = formatRoleBadge(targetRole);

    if (requiresCredentials) {
      if (!isValidEmail(cleanEmail)) {
        setFormError('Masukkan alamat email yang valid untuk akun admin.');
        return;
      }
      if (initialPassword.length < 8) {
        setFormError('Password awal minimal 8 karakter.');
        return;
      }
      if (initialPassword !== confirmPassword) {
        setFormError('Konfirmasi password tidak sama dengan password awal.');
        return;
      }
    } else if (cleanEmail && !isValidEmail(cleanEmail)) {
      setFormError('Format email tidak valid.');
      return;
    }

    setSubmittingRole(true);
    const oldRole = formatRoleBadge(editingAccount.role);

    try {
      let provisionedViaEdge = false;
      let edgeMessage = '';

      if (requiresCredentials) {
        const { data: fnData, error: fnError } = await supabase.functions.invoke(
          EDGE_FUNCTIONS.provisionRole,
          {
            body: {
              email: cleanEmail,
              password: initialPassword,
              role: targetRole,
              nama_lengkap: editingAccount.nama,
              full_name: editingAccount.nama,
              nik: editingAccount.nik || null,
              id_wil: editingAccount.id_wil || null,
              must_change_password: forcePasswordChange,
              reason: reason.trim() || null,
            },
          }
        );

        if (fnError) {
          edgeMessage = fnError.message || 'Edge Function belum tersedia.';
          try {
            const ctxBody = await fnError.context?.json?.();
            if (ctxBody?.error) edgeMessage = ctxBody.error;
          } catch {
            // Abaikan jika body bukan JSON
          }
        } else if (fnData?.ok === false) {
          edgeMessage = fnData.error || 'Gagal membuat akun Auth.';
        } else {
          provisionedViaEdge = true;
        }
      } else if (editingAccount.hasAuthAccount) {
        const { error: updErr } = await supabase
          .from(TABLES.profiles)
          .update({
            role: targetRole,
            ...(cleanEmail ? { email: cleanEmail } : {}),
          })
          .eq('id', editingAccount.id);

        if (!updErr) {
          provisionedViaEdge = true;
        } else {
          edgeMessage = updErr.message;
        }
      }

      if (provisionedViaEdge) {
        try {
          const localMap = JSON.parse(localStorage.getItem(STORAGE_KEYS.localRoles) || '{}');
          localMap[editingAccount.id] = {
            role: targetRole,
            email: cleanEmail || editingAccount.email || '',
          };
          localStorage.setItem(STORAGE_KEYS.localRoles, JSON.stringify(localMap));
        } catch {
          // Abaikan
        }

        setAccounts((prev) =>
          prev.map((a) =>
            a.id === editingAccount.id
              ? {
                ...a,
                role: targetBadge,
                email: cleanEmail || a.email,
                contactLabel: cleanEmail || a.contactLabel,
                hasAuthAccount: a.hasAuthAccount || requiresCredentials,
                mustChangePassword: requiresCredentials ? forcePasswordChange : a.mustChangePassword,
              }
              : a
          )
        );
      }

      const newLog = {
        id: `role-${Date.now()}`,
        target: editingAccount.nama,
        email: cleanEmail || editingAccount.email || '-',
        oldRole,
        newRole: targetBadge,
        mode: requiresCredentials ? 'PROVISION_AUTH' : 'ROLE_UPDATE',
        status: provisionedViaEdge ? 'OK' : 'FAILED',
        reason: reason.trim() || (provisionedViaEdge ? '-' : edgeMessage || 'Gagal'),
        at: new Date().toLocaleString('id-ID'),
      };

      setLogs((prev) => {
        const updated = [newLog, ...prev].slice(0, 30);
        try {
          localStorage.setItem(STORAGE_KEYS.roleLogs, JSON.stringify(updated));
        } catch {
          // Abaikan
        }
        return updated;
      });

      if (provisionedViaEdge) {
        onNotify?.(
          requiresCredentials
            ? `Akun ${cleanEmail} dibuat/diaktifkan sebagai ${targetBadge}.`
            : `Role ${editingAccount.nama} diperbarui menjadi ${targetBadge}.`
        );
        setEditingAccount(null);
      } else {
        setFormError(edgeMessage || 'Edge Function mengembalikan status non-2xx.');
        onNotify?.(
          `Akun Auth belum dibuat (${edgeMessage || 'Edge Function returned a non-2xx status code'}).`,
          'error'
        );
      }
    } catch (err) {
      setFormError(err?.message || 'Gagal memproses perubahan role.');
    } finally {
      setSubmittingRole(false);
    }
  };

  return (
    <section className="sas-panel">
      <header className="sas-panel-head">
        <div>
          <h2>Kelola Jemaat &amp; Ubah Role</h2>
          <p>
            Data <code>jemaat</code> tidak menyimpan email. Saat menaikkan jemaat tanpa akun Auth menjadi Admin, tetapkan Email &amp; Password Awal 2x (diproses via Edge Function <code>{EDGE_FUNCTIONS.provisionRole}</code>).
          </p>
        </div>
        <div className="sas-filters no-print">
          <div className="sas-seg-group" role="group" aria-label="Filter status akun">
            <button type="button" className={`sas-seg-btn ${filterAccount === 'all' ? 'active' : ''}`} onClick={() => setFilterAccount('all')}>
              Semua
            </button>
            <button type="button" className={`sas-seg-btn ${filterAccount === 'auth' ? 'active' : ''}`} onClick={() => setFilterAccount('auth')}>
              Punya Akun
            </button>
            <button type="button" className={`sas-seg-btn ${filterAccount === 'no-auth' ? 'active' : ''}`} onClick={() => setFilterAccount('no-auth')}>
              Belum Punya Akun
            </button>
          </div>
          <input
            type="search"
            className="sas-search"
            placeholder="Cari nama, email, NIK, atau role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </header>

      <div className="sas-table-wrap">
        <table className="sas-table">
          <thead>
            <tr>
              <th>Nama / Akun</th>
              <th>Email / Kontak</th>
              <th>Wilayah</th>
              <th>Status Login</th>
              <th>Role Saat Ini</th>
              <th className="no-print">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((acc) => (
              <tr key={acc.id}>
                <td>
                  <strong>{acc.nama}</strong>
                  {acc.nik && <small>NIK: {maskId(acc.nik)}</small>}
                </td>
                <td>{acc.email || acc.contactLabel}</td>
                <td>{wilMap[acc.id_wil] || '-'}</td>
                <td>
                  <span className="sas-badge">
                    {acc.hasAuthAccount ? 'Akun Auth Aktif' : 'Belum Punya Akun'}
                  </span>
                </td>
                <td><span className="sas-badge">{acc.role}</span></td>
                <td className="no-print">
                  <button type="button" className="sas-btn-soft" onClick={() => openRoleModal(acc)}>
                    {acc.hasAuthAccount ? 'Ubah Role' : 'Aktivasi & Role'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {logs.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <h3>Riwayat Perubahan &amp; Aktivasi Role</h3>
          <div className="sas-table-wrap">
            <table className="sas-table">
              <thead>
                <tr><th>Waktu</th><th>Akun</th><th>Email</th><th>Perubahan</th><th>Status</th><th>Catatan</th></tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td>{l.at}</td>
                    <td>{l.target}</td>
                    <td>{l.email || '-'}</td>
                    <td>{l.oldRole} → {l.newRole}</td>
                    <td><span className="sas-badge">{l.status || 'OK'}</span></td>
                    <td>{l.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editingAccount && (
        <div className="sas-modal-backdrop" onClick={() => setEditingAccount(null)}>
          <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
            <header className="sas-modal-head">
              <h3>{requiresCredentials ? 'Aktivasi Akun & Ubah Role' : 'Ubah Role'} — {editingAccount.nama}</h3>
              <button type="button" onClick={() => setEditingAccount(null)}>x</button>
            </header>
            <form onSubmit={handleSaveRole}>
              <div className="sas-modal-body">
                <label className="sas-field">
                  <span>Role Baru</span>
                  <select className="sas-input" value={nextRole} onChange={(e) => setNextRole(e.target.value)}>
                    {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </label>

                {(requiresCredentials || editingAccount.hasAuthAccount) && (
                  <>
                    <label className="sas-field">
                      <span>Email Login {requiresCredentials ? '*' : '(Opsional)'}</span>
                      <input
                        type="email"
                        className="sas-input"
                        required={Boolean(requiresCredentials)}
                        placeholder="contoh: admin.wil1@gkjkg.id"
                        value={accountEmail}
                        onChange={(e) => setAccountEmail(e.target.value)}
                      />
                    </label>

                    {requiresCredentials && (
                      <>
                        <label className="sas-field">
                          <span>Password Awal * (min. 8 karakter)</span>
                          <input
                            type="password"
                            className="sas-input"
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="Tetapkan password awal"
                            value={initialPassword}
                            onChange={(e) => setInitialPassword(e.target.value)}
                          />
                        </label>
                        <label className="sas-field">
                          <span>Konfirmasi Password Awal *</span>
                          <input
                            type="password"
                            className="sas-input"
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="Ketik ulang password awal"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                          />
                        </label>
                        <label className="sas-check">
                          <input
                            type="checkbox"
                            checked={forcePasswordChange}
                            onChange={(e) => setForcePasswordChange(e.target.checked)}
                          />
                          Wajib ganti password saat login pertama
                        </label>
                      </>
                    )}
                  </>
                )}

                <label className="sas-field">
                  <span>Catatan Audit (Opsional)</span>
                  <input
                    className="sas-input"
                    placeholder="Contoh: Penugasan koordinator wilayah"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>

                {formError && <div className="sas-alert-warn">{formError}</div>}

                {isBlockingDowngrade && (
                  <div className="sas-alert-warn">
                    Tidak bisa menurunkan SUPER_ADMIN terakhir.
                  </div>
                )}
              </div>
              <footer className="sas-modal-foot">
                <button type="button" className="sas-btn-ghost" disabled={submittingRole} onClick={() => setEditingAccount(null)}>
                  Batal
                </button>
                <button type="submit" className="sas-btn-primary" disabled={isBlockingDowngrade || submittingRole}>
                  {submittingRole ? 'Memproses...' : requiresCredentials ? 'Buat Akun & Simpan Role' : 'Simpan Role'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

function DropdownOptionRow({
  opt,
  category,
  members,
  onRenameOption,
  onToggleOption,
  onDeleteOption,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(opt.label);

  const usageCount = useMemo(
    () => countOptionUsage(members, category, opt.label),
    [members, category, opt.label]
  );
  const inUse = usageCount > 0;

  const startEdit = () => {
    setDraftLabel(opt.label);
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setDraftLabel(opt.label);
    setIsEditing(false);
  };

  const commitEdit = () => {
    const trimmed = draftLabel.trim();
    if (!trimmed) return;
    if (normalizeText(trimmed) === normalizeText(opt.label)) {
      setDraftLabel(opt.label);
      setIsEditing(false);
      return;
    }
    if (inUse) {
      const ok = window.confirm(
        `Opsi "${opt.label}" dipakai ${usageCount} data jemaat. Mengubah label akan ikut memengaruhi tampilan data historis. Lanjutkan?`
      );
      if (!ok) return;
    }
    const saved = onRenameOption(category, opt.id, trimmed);
    if (saved !== false) setIsEditing(false);
  };

  return (
    <tr>
      <td>{opt.sort_order}</td>
      <td>
        {isEditing ? (
          <input
            type="text"
            className="sas-input"
            value={draftLabel}
            autoFocus
            onChange={(e) => setDraftLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitEdit();
              } else if (e.key === 'Escape') {
                cancelEdit();
              }
            }}
          />
        ) : (
          <>
            <strong>{opt.label}</strong>
            <small>
              {inUse
                ? `Dipakai ${usageCount} data jemaat (hapus permanen dikunci)`
                : 'Belum dipakai data jemaat'}
            </small>
          </>
        )}
      </td>
      <td>
        <span className="sas-badge">{opt.is_active ? 'Aktif' : 'Nonaktif'}</span>
      </td>
      <td className="no-print">
        <div className="sas-actions">
          {isEditing ? (
            <>
              <button type="button" className="sas-btn-primary" onClick={commitEdit}>
                Simpan
              </button>
              <button type="button" className="sas-btn-ghost" onClick={cancelEdit}>
                Batal
              </button>
            </>
          ) : (
            <>
              <button type="button" className="sas-btn-soft" onClick={startEdit}>
                Ubah
              </button>
              <button type="button" className="sas-btn-ghost" onClick={() => onToggleOption(category, opt.id)}>
                {opt.is_active ? 'Nonaktifkan' : 'Aktifkan'}
              </button>
              <button
                type="button"
                className="sas-btn-danger"
                disabled={inUse}
                title={
                  inUse
                    ? 'Opsi sedang dipakai data jemaat; nonaktifkan saja agar riwayat tetap aman'
                    : 'Hapus opsi ini'
                }
                onClick={() => {
                  const ok = window.confirm(`Hapus permanen opsi "${opt.label}"?`);
                  if (ok) onDeleteOption(category, opt.id);
                }}
              >
                Hapus
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

function KelolaDropdownView({
  dropdownOptions,
  members = [],
  onAddOption,
  onRenameOption,
  onToggleOption,
  onDeleteOption,
}) {
  const [groupFilter, setGroupFilter] = useState('Semua');
  const [category, setCategory] = useState('pekerjaan');
  const [searchQuery, setSearchQuery] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newActive, setNewActive] = useState(true);
  const [feedback, setFeedback] = useState('');

  const categoryEntries = useMemo(() => {
    const entries = Object.entries(DROPDOWN_CATEGORY_META);
    if (groupFilter === 'Semua') return entries;
    return entries.filter(([, meta]) => meta.group === groupFilter);
  }, [groupFilter]);

  const activeMeta = DROPDOWN_CATEGORY_META[category] || DROPDOWN_CATEGORY_META.pekerjaan;

  const items = useMemo(() => {
    const raw = dropdownOptions[category] || [];
    const q = normalizeText(searchQuery);
    if (!q) return raw;
    return raw.filter((opt) => normalizeText(opt.label).includes(q));
  }, [dropdownOptions, category, searchQuery]);

  const handleGroupFilter = (nextGroup) => {
    setGroupFilter(nextGroup);
    const pool =
      nextGroup === 'Semua'
        ? Object.keys(DROPDOWN_CATEGORY_META)
        : Object.entries(DROPDOWN_CATEGORY_META)
          .filter(([, meta]) => meta.group === nextGroup)
          .map(([key]) => key);
    if (pool.length > 0 && !pool.includes(category)) {
      setCategory(pool[0]);
      setFeedback('');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFeedback('');
    const trimmed = newLabel.trim();
    if (!trimmed) {
      setFeedback('Label opsi baru tidak boleh kosong.');
      return;
    }
    const allInCat = dropdownOptions[category] || [];
    const exists = allInCat.some((i) => normalizeText(i.label) === normalizeText(trimmed));
    if (exists) {
      setFeedback(`Opsi "${trimmed}" sudah ada (cek duplikasi case-insensitive).`);
      return;
    }
    onAddOption(category, trimmed, newActive);
    setNewLabel('');
    setNewActive(true);
    setFeedback(`Opsi "${trimmed}" ditambahkan ke ${activeMeta.label} (${activeMeta.group}).`);
  };

  return (
    <section className="sas-panel">
      <header className="sas-panel-head">
        <div>
          <h2>Kelola Dropdown Form Tambah Data</h2>
          <p>
            Seluruh dropdown yang ada di form Tambah Data Jemaat (<strong>Umum</strong> &amp; <strong>Gerejawi</strong>, termasuk Keaktifan Pelayanan). Opsi yang dipakai jemaat dikunci dari hapus permanen.
          </p>
        </div>
        <div className="sas-filters no-print">
          <div className="sas-seg-group" role="group" aria-label="Kelompok kategori dropdown">
            {['Semua', 'Umum', 'Gerejawi'].map((grp) => (
              <button
                key={grp}
                type="button"
                className={`sas-seg-btn ${groupFilter === grp ? 'active' : ''}`}
                onClick={() => handleGroupFilter(grp)}
              >
                {grp}
              </button>
            ))}
          </div>

          <select
            className="sas-select"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setFeedback('');
            }}
          >
            {categoryEntries.map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label} ({meta.group})
              </option>
            ))}
          </select>

          <input
            type="search"
            className="sas-search"
            placeholder="Cari opsi..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </header>

      <form onSubmit={handleSubmit} className="sas-inline-add-form no-print">
        <input
          className="sas-input"
          placeholder={`Tambah opsi baru (${activeMeta.placeholder})`}
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
        />
        <label className="sas-check">
          <input type="checkbox" checked={newActive} onChange={(e) => setNewActive(e.target.checked)} />
          Aktif di Form
        </label>
        <button type="submit" className="sas-btn-primary">+ Tambah Opsi</button>
      </form>

      {feedback && <div className="sas-alert-warn">{feedback}</div>}

      <div className="sas-table-wrap">
        <table className="sas-table">
          <thead>
            <tr>
              <th>Urutan</th>
              <th>Opsi ({activeMeta.group})</th>
              <th>Status</th>
              <th className="no-print">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={4} className="sas-empty">
                  Belum ada opsi yang cocok untuk {activeMeta.label}.
                </td>
              </tr>
            ) : (
              items.map((opt) => (
                <DropdownOptionRow
                  key={opt.id}
                  opt={opt}
                  category={category}
                  members={members}
                  onRenameOption={onRenameOption}
                  onToggleOption={onToggleOption}
                  onDeleteOption={onDeleteOption}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function KelolaWilayahView({ wilayahOptions, members, onAddRegion, onToggleRegion }) {
  const [newName, setNewName] = useState('');
  const [newActive, setNewActive] = useState(true);
  const [feedback, setFeedback] = useState('');

  const countByWil = useMemo(() => {
    const map = new Map();
    members.forEach((m) => {
      const k = String(m.id_wil || '');
      map.set(k, (map.get(k) || 0) + 1);
    });
    return map;
  }, [members]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback('');
    const trimmed = newName.trim();
    if (!trimmed) {
      setFeedback('Nama wilayah baru tidak boleh kosong.');
      return;
    }
    const exists = wilayahOptions.some((w) => normalizeText(w.nama_wilayah) === normalizeText(trimmed));
    if (exists) {
      setFeedback(`Wilayah "${trimmed}" sudah terdaftar.`);
      return;
    }

    const maxId = wilayahOptions.reduce((max, w) => Math.max(max, Number(w.id_wil) || 0), 0);
    const nextId = maxId + 1;

    try {
      await onAddRegion({ id_wil: nextId, nama_wilayah: trimmed, is_active: newActive });
      setNewName('');
      setNewActive(true);
      setFeedback(`Wilayah "${trimmed}" berhasil ditambahkan (ID: ${nextId}).`);
    } catch (err) {
      setFeedback(err?.message || 'Gagal menambah wilayah.');
    }
  };

  return (
    <section className="sas-panel">
      <header className="sas-panel-head">
        <div>
          <h2>Kelola Wilayah</h2>
          <p>Tambah wilayah baru saat jumlah wilayah bertambah tanpa mengubah data historis.</p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="sas-inline-add-form no-print">
        <input
          className="sas-input"
          placeholder="Nama wilayah baru (contoh: Wilayah 7)"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <label className="sas-check">
          <input type="checkbox" checked={newActive} onChange={(e) => setNewActive(e.target.checked)} />
          Aktif
        </label>
        <button type="submit" className="sas-btn-primary">+ Tambah Wilayah</button>
      </form>

      {feedback && <div className="sas-alert-warn">{feedback}</div>}

      <div className="sas-table-wrap">
        <table className="sas-table">
          <thead>
            <tr><th>ID</th><th>Nama Wilayah (Read-Only)</th><th>Jumlah Jemaat</th><th>Status</th><th className="no-print">Aksi</th></tr>
          </thead>
          <tbody>
            {wilayahOptions.map((w) => (
              <tr key={w.id_wil}>
                <td>{w.id_wil}</td>
                <td><strong>{w.nama_wilayah}</strong></td>
                <td>{countByWil.get(String(w.id_wil)) || 0}</td>
                <td><span className="sas-badge">{w.is_active !== false ? 'Aktif' : 'Nonaktif'}</span></td>
                <td className="no-print">
                  <button type="button" className="sas-btn-ghost" onClick={() => onToggleRegion(w)}>
                    {w.is_active !== false ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StatistikJemaat({ members = [], families = [], wilayahOptions = [], wilayahLabel = 'Semua Wilayah', onNotify }) {
  const stats = useMemo(
    () => computeStats(members, families, wilayahOptions),
    [members, families, wilayahOptions]
  );

  return (
    <>
      <section className="sas-kpi-grid" aria-label="Ringkasan Super Admin">
        <div className="sas-kpi-card is-primary">
          <span>Total Jemaat</span>
          <strong>{stats.total}</strong>
          <small>{stats.kk} KK terdaftar</small>
        </div>
        <div className="sas-kpi-card">
          <span>Kelengkapan Data</span>
          <strong>{stats.total - stats.incompleteDemografi} / {stats.total}</strong>
          <small>Demografi &amp; kerja lengkap</small>
        </div>
        <div className="sas-kpi-card">
          <span>Jenis Kelamin</span>
          <strong>{stats.pria} L / {stats.wanita} P</strong>
          <small>Pria &amp; Wanita</small>
        </div>
        <div className="sas-kpi-card">
          <span>Tetap GKJ / Simpatisan</span>
          <strong>{stats.tetap} / {stats.simpatisan}</strong>
          <small>Status keanggotaan</small>
        </div>
      </section>

      {stats.missingGerejawi > 0 && (
        <div className="sas-alert-warn no-print" role="status">
          Terdapat {stats.missingGerejawi} jemaat tanpa baris di tabel gerejawi.
          Angka sakramen tetap dihitung aman agar total tetap {stats.total}.
        </div>
      )}

      <ExecutiveBirthdayPanel members={members} wilayahLabel={wilayahLabel} onNotify={onNotify} />

      <section className="sas-panel">
        <header className="sas-panel-head">
          <div>
            <h2>Rekap &amp; Grafik Lintas Wilayah</h2>
            <p>Lima grafik anti-berulang: kelompok usia, keaktifan, keanggotaan, sebaran wilayah, dan status baptis/sidi.</p>
          </div>
        </header>

        <div className="sas-charts-grid">
          <ColumnBarChart
            title="Kelompok Usia Jemaat"
            subtitle={`Terdata ${stats.usiaTerdata} dari ${stats.total} jiwa (5 kategori pembinaan)`}
            totalRef={stats.total}
            scaleMode="percentOfTotal"
            showAvgLine={false}
            items={[
              { label: 'Anak (0-12)', value: stats.usia.anak, color: '#bf360c' },
              { label: 'Remaja (13-17)', value: stats.usia.remaja, color: '#8f2607' },
              { label: 'Pemuda (18-25)', value: stats.usia.pemuda, color: '#b45309' },
              { label: 'Dewasa (26-59)', value: stats.usia.dewasa, color: '#4b3b34' },
              { label: 'Lansia (60+)', value: stats.usia.lansia, color: '#7c6f64' },
            ]}
          />
          <DonutChart
            title="Keaktifan Jemaat"
            subtitle={stats.kosongKeaktifan > 0 ? `Aktif vs Pasif (${stats.kosongKeaktifan} kosong)` : 'Status keaktifan pelayanan'}
            totalLabel="Total"
            segments={[
              { label: 'Aktif', value: stats.aktif, color: '#1b6b3a' },
              { label: 'Pasif / Lainnya', value: stats.pasif, color: '#d97706' },
            ]}
          />
          <DonutChart
            title="Status Keanggotaan"
            subtitle="Dipisah dari keaktifan agar tidak tumpang tindih"
            totalLabel="Total"
            segments={[
              { label: 'Jemaat Tetap GKJ', value: stats.tetap, color: '#bf360c' },
              { label: 'Simpatisan', value: stats.simpatisan, color: '#6e473b' },
            ]}
          />
          <ColumnBarChart
            title="Sebaran per Wilayah"
            subtitle="Cakupan seluruh wilayah aktif GKJ Kotagede"
            totalRef={stats.total}
            scaleMode="percentOfTotal"
            showAvgLine={false}
            items={stats.wilayahItems}
          />
          <SakramenBreakdownCard
            total={stats.total}
            belum={stats.baptis.belum}
            baptisSaja={stats.baptis.baptisSaja}
            sidi={stats.baptis.sidi}
            missingGerejawi={stats.missingGerejawi}
          />
        </div>
      </section>
    </>
  );
}

function DaftarJemaatView({ data, wilayahOptions, maskIds, onAddJemaat, onViewJemaat, onEditJemaat, onDeleteJemaat }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterWilayah, setFilterWilayah] = useState('Semua');
  const [filterKeanggotaan, setFilterKeanggotaan] = useState('Semua');
  const [filterSakramen, setFilterSakramen] = useState('Semua');

  const filteredMembers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return data.members.filter((m) => {
      const matchSearch =
        !q ||
        (m.nama_lengkap || '').toLowerCase().includes(q) ||
        (m.nik || '').toLowerCase().includes(q) ||
        String(m.no_kk || '').toLowerCase().includes(q) ||
        String(m.no_hp || '').includes(q) ||
        String(m.status_jemaat || '').toLowerCase().includes(q) ||
        String(m.nama_wilayah || '').toLowerCase().includes(q);
      const matchWil = filterWilayah === 'Semua' || String(m.id_wil) === String(filterWilayah);
      const isSimp = String(m.status_jemaat || '').toLowerCase() === 'simpatisan';
      const matchKeanggotaan =
        filterKeanggotaan === 'Semua' ||
        (filterKeanggotaan === 'simpatisan' ? isSimp : !isSimp);

      const sudahB = isFlagTrue(m.gerejawi?.status_baptis) || Boolean(m.gerejawi?.tgl_baptis);
      const sudahS = isFlagTrue(m.gerejawi?.status_sidi) || Boolean(m.gerejawi?.tgl_sidi);
      let matchSakramen = true;
      if (filterSakramen === 'sidi') matchSakramen = sudahB && sudahS;
      else if (filterSakramen === 'baptis') matchSakramen = sudahB && !sudahS;
      else if (filterSakramen === 'belum') matchSakramen = !sudahB;

      return matchSearch && matchWil && matchKeanggotaan && matchSakramen;
    });
  }, [data.members, searchQuery, filterWilayah, filterKeanggotaan, filterSakramen]);

  return (
    <section className="sas-panel">
      <header className="sas-panel-head">
        <div>
          <h2>Master Data Jemaat</h2>
          <p>Menampilkan {filteredMembers.length} dari {data.members.length} jemaat lintas wilayah.</p>
        </div>

        <div className="sas-filters no-print">
          <select className="sas-select" value={filterWilayah} onChange={(e) => setFilterWilayah(e.target.value)}>
            <option value="Semua">Semua Wilayah</option>
            {wilayahOptions.map((w) => <option key={w.id_wil} value={w.id_wil}>{w.nama_wilayah}</option>)}
          </select>
          <select className="sas-select" value={filterKeanggotaan} onChange={(e) => setFilterKeanggotaan(e.target.value)}>
            <option value="Semua">Semua Keanggotaan</option>
            <option value="tetap">Jemaat Tetap GKJ</option>
            <option value="simpatisan">Simpatisan</option>
          </select>
          <select className="sas-select" value={filterSakramen} onChange={(e) => setFilterSakramen(e.target.value)}>
            <option value="Semua">Semua Sakramen</option>
            <option value="sidi">Baptis &amp; Sidi</option>
            <option value="baptis">Baptis (Blm Sidi)</option>
            <option value="belum">Belum Baptis</option>
          </select>
          <input
            type="search"
            className="sas-search"
            placeholder="Cari nama, NIK, No. KK, HP..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="button" className="sas-btn-primary" onClick={onAddJemaat}>Tambah Jemaat</button>
        </div>
      </header>

      {filteredMembers.length === 0 ? (
        <p className="sas-empty">Tidak ada data jemaat yang cocok.</p>
      ) : (
        <div className="sas-table-wrap">
          <table className="sas-table">
            <thead>
              <tr>
                <th>Warga Jemaat</th><th>TTL &amp; Usia</th><th>Wilayah &amp; KK</th>
                <th>Keanggotaan</th><th>Baptis / Sidi</th><th className="no-print">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredMembers.map((m) => {
                const sudahB = isFlagTrue(m.gerejawi?.status_baptis) || Boolean(m.gerejawi?.tgl_baptis);
                const sudahS = isFlagTrue(m.gerejawi?.status_sidi) || Boolean(m.gerejawi?.tgl_sidi);
                const sakramenLabel =
                  sudahB && sudahS ? 'Baptis & Sidi' : sudahB ? 'Baptis (Blm Sidi)' : 'Belum Baptis';
                const isSimp = String(m.status_jemaat || '').toLowerCase() === 'simpatisan';
                const photoUrl = resolvePhotoDisplayUrl(m);

                return (
                  <tr key={m.nik}>
                    <td>
                      <div className="sas-member-cell">
                        {photoUrl ? (
                          <img src={photoUrl} alt={m.nama_lengkap} className="sas-row-avatar" />
                        ) : (
                          <div className="sas-row-avatar-fallback" aria-hidden="true">
                            {getInitials(m.nama_lengkap)}
                          </div>
                        )}
                        <div>
                          <strong>{m.nama_lengkap}</strong>
                          <small>NIK: {maskIds ? maskId(m.nik) : m.nik} · {m.jenis_kelamin || '-'}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      {formatIndonesianDate(m.tgl_lhr)}
                      <small>{calculateAge(m.tgl_lhr) ?? '-'} tahun</small>
                    </td>
                    <td>
                      {m.nama_wilayah}
                      <small>KK: {maskIds ? maskId(m.no_kk) : (m.no_kk || '-')}</small>
                    </td>
                    <td>
                      <span className="sas-badge">{isSimp ? 'Simpatisan' : 'Jemaat Tetap GKJ'}</span>
                      <small>{m.gerejawi?.status_keaktifan || m.status_jemaat || '-'}</small>
                    </td>
                    <td>{sakramenLabel}</td>
                    <td className="no-print">
                      <div className="sas-actions">
                        <button type="button" className="sas-btn-ghost" onClick={() => onViewJemaat(m)}>Detail</button>
                        <button type="button" className="sas-btn-soft" onClick={() => onEditJemaat(m)}>Ubah</button>
                        <button type="button" className="sas-btn-danger" onClick={() => onDeleteJemaat(m)}>Hapus</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="sas-table-total-row">
                <td colSpan={4}><strong>Total Jemaat (Hasil Filter)</strong></td>
                <td colSpan={2}><strong>{filteredMembers.length} Jiwa</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

function DataKeluargaView({
  data,
  maskIds,
  onAddFamily,
  onUpdateFamily,
  onDeleteFamily,
  onAddMemberToKk,
  onViewMember,
  onNotifyError,
}) {
  const [search, setSearch] = useState('');
  const [detailFamily, setDetailFamily] = useState(null);
  const [modalMode, setModalMode] = useState(null);
  const [editingFamily, setEditingFamily] = useState(null);
  const [deletingNoKk, setDeletingNoKk] = useState(null);
  const [form, setForm] = useState(EMPTY_FAMILY_FORM);
  const [dbMaxKkByPrefix, setDbMaxKkByPrefix] = useState({});
  const [selectedKkPrefix, setSelectedKkPrefix] = useState('W1');

  useEffect(() => {
    if (modalMode !== 'create') return undefined;
    let active = true;

    (async () => {
      try {
        const { data: rows, error } = await supabase
          .from(TABLES.families)
          .select('no_kk')
          .order('no_kk', { ascending: false })
          .limit(500);
        if (!active || error || !Array.isArray(rows)) return;

        const map = {};
        rows.forEach((r) => {
          const parsed = parseKkCode(r?.no_kk);
          if (!parsed) return;
          if (!map[parsed.prefix] || parsed.num > map[parsed.prefix].num) {
            map[parsed.prefix] = parsed;
          }
        });
        setDbMaxKkByPrefix(map);
      } catch {
        // Fallback ke data.families
      }
    })();

    return () => {
      active = false;
    };
  }, [modalMode]);

  const kkMaxByPrefix = useMemo(() => {
    const map = { ...dbMaxKkByPrefix };
    (data.families || []).forEach((f) => {
      const parsed = parseKkCode(f?.no_kk);
      if (!parsed) return;
      if (!map[parsed.prefix] || parsed.num > map[parsed.prefix].num) {
        map[parsed.prefix] = parsed;
      }
    });
    return map;
  }, [data.families, dbMaxKkByPrefix]);

  const activeKkPrefix = useMemo(() => {
    const typed = String(form.no_kk || '')
      .trim()
      .toUpperCase()
      .match(/^(W\d+)/)?.[1];
    return typed || selectedKkPrefix || 'W1';
  }, [form.no_kk, selectedKkPrefix]);

  const kkSuggestion = useMemo(() => {
    const candidate = kkMaxByPrefix[activeKkPrefix] || {
      prefix: activeKkPrefix,
      num: 0n,
      formatted: `${activeKkPrefix}-0000`,
    };
    const nextNum = candidate.num + 1n;
    const padded = String(nextNum).padStart(4, '0');
    return {
      prefix: activeKkPrefix,
      last: candidate.formatted,
      next: `${activeKkPrefix}-${padded}`,
    };
  }, [kkMaxByPrefix, activeKkPrefix]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return data.families.filter(
      (f) =>
        !q ||
        (f.no_kk || '').toLowerCase().includes(q) ||
        (f.nama_kepala_keluarga || '').toLowerCase().includes(q) ||
        (f.alamat || '').toLowerCase().includes(q)
    );
  }, [data.families, search]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (modalMode === 'create') {
        const rawKk = String(form.no_kk || '').trim().toUpperCase();
        const parsed = parseKkCode(rawKk);
        const normalizedKk = parsed ? parsed.formatted : rawKk;
        if (!/^W\d+-[0-9]{4}$/.test(normalizedKk)) {
          onNotifyError?.('Format Nomor KK harus W1-0001 s.d. W99-9999.');
          return;
        }
        await onAddFamily({ ...form, no_kk: normalizedKk });
      } else {
        await onUpdateFamily(editingFamily.no_kk, form);
      }
      setModalMode(null);
    } catch (err) {
      onNotifyError?.(err?.message || 'Gagal menyimpan data KK.');
    }
  };

  return (
    <section className="sas-panel">
      <header className="sas-panel-head">
        <div>
          <h2>Master Data Keluarga</h2>
          <p>Klik Detail untuk melihat anggota, menambah jemaat ke KK, atau ubah/hapus KK.</p>
        </div>
        <div className="sas-filters no-print">
          <input
            type="search"
            className="sas-search"
            placeholder="Cari No. KK, kepala, alamat..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            className="sas-btn-primary"
            onClick={() => { setEditingFamily(null); setSelectedKkPrefix('W1'); setForm({ ...EMPTY_FAMILY_FORM }); setModalMode('create'); }}
          >
            Tambah KK
          </button>
        </div>
      </header>

      {filtered.length === 0 ? (
        <p className="sas-empty">Tidak ada data Kartu Keluarga.</p>
      ) : (
        <div className="sas-kk-list">
          {filtered.map((fam) => {
            const members = getFamilyMembers(data.members, fam.no_kk);
            return (
              <div key={fam.no_kk} className="sas-kk-item">
                <div>
                  <strong>No. KK {maskIds ? maskId(fam.no_kk) : fam.no_kk}</strong>
                  <span>{fam.nama_kepala_keluarga} · {fam.alamat || '-'}</span>
                </div>
                <div className="sas-actions no-print">
                  <span className="sas-badge">{members.length} jiwa</span>
                  <button type="button" className="sas-btn-ghost" onClick={() => setDetailFamily(fam)}>
                    Detail
                  </button>
                  <button
                    type="button"
                    className="sas-btn-soft"
                    onClick={() => { setEditingFamily(fam); setForm({ ...EMPTY_FAMILY_FORM, ...fam }); setModalMode('edit'); }}
                  >
                    Ubah
                  </button>
                  <button type="button" className="sas-btn-danger" onClick={() => setDeletingNoKk(fam.no_kk)}>Hapus</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {detailFamily && (
        <div className="sas-modal-backdrop" onClick={() => setDetailFamily(null)}>
          <div className="sas-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
            <header className="sas-modal-head">
              <h3>Detail KK {maskIds ? maskId(detailFamily.no_kk) : detailFamily.no_kk}</h3>
              <button type="button" onClick={() => setDetailFamily(null)}>x</button>
            </header>
            <div className="sas-modal-body">
              <p><strong>Kepala Keluarga:</strong> {detailFamily.nama_kepala_keluarga}</p>
              <p><strong>Alamat:</strong> {detailFamily.alamat || '-'} (RT {detailFamily.rt || '-'} / RW {detailFamily.rw || '-'})</p>
              <div className="sas-table-wrap">
                <table className="sas-table">
                  <thead><tr><th>Nama</th><th>NIK</th><th>Hubungan</th><th>Wilayah</th><th>Aksi</th></tr></thead>
                  <tbody>
                    {getFamilyMembers(data.members, detailFamily.no_kk).map((m) => (
                      <tr key={m.nik}>
                        <td><strong>{m.nama_lengkap}</strong></td>
                        <td>{maskIds ? maskId(m.nik) : m.nik}</td>
                        <td>{m.hubungan_keluarga || '-'}</td>
                        <td>{m.nama_wilayah}</td>
                        <td>
                          <button type="button" className="sas-btn-ghost" onClick={() => { setDetailFamily(null); onViewMember(m); }}>Detail</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <footer className="sas-modal-foot">
              <button
                type="button"
                className="sas-btn-soft"
                onClick={() => {
                  const target = detailFamily;
                  setDetailFamily(null);
                  onAddMemberToKk?.(target);
                }}
              >
                + Tambah Jemaat di KK Ini
              </button>
              <button type="button" className="sas-btn-primary" onClick={() => setDetailFamily(null)}>Tutup</button>
            </footer>
          </div>
        </div>
      )}

      {modalMode && (
        <div className="sas-modal-backdrop" onClick={() => setModalMode(null)}>
          <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
            <header className="sas-modal-head">
              <h3>{modalMode === 'create' ? 'Tambah Kartu Keluarga' : `Ubah KK ${editingFamily?.no_kk}`}</h3>
              <button type="button" onClick={() => setModalMode(null)}>x</button>
            </header>
            <form onSubmit={handleSave}>
              <div className="sas-modal-body">
                <label className="sas-field">
                  <span>Nomor KK *</span>
                  {modalMode === 'create' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                      {['W1', 'W2', 'W3', 'W4', 'W5', 'W6'].map((prefix) => {
                        const active = activeKkPrefix === prefix;
                        const lastForPrefix = kkMaxByPrefix[prefix]?.formatted || `${prefix}-0000`;
                        return (
                          <button
                            key={prefix}
                            type="button"
                            className={active ? 'sas-btn-soft' : 'sas-btn-ghost'}
                            style={{ padding: '4px 10px', fontSize: 12 }}
                            title={`Pilih ${prefix} (terakhir: ${lastForPrefix})`}
                            onClick={() => {
                              setSelectedKkPrefix(prefix);
                              const cand = kkMaxByPrefix[prefix] || { prefix, num: 0n };
                              const nextNum = String(cand.num + 1n).padStart(4, '0');
                              setForm((prev) => ({ ...prev, no_kk: `${prefix}-${nextNum}` }));
                            }}
                          >
                            {prefix}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <input
                    className="sas-input"
                    required
                    disabled={modalMode === 'edit'}
                    placeholder="Contoh: W1-0001 s.d. W6-9999"
                    value={form.no_kk}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      const m = val.match(/^(W\d+)/);
                      if (m) setSelectedKkPrefix(m[1]);
                      setForm({ ...form, no_kk: val });
                    }}
                  />
                  {modalMode === 'create' && kkSuggestion && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                      <small className="sas-muted">
                        No. KK terakhir ({kkSuggestion.prefix}): <code>{kkSuggestion.last}</code>
                      </small>
                      <button
                        type="button"
                        className="sas-btn-ghost"
                        onClick={() => setForm((prev) => ({ ...prev, no_kk: kkSuggestion.next }))}
                      >
                        Isi saran +1 ({kkSuggestion.next})
                      </button>
                    </div>
                  )}
                </label>
                <label className="sas-field">
                  <span>Nama Kepala Keluarga *</span>
                  <input className="sas-input" required value={form.nama_kepala_keluarga} onChange={(e) => setForm({ ...form, nama_kepala_keluarga: e.target.value })} />
                </label>
                <label className="sas-field">
                  <span>Alamat</span>
                  <input className="sas-input" value={form.alamat || ''} onChange={(e) => setForm({ ...form, alamat: e.target.value })} />
                </label>
              </div>
              <footer className="sas-modal-foot">
                <button type="button" className="sas-btn-ghost" onClick={() => setModalMode(null)}>Batal</button>
                <button type="submit" className="sas-btn-primary">Simpan</button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {deletingNoKk && (
        <div className="sas-modal-backdrop" onClick={() => setDeletingNoKk(null)}>
          <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
            <header className="sas-modal-head">
              <h3>Konfirmasi Hapus KK</h3>
              <button type="button" onClick={() => setDeletingNoKk(null)}>x</button>
            </header>
            <div className="sas-modal-body">
              <p>Yakin ingin menghapus Kartu Keluarga <strong>{deletingNoKk}</strong>?</p>
            </div>
            <footer className="sas-modal-foot">
              <button type="button" className="sas-btn-ghost" onClick={() => setDeletingNoKk(null)}>Batal</button>
              <button
                type="button"
                className="sas-btn-danger-solid"
                onClick={async () => {
                  try { await onDeleteFamily(deletingNoKk); setDeletingNoKk(null); }
                  catch (err) { onNotifyError?.(err?.message || 'Gagal menghapus KK.'); }
                }}
              >
                Ya, Hapus
              </button>
            </footer>
          </div>
        </div>
      )}
    </section>
  );
}

export default function DashboardAdminSuper() {
  const navigate = useNavigate();
  const [data, setData] = useState({ members: [], families: [] });
  const [wilayahOptions, setWilayahOptions] = useState(() => mergeWilayahList([], DEFAULT_WILAYAH_1_TO_6));
  const [dropdownOptions, setDropdownOptions] = useState(() => buildInitialDropdownState());
  const [loading, setLoading] = useState(true);
  const [activeMenu, setActiveMenu] = useState('dashboard');
  const [exportYear, setExportYear] = useState('2026');
  const [exportWilayah, setExportWilayah] = useState('Semua');
  const [exportPreset, setExportPreset] = useState('sidang');
  const [maskIds, setMaskIds] = useState(true);

  const [reviewModal, setReviewModal] = useState({ open: false, mode: 'pdf' });
  const [recordedNotes, setRecordedNotes] = useState(
    'Data dicatat berdasarkan rekap pendataan jemaat GKJ Kotagede per cut-off akhir tahun. Verifikasi lanjutan mutasi/atestasi dan kelengkapan baris gerejawi dilakukan bersama koordinator wilayah.'
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [defaultKkForModal, setDefaultKkForModal] = useState({ no_kk: '', id_wil: '' });
  const [viewingMember, setViewingMember] = useState(null);
  const [deletingMember, setDeletingMember] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  const persistDropdownsLocal = useCallback((nextState) => {
    try {
      localStorage.setItem(STORAGE_KEYS.dropdowns, JSON.stringify(nextState));
    } catch {
      // Abaikan
    }
  }, []);

  const handleAddDropdownOption = useCallback((category, label, isActive) => {
    setDropdownOptions((prev) => {
      const current = prev[category] || [];
      const nextOrder = current.reduce((max, item) => Math.max(max, item.sort_order || 0), 0) + 1;
      const created = {
        id: `${category}-${Date.now()}`,
        category,
        label,
        sort_order: nextOrder,
        is_active: isActive,
      };
      const updated = { ...prev, [category]: reindexSortOrder([...current, created]) };
      persistDropdownsLocal(updated);

      supabase
        .from(TABLES.dropdowns)
        .insert({ category, label, sort_order: nextOrder, is_active: isActive })
        .then(() => null, () => null);

      return updated;
    });
    showToast(`Opsi "${label}" ditambahkan.`);
  }, [persistDropdownsLocal, showToast]);

  const handleRenameDropdownOption = useCallback((category, optionId, nextLabel) => {
    let oldLabel = '';
    setDropdownOptions((prev) => {
      const current = prev[category] || [];
      const duplicate = current.some(
        (opt) => opt.id !== optionId && normalizeText(opt.label) === normalizeText(nextLabel)
      );
      if (duplicate) {
        showToast(`Opsi "${nextLabel}" sudah ada di kategori ini.`, 'error');
        return prev;
      }

      const updatedList = current.map((opt) => {
        if (opt.id !== optionId) return opt;
        oldLabel = opt.label;
        return { ...opt, label: nextLabel };
      });
      const updated = { ...prev, [category]: updatedList };
      persistDropdownsLocal(updated);

      if (oldLabel) {
        supabase
          .from(TABLES.dropdowns)
          .update({ label: nextLabel })
          .eq('category', category)
          .eq('label', oldLabel)
          .then(() => null, () => null);
      }
      return updated;
    });
    showToast(`Opsi diubah menjadi "${nextLabel}".`);
  }, [persistDropdownsLocal, showToast]);

  const handleToggleDropdownOption = useCallback((category, optionId) => {
    setDropdownOptions((prev) => {
      const current = prev[category] || [];
      let toggledItem = null;
      const updatedList = current.map((opt) => {
        if (opt.id !== optionId) return opt;
        toggledItem = { ...opt, is_active: !opt.is_active };
        return toggledItem;
      });
      const updated = { ...prev, [category]: updatedList };
      persistDropdownsLocal(updated);

      if (toggledItem) {
        supabase
          .from(TABLES.dropdowns)
          .update({ is_active: toggledItem.is_active })
          .eq('category', category)
          .eq('label', toggledItem.label)
          .then(() => null, () => null);
      }
      return updated;
    });
  }, [persistDropdownsLocal]);

  const handleDeleteDropdownOption = useCallback((category, optionId) => {
    let removedLabel = '';
    setDropdownOptions((prev) => {
      const current = prev[category] || [];
      const target = current.find((opt) => opt.id === optionId);
      removedLabel = target?.label || '';
      const filtered = current.filter((opt) => opt.id !== optionId);
      const updated = { ...prev, [category]: reindexSortOrder(filtered) };
      persistDropdownsLocal(updated);

      if (removedLabel) {
        supabase
          .from(TABLES.dropdowns)
          .delete()
          .eq('category', category)
          .eq('label', removedLabel)
          .then(() => null, () => null);
      }
      return updated;
    });
    if (removedLabel) showToast(`Opsi "${removedLabel}" dihapus.`);
  }, [persistDropdownsLocal, showToast]);

  const fetchMasterData = useCallback(async () => {
    setLoading(true);
    try {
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
      const wilayahMap = activeWilayah.reduce((acc, w) => { acc[w.id_wil] = w.nama_wilayah; return acc; }, {});

      setWilayahOptions(activeWilayah);
      setData({
        families: famRes.data || [],
        members: (memRes.data || []).map((row) => normalizeMemberRow(row, wilayahMap)),
      });
    } catch (err) {
      showToast(err.message || 'Gagal memuat data dari Supabase.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchMasterData(); }, [fetchMasterData]);

  const activeWilayahLabel = useMemo(() => {
    if (exportWilayah === 'Semua') return 'Semua Wilayah';
    const found = wilayahOptions.find((w) => String(w.id_wil) === String(exportWilayah));
    return found?.nama_wilayah || `Wilayah ${exportWilayah}`;
  }, [exportWilayah, wilayahOptions]);

  const scopedData = useMemo(() => {
    const members =
      exportWilayah === 'Semua'
        ? data.members
        : data.members.filter((m) => String(m.id_wil) === String(exportWilayah));
    const kkSet = new Set(members.map((m) => m.no_kk).filter(Boolean));
    const families =
      exportWilayah === 'Semua'
        ? data.families
        : data.families.filter((f) => kkSet.has(f.no_kk));
    return { members, families };
  }, [data, exportWilayah]);

  const stats = useMemo(
    () => computeStats(scopedData.members, scopedData.families, wilayahOptions),
    [scopedData, wilayahOptions]
  );

  const rekapRows = useMemo(() => {
    return wilayahOptions
      .filter((w) => exportWilayah === 'Semua' || String(w.id_wil) === String(exportWilayah))
      .map((w) => {
        const wMembers = data.members.filter((m) => String(m.id_wil) === String(w.id_wil));
        const wKk = new Set(wMembers.map((m) => m.no_kk).filter(Boolean)).size;
        const pria = wMembers.filter((m) => ['laki-laki', 'l', 'pria'].includes(String(m.jenis_kelamin || '').toLowerCase())).length;
        const wanita = wMembers.filter((m) => ['perempuan', 'p', 'wanita'].includes(String(m.jenis_kelamin || '').toLowerCase())).length;
        const baptis = wMembers.filter((m) => isFlagTrue(m.gerejawi?.status_baptis) || Boolean(m.gerejawi?.tgl_baptis)).length;
        const sidi = wMembers.filter((m) => isFlagTrue(m.gerejawi?.status_sidi) || Boolean(m.gerejawi?.tgl_sidi)).length;
        const simpatisan = wMembers.filter((m) => String(m.status_jemaat || '').toLowerCase() === 'simpatisan').length;

        return {
          Tahun_Cutoff: exportYear,
          Wilayah: w.nama_wilayah,
          KK: wKk,
          Jiwa: wMembers.length,
          Pria: pria,
          Wanita: wanita,
          Tetap_GKJ: Math.max(wMembers.length - simpatisan, 0),
          Simpatisan: simpatisan,
          Sudah_Baptis: baptis,
          Sudah_Sidi: sidi,
        };
      });
  }, [wilayahOptions, exportWilayah, exportYear, data.members]);

  const rekapTotals = useMemo(() => {
    return rekapRows.reduce(
      (acc, r) => ({
        KK: acc.KK + r.KK,
        Jiwa: acc.Jiwa + r.Jiwa,
        Pria: acc.Pria + r.Pria,
        Wanita: acc.Wanita + r.Wanita,
        Tetap_GKJ: acc.Tetap_GKJ + r.Tetap_GKJ,
        Simpatisan: acc.Simpatisan + r.Simpatisan,
        Sudah_Baptis: acc.Sudah_Baptis + r.Sudah_Baptis,
        Sudah_Sidi: acc.Sudah_Sidi + r.Sudah_Sidi,
      }),
      { KK: 0, Jiwa: 0, Pria: 0, Wanita: 0, Tetap_GKJ: 0, Simpatisan: 0, Sudah_Baptis: 0, Sudah_Sidi: 0 }
    );
  }, [rekapRows]);

  const conclusions = useMemo(() => buildConclusions(stats, rekapRows), [stats, rekapRows]);

  const nominatifRows = useMemo(() => {
    return scopedData.members.map((m) => ({
      Tahun_Cutoff: exportYear,
      Wilayah: m.nama_wilayah,
      NIK: maskIds ? maskId(m.nik) : m.nik,
      No_KK: maskIds ? maskId(m.no_kk) : (m.no_kk || ''),
      Nama_Lengkap: m.nama_lengkap,
      Jenis_Kelamin: m.jenis_kelamin || '',
      Usia: calculateAge(m.tgl_lhr) ?? '',
      Status_Jemaat: m.status_jemaat || '',
      Keaktifan: m.gerejawi?.status_keaktifan || '',
      Baptis: isFlagTrue(m.gerejawi?.status_baptis) || Boolean(m.gerejawi?.tgl_baptis) ? 'Ya' : 'Tidak',
      Sidi: isFlagTrue(m.gerejawi?.status_sidi) || Boolean(m.gerejawi?.tgl_sidi) ? 'Ya' : 'Tidak',
      Pendidikan: m.pendidikan?.pendidikan_terakhir || '',
      Pekerjaan: m.pekerjaan?.pekerjaan || '',
    }));
  }, [scopedData.members, exportYear, maskIds]);

  const handleExportCSV = () => {
    const rows = exportPreset === 'audit' ? nominatifRows : rekapRows;
    const headers = Object.keys(rows[0] || { Wilayah: '' });
    const lines = [
      headers.map(csvEscape).join(','),
      ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gkjkg-${exportPreset}-${exportYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Ekspor CSV (${exportPreset}) diunduh.`);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const rekapWithTotal = [
      ...rekapRows,
      {
        Tahun_Cutoff: exportYear,
        Wilayah: 'Total Jemaat',
        ...rekapTotals,
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rekapWithTotal), `Rekap_${exportYear}`);
    const infoRows = [
      ...conclusions.map((c, idx) => ({ Bagian: 'Kesimpulan', No: idx + 1, Keterangan: c })),
      { Bagian: 'Informasi Tercatat', No: 1, Keterangan: recordedNotes },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(infoRows), 'Kesimpulan_&_Info');
    if (exportPreset === 'sidang' || exportPreset === 'audit') {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(nominatifRows), 'Jemaat');
    }
    XLSX.writeFile(wb, `gkjkg-laporan-${exportYear}-${exportPreset}.xlsx`);
    showToast('Ekspor Excel (.xlsx) multi-sheet diunduh.');
  };

  const buildReportHtmlDocument = useCallback(() => {
    const printedAt = new Date().toLocaleString('id-ID', {
      dateStyle: 'long',
      timeStyle: 'short',
    });
    const total = stats.total || 0;
    const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
    const totalBaptis = stats.baptis.baptisSaja + stats.baptis.sidi;

    const rowsHtml = rekapRows
      .map(
        (r) =>
          `<tr><td>${escapeHtml(r.Wilayah)}</td><td style="text-align:right;">${r.KK}</td><td style="text-align:right;">${r.Jiwa}</td><td style="text-align:right;">${r.Pria}</td><td style="text-align:right;">${r.Wanita}</td><td style="text-align:right;">${r.Tetap_GKJ}</td><td style="text-align:right;">${r.Simpatisan}</td><td style="text-align:right;">${r.Sudah_Baptis}</td><td style="text-align:right;">${r.Sudah_Sidi}</td></tr>`
      )
      .join('');

    const bulletsHtml = conclusions.map((c) => `<li style="margin-bottom:4px;line-height:1.45;">${escapeHtml(c)}</li>`).join('');

    return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Laporan Pendataan &amp; Perhitungan Jemaat GKJ Kotagede (${escapeHtml(exportYear)})</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1f2937; margin: 0; padding: 14px; font-size: 11.5px; }
  h1 { margin: 3px 0; font-size: 17px; color: #111827; }
  h2 { font-size: 12.5px; color: #7c2d12; margin: 14px 0 6px; border-bottom: 1px solid #e5e7eb; padding-bottom: 3px; }
  table.data { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10.5px; }
  table.data th, table.data td { border: 1px solid #d1d5db; padding: 5px 6px; }
  table.data th { background: #f3efe8; text-align: left; }
  tfoot tr { background: #fef3c7; font-weight: 700; }
  .notes { border: 1px solid #e5e7eb; background: #fafaf9; border-radius: 6px; padding: 9px 11px; line-height: 1.5; }
</style>
</head>
<body>
  <div style="font-size:10px;font-weight:700;color:#8f2607;text-transform:uppercase;">Gereja Kristen Jawa Kotagede (GKJKG)</div>
  <h1>Laporan Pendataan &amp; Perhitungan Jemaat Tahun ${escapeHtml(exportYear)}</h1>
  <div style="color:#4b5563;font-size:10.5px;margin-bottom:10px;">Wilayah: <strong>${escapeHtml(activeWilayahLabel)}</strong> · Dicetak: ${escapeHtml(printedAt)}</div>

  <h2>1. Ringkasan Angka Utama</h2>
  <p>Total Jiwa: <strong>${stats.total}</strong> · KK: <strong>${stats.kk}</strong> · L/P: <strong>${stats.pria}/${stats.wanita}</strong> · Tetap/Simpatisan: <strong>${stats.tetap}/${stats.simpatisan}</strong> · Baptis/Sidi: <strong>${totalBaptis} (${pct(totalBaptis)}%)/${stats.baptis.sidi} (${pct(stats.baptis.sidi)}%)</strong></p>

  <h2>2. Kesimpulan &amp; Evaluasi Data</h2>
  <ul>${bulletsHtml}</ul>

  <h2>3. Tabel Rekapitulasi Wilayah</h2>
  <table class="data">
    <thead>
      <tr><th>Wilayah</th><th>KK</th><th>Total Jemaat</th><th>L</th><th>P</th><th>Tetap GKJ</th><th>Simpatisan</th><th>Baptis</th><th>Sidi</th></tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td>Total Jemaat</td>
        <td style="text-align:right;">${rekapTotals.KK}</td>
        <td style="text-align:right;">${rekapTotals.Jiwa}</td>
        <td style="text-align:right;">${rekapTotals.Pria}</td>
        <td style="text-align:right;">${rekapTotals.Wanita}</td>
        <td style="text-align:right;">${rekapTotals.Tetap_GKJ}</td>
        <td style="text-align:right;">${rekapTotals.Simpatisan}</td>
        <td style="text-align:right;">${rekapTotals.Sudah_Baptis}</td>
        <td style="text-align:right;">${rekapTotals.Sudah_Sidi}</td>
      </tr>
    </tfoot>
  </table>

  <h2>4. Informasi Tercatat</h2>
  <div class="notes">${escapeHtml(recordedNotes)}</div>
</body>
</html>`;
  }, [stats, rekapRows, rekapTotals, conclusions, exportYear, activeWilayahLabel, recordedNotes]);

  const handleConfirmDownloadDocs = () => {
    const html = buildReportHtmlDocument();
    const blob = new Blob(['\uFEFF', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gkjkg-laporan-${exportYear}-${exportPreset}.doc`;
    a.click();
    URL.revokeObjectURL(url);
    setReviewModal((m) => ({ ...m, open: false }));
    showToast('Dokumen Docs (.doc) lengkap diunduh.');
  };

  const handleConfirmPrintPDF = () => {
    const html = buildReportHtmlDocument();
    const printWin = window.open('', '_blank', 'width=960,height=720');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        try { printWin.print(); } catch { window.print(); }
      }, 350);
      showToast('Jendela cetak PDF dibuka — pilih "Save as PDF".');
      return;
    }
    window.print();
    showToast('Dialog cetak PDF dibuka.');
  };

  const syncChildTable = async (tableName, payloadObj, nik) => {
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
  };

  const handleSaveJemaat = async (payload, oldNik = null, photoFile = null) => {
    const cleanNik = String(payload.nik || '').trim();
    if (!cleanNik) throw new Error('NIK wajib diisi.');

    const sudahBaptis = Boolean(payload.gerejawi?.status_baptis || payload.gerejawi?.tgl_baptis);
    const sudahSidi = sudahBaptis && Boolean(payload.gerejawi?.status_sidi);

    const previousPhotoPath = payload.previous_foto_path || editingMember?.foto_path || '';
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

    await fetchMasterData();
    showToast(oldNik ? `Data ${payload.nama_lengkap} diperbarui.` : `Data ${payload.nama_lengkap} ditambahkan.`);
    setEditingMember(null);
    setDefaultKkForModal({ no_kk: '', id_wil: '' });
    setFormModalOpen(false);
  };

  return (
    <div className={`sas-root ${reviewModal.open ? 'is-reviewing' : ''}`}>
      <aside className="sas-sidebar no-print" aria-label="Navigasi Super Admin">
        <div className="sas-brand">
          <GkjLogo size={38} />
          <div>
            <strong>GKJ KOTAGEDE</strong>
            <span>Master Data Jemaat</span>
          </div>
        </div>
        <nav className="sas-nav">
          <button type="button" className={`sas-nav-btn ${activeMenu === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveMenu('dashboard')}>
            <span>Rekap &amp; Grafik</span><small>5</small>
          </button>
          <button type="button" className={`sas-nav-btn ${activeMenu === 'daftar' ? 'active' : ''}`} onClick={() => setActiveMenu('daftar')}>
            <span>Data Jemaat</span><small>{scopedData.members.length}</small>
          </button>
          <button type="button" className={`sas-nav-btn ${activeMenu === 'keluarga' ? 'active' : ''}`} onClick={() => setActiveMenu('keluarga')}>
            <span>Kartu Keluarga</span><small>{scopedData.families.length}</small>
          </button>
          <button type="button" className={`sas-nav-btn ${activeMenu === 'roles' ? 'active' : ''}`} onClick={() => setActiveMenu('roles')}>
            <span>Kelola Jemaat &amp; Role</span><small>RBAC</small>
          </button>

          <div className="sas-nav-divider">Kelola Form &amp; Wilayah</div>

          <button type="button" className={`sas-nav-btn ${activeMenu === 'dropdowns' ? 'active' : ''}`} onClick={() => setActiveMenu('dropdowns')}>
            <span>Kelola Dropdown</span><small>+</small>
          </button>
          <button type="button" className={`sas-nav-btn ${activeMenu === 'wilayah' ? 'active' : ''}`} onClick={() => setActiveMenu('wilayah')}>
            <span>Kelola Wilayah</span><small>{wilayahOptions.length}</small>
          </button>
        </nav>
        <div className="sas-sidebar-note">
          <strong>Akses Master Data</strong>
          <p>Opsi yang dipakai jemaat dikunci dari hapus permanen agar data historis tidak rusak.</p>
        </div>
        <div className="sas-sidebar-footer">
          <span className="sas-email">Super Administrator</span>
          <button
            type="button"
            className="sas-btn-logout"
            onClick={async () => {
              localStorage.removeItem('dummyUserSession');
              localStorage.removeItem('jemaatSession');
              localStorage.removeItem(STORAGE_KEYS.localRoles);
              localStorage.removeItem(STORAGE_KEYS.roleLogs);
              await supabase.auth.signOut().catch(() => { });
              navigate('/login', { replace: true });
            }}
          >
            Keluar
          </button>
        </div>
      </aside>

      <div className="sas-main-wrap">
        <header className="sas-topbar no-print">
          <div>
            <span className="sas-kicker">Portal Eksekutif Master Data Gereja</span>
            <h1>
              {activeMenu === 'dashboard' && 'Rekap & Grafik Lintas Wilayah'}
              {activeMenu === 'daftar' && 'Master Data Jemaat'}
              {activeMenu === 'keluarga' && 'Kartu Keluarga Lintas Wilayah'}
              {activeMenu === 'roles' && 'Kelola Data Jemaat & Ubah Role'}
              {activeMenu === 'dropdowns' && 'Kelola Opsi Dropdown (Tambah Data)'}
              {activeMenu === 'wilayah' && 'Kelola Wilayah'}
            </h1>
          </div>
          <span className="sas-status-pill">Aktif · {exportYear}</span>
        </header>

        <main className="sas-container no-print">
          <GroupedExportBar
            year={exportYear}
            onYearChange={setExportYear}
            wilayahFilter={exportWilayah}
            onWilayahChange={setExportWilayah}
            wilayahOptions={wilayahOptions}
            preset={exportPreset}
            onPresetChange={setExportPreset}
            maskIds={maskIds}
            onMaskIdsChange={setMaskIds}
            onOpenDocReview={(mode) => setReviewModal({ open: true, mode })}
            onExportExcel={handleExportExcel}
            onExportCSV={handleExportCSV}
          />

          {loading ? (
            <p className="sas-empty">Memuat data dari Supabase...</p>
          ) : (
            <>
              {activeMenu === 'dashboard' && (
                <StatistikJemaat
                  members={scopedData.members}
                  families={scopedData.families}
                  wilayahOptions={wilayahOptions}
                  wilayahLabel={activeWilayahLabel}
                  onNotify={showToast}
                />
              )}
              {activeMenu === 'daftar' && (
                <DaftarJemaatView
                  data={scopedData}
                  wilayahOptions={wilayahOptions}
                  maskIds={maskIds}
                  onAddJemaat={() => {
                    setEditingMember(null);
                    setDefaultKkForModal({ no_kk: '', id_wil: '' });
                    setFormModalOpen(true);
                  }}
                  onViewJemaat={(m) => setViewingMember(m)}
                  onEditJemaat={(m) => { setEditingMember(m); setFormModalOpen(true); }}
                  onDeleteJemaat={(m) => setDeletingMember(m)}
                />
              )}
              {activeMenu === 'keluarga' && (
                <DataKeluargaView
                  data={scopedData}
                  maskIds={maskIds}
                  onNotifyError={(msg) => showToast(msg, 'error')}
                  onAddFamily={async (fam) => {
                    const row = pickAllowed(fam, FAMILY_ALLOWED_COLS);
                    const { error } = await supabase.from(TABLES.families).insert(row);
                    if (error) throw error;
                    await fetchMasterData();
                    showToast(`KK ${fam.no_kk} ditambahkan.`);
                  }}
                  onUpdateFamily={async (noKk, fam) => {
                    const row = pickAllowed(fam, FAMILY_ALLOWED_COLS);
                    const { error } = await supabase.from(TABLES.families).update(row).eq('no_kk', noKk);
                    if (error) throw error;
                    await fetchMasterData();
                    showToast(`KK ${noKk} diperbarui.`);
                  }}
                  onDeleteFamily={async (noKk) => {
                    const { error } = await supabase.from(TABLES.families).delete().eq('no_kk', noKk);
                    if (error) throw error;
                    await fetchMasterData();
                    showToast(`KK ${noKk} dihapus.`);
                  }}
                  onAddMemberToKk={(fam) => {
                    setEditingMember(null);
                    setDefaultKkForModal({ no_kk: fam.no_kk, id_wil: fam.id_wil || '' });
                    setFormModalOpen(true);
                  }}
                  onViewMember={(m) => setViewingMember(m)}
                />
              )}
              {activeMenu === 'roles' && (
                <KelolaRoleView
                  members={data.members}
                  wilayahOptions={wilayahOptions}
                  onNotify={showToast}
                />
              )}
              {activeMenu === 'dropdowns' && (
                <KelolaDropdownView
                  dropdownOptions={dropdownOptions}
                  members={data.members}
                  onAddOption={handleAddDropdownOption}
                  onRenameOption={handleRenameDropdownOption}
                  onToggleOption={handleToggleDropdownOption}
                  onDeleteOption={handleDeleteDropdownOption}
                />
              )}
              {activeMenu === 'wilayah' && (
                <KelolaWilayahView
                  wilayahOptions={wilayahOptions}
                  members={data.members}
                  onAddRegion={async (newRegion) => {
                    const { error } = await supabase
                      .from(TABLES.wilayah)
                      .insert({ id_wil: newRegion.id_wil, nama_wilayah: newRegion.nama_wilayah });
                    if (error) {
                      setWilayahOptions((prev) => mergeWilayahList([...prev, newRegion], DEFAULT_WILAYAH_1_TO_6));
                      showToast('Wilayah ditambahkan di state lokal (cek izin insert tabel wilayah di Supabase).', 'error');
                      return;
                    }
                    await fetchMasterData();
                    showToast(`Wilayah ${newRegion.nama_wilayah} ditambahkan.`);
                  }}
                  onToggleRegion={async (region) => {
                    const nextActive = region.is_active === false;
                    setWilayahOptions((prev) =>
                      prev.map((w) => (w.id_wil === region.id_wil ? { ...w, is_active: nextActive } : w))
                    );
                    await supabase
                      .from(TABLES.wilayah)
                      .update({ is_active: nextActive })
                      .eq('id_wil', region.id_wil)
                      .then(() => null, () => null);
                    showToast(`Status ${region.nama_wilayah} diubah ke ${nextActive ? 'Aktif' : 'Nonaktif'}.`);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      <ReportReviewModal
        isOpen={reviewModal.open}
        mode={reviewModal.mode}
        onModeChange={(mode) => setReviewModal((m) => ({ ...m, mode }))}
        onClose={() => setReviewModal((m) => ({ ...m, open: false }))}
        onConfirmPrintPDF={handleConfirmPrintPDF}
        onConfirmDownloadDocs={handleConfirmDownloadDocs}
        year={exportYear}
        wilayahFilter={activeWilayahLabel}
        preset={exportPreset}
        maskIds={maskIds}
        stats={stats}
        rekapRows={rekapRows}
        rekapTotals={rekapTotals}
        conclusions={conclusions}
        recordedNotes={recordedNotes}
        onRecordedNotesChange={setRecordedNotes}
      />

      {formModalOpen && (
        <JemaatFormModal
          key={editingMember?.nik || `new-${defaultKkForModal.no_kk}-${defaultKkForModal.id_wil}`}
          isOpen={formModalOpen}
          initialData={editingMember}
          defaultNoKk={defaultKkForModal.no_kk}
          defaultIdWil={defaultKkForModal.id_wil}
          families={data.families}
          existingMembers={data.members}
          wilayahOptions={wilayahOptions}
          dropdownOptions={dropdownOptions}
          onClose={() => { setFormModalOpen(false); setEditingMember(null); }}
          onSave={handleSaveJemaat}
          onNotifyError={(msg) => showToast(msg, 'error')}
        />
      )}

      <MemberDetailModal
        member={viewingMember}
        families={data.families}
        maskIds={maskIds}
        onClose={() => setViewingMember(null)}
        onEditMember={(m) => { setEditingMember(m); setFormModalOpen(true); }}
        onNotify={showToast}
      />

      {deletingMember && (
        <div className="sas-modal-backdrop" onClick={() => setDeletingMember(null)}>
          <div className="sas-modal-card" onClick={(e) => e.stopPropagation()}>
            <header className="sas-modal-head"><h3>Konfirmasi Hapus Data</h3><button type="button" onClick={() => setDeletingMember(null)}>x</button></header>
            <div className="sas-modal-body">
              <p>Hapus <strong>{deletingMember.nama_lengkap}</strong> (NIK: {maskIds ? maskId(deletingMember.nik) : deletingMember.nik})?</p>
            </div>
            <footer className="sas-modal-foot">
              <button type="button" className="sas-btn-ghost" onClick={() => setDeletingMember(null)}>Batal</button>
              <button
                type="button"
                className="sas-btn-danger-solid"
                onClick={async () => {
                  const targetNik = deletingMember.nik;
                  const targetPath = deletingMember.foto_path || deletingMember.foto_url;

                  const childDeletes = await Promise.all([
                    supabase.from(TABLES.gerejawi).delete().eq('nik', targetNik),
                    supabase.from(TABLES.pendidikan).delete().eq('nik', targetNik),
                    supabase.from(TABLES.pekerjaan).delete().eq('nik', targetNik),
                  ]);

                  const childErr = childDeletes.find((r) => r.error)?.error;
                  if (childErr) {
                    showToast(`Gagal menghapus data anak: ${childErr.message}`, 'error');
                    return;
                  }

                  const { error } = await supabase.from(TABLES.members).delete().eq('nik', targetNik);
                  if (error) {
                    showToast(error.message, 'error');
                    return;
                  }

                  if (targetPath) await removeJemaatPhoto(targetPath);
                  await fetchMasterData();
                  showToast(`Data ${deletingMember.nama_lengkap} dihapus.`);
                  setDeletingMember(null);
                }}
              >
                Ya, Hapus
              </button>
            </footer>
          </div>
        </div>
      )}

      {toast && <div className={`sas-toast ${toast.type === 'error' ? 'is-error' : ''}`}>{toast.message}</div>}
    </div>
  );
}
