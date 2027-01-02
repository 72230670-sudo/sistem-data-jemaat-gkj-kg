export const NAMA_BULAN = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const ALLOWED_WILAYAH_STATUS = ['Aktif', 'Pasif', 'Tidak Aktif', 'Simpatisan'];
export const FOTO_BUCKET = 'jemaat-foto';
export const MAX_FOTO_BYTES = 2 * 1024 * 1024;
export const ALLOWED_FOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const ICON_PATHS = {
    info: 'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
};

export const PHOTO_MIME_TO_EXT = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

export const JEMAAT_TABS = ['Identitas', 'Keluarga', 'Gerejawi', 'Pendidikan, Kerja & Bakat'];
export const EDIT_JEMAAT_TABS = ['Identitas', 'Keluarga & Status', 'Gerejawi'];

export const EMPTY_JEMAAT_FORM = {
    nik: '',
    no_kk: '',
    hubungan_kk: 'Anggota Keluarga',
    nama_lengkap: '',
    jenis_kelamin: 'Laki-laki',
    tmpt_lhr: '',
    tgl_lhr: '',
    gol_darah: '',
    no_hp: '',
    status_jemaat: 'Aktif',
    status_baptis: false,
    tgl_baptis: '',
    status_sidi: false,
    tgl_sidi: '',
    tgl_pernikahan: '',
    pendidikan: '',
    pekerjaan: '',
    bakat_minat: '',
    fotoFile: null,
};

