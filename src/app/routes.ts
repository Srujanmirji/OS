export type Route =
  | { page: 'landing' | 'about' | 'projects' | 'resume' | 'contact' | 'not-found' }
  | { page: 'project'; slug: string };

const projectDetailPath = /^\/projects\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

export function resolveRoute(pathname: string): Route {
  const path = pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname;

  switch (path) {
    case '/': return { page: 'landing' };
    case '/about': return { page: 'about' };
    case '/projects': return { page: 'projects' };
    case '/resume': return { page: 'resume' };
    case '/contact': return { page: 'contact' };
  }

  const slug = projectDetailPath.exec(path)?.[1];
  return slug ? { page: 'project', slug } : { page: 'not-found' };
}
