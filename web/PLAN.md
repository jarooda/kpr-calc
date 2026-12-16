# Rencana: Kalkulator KPR (Web App)

## 1. Tujuan

A client-side web app (UI in Bahasa Indonesia) that calculates KPR installments the way Indonesian banks do, for 4 interest schemes:

| Skema | Contoh |
|---|---|
| **Fixed penuh** | 8,5% fixed selama 15 tahun |
| **Fixed + Floating** | 5% fixed 3 tahun, lalu floating 11% |
| **Fixed berjenjang** | 3,5% th-1, 5,5% th-2, 7,5% th-3–15 |
| **Berjenjang + Floating** | 2,99% th-1, 4,99% th-2, 6,99% th-3, lalu floating 11% |

Plus a **simulasi pelunasan dipercepat** feature: "kalau saya bayar ekstra Rp X di bulan ke-N, berapa bunga yang saya hemat dan berapa bulan lebih cepat lunas?", with multiple scenarios compared side by side.

Out of scope for v1: upfront cost breakdown (BPHTB, notaris, provisi), DSR/affordability check, comparing different bank offers, flat-rate interest, syariah (akad murabahah/MMQ). The engine design leaves room to add these later.

## 2. Decisions

- **Stack:** React + Vite + TypeScript, fully client-side (no backend). Host on Vercel / Netlify / GitHub Pages.
- **Floating rate:** a single assumed rate entered by the user for the whole floating period.
- **Language:** Bahasa Indonesia, Rp formatting with `Intl.NumberFormat('id-ID')` → `Rp1.500.000.000`.
- **Libraries:** Tailwind CSS (styling), Recharts (charts), Vitest (engine tests). No state library: `useReducer` is enough.

## 3. Core idea: one engine, four presets

All 4 schemes are a **list of rate segments**. The engine knows nothing about "berjenjang" or "floating"; the UI only builds a different list of segments.

```ts
type RateSegment = {
  months: number;        // segment length in months
  annualRate: number;    // e.g. 0.0525 for 5,25%
  kind: 'fixed' | 'floating';
};

type LoanInput = {
  principal: number;     // plafon kredit (harga rumah − DP)
  tenorMonths: number;   // sum of segment months must equal tenor
  segments: RateSegment[];
};
```

| Skema | Segments |
|---|---|
| Fixed penuh | `[{180, 8.5%, fixed}]` |
| Fixed + Floating | `[{36, 5%, fixed}, {144, 11%, floating}]` |
| Fixed berjenjang | `[{36, 4%}, {24, 6%}, {120, 8%}]` (all fixed) |
| Berjenjang + Floating | `[{36, 4%}, {24, 6%}, {60, 8%}, {60, 11%, floating}]` |

### Tier rules (berjenjang)

Tiers are **free-form**: any number of tiers, each with its own length in **months** (not fixed to 12-month steps), any rate, in any order (rates can go up or down). Example, KPR 15 tahun (180 bln):

| Tier | Bulan | Periode | Bunga |
|---|---|---|---|
| 1 | 36 | bln 1–36 | 4% fixed |
| 2 | 24 | bln 37–60 | 6% fixed |
| 3 | 60 | bln 61–120 | 8% fixed |
| 4 | 60 (sisa) | bln 121–180 | floating (e.g. 11%) |

- Each tier is entered as months, with a "tahun" helper (type 3 th → 36 bln). The UI shows the computed month range ("bln 37–60") for each row.
- The **last segment is "sisa tenor"** (auto-filled): the floating period for *Berjenjang + Floating*, or the last fixed tier for *Fixed berjenjang*. The user can also turn auto-fill off and enter it explicitly.
- **Validation:** every tier ≥ 1 month; sum of entered tiers must be < tenor (when a remainder segment exists) or = tenor (when auto-fill is off). Changing the tenor updates the remainder; if the tiers no longer fit, show an error instead of silently cutting them.
- *Fixed + Floating* and *Fixed penuh* are just the 1-tier cases of the same editor, so all 4 schemes share one segment editor.

## 4. Calculation rules (Indonesian bank practice)

