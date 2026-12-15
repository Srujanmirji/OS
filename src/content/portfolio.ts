import source from './portfolio.json' with { type: 'json' };
import { parsePortfolio } from './schema.ts';

export const portfolio = parsePortfolio(source);
