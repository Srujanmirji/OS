export const desktopApps = {
  about: { title: 'About', route: '/about', size: { width: 460, height: 340 } },
  projects: { title: 'Projects', route: '/projects', size: { width: 600, height: 420 } },
  resume: { title: 'Resume', route: '/resume', size: { width: 560, height: 420 } },
  contact: { title: 'Contact', route: '/contact', size: { width: 440, height: 320 } },
} as const;

export type AppId = keyof typeof desktopApps;
