/** What the plaza borrows from Hubballi: where the sun is, and what the weather is doing. */
export const HUBBALLI = { name: 'Hubballi–Dharwad', latitude: 15.36, longitude: 75.12, zone: 'Asia/Kolkata' } as const;

export type Weather = { celsius: number; code: number; /** Share of the sky, 0 to 1. */ cloud: number };
type Triple = readonly [number, number, number];

/** Sky colours are linear light. The names say what each does at dusk, the look everything started from. */
type Palette = {
  rimEast: Triple; rimWest: Triple; glow: Triple; warmth: Triple; low: Triple; middle: Triple; top: Triple; flare: Triple; city: Triple;
  underCloud: Triple; litCloud: Triple; bank: Triple; disc: Triple; grey: Triple; mirrorTop: Triple; mirrorWall: Triple;
  key: string; keyHigh: number; keyLow: number;
  fill: string; fillLevel: number;
  /** Light from the sky and off the ground. Low has no reflections to add to it, so it has its own. */
  above: string; below: string; hemisphereHigh: number; aboveLow: string; belowLow: string; hemisphereLow: number;
  haze: number; plainFog: string; leaf: Triple; probeGround: string; probeWall: string;
  /** Lamps, windows and shopfronts, from 0 (off) to 1. */
  lamps: number; stars: number;
};

