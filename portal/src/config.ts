export interface PublicConfig {
  publicGristUrl?: string;
  publicCandlrUrl?: string;
  publicBookplateUrl?: string;
  publicFloorplanUrl?: string;
  publicBlockbenchUrl?: string;
  publicGlyphrUrl?: string;
  publicJscadUrl?: string;
  publicFossflowUrl?: string;
  publicVvvebUrl?: string;
  publicGridUrl?: string;
  publicOpenreelUrl?: string;
  publicGraphiteUrl?: string;
  publicMicrostudioUrl?: string;
  publicLatexUrl?: string;
  publicSpeedUrl?: string;
  publicWallabagUrl?: string;
  publicTripUrl?: string;
  publicChessUrl?: string;
  publicProjectsUrl?: string;
  publicDonetickUrl?: string;
  publicBeaverHabitsUrl?: string;
  publicNewslettersUrl?: string;
  publicAliasesUrl?: string;
  publicChatUrl?: string;
  publicEventsUrl?: string;
  publicQuizUrl?: string;
  publicLinksUrl?: string;
  publicExpandUrl?: string;
  publicReaderUrl?: string;
  publicStructablesUrl?: string;
  publicWikimoreUrl?: string;
  publicFreetarUrl?: string;
  publicCalendarUrl?: string;
  publicExpensesUrl?: string;
  publicWishlistUrl?: string;
  publicKitchenUrl?: string;
  publicSnippetsUrl?: string;
  publicBookmarksUrl?: string;
  publicTasksUrl?: string;
  publicSnippetLibraryUrl?: string;
  publicLocalResumeUrl?: string;

  publicPortalOrigin: string;
  projectName: string;
  projectTagline: string;
  projectTaglineEn: string;
  projectTaglineEs: string;
  sourceCodeUrl: string;
  supportUrl: string;
  contactUrl: string;
  publicSearchUrl: string;
  publicRedditUrl: string;
  publicRssUrl: string;
  publicPasteUrl: string;
  publicPdfUrl: string;
  publicConvertUrl: string;
  publicToolsUrl: string;
  publicDeveloperToolsUrl: string;
  publicEncryptUrl: string;
  publicDrawUrl: string;
  publicQrUrl: string;
  publicQrToolsUrl: string;
  publicZipUrl: string;
  publicChartsUrl: string;
  publicAudioUrl: string;
  publicPaintUrl: string;
  publicWhiteboardUrl: string;
  publicCollabUrl: string;
  publicSvgUrl: string;
  publicCyberchefUrl: string;
  publicScrubUrl: string;
  publicMindmapUrl: string;
  publicLivecodesUrl?: string;
  publicMapsUrl: string;
  publicCalcUrl: string;
  publicPlanUrl: string;
  publicPadUrl: string;
  publicFormsUrl: string;
  publicMeetUrl: string;
  publicInstagramUrl: string;
  publicBridgeUrl: string;
  publicNotifyUrl: string;
  publicSecretUrl: string;
  publicDropUrl: string;
  publicStatusUrl: string;
  publicPythonUrl: string;
  publicTranscribeUrl: string;
  publicWakapiUrl: string;
  publicResumeUrl: string;
  publicDesignUrl: string;
  publicBudgetUrl: string;
  publicPollUrl: string;
  publicTumblrUrl: string;
  publicTenorUrl: string;
  publicFmdUrl: string;
  publicPollarisUrl: string;
  publicBinternetUrl: string;
  publicGothubUrl: string;
  publicTranslateUrl: string;
  publicBooksUrl: string;
  publicFourgetUrl: string;
  publicOverflowUrl: string;
  publicTwitchUrl: string;
  publicLyricsUrl: string;
  publicDegoogUrl: string;
  publicMumbleUrl: string;
  searxngDeployedVersion: string;
  privatebinDeployedVersion: string;
  listedServices: string[];
  enabledServices: string[];
  defaultLanguage: 'en' | 'es';
}

export const mastodon = {
  name: 'Mastodon',
  href: 'https://mastodon.social/@utilibre',
  handle: '@utilibre@mastodon.social',
  feed: 'https://mastodon.social/@utilibre.rss',
} as const;

const bluesky = {
  name: 'Bluesky',
  href: 'https://bsky.app/profile/utilibre.org',
  handle: '@utilibre.org',
  // The profile advertises the account's stable DID for its feed.
  feed: 'https://bsky.app/profile/did:plc:ow2fsfayibo46qkav44yplfl/rss',
} as const;

export const projectProfiles = [mastodon, bluesky] as const;

// Only the validated public origin can assert these identities. The server
// withholds it in private previews, even on an otherwise official domain.
export function isOfficialPortal(config: PublicConfig) {
  return config.publicPortalOrigin === 'https://utilibre.org';
}

