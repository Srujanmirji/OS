import { portfolio } from '../content/portfolio';
import type { Portfolio } from '../content/schema';
import { ContactDetails } from './ContactDetails';
import { ProjectWall } from './Projects';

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
      return <ProjectWall />;
    case 'contact':
      return <ContactDetails />;
  }
}
