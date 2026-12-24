import { PortfolioContent } from '../apps/PortfolioContent';
import { ProjectDetail } from '../apps/ProjectDetail';
import { StudioEntry } from '../experience/StudioEntry';
import { portfolio } from '../content/portfolio';
import { resolveRoute } from './routes';
import type { Route } from './routes';
import { Arrow } from './Arrow';
import figureTall from './hero/figure-tall.webp';
import figureWide from './hero/figure-wide.webp';
import plazaTall from './hero/plaza-tall.webp';
import plazaWide from './hero/plaza-wide.webp';

/** Where the first screen changes from the upright picture to the wide one. Matches shell.css. */
const WIDE = '(min-aspect-ratio: 1/1)';

const destinations = [
  { href: '/about', label: 'About', page: 'about' },
  { href: '/projects', label: 'Projects', page: 'projects' },
  { href: '/resume', label: 'Resume', page: 'resume' },
  { href: '/contact', label: 'Contact', page: 'contact' },
] as const;

function QuickAccess({ route }: { route: Route }) {
  const section = route.page === 'project' ? 'projects' : route.page;
  return (
    <nav id="quick-access" aria-labelledby="quick-access-title" tabIndex={-1}>
      <h2 id="quick-access-title">Quick Access</h2>
      <ul>
        {destinations.map(({ href, label, page }) => (
          <li key={href}>
            <a href={href} aria-current={section === page ? (route.page === 'project' ? 'location' : 'page') : undefined}>
              {label}
              <Arrow />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function NotFound() {
  return (
    <>
      <h1>Page unavailable</h1>
      <p>This address doesn’t match a published portfolio page.</p>
      <a className="text-action" href="/">Back to the portfolio</a>
    </>
  );
}

function Page({ route }: { route: Route }) {
  switch (route.page) {
    case 'landing':
      return (
        <>
          <h1 className="landing-name">{portfolio.name.split(/\s+/).map((part) => <span key={part}>{part} </span>)}</h1>
          <div className="landing-description">
            {portfolio.photo && <img className="landing-portrait" src={portfolio.photo} alt="" />}
            {portfolio.role && <p className="nameplate">{portfolio.role}</p>}
            {portfolio.bio && <p>{portfolio.bio}</p>}
            <a className="landing-scroll" href="#studio">Scroll to know more about me <Arrow down /></a>
          </div>
        </>
      );
    case 'about':
    case 'resume':
    case 'projects':
    case 'contact':
      return <><h1>{pageTitle(route)}</h1><PortfolioContent app={route.page} /></>;
    case 'project': {
      const project = portfolio.projects.find(({ slug }) => slug === route.slug);
      return project ? <ProjectDetail project={project} /> : <NotFound />;
    }
    case 'not-found':
      return <NotFound />;
  }
}

function pageTitle(route: Route): string {
  if (route.page === 'project') {
    return portfolio.projects.find(({ slug }) => slug === route.slug)?.title ?? 'Page unavailable';
  }

  return destinations.find(({ page }) => page === route.page)?.label ?? 'Page unavailable';
}

export function PortfolioApp({ route = resolveRoute(window.location.pathname) }: { route?: Route }) {
  const landing = route.page === 'landing';
  return (
    <>
      <div className={landing ? 'site-frame landing-frame' : 'site-frame'}>
        {landing && (
          <>
            <picture className="landing-scene">
              <source media={WIDE} srcSet={plazaWide} />
              <img src={plazaTall} alt="" fetchPriority="high" />
            </picture>
            {/* The same picture cut out around him, drawn over the name so that he stands in front of it. */}
            <picture className="landing-scene landing-figure">
              <source media={WIDE} srcSet={figureWide} />
              <img src={figureTall} alt="" />
            </picture>
          </>
        )}
        {route.page !== 'landing' && <title>{`${pageTitle(route)} | SRUJAN OS`}</title>}
        <a className="skip-link" href="#main-content">Skip to content</a>
        <header className={landing ? 'site-header landing-header' : 'site-header'}>
          {landing ? <a className="header-link" href="#quick-access">Skip to info</a> : (
            <>
              <a className="wordmark" href="/" aria-label="SRUJAN OS home">SRUJAN OS</a>
              <a className="header-link" href="/resume" aria-current={route.page === 'resume' ? 'page' : undefined}>Resume</a>
            </>
          )}
        </header>
        <div className="portfolio-grid" data-page={route.page}>
          <main id="main-content" tabIndex={-1}>
            <Page route={route} />
          </main>
          {!landing && <QuickAccess route={route} />}
        </div>
      </div>
      {landing && (
        <>
          <StudioEntry />
          <div className="site-frame"><QuickAccess route={route} /></div>
        </>
      )}
    </>
  );
}
