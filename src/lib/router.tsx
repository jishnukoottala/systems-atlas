// A small History API router. URLs match the legacy static site so old links keep working.
import { createContext, useCallback, useContext, useEffect, useState, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from 'react';

export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
export const href = (path: string) => `${BASE}${path}`;

export type Route =
  | { name: 'catalog' }
  | { name: 'topic'; slug: string }
  | { name: 'systems' }
  | { name: 'traceability' }
  | { name: 'notFound' };

export function match(pathname: string): Route {
  const p = pathname.slice(BASE.length).replace(/index\.html$/, '') || '/';
  if (p === '/') return { name: 'catalog' };
  const t = p.match(/^\/topics\/([a-z0-9-]+)\/?$/);
  if (t) return { name: 'topic', slug: t[1] };
  if (/^\/systems-dissect\/?$/.test(p)) return { name: 'systems' };
  if (/^\/traceability(\.html|\/)?$/.test(p)) return { name: 'traceability' };
  return { name: 'notFound' };
}

const RouterCtx = createContext<{ path: string; navigate: (to: string) => void }>({ path: '/', navigate: () => {} });

export function RouterProvider({ initialPath, children }: { initialPath: string; children: ReactNode }) {
  const [path, setPath] = useState(initialPath);
  const navigate = useCallback((to: string) => {
    const url = new URL(to, location.href);
    if (url.pathname + url.search === location.pathname + location.search && url.hash) {
      history.pushState(null, '', url);
      document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView();
      return;
    }
    history.pushState(null, '', url);
    setPath(url.pathname);
    if (url.hash) requestAnimationFrame(() => document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView());
    else window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);
  useEffect(() => {
    const onPop = () => setPath(location.pathname);
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  // Intercepts same-origin links rendered inside lesson prose (cross-references).
  useEffect(() => {
    const onClick = (e: globalThis.MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.('a[data-xref]') as HTMLAnchorElement | null;
      if (!a) return;
      e.preventDefault();
      navigate(a.getAttribute('href')!);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [navigate]);
  return <RouterCtx.Provider value={{ path, navigate }}>{children}</RouterCtx.Provider>;
}

export const useRouter = () => useContext(RouterCtx);

export function Link({ to, children, ...rest }: { to: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { navigate } = useRouter();
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    rest.onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(href(to));
  };
  return <a {...rest} href={href(to)} onClick={onClick}>{children}</a>;
}