const defaults: PublicConfig = {
  publicLatexUrl: '',
  publicSpeedUrl: '',
  publicWallabagUrl: '',
  publicTripUrl: '',
  publicChessUrl: '',
  publicProjectsUrl: '',
  publicDonetickUrl: '',
  publicBeaverHabitsUrl: '',
  publicNewslettersUrl: '',
  publicAliasesUrl: '',
  publicChatUrl: '',
  publicEventsUrl: '',
  publicQuizUrl: '',
  publicLinksUrl: '',
  publicExpandUrl: '',
  publicReaderUrl: '',
  publicStructablesUrl: '',
  publicWikimoreUrl: '',
  publicFreetarUrl: '',
  publicCalendarUrl: '',
  publicExpensesUrl: '',
  publicWishlistUrl: '',
  publicKitchenUrl: '',
  publicSnippetsUrl: '',
  publicBookmarksUrl: '',
  publicTasksUrl: '',
  publicSnippetLibraryUrl: '',
  publicLocalResumeUrl: '',

  publicPortalOrigin: '',
  projectName: 'Utilibre',
  projectTagline: 'Free and open-source tools.',
  projectTaglineEn: 'Free and open-source tools.',
  projectTaglineEs: 'Software libre y gratuito.',
  sourceCodeUrl: '',
  supportUrl: '',
  contactUrl: '',
  publicSearchUrl: '',
  publicRedditUrl: '',
  publicRssUrl: '',
  publicPasteUrl: '',
  publicPdfUrl: '',
  publicConvertUrl: '',
  publicToolsUrl: '',
  publicDeveloperToolsUrl: '',
  publicEncryptUrl: '',
  publicDrawUrl: '',
  publicQrUrl: '',
  publicQrToolsUrl: '',
  publicZipUrl: '',
  publicChartsUrl: '',
  publicAudioUrl: '',
  publicPaintUrl: '',
  publicWhiteboardUrl: '',
  publicCollabUrl: '',
  publicSvgUrl: '',
  publicCyberchefUrl: '',
  publicScrubUrl: '',
  publicMindmapUrl: '',
  publicLivecodesUrl: '',
  publicMapsUrl: '',
  publicCalcUrl: '',
  publicPlanUrl: '',
  publicPadUrl: '',
  publicFormsUrl: '',
  publicMeetUrl: '',
  publicInstagramUrl: '',
  publicBridgeUrl: '',
  publicNotifyUrl: '',
  publicSecretUrl: '',
  publicDropUrl: '',
  publicStatusUrl: '',
  publicPythonUrl: '',
  publicTranscribeUrl: '',
  publicWakapiUrl: '',
  publicResumeUrl: '',
  publicDesignUrl: '',
  publicBudgetUrl: '',
  publicPollUrl: '',
  publicTumblrUrl: '',
  publicTenorUrl: '',
  publicFmdUrl: '',
  publicPollarisUrl: '',
  publicBinternetUrl: '',
  publicGothubUrl: '',
  publicTranslateUrl: '',
  publicBooksUrl: '',
  publicFourgetUrl: '',
  publicOverflowUrl: '',
  publicTwitchUrl: '',
  publicLyricsUrl: '',
  publicDegoogUrl: '',
  publicMumbleUrl: '',
  searxngDeployedVersion: '',
  privatebinDeployedVersion: '',
  listedServices: [],
  enabledServices: [],
  defaultLanguage: 'en',
};

export const PUBLIC_CONFIG_TIMEOUT_MS = 5_000;

export async function loadPublicConfig(): Promise<PublicConfig> {
  // Production HTML includes only the same sanitized public fields as the
  // config endpoint. Boot from those fields without another request (and
  // without depending on crawlers fetching an intentionally blocked API).
  if (typeof document !== 'undefined') {
    const embedded = document.querySelector<HTMLScriptElement>('script#public-page-config[type="application/json"]');
    if (embedded?.textContent) {
      try { return normalizePublicConfig(JSON.parse(embedded.textContent)); } catch { /* Fall back to the public endpoint. */ }
    }
  }
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      requestPublicConfig(controller.signal),
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => {
          controller.abort();
          reject(new Error('public_config_timeout'));
        }, PUBLIC_CONFIG_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return defaults;
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}

async function requestPublicConfig(signal: AbortSignal): Promise<PublicConfig> {
  const response = await fetch('/_portal/config', {
    credentials: 'omit',
    cache: 'no-store',
    signal,
  });
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return defaults;
  return normalizePublicConfig(await response.json());
}

function normalizePublicConfig(input: unknown): PublicConfig {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return defaults;
  const value = input as Partial<PublicConfig>;
  return {
    ...defaults,
    ...Object.fromEntries(Object.entries(value).filter(([, item]) => typeof item === 'string')),
    enabledServices: Array.isArray(value.enabledServices) ? value.enabledServices.filter((item): item is string => typeof item === 'string') : [],
    listedServices: Array.isArray(value.listedServices) ? value.listedServices.filter((item): item is string => typeof item === 'string') : [],
    defaultLanguage: value.defaultLanguage === 'es' ? 'es' : 'en',
  };
}