1. **Anuitas, monthly rate = annual / 12.**
2. **Re-annuitize at every rate change:** at the start of each segment, installment is recomputed from the *remaining balance*, *remaining months (full tenor)*, and the *new rate*:
   `angsuran = sisaPokok × r / (1 − (1 + r)^−sisaBulan)`
   This is why installments jump when the fixed period ends.
3. **Each month:** `bunga = sisaPokok × r`, `pokok = angsuran − bunga`, `sisaPokok −= pokok`.
4. **Rounding: 2 digits after the comma (sen).** Angsuran, bunga, pokok and sisa pokok are each rounded half-up to 2 decimals every month, e.g. `Rp4.825.108,23`. To avoid floating-point drift, the engine stores money as integer **sen** (Rp × 100) and only formats to `Rp…,xx` for display. The final installment absorbs the leftover sen so the balance ends at exactly 0,00.
5. Rate 0% handled separately (`angsuran = sisaPokok / sisaBulan`) to avoid division by zero.

**Sanity check for tests:** Rp500.000.000, 20 th, 10% → angsuran = **Rp4.825.108,23**/bulan.

## 5. Pelunasan dipercepat (prepayment simulation)

```ts
type Prepayment = {
  month: number;                    // bulan ke-N payment is made
  amount: number;                   // Rp X
  recurring?: { everyMonths: number; until?: number }; // e.g. every 12 months
  mode: 'reduce-tenor' | 'reduce-installment';
  feePct: number;                   // biaya pelunasan, e.g. 0.02 for 2%; default 0
};
```

### Biaya (fee) is paid on top, not taken from the prepayment

Example: prepay **Rp100.000.000** with a **2%** fee:

| | |
|---|---|
| Dibayar ke pokok (reduces sisa pokok) | Rp100.000.000,00 |
| Biaya 2% | Rp2.000.000,00 |
| **Total uang keluar** | **Rp102.000.000,00** |

The full Rp100 jt is deducted from sisa pokok; the Rp2 jt is a cost that does not reduce the loan. The fee is optional (default 0%), and set per scenario.

### Two modes — what the Rp100 jt does

Applied right after that month's regular installment. Then:

- **Kurangi angsuran (reduce installment):** the loan end date stays the same (e.g. still 15 th). The installment is recalculated from the new, lower sisa pokok over the same remaining months, so every later payment is smaller.
- **Percepat tenor (reduce tenor):** the installment stays about the same, and the loan ends earlier (e.g. **15 th → 12 th**). The new remaining tenor is the smallest whole number of months whose installment at the current rate is ≤ the current installment. That becomes the new loan end. Later rate changes (next jenjang, floating) re-annuitize toward this new, shorter end date, not the original one.
- **Pelunasan penuh (full payoff):** a prepayment ≥ sisa pokok closes the loan; the amount is clamped to sisa pokok and the fee is charged on that.

### Output per scenario, compared against the baseline (no prepayment)

| | Baseline | Skenario A (kurangi angsuran) | Skenario B (percepat tenor) |
|---|---|---|---|
| Uang keluar untuk prepay (pokok + biaya) | – | Rp102 jt | Rp102 jt |
| Total bunga | | | |
| Bunga dihemat | – | | |
| Biaya pelunasan | – | Rp2 jt | Rp2 jt |
| **Penghematan bersih** (bunga dihemat − biaya) | – | | |
| Lunas di bulan ke- / tenor baru | 180 (15 th) | 180 (15 th) | e.g. 144 (12 th) |
| Lebih cepat | – | 0 | e.g. 3 th |
| Angsuran setelah prepay | | lower | same |

Up to 4 scenarios, so the same Rp100 jt can be compared in both modes and at different months. Plus a chart of sisa pokok over time with one line per scenario, and an insight line: *"Bayar ekstra Rp100 jt (+ biaya 2% = Rp102 jt) di bulan ke-37: tenor 15 th → 12 th, bunga dihemat Rp…, hemat bersih Rp…"*

## 6. Project structure

