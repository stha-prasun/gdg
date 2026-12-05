export const DISASTER_REPOSITORY = Symbol('DISASTER_REPOSITORY');

export const COUNTRIES = ['Nepal', 'India', 'China'] as const;

export type Country = (typeof COUNTRIES)[number];

export const SEARCH_MODEL = process.env.GROQ_SEARCH_MODEL ?? 'qwen/qwen3.8-27b';
export const VERIFY_MODEL =
  process.env.GROQ_VERIFY_MODEL ?? 'openai/gpt-oss-20b';
export const NLI_MODEL =
  process.env.NLI_MODEL ?? 'typeform/distilbert-base-uncased-mnli';

export const MAX_AGE_DAYS = Number(process.env.MAX_AGE_DAYS ?? 3);
export const MIN_DISTINCT_DOMAINS = 2;
export const CONFIDENCE_THRESHOLD = 0.7;
export const BORDERLINE_LOW = 0.5;

export const USGS_ENDPOINT = 'https://earthquake.usgs.gov/fdsnws/event/1/query';

export const TRUSTED_DOMAINS = new Set<string>([
  'reuters.com',
  'apnews.com',
  'bbc.com',
  'bbc.co.uk',
  'aljazeera.com',
  'reliefweb.int',
  'un.org',
  'ifrc.org',
  'wmo.int',
  'usgs.gov',
  'cnn.com',
  'theguardian.com',
  'dw.com',
  'france24.com',
  'channelnewsasia.com',
  'kathmandupost.com',
  'risingnepaldaily.com',
  'myrepublica.nagariknetwork.com',
  'onlinekhabar.com',
  'bipad.gov.np',
  'seismonepal.gov.np',
  'thehindu.com',
  'indianexpress.com',
  'hindustantimes.com',
  'ndtv.com',
  'timesofindia.indiatimes.com',
  'pib.gov.in',
  'ndma.gov.in',
  'mausam.imd.gov.in',
  'xinhuanet.com',
  'english.news.cn',
  'chinadaily.com.cn',
  'cgtn.com',
  'scmp.com',
  'globaltimes.cn',
]);

export const SYNDICATION_DOMAINS = new Set<string>([
  'facebook.com',
  'x.com',
  'twitter.com',
  'reddit.com',
  'instagram.com',
  'youtube.com',
  'tiktok.com',
  'yahoo.com',
  'aol.com',
  'msn.com',
  'flipboard.com',
  'newsbreak.com',
]);

export const BBOX: Record<Country, [number, number, number, number]> = {
  Nepal: [26.3, 30.5, 80.0, 88.3],
  India: [6.0, 36.0, 68.0, 98.0],
  China: [18.0, 54.0, 73.0, 135.0],
};

export const LEVELS = ['moderate', 'high', 'critical'] as const;

export type UrgencyLevelValue = (typeof LEVELS)[number];

export const LEVEL_RANK: Record<UrgencyLevelValue, number> = {
  moderate: 0,
  high: 1,
  critical: 2,
};

export const LABEL_TO_LEVEL: Record<string, UrgencyLevelValue> = {
  'minor with limited local impact': 'moderate',
  'serious with significant damage and casualties': 'high',
  'catastrophic with mass casualties and widespread destruction': 'critical',
};

export function getActiveCountries(): Country[] {
  const configured = (process.env.DISASTER_COUNTRIES ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  const valid = configured.filter((value): value is Country =>
    (COUNTRIES as readonly string[]).includes(value),
  );

  return valid.length > 0 ? valid : [...COUNTRIES];
}
