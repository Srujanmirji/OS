import { portfolio } from '../content/portfolio';
import type { AppId } from '../desktop/apps';

function Profile() {
  return (
    <>
      <p className="nameplate">{portfolio.name}</p>
      {portfolio.role && <p>{portfolio.role}</p>}
      {portfolio.bio && <p>{portfolio.bio}</p>}
    </>
  );
}

export function PortfolioContent({ app }: { app: AppId }) {
  switch (app) {
    case 'about':
      return <Profile />;
    case 'resume':
      return (
        <>
          <Profile />
          {portfolio.resumePdf
            ? <a className="text-action" href={portfolio.resumePdf} download>Download resume PDF</a>
            : <p className="muted">A downloadable resume is currently unavailable.</p>}
        </>
      );
    case 'projects':
      return (
        <>
          {portfolio.projects.length === 0
            ? <p className="muted">No projects have been published yet.</p>
            : <ul className="content-list">{portfolio.projects.map((project) => (
              <li key={project.slug}>
                <a className="text-action" href={`/projects/${project.slug}`}>{project.title}</a>
                <p>{project.summary}</p>
              </li>
            ))}</ul>}
        </>
      );
    case 'contact':
      return (
        <>
          {portfolio.email && <a className="text-action" href={`mailto:${portfolio.email}`}>{portfolio.email}</a>}
          {portfolio.links.length > 0 && (
            <ul className="content-list">{portfolio.links.map(({ href, label }) => (
              <li key={href}><a className="text-action" href={href}>{label}</a></li>
            ))}</ul>
          )}
          {!portfolio.email && !portfolio.links.length && <p className="muted">Contact details are currently unavailable.</p>}
        </>
      );
  }
}
