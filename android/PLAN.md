# Plan: Kalkulator KPR for Android

Native Android version of the web app in this repo. Calculation rules and product decisions are in [../web/PLAN.md](../web/PLAN.md); this file covers only what is different on Android.

## 1. Goal

A small, native KPR calculator in Bahasa Indonesia that works offline and needs no login. It is free, with one banner ad.

| Item | Value |
|---|---|
| Play Store title (max 30) | `Kalkulator KPR Offline` |
| Launcher name | `Kalkulator KPR` |
| Short description (max 80) | `Hitung cicilan KPR fixed, floating, berjenjang & take over. Tanpa login.` |
| App ID (permanent after publishing) | `com.jldevstudio.kpr` (developer name JL Dev Studio) |
| Price | Free, with ads |

**What sets it apart:** tiered rates (_berjenjang_), take over, extra payments, and up to 4 scenarios side by side.

### First release (v1, MVP)

- All 4 rate schemes, with the same tier editor rules as the web app
- Installment per rate period, total interest, total paid
- Extra payments and take over, up to 4 scenarios, comparison table
- Chart of remaining balance, one line per scenario
- Cek Bulan and the monthly table
- Saved inputs
- One banner ad

### Nice to have (after v1)

- Share links that open in the app, and an install banner on the website (§7)
- CSV export through the Android share menu
- Yearly principal and interest chart
- Native ad after the results (§6)

### Not planned

Accounts, a backend, bank rate listings, loan applications or lead forms. The last two would also change how Google Play classifies the app (§8).

## 2. Stack

| Part | Choice | Why |
|---|---|---|
| Language, UI | Kotlin, Jetpack Compose, Material 3 | Standard native stack |
| Structure | One activity, one `ViewModel`, one immutable `AppState` | Mirrors `web/src/state.ts` |
| Calculator | Pure Kotlin module `:kpr`, no Android imports | Tests run without a device |
| Saved inputs | SharedPreferences, one JSON string | Same JSON format as the web app, so no database and share links can be added later. Smaller than DataStore |
| JSON | `org.json`, built into Android | Adds nothing to the download |
| Theme | Light and dark, following the phone setting | Built in v1; no in-app switch |
| Same results as the website | `web/tests/fixtures/kpr-golden.json`, made by `web/tests/golden.test.ts` and read by `android/kpr` tests | Any difference to the sen fails the build |
| Chart | Compose Canvas | No chart library |
| Ads | Google Mobile Ads SDK and User Messaging Platform (consent) | Used directly, no wrapper |
| Min / target Android | API 26 / at least API 36 | 26 has `java.time` and `java.util.Base64` built in; Google Play requires a target of 36 for new apps |

No Firebase, Hilt, Retrofit, Room or navigation library. Pin exact dependency versions in `gradle/libs.versions.toml`, with no version ranges.

**Size:** the download must be **under 6 MB**, ads included. This is not measured yet.

- Use R8, resource shrinking and an App Bundle. Measure the download size Play Console reports for a typical phone, not the size of the bundle file.
- Measure after phase 3 (no ads) and phase 5 (with ads). The ads SDK is the part we control least, so also measure an empty app with the ads SDK in phase 0.
- Use the system font and vector icons. No bundled fonts, images or full icon library.
- If it goes over, find the largest parts with Android Studio's APK Analyzer and cut those before adding features.

## 3. Project layout

```
kpr-calc/
├─ web/                      # web app
│  └─ tests/fixtures/        # results shared by both calculators (§4)
└─ android/
   ├─ PLAN.md
   ├─ gradle/libs.versions.toml
   ├─ kpr/                   # calculator, pure Kotlin
   └─ app/
      ├─ state/              # AppState, actions, validation, saved inputs
      ├─ ui/hitung/
      ├─ ui/pelunasan/
      ├─ ui/tabel/
      ├─ ui/common/          # number field, chart, theme
      └─ ads/                # the only package that uses the ads SDK
```

## 4. Calculator port

**Rule: the app and the website must give the same result to the sen.**

### Files

| Web | Kotlin |
|---|---|
| `money.ts`, `annuity.ts`, `schedule.ts` | `:kpr` |
| `prepayment.ts`, `refinance.ts`, `compare.ts`, `validate.ts`, `presets.ts` | `:kpr` |
| `format.ts`, `numberText.ts` | `:kpr` |
| `state.ts` | `app/state` |
| `persist.ts` (saved inputs only; the link part comes with §7) | `app/state` |
| `report.ts` (CSV, yearly totals) | Later |

### Where Kotlin can differ from JavaScript

