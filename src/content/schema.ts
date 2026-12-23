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

function optionalList(value: unknown, field: string) {
  return value == null ? [] : list(value, field);
}

function textList(value: unknown, field: string) {
  return optionalList(value, field).map((item) => requiredText(item, field));
}

function profileEntries(value: unknown, field: string) {
  return optionalList(value, field).map((item) => {
    const entry = record(item, field);
    return {
      title: requiredText(entry.title, `${field} title`),
      period: optionalText(entry.period, `${field} period`),
      detail: optionalText(entry.detail, `${field} detail`),
    };
  });
}

function parseLinks(value: unknown, field: string) {
  const seen = new Set<string>();
  return optionalList(value, field).map((item) => {
    const link = record(item, field);
    const url = new URL(requiredText(link.href, `${field} URL`));
    if (url.protocol !== 'https:' || url.username || url.password || seen.has(url.href)) {
      throw new Error(`${field} must contain unique HTTPS links without credentials.`);
    }
    seen.add(url.href);
    return {
      label: requiredText(link.label, `${field} label`),
      href: url.href,
    };
  });
}

function projectImage(value: unknown) {
  if (value == null) return null;
  const image = record(value, 'Project image');
  const src = requiredText(image.src, 'Project image path');
  if (!/^\/projects\/[a-z0-9][a-z0-9-]*\.(png|webp)$/.test(src)) {
    throw new Error('Project images must be local PNG or WebP files under /projects/.');
  }
  function dimension(n: unknown) {
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 4000) {
      throw new Error('Project image dimensions must be positive pixel counts up to 4000.');
    }
    return n;
  }
  return {
    src,
    alt: requiredText(image.alt, 'Project image description'),
    caption: optionalText(image.caption, 'Project image caption'),
    width: dimension(image.width),
    height: dimension(image.height),
  };
}

export function parsePortfolio(value: unknown) {
  const data = record(value, 'Portfolio');
  if (data.schemaVersion !== 1) throw new Error('Unsupported portfolio schema.');

  const email = optionalText(data.email, 'email');
  if (email && !/^[A-Z0-9._+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+$/i.test(email)) {
    throw new Error('Invalid public email address.');
  }

  const photo = optionalText(data.photo, 'photo');
  if (photo && !/^\/profile\/[a-z0-9][a-z0-9-]*\.(avif|webp|jpg|jpeg|png)$/.test(photo)) {
    throw new Error('The profile photo must be a local image under /profile/.');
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
      stack: textList(project.stack, 'Project stack'),
      links: parseLinks(project.links, 'Project links'),
      sections: optionalList(project.sections, 'Project sections').map((item) => {
        const section = record(item, 'Project section');
        return {
          title: requiredText(section.title, 'Section title'),
          body: requiredText(section.body, 'Section body'),
        };
      }),
      highlights: textList(project.highlights, 'Project highlights'),
      image: projectImage(project.image),
      gallery: optionalList(project.gallery, 'Project gallery').flatMap((item) => projectImage(item) ?? []),
    };
  });

  return {
    name: requiredText(data.name, 'Name'),
    role: optionalText(data.role, 'Role'),
    bio: optionalText(data.bio, 'Bio'),
    email,
    photo,
    resumePdf,
    projects,
    links: parseLinks(data.links, 'Profile links'),
    skills: textList(data.skills, 'Skills'),
    education: profileEntries(data.education, 'Education'),
    experience: profileEntries(data.experience, 'Experience'),
    achievements: profileEntries(data.achievements, 'Achievements'),
  };
}

export type Portfolio = ReturnType<typeof parsePortfolio>;
export type PortfolioProject = Portfolio['projects'][number];
export type ProjectImage = NonNullable<PortfolioProject['image']>;

/** Landscape WebP screens ship a half-size copy for phones and small frames. */
export const smallImage = ({ src, width, height }: ProjectImage) =>
  src.endsWith('.webp') && width > height ? src.replace('.webp', '-sm.webp') : null;
