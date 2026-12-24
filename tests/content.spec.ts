import { expect, test } from '@playwright/test';
import { parsePortfolio } from '../src/content/schema';

test('content accepts empty optional fields and rejects unsafe paths and duplicate project IDs', () => {
  const minimal = { schemaVersion: 1, name: 'Example Author', email: null, links: [], projects: [], resumePdf: null };
  expect(parsePortfolio(minimal)).toMatchObject({ name: minimal.name, email: null, projects: [] });
  expect(() => parsePortfolio({ ...minimal, resumePdf: '/resume/../file.pdf' })).toThrow();
  expect(() => parsePortfolio({ ...minimal, links: [{ label: 'Profile', href: 'javascript:alert(1)' }] })).toThrow();

  expect(parsePortfolio(minimal).photo).toBeNull();
  expect(parsePortfolio({ ...minimal, photo: '/profile/portrait.webp' }).photo).toBe('/profile/portrait.webp');
  expect(() => parsePortfolio({ ...minimal, photo: '/profile/../other.png' })).toThrow(/local image/);
  expect(() => parsePortfolio({ ...minimal, photo: 'https://example.org/portrait.jpg' })).toThrow(/local image/);

  const project = { slug: 'example', title: 'Example', summary: 'A test fixture.' };
  expect(() => parsePortfolio({ ...minimal, projects: [project, project] })).toThrow(/duplicate/);
});

test('case study metadata validates readable sections, safe links, and accessible local images', () => {
  const image = { src: '/projects/example.png', alt: 'Example project overview', width: 600, height: 400 };
  const project = {
    slug: 'example',
    title: 'Example',
    summary: 'A test fixture.',
    stack: ['TypeScript'],
    sections: [{ title: 'Architecture', body: 'Uses a single data source.' }],
    links: [{ label: 'Repository', href: 'https://example.org/project' }],
    image,
  };
  const withProject = (value: unknown) => parsePortfolio({ schemaVersion: 1, name: 'Example Author', projects: [value] });
  expect(withProject(project).projects[0]).toMatchObject({ image, stack: ['TypeScript'] });
  expect(() => withProject({ ...project, image: { ...image, src: '/projects/../resume.png' } })).toThrow(/local PNG/);
  const screen = { ...image, src: '/projects/example.webp' };
  expect(withProject({ ...project, gallery: [screen], highlights: ['One fact.'] }).projects[0]).toMatchObject({ gallery: [screen], highlights: ['One fact.'] });
  expect(() => withProject({ ...project, gallery: [{ ...screen, src: 'https://example.org/screen.webp' }] })).toThrow(/local PNG/);
  expect(() => withProject({ ...project, image: { ...image, alt: '' } })).toThrow(/description/);
  expect(() => withProject({ ...project, links: [{ label: 'Repo', href: 'https://name:secret@example.org' }] })).toThrow(/credentials/);
});
