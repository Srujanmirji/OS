import { portfolio } from './portfolio.ts';

const { name, role, bio, skills, links, projects } = portfolio;
const who = role ? `${name}, ${role.toLowerCase()}` : name;
const list = (items: string[]) => new Intl.ListFormat('en-GB').format(items);

/** What Google and link previews show for each page. Written into the HTML at build time, so it is there before any script runs. */
export const pages: { path: string; title: string; description: string }[] = [
  { path: '/', title: who, description: bio ?? who },
  { path: '/about', title: `About ${name}`, description: `About ${who}. Technologies used: ${list(skills)}.` },
  { path: '/projects', title: `Projects | ${name}`, description: `${projects.length} projects from ${name}, including ${list(projects.slice(0, 3).map(({ title }) => title))}.` },
  { path: '/resume', title: `Resume | ${name}`, description: `Experience, education and technologies of ${who}.` },
  { path: '/contact', title: `Contact ${name}`, description: `Contact ${who}, by ${list(['email', ...links.map(({ label }) => label)])}.` },
  ...projects.map(({ slug, title, summary }) => ({ path: `/projects/${slug}`, title: `${title} | ${name}`, description: summary })),
];
