import { PortfolioContent } from '../apps/PortfolioContent';
import { StudioEntry } from '../experience/StudioEntry';
import { portfolio } from '../content/portfolio';
import { resolveRoute } from './routes';
import type { Route } from './routes';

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
              <span className="link-mark" aria-hidden="true" />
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
          <h1>{portfolio.name}</h1>
          {portfolio.role && <p>{portfolio.role}</p>}
          <div className="landing-actions">
            <a className="text-action" href="#quick-access">Browse the portfolio</a>
            <a className="text-action" href="#studio">Explore the studio</a>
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
      return project
        ? <><h1>{project.title}</h1><p>{project.summary}</p><a className="text-action" href="/projects">All projects</a></>
        : <NotFound />;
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
  return (
    <div className="site-frame">
      {route.page !== 'landing' && <title>{`${pageTitle(route)} | SRUJAN OS`}</title>}
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="SRUJAN OS home">SRUJAN OS</a>
        <a className="header-link" href="/resume" aria-current={route.page === 'resume' ? 'page' : undefined}>Resume</a>
      </header>
      <div className="portfolio-grid" data-page={route.page}>
        <main id="main-content" tabIndex={-1}>
          <Page route={route} />
        </main>
        <QuickAccess route={route} />
      </div>
      {route.page === 'landing' && <StudioEntry />}
    </div>
  );
}