```
kpr-calc/
├─ src/
│  ├─ lib/kpr/                # pure TS, no React — fully unit-tested
│  │  ├─ types.ts
│  │  ├─ annuity.ts           # PMT formula, rounding
│  │  ├─ schedule.ts          # buildSchedule(loan, prepayments?) → rows + summary
│  │  ├─ presets.ts           # 4 scheme builders → RateSegment[]
│  │  ├─ prepayment.ts        # scenario runner + comparison vs baseline
│  │  └─ format.ts            # Rp, %, "2 th 3 bln"
│  ├─ components/
│  │  ├─ LoanForm.tsx         # harga rumah, DP (% ⇄ Rp), plafon, tenor
│  │  ├─ SchemePicker.tsx     # 4 tabs/cards for the schemes
│  │  ├─ SegmentEditor.tsx    # add/remove tiers (berjenjang), floating rate
│  │  ├─ SummaryCards.tsx     # angsuran per periode, total bunga, total bayar
│  │  ├─ ScheduleTable.tsx    # tabel angsuran, collapsible per tahun
│  │  ├─ Charts.tsx           # sisa pokok + komposisi pokok/bunga
│  │  └─ PrepaymentPanel.tsx  # scenario builder + comparison table
│  ├─ App.tsx
│  └─ main.tsx
├─ tests/kpr/*.test.ts
└─ index.html
```

## 7. UI flow (single page)

1. **Data Pinjaman:** Harga properti, Uang muka (% or Rp, synced), Plafon (auto), Tenor (tahun).
2. **Skema Bunga:** pick one of 4 cards → segment editor appears: a table of tiers (Bulan · Periode · Bunga %) with "+ Tambah jenjang", remove and reorder buttons, plus the floating rate input when relevant. A timeline bar under the table shows each tier's share of the tenor. Validation as in §3.
3. **Hasil:**
   - Angsuran per jenjang ("Bln 1–36: Rp… · Bln 37–60: Rp… · Bln 61–120: Rp… · Bln 121–180 (floating): Rp…"), highlighting each jump, especially when floating starts.
   - Total bunga, total pembayaran.
   - Charts.
   - **Tabel angsuran per jenjang** (see §7a) and **Cek bulan** lookup.
4. **Simulasi Pelunasan Dipercepat:** add scenarios (bulan, jumlah, sekali/berulang, mode) → comparison table + chart.

## 7a. Tabel angsuran (per jenjang)

One table **per phase (jenjang)**, shown as tabs: `Jenjang 1 (bln 1–36, 4%)` · `Jenjang 2 (bln 37–60, 6%)` · `Jenjang 3 (bln 61–120, 8%)` · `Floating (bln 121–180)` · `Semua`. Each row is one monthly payment:

| Kolom | Isi |
|---|---|
| Bulan ke- | 39 (plus calendar month if a start date is set, e.g. Mar 2030) |
| Angsuran | total paid that month |
| Pokok | principal part of that payment |
| Bunga | interest part of that payment |
| % Bunga | bunga / angsuran (shows how interest-heavy early payments are) |
| Sisa pokok | loan balance **after** this payment |
| Total dibayar | cumulative angsuran from month 1 to this month |
| Total pokok dibayar | cumulative principal |
| Total bunga dibayar | cumulative interest |

- **Phase header:** rate, months, angsuran in this phase, sisa pokok at phase start and end.
- **Phase footer (subtotal):** total angsuran, pokok and bunga paid during this phase only.
- Prepayment rows (when a scenario is active) are shown as a separate highlighted row with the extra amount, the fee, and the total paid that month (angsuran + prepay + biaya).
- Export CSV (the current phase or all phases).

### Cek bulan (month lookup)

An input "Bulan ke-" jumps to that row in the right phase tab, highlights it, and shows a summary card. Example for your 36/24/60/60 loan:

> **Setelah bulan ke-38:** sisa pokok Rp…, sudah dibayar Rp… (pokok Rp…, bunga Rp…)
> **Bulan ke-39 (Jenjang 2, 6%):** angsuran Rp… = pokok Rp… + bunga Rp…

"Sisa pokok bulan ke-N" always means the balance **after** that month's payment, so the month N+1 payment is calculated from it. This lookup also feeds the prepayment panel: "kalau saya bayar ekstra di bulan ke-39, sisa pokok saat itu Rp…".

