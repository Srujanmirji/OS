import { expect, test } from '@playwright/test';
import { resolveRoute } from '../src/app/routes';

test('maps direct portfolio URLs and preserves the project slug', () => {
  expect(resolveRoute('/')).toEqual({ page: 'landing' });
  expect(resolveRoute('/about')).toEqual({ page: 'about' });
  expect(resolveRoute('/projects')).toEqual({ page: 'projects' });
  expect(resolveRoute('/resume/')).toEqual({ page: 'resume' });
  expect(resolveRoute('/contact')).toEqual({ page: 'contact' });
  expect(resolveRoute('/projects/example-project')).toEqual({ page: 'project', slug: 'example-project' });
});

test('sends unmapped or malformed paths to the not-found view', () => {
  for (const path of ['/other', '/projects/a/b', '/projects/a%2Fb', '/projects/a--b', '/projects//']) {
    expect(resolveRoute(path), path).toEqual({ page: 'not-found' });
  }
});
