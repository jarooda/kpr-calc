import { Component, lazy, Suspense, type ComponentProps, type ReactNode } from 'react';

// Recharts is most of the app's code, so it loads after the calculator itself.
const Charts = lazy(() => import('./Charts'));
const BalanceChart = lazy(() => import('./BalanceChart'));

/** Keeps the numbers usable if the chart code cannot load (offline, or an old tab after a new deploy). */
class ChartBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p className="text-sm text-muted">Grafik gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>
    ) : (
      this.props.children
    );
  }
}

const Frame = ({ children }: { children: ReactNode }) => (
  <ChartBoundary>
    <Suspense fallback={<div className="flex h-72 items-center justify-center text-sm text-muted">Memuat grafik…</div>}>
      {children}
    </Suspense>
  </ChartBoundary>
);

export const LazyCharts = (props: ComponentProps<typeof Charts>) => (
  <Frame>
    <Charts {...props} />
  </Frame>
);

export const LazyBalanceChart = (props: ComponentProps<typeof BalanceChart>) => (
  <Frame>
    <BalanceChart {...props} />
  </Frame>
);