## 7b. Persistence

- Edits are saved to `localStorage`. "Salin tautan" puts the whole simulation in the link after `#`, which browsers do not send to the server.
- Load order: shared link, then saved simulation, then the example. Opening a shared link does not overwrite the visitor's own saved simulation until they edit something.
- Data from links and storage is checked on load (`src/persist.ts`); a broken link shows a message.

## 7c. Take over (refinance)

A scenario can move the loan to a new bank after month N, with or without extra payments:

- The new bank pays off the old balance. The new loan has its own tenor and any of the 4 rate schemes.
- Costs: penalty (% of old balance), provisi (% of new loan), other costs (Rp). Paid in cash, or added to the new loan.
- Optional cash at take over lowers the new loan.
- Net saving = total paid without the scenario − total paid with it.

## 7d. JLDS and tooltips (done)

Goal: descriptions stop taking permanent space. Design direction: JLDS (https://jlds.jaluwibowo.id/llms.txt). Filter: the `antislop-ui` skill.

### Rule: what moves into a tooltip

- **Move:** text that explains a term or a formula. People read it once.
- **Keep visible:** calculated numbers, errors, warnings, and text that changes how you fill in a field.
- **Delete:** text that repeats what the screen already shows.

| Where | Text now | Plan |
|---|---|---|
| Uang muka (DP) | "Isi persen atau rupiah..." | Delete: both fields update each other as you type |
| Bulan angsuran pertama | "Untuk menampilkan bulan kalender..." | Tooltip |
| Plafon kredit | "Harga properti − uang muka." | Tooltip |
| Skema bunga (4 cards, shown again per take over) | One description per card | One tooltip beside the "Skema Bunga" heading explaining all 4. Cards become one line |
| Pelunasan Dipercepat intro | 3-line paragraph | Tooltip beside the card title |
| Mode pelunasan | Description of the chosen mode | One tooltip covering both modes |
| Biaya pelunasan (%) | Explained only in the intro | Tooltip with the Rp100 jt + 2% = Rp102 jt example |
| Berulang, "sampai bln" | "(kosong = sampai lunas)" | Keep, as the field's placeholder "lunas" |
| Biaya lain | "(admin, appraisal, notaris/APHT, asuransi)" | Tooltip |
| Uang tunai saat take over | "(mengurangi pinjaman baru)" | Tooltip |
| Penalti, Provisi | No explanation today | Add tooltip: what the % is taken from |
| Comparison table | 5 small formula lines under row labels | Tooltip beside each label |
| Payment table footer | 2 to 3 sentences | Tooltips on the "Sisa pokok" and "Total ..." column headers. The take over note stays in its row |
| Chart caption | "Tahun ke- pinjaman. Angka lengkap..." | Delete second sentence, put "Tahun ke-" on the axis |
| Balance, fee and take over cost lines | Calculated numbers | Keep |
| Header | "Isian tersimpan di browser ini." | Keep: it is about privacy |

### Component: `InfoTip`

A small "i" button beside the label: `<InfoTip label="Plafon kredit">...</InfoTip>`.

- JLDS `Tooltip` is switched off on touch screens, so a tooltip alone would hide this text on phones. `InfoTip` uses JLDS `Tooltip` on hover/focus where hover exists, and JLDS `Popover` on tap where it does not (a bottom sheet under 600 px). Same text in both.
- JLDS `Tooltip` keeps text on one line. `InfoTip` wraps its content at 260 px. This is done in `InfoTip`, not in the JLDS files, because `jlds update` overwrites those.
- JLDS `Tooltip` has no Escape handling and no link between trigger and text for screen readers. `InfoTip` adds both (`aria-describedby`).
- It is a real `<button>` named "Penjelasan: Plafon kredit", with a visible focus ring and a 44 px tap area around a 16 px icon.
- It sits next to a `<label>`, never inside one, so tapping it does not focus the field or toggle a checkbox.
- Limit: two sentences per tooltip, except the 4-scheme one. No em dashes in UI text.

### Steps

| # | Step | Done when |
|---|---|---|
| 8a | `npx @jarooda/jlds init`, then `add tooltip popover` | App builds. Screenshots before/after compared |
| 8b | `InfoTip`, all text in one file (`src/hints.tsx`) | Works with mouse, keyboard (Tab, Escape) and tap at 375 px |
| 8c | Apply the table above | No explanatory paragraph left outside the "keep" rows |
| 8d | Move controls to JLDS: Button, IconButton, Checkbox, Select, Tabs, Card, Field, Stat, Alert | Same behaviour, 111 tests still pass |
| 8e | antislop check (below) | Each item fixed or has a written reason |

Own code that stays: `NumberInput` (Indonesian format "1.500.000" and "6,99") and the Recharts charts (phase lines, stacked bars). They only get JLDS tokens.

### Risks

- **Tailwind v4 and JLDS share token names** (`--text-sm`, `--radius-md`, `--shadow-sm`, `--font-sans`). After `init`, existing classes change size: `text-sm` 14 to 13 px, `text-base` 16 to 14 px, `rounded-md` 6 to 8 px. Accepted, since JLDS is the direction, but inputs must stay at 16 px on phones or iOS zooms in on focus.
- `--text-tertiary` (#8a948f) is too light for small text on white. Overridden to #65706a in `src/index.css`.
- `init` loads Geist from Google Fonts. Replaced by the bundled `@fontsource-variable/geist`, so visits are not sent to Google.
- JLDS styles win over Tailwind classes (they are outside Tailwind's layers). To override one, set it on a wrapper, use a `!` class, or add a rule at the end of `src/index.css`. Never edit `src/components/ui`: `jlds update` overwrites it.

### antislop findings in the current UI

- Nested boxes: in the take over editor, a bordered card holds a violet box, which holds a white box, which holds bordered cards. Flatten to one container.
- Colored 4 px top stripe on scenario cards: keep. It matches the scenario's color in the chart and comparison table.
- Too many colors: emerald, violet, amber, red, plus 4 scenario colors. Drop violet and use the neutral surface for take over.
- Uppercase, wide-spaced section labels: change to normal case.
- Small grey `slate-400` text is below the 4.5:1 contrast minimum. Most of it moves into tooltips, the rest gets darker.
- "★ terbaik": replace the star with a JLDS Badge, "Paling hemat".
- Tier buttons (up, down, delete) are smaller than 44 px on phones.

## 8. Build phases

| # | Phase | Done when |
|---|---|---|
| 1 | Scaffold Vite + React + TS + Tailwind + Vitest | `npm run dev` and `npm test` work |
| 2 | Engine: annuity, schedule, presets | Tests pass for all 4 schemes, including the Rp4.825.108,23 check (2-decimal rounding), balance ends at 0, re-annuitization at rate changes, and uneven tiers (36/24/60/60 bln over 15 th), decreasing rates, many tiers, 1-month tiers, invalid sums rejected |
| 3 | Engine: prepayment + comparison | Tests: reduce-tenor vs reduce-installment, 2% fee paid on top (Rp100 jt → Rp102 jt out, Rp100 jt off sisa pokok), new tenor re-annuitizes later tiers to the shortened end, recurring, full payoff, prepay > balance clamped |
| 4 | UI: form, scheme picker, segment editor, summary | All 4 schemes usable end to end |
| 5 | UI: per-phase schedule table, Cek bulan lookup, charts, CSV export | Month 38/39 lookup matches the engine; phase subtotals add up to the grand total |
| 6 | UI: prepayment panel + comparison | Up to 4 scenarios vs baseline |
| 7 | Polish: mobile layout, saved inputs and share links, charts loaded separately | Done. Deploying is still open: upload `dist/` to any static host |
| 8 | JLDS and tooltips (§7d) | Done |

## 9. Open points (sensible defaults chosen; easy to change)

- Prepayment fee: optional % per scenario (default 0%), paid on top of the prepaid amount. No separate fixed vs floating fee rules in v1.
- Prepayment applied *after* that month's regular installment.
- No validation against real bank products; rates are user input.
