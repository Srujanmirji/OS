import type { KeyboardEvent, ReactNode } from 'react';
import { currentMark, places } from './places';
import type { Route } from './routes';

export const Icon = ({ children }: { children: ReactNode }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;

function closeOnEscape(event: KeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== 'Escape' || !event.currentTarget.open) return;
  event.currentTarget.open = false;
  event.currentTarget.querySelector('summary')?.focus();
}

/** The bar at the top of every page. `children` are extra tools, such as sound on the home page. */
export function SiteHeader({ current, children }: { current?: Route['page']; children?: ReactNode }) {
  const links = places.map(({ href, label, page }) => (
    <a key={href} href={href} aria-current={currentMark(current, page)}>{label}</a>
  ));
  return (
    <header className="site-header">
      <a className="wordmark" href="/" aria-label="Srujan Universe home"><span>S/</span>UNIVERSE</a>
      <nav className="site-links" aria-label="Pages">{links.slice(0, 3)}</nav>
      {children}
      <details className="site-menu" onKeyDown={closeOnEscape}>
        <summary className="site-tool" aria-label="Menu"><Icon><path d="M3 6h18M3 12h18M3 18h18" /></Icon></summary>
        <nav aria-label="Menu">{links}</nav>
      </details>
    </header>
  );
}
