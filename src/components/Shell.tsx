import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '../lib/router';
import { useStore, type ThemePref } from '../lib/progress';
import { applyTheme } from '../lib/theme';

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-paper">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2 font-mono text-[0.95rem] font-bold tracking-tight text-ink">
            <svg viewBox="0 0 32 32" className="size-7" aria-hidden><rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="var(--card)" stroke="var(--line-strong)" strokeWidth="1.5" /><circle cx="10" cy="11" r="3" fill="var(--req)" /><circle cx="22" cy="11" r="3" fill="var(--ok)" /><circle cx="16" cy="22" r="3" fill="var(--queue)" /><path d="M10 11L22 11L16 22Z" fill="none" stroke="var(--ink)" strokeWidth="1.4" /></svg>
            Systems Atlas
          </Link>
          <nav aria-label="Primary" className="ml-auto flex items-center gap-1 text-sm">
            <Link to="/" className="hidden min-h-11 items-center rounded-lg px-3 text-ink-2 hover:bg-sunk sm:inline-flex">Curriculum</Link>
            <Link to="/systems-dissect/" className="hidden min-h-11 items-center rounded-lg px-3 text-ink-2 hover:bg-sunk sm:inline-flex">Systems</Link>
            <ThemeButton />
          </nav>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="mt-16 border-t border-line">
        <div className="mx-auto max-w-[90rem] px-4 py-8 text-sm text-muted sm:px-6">
          <p>Educational material. Company names describe a class of system, not a private architecture. Figures in visuals come from stated models, not benchmarks.</p>
          <p className="mt-2"><Link to="/traceability/" className="underline">Traceability matrix</Link></p>
        </div>
      </footer>
    </div>
  );
}

const NEXT: Record<ThemePref, ThemePref> = { system: 'light', light: 'dark', dark: 'system' };
const LABEL: Record<ThemePref, string> = { system: 'System theme', light: 'Light theme', dark: 'Dark theme' };

function ThemeButton() {
  const store = useStore();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const pref = mounted ? store.theme : 'system';
  const icon = pref === 'light' ? 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5M12 8a4 4 0 100 8 4 4 0 000-8z'
    : pref === 'dark' ? 'M21 13A9 9 0 1111 3a7 7 0 0010 10z' : 'M4 5h16v11H4zM8 20h8M12 16v4';
  return (
    <button type="button" onClick={() => applyTheme(NEXT[pref])} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-ink-2 hover:bg-sunk" aria-label={`${LABEL[pref]}. Switch to ${LABEL[NEXT[pref]].toLowerCase()}.`}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d={icon} /></svg>
      <span className="hidden font-mono text-xs md:inline">{pref}</span>
    </button>
  );
}
