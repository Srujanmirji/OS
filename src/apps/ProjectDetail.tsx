import type { PortfolioProject } from '../content/schema';

export function ProjectDetail({ project }: { project: PortfolioProject }) {
  const { title, summary, stack, links, sections, image } = project;
  return (
    <article className="project-detail">
      <h1>{title}</h1>
      <p>{summary}</p>
      {stack.length > 0 && (
        <ul className="technology-list" aria-label="Technologies">
          {stack.map((tool) => <li key={tool}>{tool}</li>)}
        </ul>
      )}
      {links.length > 0 && (
        <ul className="project-links" aria-label="Project links">
          {links.map(({ label, href }) => (
            <li key={href}><a className="text-action" href={href} rel="noopener noreferrer">{label}</a></li>
          ))}
        </ul>
      )}
      {image && (
        <img
          className="project-image" src={image.src} alt={image.alt}
          width={image.width} height={image.height} loading="lazy" decoding="async"
        />
      )}
      {sections.map(({ title: sectionTitle, body }) => (
        <section key={sectionTitle} className="portfolio-section">
          <h2>{sectionTitle}</h2>
          <p>{body}</p>
        </section>
      ))}
      <a className="text-action" href="/projects">All projects</a>
    </article>
  );
}
