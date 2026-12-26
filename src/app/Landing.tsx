import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { portfolio } from '../content/portfolio';
import { StudioEntry } from '../experience/StudioEntry';
import { useStudioSound } from '../experience/useStudioSound';
import { Arrow } from './Arrow';
import figure from './hero/figure.webp';
import plazaTall from './hero/plaza-tall.webp';
import plazaWide from './hero/plaza-wide.webp';

/** Where the first screen changes from the upright picture to the wide one. Matches shell.css. */
const WIDE = '(min-aspect-ratio: 1/1)';

const places = [
  { href: '/about', label: 'About', note: 'Know more about my work focus.', icon: <><circle cx="12" cy="7.5" r="4" /><path d="M4 21c0-4.5 3-7 8-7s8 2.5 8 7z" /></> },
  { href: '/projects', label: 'Projects', note: 'Explore my interactive and technical projects.', icon: <path d="m12 3 9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5" /> },
  { href: '/resume', label: 'Resume', note: 'View my experience and skill set.', icon: <path d="M5 3h9.5L19 7.5V21H5zM14 3v5h5M8.5 12h7M8.5 15h7M8.5 18h4.5" /> },
  { href: '/contact', label: 'Contact', note: 'Get in touch with me.', icon: <path d="M3 5h18v14H3zM3 6l9 7.5L21 6" /> },
];

const Icon = ({ children }: { children: ReactNode }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;

function closeOnEscape(event: KeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== 'Escape' || !event.currentTarget.open) return;
  event.currentTarget.open = false;
  event.currentTarget.querySelector('summary')?.focus();
}

export function Landing() {
  const world = useRef<HTMLElement>(null);
  const sound = useStudioSound(world);
  return (
    <>
      <div className="home-hero">
        <picture className="home-scene">
          <source media={WIDE} srcSet={plazaWide} />
          <img src={plazaTall} alt="" fetchPriority="high" />
        </picture>
        <img className="home-figure" src={figure} alt="" width={404} height={1236} />
        <a className="skip-link" href="#main-content">Skip to content</a>
        <header className="home-header">
          <a className="home-mark" href="/" aria-label="Srujan Universe home"><span>S/</span>UNIVERSE</a>
          <nav className="home-links" aria-label="Pages">
            {places.slice(0, 3).map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
          </nav>
          <button type="button" className="home-tool" aria-label="Sound" aria-pressed={sound.enabled} onClick={sound.toggle}>
            <Icon><path d="M3.5 9.5v5H7l5 4v-13l-5 4z" />{sound.enabled ? <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" /> : <path d="m16 9.5 5 5M21 9.5l-5 5" />}</Icon>
          </button>
          <details className="home-menu" onKeyDown={closeOnEscape}>
            <summary className="home-tool" aria-label="Menu"><Icon><path d="M3 6h18M3 12h18M3 18h18" /></Icon></summary>
            <nav aria-label="Menu">{places.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}</nav>
          </details>
        </header>
        <main id="main-content" className="home-title" tabIndex={-1}>
          <h1>{portfolio.name.split(/\s+/).map((part) => <span key={part}>{part} </span>)}</h1>
          {portfolio.role && <p className="home-role">{portfolio.role}</p>}
          <p className="home-lead">Explore my work in an interactive 3D world.</p>
          <div className="home-actions">
            <a className="home-enter" href="#studio">Enter universe <Arrow down /></a>
            <a className="home-quick" href="#quick-access">Quick access</a>
          </div>
        </main>
      </div>
      <StudioEntry world={world} sound={sound} />
      <nav id="quick-access" className="home-work" aria-labelledby="quick-access-title" tabIndex={-1}>
        <h2 id="quick-access-title">Explore my work</h2>
        <p>A quick way to learn more, see my projects, view my resume, or get in touch.</p>
        <ul>
          {places.map(({ href, label, note, icon }) => (
            <li key={href}>
              {label === 'Projects' && <img src={plazaWide} alt="" loading="lazy" />}
              <Icon>{icon}</Icon>
              <a href={href} aria-describedby={`${label}-note`}>{label}</a>
              <p id={`${label}-note`}>{note}</p>
              <Arrow />
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
