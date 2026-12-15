/** All explanations shown behind an "i" button. Keep each to two sentences. */
export const HINTS = {
  startYm: 'Isi untuk menampilkan nama bulan dan tahun di tabel angsuran, dan menandai posisi Anda bulan ini.',
  plafon: 'Jumlah yang dipinjam dari bank: harga properti dikurangi uang muka.',
  schemes: (
    <span className="block space-y-1">
      <span className="block">
        <strong>Fixed penuh:</strong> satu bunga tetap sampai lunas.
      </span>
      <span className="block">
        <strong>Fixed + Floating:</strong> bunga tetap di awal, lalu floating.
      </span>
      <span className="block">
        <strong>Fixed berjenjang:</strong> beberapa jenjang bunga tetap dengan panjang bebas.
      </span>
      <span className="block">
        <strong>Berjenjang + Floating:</strong> beberapa jenjang tetap, lalu floating.
      </span>
    </span>
  ),
  scenarios:
    'Bayar ekstra untuk mengurangi sisa pokok, atau pindah ke bank lain dengan bunga baru (take over). Bandingkan sampai 4 skenario.',
  mode: 'Kurangi angsuran: tenor tetap, angsuran berikutnya lebih kecil. Percepat tenor: angsuran kurang lebih sama, pinjaman lunas lebih cepat.',
  prepayFee:
    'Dibayar di luar jumlah ekstra. Contoh: ekstra Rp100 jt dengan biaya 2% berarti uang keluar Rp102 jt, dan sisa pokok berkurang Rp100 jt.',
  takeOver: 'Bank baru melunasi sisa pokok di bank lama, lalu Anda mengangsur ke bank baru dengan bunga dan tenor baru.',
  oldPenalty: 'Persen dari sisa pokok di bank lama saat take over.',
  provisi: 'Persen dari pinjaman baru, dibayar ke bank baru.',
  otherCosts: 'Misalnya admin, appraisal, notaris/APHT, dan asuransi.',
  cashDown: 'Uang sendiri untuk menutup sebagian sisa pokok, sehingga pinjaman baru lebih kecil.',
  cashOut: 'Pembayaran ekstra + uang tunai saat take over + biaya yang dibayar tunai.',
  totalFee: 'Biaya pelunasan dipercepat + semua biaya take over.',
  netSaving: 'Bunga dihemat dikurangi biaya.',
  installmentAfter: 'Angsuran di bulan setelah pembayaran ekstra atau take over yang pertama.',
  totalPaid: 'Semua angsuran + pembayaran ekstra + biaya.',
  closingBalance: 'Sisa pinjaman setelah angsuran bulan itu dibayar. Setelah take over, ini pinjaman di bank baru.',
  cumulative: 'Jumlah dari bulan 1 sampai bulan ini, termasuk pembayaran ekstra dan biaya.',
  subtotal: 'Hanya menjumlahkan bulan-bulan di periode ini.',
};