const NIGHT: Palette = {
  rimEast: [0.018, 0.022, 0.05], rimWest: [0.03, 0.026, 0.046], glow: [0.02, 0.01, 0.008], warmth: [0.012, 0.006, 0.008],
  low: [0.012, 0.018, 0.048], middle: [0.006, 0.012, 0.036], top: [0.003, 0.005, 0.02], flare: [0, 0, 0], city: [0.15, 0.085, 0.05],
  underCloud: [0.034, 0.032, 0.052], litCloud: [0.05, 0.042, 0.055], bank: [0.02, 0.021, 0.04], disc: [0, 0, 0], grey: [0.03, 0.03, 0.046],
  mirrorTop: [0.02, 0.026, 0.066], mirrorWall: [0.03, 0.026, 0.034],
  key: '#a9bcff', keyHigh: 0.85, keyLow: 1.5, fill: '#7f86b8', fillLevel: 0.2,
  above: '#6679b4', below: '#332b34', hemisphereHigh: 0.5, aboveLow: '#6679b4', belowLow: '#4a3a3c', hemisphereLow: 2,
  haze: 0.009, plainFog: '#1c1a28', leaf: [0.2, 0.19, 0.27], probeGround: '#1a171e', probeWall: '#201f29', lamps: 1, stars: 1,
};
/** The blue hour the plaza was designed in. */
const BLUE_HOUR: Palette = {
  rimEast: [0.085, 0.062, 0.1], rimWest: [0.05, 0.056, 0.112], glow: [0.5, 0.155, 0.045], warmth: [0.085, 0.026, 0.022],
  low: [0.04, 0.056, 0.142], middle: [0.013, 0.029, 0.092], top: [0.004, 0.009, 0.034], flare: [1, 0.33, 0.09], city: [0.17, 0.092, 0.052],
  underCloud: [0.078, 0.07, 0.128], litCloud: [0.86, 0.3, 0.16], bank: [0.042, 0.044, 0.092], disc: [0, 0, 0], grey: [0.075, 0.068, 0.108],
  mirrorTop: [0.05, 0.06, 0.14], mirrorWall: [0.05, 0.042, 0.05],
  key: '#a9bcff', keyHigh: 1.15, keyLow: 1.25, fill: '#ffab8a', fillLevel: 0.55,
  above: '#7d92cc', below: '#3b3036', hemisphereHigh: 0.6, aboveLow: '#8296d0', belowLow: '#4c3a38', hemisphereLow: 1.7,
  haze: 0.0095, plainFog: '#3a3040', leaf: [0.3, 0.27, 0.34], probeGround: '#241f26', probeWall: '#2b2a34', lamps: 1, stars: 1,
};
const GOLDEN: Palette = {
  rimEast: [0.36, 0.3, 0.36], rimWest: [0.3, 0.3, 0.42], glow: [0.95, 0.4, 0.13], warmth: [0.28, 0.12, 0.06],
  low: [0.22, 0.29, 0.5], middle: [0.1, 0.18, 0.42], top: [0.035, 0.08, 0.26], flare: [0.9, 0.42, 0.15], city: [0.03, 0.02, 0.012],
  underCloud: [0.32, 0.28, 0.38], litCloud: [1.25, 0.64, 0.34], bank: [0.22, 0.21, 0.32], disc: [7, 3.6, 1.3], grey: [0.3, 0.3, 0.325],
  mirrorTop: [0.16, 0.22, 0.4], mirrorWall: [0.16, 0.13, 0.12],
  key: '#ffb67c', keyHigh: 3.4, keyLow: 2.8, fill: '#ffc09a', fillLevel: 0.9,
  above: '#a3b2da', below: '#6b5b52', hemisphereHigh: 1.5, aboveLow: '#a3b2da', belowLow: '#75645a', hemisphereLow: 2.5,
  haze: 0.0065, plainFog: '#a58a8c', leaf: [0.7, 0.58, 0.52], probeGround: '#5a4f4a', probeWall: '#6b625e', lamps: 0.55, stars: 0,
};
const DAY: Palette = {
  rimEast: [0.5, 0.61, 0.76], rimWest: [0.5, 0.61, 0.76], glow: [0.08, 0.06, 0.04], warmth: [0.05, 0.04, 0.03],
  low: [0.29, 0.45, 0.73], middle: [0.12, 0.27, 0.6], top: [0.045, 0.14, 0.42], flare: [0.08, 0.07, 0.05], city: [0, 0, 0],
  underCloud: [0.6, 0.64, 0.72], litCloud: [1.02, 1, 0.96], bank: [0.48, 0.52, 0.6], disc: [9, 8, 6], grey: [0.44, 0.47, 0.52],
  mirrorTop: [0.22, 0.38, 0.68], mirrorWall: [0.26, 0.24, 0.22],
  key: '#fff0d9', keyHigh: 6, keyLow: 4.2, fill: '#dfe8f6', fillLevel: 1,
  above: '#bcd3f4', below: '#8d8377', hemisphereHigh: 2.7, aboveLow: '#bcd3f4', belowLow: '#8d8377', hemisphereLow: 3.6,
  haze: 0.0062, plainFog: '#b3c3d6', leaf: [1.25, 1.2, 1.15], probeGround: '#77716a', probeWall: '#857f78', lamps: 0, stars: 0,
};
/** Height of the sun in degrees at which each look is complete. */
const LOOKS: readonly (readonly [number, Palette])[] = [[-13, NIGHT], [-4, BLUE_HOUR], [5, GOLDEN], [22, DAY]];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const blend = (a: number, b: number, share: number) => a + (b - a) * share;
const smooth = (value: number, from: number, to: number) => {
  const share = clamp((value - from) / (to - from));
  return share * share * (3 - 2 * share);
};
const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const blendHex = (a: string, b: string, share: number) => {
  const [from, to] = [channels(a), channels(b)];
  return `#${from.map((value, i) => Math.round(blend(value, to[i]!, share)).toString(16).padStart(2, '0')).join('')}`;
};
const blendTriple = (a: Triple, b: Triple, share: number): Triple => [blend(a[0], b[0], share), blend(a[1], b[1], share), blend(a[2], b[2], share)];
const scale = ([r, g, b]: Triple, by: number): Triple => [r * by, g * by, b * by];

function blendPalettes(a: Palette, b: Palette, share: number): Palette {
  const mixed = Object.entries(a).map(([name, from]) => {
    const to = b[name as keyof Palette];
    if (typeof from === 'number') return [name, blend(from, to as number, share)];
    return [name, typeof from === 'string' ? blendHex(from, to as string, share) : blendTriple(from, to as Triple, share)];
  });
  return Object.fromEntries(mixed) as Palette;
}

