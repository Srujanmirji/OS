import { portfolio } from '../content/portfolio';
import type { Portfolio } from '../content/schema';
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

function ProfileEntries({ title, entries }: { title: string; entries: Portfolio['experience'] }) {
  if (entries.length === 0) return null;

  return (
    <section className="portfolio-section">
      <h2>{title}</h2>
      <ul>
        {entries.map(({ title: entryTitle, period, detail }, index) => (
          <li key={`${entryTitle}-${period ?? index}`}>
            <strong>{entryTitle}</strong>
            {period && <span className="muted entry-period">{period}</span>}
            {detail && <p>{detail}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Skills() {
  if (portfolio.skills.length === 0) return null;

  return (
    <section className="portfolio-section">
      <h2>Technologies used</h2>
      <ul className="technology-list">
        {portfolio.skills.map((skill) => <li key={skill}>{skill}</li>)}
      </ul>
    </section>
  );
}

export function PortfolioContent({ app }: { app: AppId }) {
  switch (app) {
    case 'about':
      return <><Profile /><Skills /></>;
    case 'resume':
      return (
        <>
          <Profile />
          {portfolio.resumePdf
            ? <a className="text-action" href={portfolio.resumePdf} download>Download resume PDF</a>
            : <p className="muted">A downloadable resume is currently unavailable.</p>}
          <ProfileEntries title="Experience" entries={portfolio.experience} />
          <ProfileEntries title="Education" entries={portfolio.education} />
          <Skills />
          <ProfileEntries title="Achievements" entries={portfolio.achievements} />
        </>
      );
    case 'projects':
      return portfolio.projects.length === 0
        ? <p className="muted">No projects have been published yet.</p>
        : (
          <ul className="content-list project-list">
            {portfolio.projects.map((project) => (
              <li key={project.slug}>
                <a className="text-action" href={`/projects/${project.slug}`}>{project.title}</a>
                <p>{project.summary}</p>
              </li>
            ))}
          </ul>
        );
    case 'contact':
      return (
        <>
          {portfolio.email && <a className="text-action" href={`mailto:${portfolio.email}`}>{portfolio.email}</a>}
          {portfolio.links.length > 0 && (
            <ul className="content-list">{portfolio.links.map(({ href, label }) => (
              <li key={href}><a className="text-action" href={href} rel="noopener noreferrer">{label}</a></li>
            ))}</ul>
          )}
          {!portfolio.email && !portfolio.links.length && <p className="muted">Contact details are currently unavailable.</p>}
        </>
      );
  }
}
