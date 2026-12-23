import { Arrow } from '../app/Arrow';
import { portfolio } from '../content/portfolio';
import { smallImage } from '../content/schema';
import type { PortfolioProject, ProjectImage } from '../content/schema';

const isPhone = ({ width, height }: ProjectImage) => height > width;
const projectHref = ({ slug }: PortfolioProject) => `/projects/${slug}`;

/** One captured screen in a dark bezel. `sizes` says how wide it is drawn, so phones fetch the half-size copy. */
export function Screen({ image, sizes, eager = false, captioned = false }: {
  image: ProjectImage; sizes: string; eager?: boolean; captioned?: boolean;
}) {
  const small = smallImage(image);
  return (
    <figure className="screen" data-shape={isPhone(image) ? 'phone' : 'wide'}>
      <img
        src={image.src} alt={image.alt} width={image.width} height={image.height}
        srcSet={small ? `${small} ${image.width / 2}w, ${image.src} ${image.width}w` : undefined}
        sizes={small ? sizes : undefined}
        loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async"
      />
      {captioned && image.caption && <figcaption>{image.caption}</figcaption>}
    </figure>
  );
}

export function Stack({ project: { stack } }: { project: PortfolioProject }) {
  if (stack.length === 0) return null;
  return (
    <ul className="technology-list" aria-label="Technologies">
      {stack.map((tool) => <li key={tool}>{tool}</li>)}
    </ul>
  );
}

/** Inside the plaza a link opens beside the 3D world, so following one never ends the visit. */
const beside = { target: '_blank', rel: 'noopener noreferrer' };
const NewTab = () => <span className="visually-hidden"> (opens in a new tab)</span>;

/** The live site leads when there is one. The repository is always the quieter link. */
export function ProjectLinks({ project: { links }, newTab = false }: { project: PortfolioProject; newTab?: boolean }) {
  if (links.length === 0) return null;
  const isRepository = (href: string) => new URL(href).hostname === 'github.com';
  const ordered = [...links].sort((a, b) => Number(isRepository(a.href)) - Number(isRepository(b.href)));
  return (
    <ul className="project-links" aria-label="Project links">
      {ordered.map(({ label, href }) => (
        <li key={href}>
          <a className="project-visit" data-live={!isRepository(href) || undefined} href={href} rel="noopener noreferrer" {...(newTab && beside)}>{label}{newTab && <NewTab />}</a>
        </li>
      ))}
    </ul>
  );
}

/** Every project, each hung differently. The arrangement follows its place in the list, not its name. */
export function ProjectWall({ newTab = false }: { newTab?: boolean }) {
  if (portfolio.projects.length === 0) return <p className="muted">No projects have been published yet.</p>;
  return (
    <div className="project-wall-frame">
      <ul className="project-wall">
        {portfolio.projects.map((project, index) => {
          const phone = project.gallery.find(isPhone);
          return (
            <li key={project.slug} className="project-tile">
              {project.image && <Screen image={project.image} eager={index === 0} sizes={index % 4 === 0 ? '(min-width: 64rem) 80vw, 95vw' : '(min-width: 64rem) 50vw, 95vw'} />}
              {phone && <Screen image={phone} sizes="16rem" />}
              <div className="project-plate">
                <h2><a className="project-link" href={projectHref(project)} {...(newTab && beside)}>{project.title}{newTab && <NewTab />}<Arrow /></a></h2>
                <p>{project.summary}</p>
                {project.stack.length > 0 && <p className="project-stack">{project.stack.join(', ')}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** What the Workshop's reading panel shows: the exhibit the visitor is standing at, then the rest. */
export function WorkshopBoard({ near }: { near: string | null }) {
  const project = portfolio.projects.find(({ title }) => title === near);
  if (!project) return <ProjectWall newTab />;
  const [phone, wide] = [project.gallery.find(isPhone), project.gallery.find((image) => !isPhone(image))];
  return (
    <article className="project-board">
      <h5>{project.title}</h5>
      <p>{project.summary}</p>
      {project.image && <Screen image={project.image} sizes="34rem" eager captioned />}
      <Stack project={project} />
      <ProjectLinks project={project} newTab />
      {project.highlights.length > 0 && (
        <ul className="project-highlights">{project.highlights.map((item) => <li key={item}>{item}</li>)}</ul>
      )}
      <div className="project-pair">
        {phone && <Screen image={phone} sizes="12rem" captioned />}
        {wide && <Screen image={wide} sizes="24rem" captioned />}
      </div>
      <a className="project-link" href={projectHref(project)} {...beside}>Full project page<NewTab /><Arrow /></a>
      <h6>Also in the Workshop</h6>
      <ul className="project-others">
        {portfolio.projects.filter((other) => other !== project).map((other) => (
          <li key={other.slug}><a className="project-link" href={projectHref(other)} {...beside}>{other.title}<NewTab /><Arrow /></a></li>
        ))}
      </ul>
    </article>
  );
}
