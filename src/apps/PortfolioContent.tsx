import { Arrow } from '../app/Arrow';
import { portfolio } from '../content/portfolio';
import type { Portfolio } from '../content/schema';

function Profile() {
  return (
    <>
      <p className="nameplate">{portfolio.name}</p>
      {portfolio.role && <p>{portfolio.role}</p>}
      {portfolio.bio && <p>{portfolio.bio}</p>}
    </>
  );
}

export function ProfileEntries({ title, entries }: { title: string; entries: Portfolio['experience'] }) {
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

export function PortfolioContent({ app }: { app: 'about' | 'projects' | 'resume' | 'contact' }) {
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
                <a className="project-link" href={`/projects/${project.slug}`}>{project.title}<Arrow /></a>
                <p>{project.summary}</p>
                {project.stack.length > 0 && <p className="project-stack">{project.stack.join(', ')}</p>}
              </li>
            ))}
          </ul>
        );
    case 'contact':
      return (
        <>
          <ul className="content-list project-list">
            {portfolio.email && (
              <li><a className="project-link" href={`mailto:${portfolio.email}`}>{portfolio.email}<Arrow /></a></li>
            )}
            {portfolio.links.map(({ href, label }) => (
              <li key={href}><a className="project-link" href={href} rel="noopener noreferrer">{label}<Arrow /></a></li>
            ))}
          </ul>
          {!portfolio.email && !portfolio.links.length && <p className="muted">Contact details are currently unavailable.</p>}
        </>
      );
  }
}
