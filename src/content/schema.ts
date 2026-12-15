function record(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${field} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${field} must contain text.`);
  }
  return value.trim();
}

function optionalText(value: unknown, field: string) {
  return value == null ? null : requiredText(value, field);
}

function list(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${field} must be an array.`);
  return value;
}

function externalLink(value: unknown, field: string) {
  const url = new URL(requiredText(value, field));
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`${field} must be an HTTPS link without credentials.`);
  }
  return url.href;
}

export function parsePortfolio(value: unknown) {
  const data = record(value, 'Portfolio');
  if (data.schemaVersion !== 1) throw new Error('Unsupported portfolio schema.');

  const email = optionalText(data.email, 'email');
  if (email && !/^[A-Z0-9._+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+$/i.test(email)) {
    throw new Error('Invalid public email address.');
  }

  const resumePdf = optionalText(data.resumePdf, 'resumePdf');
  if (resumePdf && !/^\/resume\/[a-z0-9][a-z0-9._-]*\.pdf$/i.test(resumePdf)) {
    throw new Error('The resume PDF must be a local file under /resume/.');
  }

  const slugs = new Set<string>();
  const projects = list(data.projects, 'projects').map((item) => {
    const project = record(item, 'Project');
    const slug = requiredText(project.slug, 'Project slug');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slugs.has(slug)) {
      throw new Error(`Invalid or duplicate project slug: ${slug}`);
    }
    slugs.add(slug);
    return {
      slug,
      title: requiredText(project.title, 'Project title'),
      summary: requiredText(project.summary, 'Project summary'),
    };
  });

  const links = list(data.links, 'links').map((item) => {
    const link = record(item, 'Profile link');
    return {
      label: requiredText(link.label, 'Link label'),
      href: externalLink(link.href, 'Link URL'),
    };
  });

  return {
    name: requiredText(data.name, 'Name'),
    role: optionalText(data.role, 'Role'),
    bio: optionalText(data.bio, 'Bio'),
    email,
    resumePdf,
    projects,
    links,
  };
}
