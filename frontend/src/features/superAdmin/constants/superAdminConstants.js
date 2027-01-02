export const TABLES = {
    families: 'keluarga',
    members: 'jemaat',
    gerejawi: 'gerejawi',
    pendidikan: 'pendidikan',
    pekerjaan: 'pekerjaan',
    wilayah: 'wilayah',
    dropdowns: 'master_dropdown_options',
    profiles: 'profiles',
};

export const EDGE_FUNCTIONS = {
    provisionRole: 'admin-provision-role',
};

export const STORAGE_KEYS = {
    dropdowns: 'gkjkg_super_admin_dropdowns_v1',
    roleLogs: 'gkjkg_super_admin_role_logs_v1',
    localRoles: 'gkjkg_super_admin_local_roles_v1',
};

export const PHOTO_BUCKET = 'jemaat-foto';
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const PHOTO_MIME_TO_EXT = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

export const MEMBER_ALLOWED_COLS = new Set([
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

export const CHILD_ALLOWED_COLS = {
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

export const FAMILY_ALLOWED_COLS = new Set([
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

export const FORM_STEPS = ['identitas', 'keluarga', 'gerejawi', 'pendidikan_pekerjaan'];

export const NAMA_BULAN_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const HUBUNGAN_KELUARGA_OPTIONS = [
    'Kepala Keluarga',
    'Istri',
    'Anak',
    'Orang Tua',
    'Mertua',
    'Saudara',
    'Famili Lain',
];

export const DEFAULT_WILAYAH_1_TO_6 = [
    { id_wil: 1, nama_wilayah: 'Wilayah 1', is_active: true },
    { id_wil: 2, nama_wilayah: 'Wilayah 2', is_active: true },
    { id_wil: 3, nama_wilayah: 'Wilayah 3', is_active: true },
    { id_wil: 4, nama_wilayah: 'Wilayah 4', is_active: true },
    { id_wil: 5, nama_wilayah: 'Wilayah 5', is_active: true },
    { id_wil: 6, nama_wilayah: 'Wilayah 6', is_active: true },
];

export const DEFAULT_DROPDOWN_OPTIONS = {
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

export const DROPDOWN_CATEGORY_META = {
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

export const ROLE_OPTIONS = ['JEMAAT', 'ADMIN_WILAYAH', 'SUPER_ADMIN'];

export const EMPTY_FAMILY_FORM = {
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