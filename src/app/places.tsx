import type { Route } from './routes';

/** The four pages, in the order they are listed everywhere. */
export const places = [
  { href: '/about', label: 'About', page: 'about', note: 'Know more about my work focus.', icon: <><circle cx="12" cy="7.5" r="4" /><path d="M4 21c0-4.5 3-7 8-7s8 2.5 8 7z" /></> },
  { href: '/projects', label: 'Projects', page: 'projects', note: 'Explore my interactive and technical projects.', icon: <path d="m12 3 9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5" /> },
  { href: '/resume', label: 'Resume', page: 'resume', note: 'View my experience and skill set.', icon: <path d="M5 3h9.5L19 7.5V21H5zM14 3v5h5M8.5 12h7M8.5 15h7M8.5 18h4.5" /> },
  { href: '/contact', label: 'Contact', page: 'contact', note: 'Get in touch with me.', icon: <path d="M3 5h18v14H3zM3 6l9 7.5L21 6" /> },
] as const;

/** Marks the link to the page he is on, or to the list a project belongs to. */
export function currentMark(page: Route['page'] | undefined, link: (typeof places)[number]['page']) {
  if (page === link) return 'page';
  return page === 'project' && link === 'projects' ? 'location' : undefined;
}
