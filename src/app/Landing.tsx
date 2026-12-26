import { useRef } from 'react';
import { portfolio } from '../content/portfolio';
import { StudioEntry } from '../experience/StudioEntry';
import { useStudioSound } from '../experience/useStudioSound';
import { Arrow } from './Arrow';
import figure from './hero/figure.webp';
import plazaTall from './hero/plaza-tall.webp';
import plazaWide from './hero/plaza-wide.webp';
import { places } from './places';
import { Icon, SiteHeader } from './SiteHeader';

/** Where the first screen changes from the upright picture to the wide one. Matches shell.css. */
const WIDE = '(min-aspect-ratio: 1/1)';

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
        <SiteHeader>
          <button type="button" className="site-tool" aria-label="Sound" aria-pressed={sound.enabled} onClick={sound.toggle}>
            <Icon><path d="M3.5 9.5v5H7l5 4v-13l-5 4z" />{sound.enabled ? <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" /> : <path d="m16 9.5 5 5M21 9.5l-5 5" />}</Icon>
          </button>
        </SiteHeader>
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
