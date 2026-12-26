import { PortfolioContent } from '../apps/PortfolioContent';
import { ProjectDetail } from '../apps/ProjectDetail';
import { portfolio } from '../content/portfolio';
import { resolveRoute } from './routes';
import type { Route } from './routes';
import { Arrow } from './Arrow';
import { Landing } from './Landing';
import plazaWide from './hero/plaza-wide.webp';
import { currentMark, places } from './places';
import { SiteHeader } from './SiteHeader';

function QuickAccess({ route }: { route: Route }) {
  return (
    <nav id="quick-access" aria-labelledby="quick-access-title" tabIndex={-1}>
      <h2 id="quick-access-title">Quick Access</h2>
      <ul>
        {places.map(({ href, label, page }) => (
          <li key={href}>
            <a href={href} aria-current={currentMark(route.page, page)}>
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

function Page({ route }: { route: Exclude<Route, { page: 'landing' }> }) {
  switch (route.page) {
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

  return places.find(({ page }) => page === route.page)?.label ?? 'Page unavailable';
}

export function PortfolioApp({ route = resolveRoute(window.location.pathname) }: { route?: Route }) {
  if (route.page === 'landing') return <Landing />;
  return (
    <div className="inner-page">
      <title>{`${pageTitle(route)} | SRUJAN OS`}</title>
      <img className="page-scene" src={plazaWide} alt="" />
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader current={route.page} />
      <div className="site-frame portfolio-grid" data-page={route.page}>
        <main id="main-content" tabIndex={-1}>
          <Page route={route} />
        </main>
        <QuickAccess route={route} />
      </div>
    </div>
  );
}
