import type { Language } from '../i18n/index.ts';

export const checks = ['free', 'ads', 'analytics', 'tracking', 'account', 'source', 'connections', 'accuracy', 'accessibility', 'upkeep'] as const;
export type Check = typeof checks[number];

export const categories = {
  privacy: ['Privacy and security', 'Privacidad y seguridad'],
  maps: ['Maps and geography', 'Mapas y geografía'],
  science: ['Science and discovery', 'Ciencia y descubrimiento'],
  education: ['Education', 'Educación'],
  images: ['Photography and images', 'Fotografía e imágenes'],
  media: ['Audio and video', 'Audio y video'],
  writing: ['Writing and productivity', 'Escritura y productividad'],
  maths: ['Maths and engineering', 'Matemáticas e ingeniería'],
  development: ['Developer tools', 'Herramientas de desarrollo'],
  everyday: ['Everyday life', 'Vida cotidiana'],
  art: ['Art and creativity', 'Arte y creatividad'],
  discoveries: ['Unexpected finds', 'Hallazgos inesperados'],
} as const;

// Only editorially approved copy belongs in this bundle. See docs/select-rubric.md.
type Localized = Record<Language, string>;
export type WebAddress = `https://${string}`;
export type PublishedReview = {
  category: keyof typeof categories;
  name: string;
  url: WebAddress;
  checked: string;
  task: Localized;
  verdict: Localized; // What readers would miss if this site disappeared.
  dataFlow: Localized;
  limits: Localized;
  source: WebAddress;
  license: string;
  privacy: WebAddress;
  // Record the public evidence for each pass. Failed or pending reviews stay out.
  evidence: Record<Check, Localized>;
};

export const published: readonly PublishedReview[] = [];

export function reviewStatus(review: PublishedReview, now: number) {
  const timestamp = Date.parse(review.checked);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== review.checked || timestamp > now) return 'invalid';
  const fields = [review.task, review.verdict, review.dataFlow, review.limits, ...checks.map(key => review.evidence[key])];
  if (!review.license.trim() || !review.name.trim() || fields.some(field => !field?.en?.trim() || !field.es?.trim())) return 'incomplete';
  for (const link of [review.url, review.privacy, review.source]) {
    if (!URL.canParse(link)) return 'invalid';
    const target = new URL(link);
    if (target.protocol !== 'https:' || target.username || target.password) return 'invalid';
  }
  const ageDays = (now - timestamp) / 86_400_000;
  if (ageDays >= 90) return 'expired';
  return ageDays >= 76 ? 'due' : 'current';
}