function paletteAt(altitude: number): Palette {
  const above = LOOKS.findIndex(([height]) => height >= altitude);
  if (above === 0) return NIGHT;
  if (above < 0) return DAY;
  const [[from, a], [to, b]] = [LOOKS[above - 1]!, LOOKS[above]!];
  return blendPalettes(a, b, (altitude - from) / (to - from));
}

const RADIANS = Math.PI / 180;

/** The sun over Hubballi: degrees above the horizon, and whether it is still climbing. Good to about half a degree. */
export function sunOver(time: number) {
  const days = time / 86_400_000 - 10_957.5;
  const anomaly = (357.529 + 0.98560028 * days) * RADIANS;
  const longitude = (280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RADIANS;
  const tilt = 23.439 * RADIANS;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const turn = (280.46062 + 360.98564737 * days + HUBBALLI.longitude) * RADIANS - ascension;
  const latitude = HUBBALLI.latitude * RADIANS;
  const altitude = Math.asin(Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(turn)) / RADIANS;
  return { altitude, isRising: Math.sin(turn) < 0 };
}

/** World Meteorological Organization codes, as Open-Meteo sends them. */
export function describeWeather({ code, cloud }: Weather) {
  if (code >= 95) return 'thunderstorm';
  if (code >= 80 && code <= 82) return 'showers';
  if (code >= 61 && code <= 67) return code <= 61 ? 'light rain' : code === 65 ? 'heavy rain' : 'rain';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 45 || code === 48) return 'fog';
  return cloud > 0.85 ? 'overcast' : cloud > 0.5 ? 'cloudy' : cloud > 0.2 ? 'partly cloudy' : 'clear';
}

const RAIN: Partial<Record<string, number>> = { drizzle: 0.25, 'light rain': 0.45, rain: 0.7, showers: 0.7, 'heavy rain': 1, thunderstorm: 1 };

/** How many three-number slots `sky` holds. The shaders read them by number, in this order. */
export const SKY_SLOTS = 20;

export type Climate = {
  sky: Float32Array;
  key: { color: string; position: Triple; high: number; low: number };
  fill: { color: string; position: Triple; level: number };
  hemisphere: Record<'high' | 'low', { above: string; below: string; level: number }>;
  haze: number; plainFog: string; leaf: Triple; probeGround: string; probeWall: string;
  lamps: number; rain: number; hasDrizzle: boolean;
  /** Water on the plaza, 0 to 1. */
  wet: number;
  /** Heard and never seen, because the site must not flash. */
  hasThunder: boolean;
};

/** The last light sits left of the Institute, where a visitor looks first. A sunrise takes the other side. */
const GLOW_X = 0.55;
const MOON: Triple = [20, 25, 15];
/** The key light never comes in lower than this, or its shadows would cover the whole plaza. */
const LOWEST_KEY = 24;