| Topic | Rule |
|---|---|
| Money | `Long` sen. Rates and intermediate results are `Double`. |
| `roundHalfUp` | JavaScript first does `toPrecision(15)`. Use `BigDecimal(x).round(MathContext(15, RoundingMode.HALF_UP))`, then `floor(x + 0.5)`. Use the `BigDecimal(x)` constructor, not `BigDecimal.valueOf(x)`, which goes through a shortened decimal string. |
| `Math.round` (down payment, tenor) | Use `floor(x + 0.5)`. Kotlin's `round()` rounds halves to the nearest even number. |
| Power function | `Math.pow` and Kotlin's `pow` may differ in the last bit. The 15-digit step should hide this; the shared results below must prove it. |
| Order of operations | Copy each formula as written. `balance * (rate / 12)` and `balance * rate / 12` can round differently. |
| Empty fields | `NaN` in TypeScript, `null` in JSON. Use `Double?` in state and JSON. |
| Whole-number fields | Months may be stored as `12.5`. Read as `Double`, then validate, so the same error appears as on the web. |
| Number and month formatting | Always Indonesian, whatever the phone language. Use a fixed list of month names, because Android versions may abbreviate them differently. |

### Shared results

1. A Vitest test runs a fixed list of cases through the TypeScript calculator and compares them with `web/tests/fixtures/kpr-golden.json`. It fails if a calculation change was not recorded there.
2. The Kotlin tests read the same file and compare every row, phase and total.
3. The same Kotlin check also runs once on an emulator or phone, because its math library can differ from the one on a computer.

Cases to include:

- All 4 schemes, automatic and manual last period, 36/24/60/60 tiers, falling rates, 1-month tiers, 0% rate
- Rp500.000.000, 20 years, 10% → Rp4.825.108,23 per month
- Both extra payment modes, one-time and recurring, fee on top, two payments in one month, full payoff
- Take over with costs in cash and added to the loan, with cash down, and combined with extra payments
- Tenor of 1 and 35 years, and a very large price
- Invalid input, comparing the exact error messages
- A few hundred generated cases from a fixed seed

Also port the existing Vitest cases for the ported files.

## 5. Screens

Three tabs, sharing one state. Material 3 in light theme, using the web app's green (`#157053`).

| Tab | Content |
|---|---|
| **Hitung** | Price, down payment (% or Rp), tenor, first month · rate scheme and tiers · results |
| **Pelunasan** | Scenarios with extra payments and/or take over · comparison · balance chart |
| **Tabel** | Scenario picker · Cek Bulan · monthly table by rate period |

- **Results stay visible:** on Hitung, a summary of the first installment and total interest stays in view while editing.
- **Table on a phone:** show month, installment, principal, interest and balance. Tapping a row opens the rest (interest share, cumulative totals, extra payment, fee).
- **Invalid input:** list the errors in place of results on Hitung. The other tabs point back to Hitung.
- **Explanations:** reuse the texts in `web/src/hints.tsx`, opened from an "i" button as a bottom sheet.
- **Number fields:** thousands separators while typing; accept pasted text such as `Rp1.500.000`.
- **Reset:** with "Urungkan" (undo), as on the web.
- **System behavior:** edge-to-edge layout, system back button, rotation, large text and TalkBack all work.
- **Disclaimer:** "Hasil hitungan adalah estimasi. Angka akhir mengikuti perhitungan bank Anda."

## 6. Ads

### v1: one standard banner (320 × 50)

```
┌──────────────────────────┐
│ Tab content (scrolls)    │
│                          │
├──────────────────────────┤
│ Banner                   │
├──────────────────────────┤  clear gap
│ Hitung  Pelunasan  Tabel │
└──────────────────────────┘
```

- One banner shared by all tabs. Switching tabs does not load a new ad.
- It sits below the content and never covers it. Reserve its height before loading so nothing jumps.
- Leave a visible gap above the tab bar to avoid accidental taps.
- Hide it while the keyboard is open. Give the space back when offline or when no ad loads.
- Start ads after the first screen is drawn, and only once the consent SDK allows it. The calculator never waits for ads.
- Debug builds always use Google's test ad IDs. Real IDs are used only in release builds. Never tap your own live ads.
- In AdMob, block sensitive categories such as high-interest loans (_pinjol_) and gambling.

### Later: one native ad

After the results on Hitung, clearly labelled as an ad. Add it only if v1 retention is healthy.

### Not used

Full-screen ads, app-open ads, ads between table rows, ads near input fields. The app has no natural break for a full-screen ad.

## 7. Share links (nice to have, not in v1)

Nothing here blocks the first release. v1 only has to save inputs in the same JSON format as `web/src/persist.ts`. Until this is built, shared links open the website as they do today.

The app will use the existing link format: `https://kpr.jaluwibowo.id/#s=<data>`. Links already shared keep working.

