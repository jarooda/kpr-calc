import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Card } from './components/Card';
import { Comparison } from './components/Comparison';
import { LazyCharts } from './components/LazyCharts';
import { LoanForm } from './components/LoanForm';
import { MonthLookup } from './components/MonthLookup';
import { ScenarioPanel } from './components/ScenarioPanel';
import { ScheduleTable, type Focus } from './components/ScheduleTable';
import { SchemePicker } from './components/SchemePicker';
import { SegmentEditor } from './components/SegmentEditor';
import { ShareBar } from './components/ShareBar';
import { makeLabeler, SummaryCards } from './components/SummaryCards';
import { Alert } from './components/ui/alert';
import { Toaster } from './components/ui/toast';
import { ViewPicker } from './components/ViewPicker';
import { HINTS } from './hints';
import { fromHash, isShareHash, loadInitial, save } from './persist';
import { derive, deriveScenarios, reducer } from './state';

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, loadInitial);
  const [badLink, setBadLink] = useState(() => isShareHash(window.location.hash) && !fromHash(window.location.hash));

  // Save edits only: opening a shared link must not overwrite the visitor's own saved simulation.
  const loaded = useRef(state);
  useEffect(() => {
    if (state === loaded.current) return;
    loaded.current = state;
    save(state);
    if (isShareHash(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setBadLink(false);
  }, [state]);

  // A shared link pasted into an already open tab only changes the hash.
  useEffect(() => {
    const onHash = () => {
      if (!isShareHash(window.location.hash)) return;
      const shared = fromHash(window.location.hash);
      setBadLink(!shared);
      if (shared) {
        loaded.current = shared;
        dispatch({ type: 'load', state: shared });
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const derived = useMemo(() => derive(state), [state]);
  const [focus, setFocus] = useState<Focus>();
  const outcomes = useMemo(
    () => (derived.ok ? deriveScenarios(state, derived.schedule) : []),
    [derived, state.scenarios],
  );
  const viewed = outcomes.find((o) => o.scenario.id === state.viewScenarioId);
  const viewSchedule = viewed?.ok ? viewed.result.schedule : derived.ok ? derived.schedule : undefined;
  const labelOf = makeLabeler(state.scheme.type, viewed?.ok ? viewed.scenario.refinance?.scheme.type : undefined);
  const viewPicker = (
    <ViewPicker outcomes={outcomes} value={viewed?.ok ? state.viewScenarioId : null} dispatch={dispatch} />
  );

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4 sm:flex-row sm:justify-between">
          <div>
            <h1 className="text-xl font-bold">Kalkulator KPR</h1>
            <p className="text-sm text-muted">
              Simulasi angsuran fixed, floating, dan berjenjang ala bank di Indonesia. Isian tersimpan di browser ini.
            </p>
          </div>
          <ShareBar state={state} onLoad={(s) => dispatch({ type: 'load', state: s })} />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-3 py-6 sm:px-4">
        {badLink && (
          <Alert tone="warning" role="alert">
            Tautan simulasi tidak bisa dibaca, mungkin terpotong saat disalin. Yang tampil adalah simulasi Anda sendiri atau contoh awal.
          </Alert>
        )}
        <LoanForm state={state} dispatch={dispatch} plafonRp={derived.plafonRp} />

        <Card title="Skema Bunga" step={2} info={HINTS.schemes}>
          <div className="space-y-5">
            <SchemePicker value={state.scheme.type} dispatch={dispatch} />
            <SegmentEditor scheme={state.scheme} dispatch={dispatch} tenorMonths={derived.tenorMonths} />
          </div>
        </Card>

        <Card title="Hasil" step={3}>
          {derived.ok ? (
            <div className="space-y-6">
              <SummaryCards schedule={derived.schedule} scheme={state.scheme.type} />
              <LazyCharts schedule={derived.schedule} scheme={state.scheme.type} />
            </div>
          ) : (
            <Alert tone="danger" role="alert" title="Periksa kembali isian">
              <ul className="list-disc pl-4">
                {derived.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Alert>
          )}
        </Card>

        {derived.ok && viewSchedule && (
          <>
            <Card title="Pelunasan Dipercepat" step={4} info={HINTS.scenarios}>
              <div className="space-y-6">
                <ScenarioPanel outcomes={outcomes} baseline={derived.schedule} dispatch={dispatch} />
                <Comparison baseline={derived.schedule} outcomes={outcomes} />
              </div>
            </Card>

            <Card title="Cek Bulan" step={5} aside={viewPicker}>
              <MonthLookup
                schedule={viewSchedule}
                labelOf={labelOf}
                startYm={state.startYm}
                onShowInTable={(month) => {
                  setFocus({ month, nonce: Date.now() });
                  document.getElementById('tabel-angsuran')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              />
            </Card>

            <div id="tabel-angsuran" className="scroll-mt-4">
              <Card title="Tabel Angsuran" step={6} aside={viewPicker}>
                <ScheduleTable
                  schedule={viewSchedule}
                  labelOf={labelOf}
                  startYm={state.startYm}
                  focus={focus}
                />
              </Card>
            </div>
          </>
        )}
      </main>
      <footer className="border-t border-line bg-card">
        <div className="mx-auto max-w-5xl px-4 py-4 text-sm text-muted">
          <p>Hasil hitungan adalah estimasi. Angka akhir mengikuti perhitungan bank Anda.</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6">
            <p>
              © {new Date().getFullYear()} <FooterLink href="https://www.jaluwibowo.id/">Jalu Wibowo Aji</FooterLink>
            </p>
            <p lang="en">
              <FooterLink href="https://github.com/jarooda/kpr-calc">Source code</FooterLink> under the MIT License
            </p>
          </div>
        </div>
      </footer>
      <Toaster />
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4 hover:no-underline"
    >
      {children}
    </a>
  );
}
