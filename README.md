# Kalkulator KPR

A web app that calculates installments for an Indonesian mortgage (KPR). It shows what you pay each month, and how much you save by paying extra or moving the loan to another bank.

The interface is in Bahasa Indonesia. Everything runs in the browser; there is no server.

**Live app:** https://kpr.jaluwibowo.id/

## Features

- **Four rate schemes:** fixed, fixed + floating, tiered fixed (_berjenjang_), and tiered + floating. Tiers can have any length and rate.
- **Monthly table:** installment, principal, interest and remaining balance, per rate period or for the whole loan, with CSV export.
- **Current month:** enter the first installment month and the table marks where you are now.
- **Extra payments** (_pelunasan dipercepat_): one-time or recurring, with an optional fee. Choose a lower installment or a shorter tenor.
- **Take over:** move the loan to another bank with its own rates and tenor, including penalty, provision and other costs.
- **Scenario comparison:** up to 4 scenarios side by side, with interest saved, costs and net savings.
- **Saving and sharing:** inputs are saved in your browser, and can be copied as a link.

## Getting started

You need Node.js 22.12 or later (22.x or 24.x).

```bash
cd web
npm install
npm run dev
```

Then open http://localhost:5173. Run all commands below in `web/`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm test` | Run the tests once |
| `npm run test:watch` | Run the tests on every change |
| `npm run typecheck` | Check types only |
| `npm run build` | Check types and build to `web/dist/` |
| `npm run preview` | Serve the built app locally |

## Deployment

GitHub Actions ([ci.yml](.github/workflows/ci.yml)) tests and builds the web app on pushes to `main` and on pull requests, only when something in `web/` or the workflow itself changes. Pushes to `main` are then published to GitHub Pages if everything passes.

`web/dist/` is a static site with relative paths, so it also works on any other static host or in a subfolder.

## How it calculates

Each rate period uses the annuity formula on the remaining balance and remaining months:

```
installment = balance × r / (1 − (1 + r)^−n)      r = annual rate / 12
```

- The installment is recalculated when a new rate period starts, and after an extra payment or take over.
- Amounts are stored as whole sen (Rp × 100) and rounded to 2 decimals. The last installment pays off whatever balance is left.
- Extra payments are applied right after that month's regular installment. The fee is charged on top and does not reduce the balance.
- Net savings = interest saved − fees and take over costs.

The results are estimates. Floating rates are whatever you enter, and banks may round or count interest days differently, so check the final numbers with your bank.

## Privacy

Inputs stay in your browser's local storage. A shared link contains all the loan numbers, so anyone who has it can read them.

The live site uses Cloudflare Web Analytics, which counts visits without cookies. Loan numbers are not sent.

## Project structure

```
web/                     The web app
  src/lib/kpr/           Calculation engine, plain TypeScript without React
  src/components/        App components
  src/components/ui/     JLDS components (generated, see below)
  src/state.ts           App state and how it maps to the engine
  src/persist.ts         Local storage and share links
  src/hints.tsx          All tooltip texts
  tests/                 Vitest tests
  PLAN.md                Design decisions and build phases
android/                 Native Android app (Kotlin, Jetpack Compose)
  PLAN.md                Android plan
```

The web app is built with React, TypeScript, Vite, Tailwind CSS, Recharts and the [JLDS](https://jlds.jaluwibowo.id/llms.txt) design system.

Don't edit files in `web/src/components/ui/`: updating JLDS overwrites them. Put style changes at the end of `web/src/index.css` instead.
