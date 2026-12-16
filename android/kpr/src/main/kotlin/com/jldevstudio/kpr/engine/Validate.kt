package com.jldevstudio.kpr.engine

private fun badPct(v: Double) = !v.isFinite() || v < 0 || v >= 1

fun validateLoan(input: LoanInput): List<String> = buildList {
    val (principal, tenor, segments) = input
    if (!isWhole(principal) || principal <= 0) add("Plafon kredit harus lebih dari 0.")
    if (!isWhole(tenor) || tenor < 1) add("Tenor minimal 1 bulan.")
    if (segments.isEmpty()) add("Minimal harus ada 1 periode bunga.")
    segments.forEachIndexed { i, s ->
        val label = "Jenjang ${i + 1}"
        if (!isWhole(s.months) || s.months < 1) add("$label: lama periode minimal 1 bulan.")
        if (badPct(s.annualRate)) add("$label: suku bunga harus antara 0% dan 100%.")
    }
    val sum = segments.sumOf { it.months }
    if (segments.isNotEmpty() && isWhole(tenor) && sum != tenor) {
        add("Total periode bunga (${plain(sum)} bln) harus sama dengan tenor (${plain(tenor)} bln).")
    }
}

fun validatePrepayments(prepayments: List<Prepayment>, tenorMonths: Int): List<String> {
    val errors = buildList {
        prepayments.forEachIndexed { i, p ->
            val label = "Pelunasan ${i + 1}"
            if (!isWhole(p.month) || p.month < 1 || p.month > tenorMonths) {
                add("$label: bulan harus antara 1 dan $tenorMonths.")
            }
            if (!isWhole(p.amount) || p.amount <= 0) add("$label: jumlah harus lebih dari 0.")
            if (badPct(p.feePct)) add("$label: biaya harus antara 0% dan 100%.")
            p.recurring?.let { (every, until) ->
                if (!isWhole(every) || every < 1) add("$label: interval berulang minimal 1 bulan.")
                if (until != null && (!isWhole(until) || until < p.month)) {
                    add("$label: bulan akhir harus ≥ bulan mulai.")
                }
            }
        }
    }
    if (errors.isNotEmpty()) return errors

    val modes = HashMap<Int, PrepaymentMode>()
    for (p in prepayments) for (month in prepaymentMonths(p, tenorMonths)) {
        val seen = modes.put(month, p.mode)
        if (seen != null && seen != p.mode) {
            return listOf("Bulan ke-$month: dua pelunasan dengan mode berbeda di bulan yang sama.")
        }
    }
    return emptyList()
}

fun validateRefinance(r: Refinance, tenorMonths: Double): List<String> = buildList {
    if (!isWhole(r.month) || r.month < 1 || r.month >= tenorMonths) {
        add("Take over: bulan harus antara 1 dan ${plain(tenorMonths - 1)}.")
    }
    if (!isWhole(r.newTenorMonths) || r.newTenorMonths < 1 || r.newTenorMonths > 600) {
        add("Take over: tenor baru minimal 1 bulan.")
    }
    if (r.segments.isEmpty()) add("Take over: isi skema bunga bank baru.")
    r.segments.forEachIndexed { i, s ->
        if (!isWhole(s.months) || s.months < 1) add("Take over, jenjang ${i + 1}: lama periode minimal 1 bulan.")
        if (badPct(s.annualRate)) add("Take over, jenjang ${i + 1}: suku bunga harus antara 0% dan 100%.")
    }
    val sum = r.segments.sumOf { it.months }
    if (r.segments.isNotEmpty() && isWhole(r.newTenorMonths) && sum != r.newTenorMonths) {
        add("Take over: total periode bunga (${plain(sum)} bln) harus sama dengan tenor baru (${plain(r.newTenorMonths)} bln).")
    }
    if (badPct(r.oldPenaltyPct)) add("Take over: penalti bank lama harus antara 0% dan 100%.")
    if (badPct(r.provisiPct)) add("Take over: provisi harus antara 0% dan 100%.")
    if (!isWhole(r.otherCosts) || r.otherCosts < 0) add("Take over: biaya lain tidak boleh negatif.")
    if (!isWhole(r.cashDown) || r.cashDown < 0) add("Take over: uang tunai tidak boleh negatif.")
}