| Who opens it | Result |
|---|---|
| Android with the app | The app opens the simulation |
| Android without the app | The website shows the simulation, with a "Buka di aplikasi" banner to the Play Store |
| iPhone or computer | The website shows the simulation, no banner |

The website does not redirect to the Play Store by itself. That would hide the shared result and leave iPhone users stuck.

### App

- Android App Links: an `autoVerify` intent filter for `https://kpr.jaluwibowo.id`. All links to that host open the app, because the part after `#` cannot be filtered on older Android versions.
- Handle links both when the app starts and when it is already open.
- Same rules as `web/src/persist.ts`: version check, maximum link length, row limits, and a message for broken links.
- Opening a link does not overwrite the user's saved simulation until they edit something.
- "Bagikan" opens the Android share menu, with the note that anyone who has the link can see the numbers.
- Tests: links made on the web open in Kotlin, and links made in Kotlin open on the web.

### Website

- Add `web/public/.well-known/assetlinks.json` with the app ID and the **Play App Signing** SHA-256 fingerprint from Play Console. The upload key's fingerprint alone is not enough for the Play Store version.
- Check that GitHub Pages serves the file. `upload-pages-artifact` can skip names that start with a dot, so `ci.yml` may need a change.
- Add the install banner only after the Play Store page is live.

### Known limits

- After installing from the banner, the user must tap the original link again. Passing the simulation through the Play Store would send loan numbers to Google, so we don't.
- Some in-app browsers stay on the website. The simulation still works there.

## 8. Privacy and Play Store

**Promise: loan numbers are never sent to us or to the ad network.** In v1 they never leave the phone. With share links (§7), they leave only when the user shares one.

- Set `allowBackup="false"`. Otherwise Android may copy saved inputs to the user's Google account backup.
- No analytics in v1. Use Play Console and AdMob reports.
- "Offline" means the calculator works without internet. The app still has the internet permission, for ads only.

### Before publishing

- [ ] Play Console developer account. Personal accounts created after 13 November 2023 need a closed test with [at least 12 testers opted in for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en). Recruit about 20.
- [ ] AdMob account, app and banner unit
- [ ] Privacy policy page that covers the ads SDK
- [ ] Data safety form, including what the ads SDK collects
- [ ] "Contains ads" and advertising ID declarations
- [ ] [Financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271?hl=en), required for every app. Google's [Financial Services policy](https://support.google.com/googleplay/android-developer/answer/9876821?hl=en) mentions loan calculators, so read it, including the Indonesia section, before answering.
- [ ] Store listing says clearly that the app does not offer or arrange loans
- [ ] `app-ads.txt` at the root of the developer website listed in Play Console
- [ ] [Target API level](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) checked again before upload
- [ ] Upload key backed up outside this repo. Never commit keys or passwords.
- [ ] Icon, feature graphic and phone screenshots

## 9. Build phases

| # | Phase | Done when |
|---|---|---|
| 0 | Setup: Android Studio, SDK, empty project in `android/` | Empty app runs on a phone or emulator; its size with the ads SDK is known |
| 1 | Calculator port and shared results (§4) | Kotlin matches the TypeScript results exactly, on computer and on Android |
| 2 | State, validation, saved inputs | Inputs survive a restart; JSON saved by the web app loads correctly in a test |
| 3 | Hitung and Tabel | All 4 schemes usable; size measured |
| 4 | Pelunasan: scenarios, comparison, chart | Same numbers as the website for the example loan |
| 5 | Ads and consent | Test banner works; app works normally offline and without consent; download under 6 MB |
| 6 | Store preparation, closed test | Checklist in §8 done; testers have joined |
| 7 | Release v1 | App is live on Google Play |
| Later | Share links and website install banner (§7) | Links work in both directions and open the Play Store version of the app |

Start recruiting testers during phase 3, since the 14 days cannot be shortened.

Add a separate GitHub Actions workflow for Android that runs when `android/` or `web/tests/fixtures/` changes.

## 10. Risks

| Risk | Response |
|---|---|
| App and website drift apart | Shared results file, checked by both test suites |
| Every feature is built twice | Keep v1 to the list in §1 |
| Many similar calculators on the Play Store | Lead the listing with berjenjang, take over and scenarios |
| Low ad income at first | No running costs besides the domain. Decide on more ads from real numbers |
| Play review questions the finance category | Clear "does not offer loans" text; no bank names or logos that suggest a partnership |

## 11. To decide

| Question | Default |
|---|---|
| Is the app ID `com.jldevstudio.kpr` final? | Yes, unless changed before the first upload |
| Where is it available? | Indonesia only at first |
| Is the Play Console account personal or organization? | Personal, so the 12-tester rule may apply |
| Is the Android code public under MIT, like the web app? | Yes, with ad IDs and signing details kept out of the repo |
