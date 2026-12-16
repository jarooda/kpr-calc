package com.jldevstudio.kpr.app.ui

/** Explanations behind the "i" buttons. Same texts as web/src/hints.tsx. */
object Hints {
    const val START_MONTH = "Isi untuk menampilkan nama bulan dan tahun di tabel angsuran, dan menandai posisi Anda bulan ini."
    const val SCHEMES = "Fixed penuh: satu bunga tetap sampai lunas.\n\n" +
        "Fixed + Floating: bunga tetap di awal, lalu floating.\n\n" +
        "Fixed berjenjang: beberapa jenjang bunga tetap dengan panjang bebas.\n\n" +
        "Berjenjang + Floating: beberapa jenjang tetap, lalu floating."
    const val SCENARIOS = "Bayar ekstra untuk mengurangi sisa pokok, atau pindah ke bank lain dengan bunga baru (take over). Bandingkan sampai 4 skenario."
    const val MODE = "Kurangi angsuran: tenor tetap, angsuran berikutnya lebih kecil.\n\nPercepat tenor: angsuran kurang lebih sama, pinjaman lunas lebih cepat."
    const val FEE = "Dibayar di luar jumlah ekstra. Contoh: ekstra Rp100 jt dengan biaya 2% berarti uang keluar Rp102 jt, dan sisa pokok berkurang Rp100 jt."
    const val TAKE_OVER = "Bank baru melunasi sisa pokok di bank lama, lalu Anda mengangsur ke bank baru dengan bunga dan tenor baru."
    const val TAKE_OVER_COSTS = "Penalti: persen dari sisa pokok di bank lama saat take over.\n\n" +
        "Provisi: persen dari pinjaman baru, dibayar ke bank baru.\n\n" +
        "Biaya lain: misalnya admin, appraisal, notaris/APHT, dan asuransi.\n\n" +
        "Uang tunai: uang sendiri untuk menutup sebagian sisa pokok, sehingga pinjaman baru lebih kecil."
    const val COMPARISON = "Uang keluar tambahan: pembayaran ekstra + uang tunai saat take over + biaya yang dibayar tunai.\n\n" +
        "Biaya: biaya pelunasan dipercepat + semua biaya take over.\n\n" +
        "Hemat bersih: bunga dihemat dikurangi biaya.\n\n" +
        "Angsuran setelahnya: angsuran di bulan setelah pembayaran ekstra atau take over yang pertama."
    const val TABLE = "Sisa pokok adalah sisa pinjaman setelah angsuran bulan itu dibayar. Setelah take over, ini pinjaman di bank baru.\n\n" +
        "Total dibayar menjumlahkan bulan 1 sampai bulan itu, termasuk pembayaran ekstra dan biaya."
}
