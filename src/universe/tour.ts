import { portfolio } from '../content/portfolio.ts';
import { buildingById } from './buildings.ts';
import type { BuildingId } from './buildings.ts';
import { FEATURED } from './interiors/workshopPlan.ts';

/** One shot of the guided tour, with the words shown beside it. Every word comes from the portfolio. */
export type TourStop = {
  /** The room it is filmed in, or null for the plaza. */
  room: BuildingId | null;
  place: string;
  title: string;
  text: string;
  seconds: number;
  /** The boards in the picture, by their names in the room's manifest. */
  boards: string[];
};

const { name, role, bio, education, experience, projects, email, links } = portfolio;
/** Where Company.tsx hangs each record, in the order of the portfolio. */
const COMPANY_BOARDS = ['Panel 2', 'Panel 3', 'Panel 1'];
/** Keeps a period in one piece at the end of a line. */
const whole = (period: string | null) => period?.replaceAll(' ', '\u00a0');
const placeOf = (id: BuildingId) => ({ room: id, place: buildingById[id].title });

export const tourStops: TourStop[] = [
  { room: null, place: 'The Plaza', title: role ? `${name}, ${role.toLowerCase()}` : name, text: bio ?? '', seconds: 6, boards: [] },
  ...education.slice(0, 1).map(({ title, period, detail }) => ({
    ...placeOf('institute'), title, text: [detail, whole(period)].filter(Boolean).join(', '), seconds: 6, boards: ['Panel 1', 'Panel 2', 'Panel 3'],
  })),
  ...experience.slice(0, COMPANY_BOARDS.length).map(({ title, period, detail }, index) => ({
    ...placeOf('company'), title, text: [detail, whole(period)].filter(Boolean).join(' '), seconds: 5, boards: [COMPANY_BOARDS[index]!],
  })),
  // A minute has room for the large displays. The other projects wait for the visitor.
  ...FEATURED.flatMap(({ place, slug }) => projects.filter((project) => project.slug === slug).map(({ title, summary }) => ({
    ...placeOf('workshop'), title, text: summary, seconds: 6.5, boards: [`${place} header`, `${place} cover`, `${place} phone`],
  }))),
  {
    ...placeOf('contact'), title: 'Get in touch', text: 'That is the tour. Read the resume, write to me, or walk around by yourself.', seconds: 7,
    boards: [...(email ? ['Email'] : []), ...links.slice(0, 2).map((_, index) => `Profile ${index + 1}`)],
  },
];

/** The shot being filmed. The canvas moves `at` on, and only while the picture is really being drawn. */
export type TourShot = { stop: TourStop; at: number; isPaused: boolean; isOver: boolean };