/** `weather` is null while it is not known, which leaves a fair sky with a few clouds. */
function build(palette: Palette, altitude: number, isRising: boolean, weather: { cloud: number; rain: number; isFoggy: boolean; wet: number; hasDrizzle: boolean; hasThunder: boolean }): Climate {
  const { cloud, rain, isFoggy, wet, hasDrizzle, hasThunder } = weather;
  const cover = Math.max(cloud, rain ? 0.95 : 0);
  const overcast = Math.max(smooth(cover, 0.7, 1), isFoggy ? 0.9 : 0) * (rain > 0.6 ? 1 : 0.92);
  const open = 1 - overcast;
  const side = isRising ? GLOW_X : -GLOW_X;
  const glowLength = Math.hypot(GLOW_X, 0.02, 1);
  const glowAt: Triple = [side / glowLength, 0.02 / glowLength, -1 / glowLength];
  /** Low in front of the visitor, then up and over to the south. */
  const towards = (degrees: number): Triple => {
    const up = Math.sin(degrees * RADIANS), flat = Math.cos(degrees * RADIANS);
    const south = blend(-1, 0.9, smooth(degrees, 6, 55));
    const length = Math.hypot(side, south);
    return [side / length * flat, up, south / length * flat];
  };
  const isSunUp = altitude > 0.5;
  const greyed = (hex: string) => blendHex(hex, '#b4bcc8', palette.lamps < 1 ? overcast * 0.6 : 0);
  const grey = scale(palette.grey, rain ? 0.8 : 1);
  const slots: Triple[] = [
    blendTriple(palette.rimWest, grey, overcast * 0.8), blendTriple(palette.rimEast, grey, overcast * 0.8),
    scale(palette.glow, 1 - overcast * 0.85), scale(palette.warmth, 1 - overcast * 0.85),
    palette.low, palette.middle, palette.top, scale(palette.flare, open), palette.city,
    palette.underCloud, blendTriple(palette.litCloud, palette.underCloud, overcast * 0.8), palette.bank,
    glowAt, [(cover - 0.5) * 0.46, overcast, palette.stars], towards(altitude), scale(palette.disc, open ** 2),
    [palette.lamps, wet, hasDrizzle || rain ? 1 : 0],
    blendTriple(palette.mirrorTop, grey, overcast * 0.8), palette.mirrorWall, grey,
  ];
  return {
    sky: Float32Array.from(slots.flat()),
    key: {
      color: blendHex(palette.key, '#c9d2e0', overcast * 0.7), position: isSunUp ? scale(towards(Math.max(altitude, LOWEST_KEY)), 35) : MOON,
      high: palette.keyHigh * (1 - overcast * 0.75), low: palette.keyLow * (1 - overcast * 0.6),
    },
    fill: { color: palette.fill, position: [glowAt[0] * 30, 7, glowAt[2] * 30], level: palette.fillLevel * (1 - overcast * 0.6) },
    hemisphere: {
      high: { above: greyed(palette.above), below: palette.below, level: palette.hemisphereHigh * (1 + overcast * 0.12) },
      low: { above: greyed(palette.aboveLow), below: palette.belowLow, level: palette.hemisphereLow },
    },
    haze: palette.haze * (isFoggy ? 3.4 : 1 + rain * 0.7), plainFog: palette.plainFog, leaf: palette.leaf,
    probeGround: palette.probeGround, probeWall: palette.probeWall,
    lamps: palette.lamps, rain, hasDrizzle, wet, hasThunder,
  };
}

/** The look the plaza was designed in, whatever the hour: blue hour, drizzle under the lamps and puddles. */
export const DUSK: Climate = build(BLUE_HOUR, -4, false, { cloud: 0.5, rain: 0, isFoggy: false, wet: 1, hasDrizzle: true, hasThunder: false });

/** The plaza as Hubballi is at `time`. Without `weather` the sky is fair, with a few clouds. */
export function climateAt(time: number, weather: Weather | null): Climate {
  const { altitude, isRising } = sunOver(time);
  const words = weather ? describeWeather(weather) : '';
  const rain = RAIN[words] ?? 0;
  return build(paletteAt(altitude), altitude, isRising, {
    cloud: weather?.cloud ?? 0.4, rain, isFoggy: words === 'fog', wet: rain ? 1 : words === 'fog' ? 0.6 : 0.3, hasDrizzle: rain > 0, hasThunder: (weather?.code ?? 0) >= 95,
  });
}

/** Reads Open-Meteo's answer. Anything unexpected counts as not knowing. */
export function readWeather(answer: unknown): Weather | null {
  const current = (answer as { current?: Record<string, unknown> } | null)?.current;
  const { temperature_2m: celsius, weather_code: code, cloud_cover: cloud } = current ?? {};
  if (![celsius, code, cloud].every(Number.isFinite)) return null;
  return { celsius: celsius as number, code: code as number, cloud: clamp((cloud as number) / 100) };
}
