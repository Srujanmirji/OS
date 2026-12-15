import { expect, test } from '@playwright/test';
import { parsePortfolio } from '../src/content/schema';

test('content accepts empty optional fields and rejects unsafe paths and duplicate project IDs', () => {
  const minimal = { schemaVersion: 1, name: 'Example Author', email: null, links: [], projects: [], resumePdf: null };
  expect(parsePortfolio(minimal)).toMatchObject({ name: minimal.name, email: null, projects: [] });
  expect(() => parsePortfolio({ ...minimal, resumePdf: '/resume/../file.pdf' })).toThrow();
  expect(() => parsePortfolio({ ...minimal, links: [{ label: 'Profile', href: 'javascript:alert(1)' }] })).toThrow();

  const project = { slug: 'example', title: 'Example', summary: 'A test fixture.' };
  expect(() => parsePortfolio({ ...minimal, projects: [project, project] })).toThrow(/duplicate/);
});
