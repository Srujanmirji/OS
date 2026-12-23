import { Arrow } from '../app/Arrow';
import { portfolio } from '../content/portfolio';
import type { PortfolioProject } from '../content/schema';
import { ProjectLinks, Screen, Stack } from './Projects';

function Neighbours({ project }: { project: PortfolioProject }) {
  const { projects } = portfolio;
  if (projects.length < 2) return null;
  const index = projects.indexOf(project);
  const at = (step: number) => projects[(index + step + projects.length) % projects.length] ?? project;
  return (
    <nav className="project-neighbours" aria-label="More projects">
      {([['Previous project', at(-1)], ['Next project', at(1)]] as const).map(([label, { slug, title }]) => (
        <a key={label} href={`/projects/${slug}`}>
          <small>{label}</small>
          <span>{title}<Arrow /></span>
        </a>
      ))}
    </nav>
  );
}

function Sections({ sections }: Pick<PortfolioProject, 'sections'>) {
  return sections.map(({ title, body }) => (
    <section key={title} className="portfolio-section">
      <h2>{title}</h2>
      <p>{body}</p>
    </section>
  ));
}

export function ProjectDetail({ project }: { project: PortfolioProject }) {
  const { title, summary, sections, highlights, image, gallery } = project;
  return (
    <article className="project-detail">
      <header className="project-intro">
        <a className="text-action" href="/projects">All projects</a>
        <h1>{title}</h1>
        <p className="project-lede">{summary}</p>
        <ProjectLinks project={project} />
      </header>
      {image && <Screen image={image} sizes="(min-width: 96rem) 88rem, 92vw" eager captioned />}
      <div className="project-story">
        <div className="project-facts">
          <h2>Stack</h2>
          <Stack project={project} />
        </div>
        <div>
          <Sections sections={sections.slice(0, 1)} />
          {highlights.length > 0 && (
            <section className="portfolio-section">
              <h2>What was built</h2>
              <ul className="project-highlights">{highlights.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
          )}
          <Sections sections={sections.slice(1)} />
        </div>
      </div>
      {gallery.length > 0 && (
        <section className="project-gallery" aria-label="More screens">
          {gallery.map((item) => <Screen key={item.src} image={item} sizes="(min-width: 64rem) 60vw, 92vw" captioned />)}
        </section>
      )}
      <Neighbours project={project} />
    </article>
  );
}
