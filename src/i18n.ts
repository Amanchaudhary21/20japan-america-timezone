export type Lang = 'en' | 'ne';

const en = {
  title: 'Nepal, Japan and America time',
  tabClock: 'Clock',
  tabSecurity: 'Security',
  play: 'Play',
  pause: 'Pause',
  now: 'Now',
  sunView: 'Reset view',
  sun: 'Sun',
  slider: 'Move time forward',
  live: 'Live. This is the real time now.',
  ahead: '{t} from now',
  hint: 'Drag the Earth to turn it. Tap a place to compare its time.',
  asia: 'Nepal and Japan',
  usa: 'America',
  day: 'Day',
  night: 'Night',
  rise: 'Sunrise',
  set: 'Sunset',
  base: 'Comparing from here',
  same: 'Same time as {c}',
  later: '{t} ahead of {c}',
  earlier: '{t} behind {c}',
  h: 'h',
  m: 'min',
  noGlobe: 'This device cannot show the 3D Earth. The clocks still work.',
  secTitle: 'Your safety on this site',
  secIntro: 'This site only shows time. There is no login, no form and no ads.',
  secChecks: 'Checked on your device just now',
  https: 'Encrypted connection (HTTPS)',
  csp: 'Blocks scripts from other sites (CSP)',
  frame: 'Cannot be hidden inside another site',
  cookies: 'No cookies',
  third: 'Nothing loaded from other companies',
  on: 'On',
  off: 'Not on here',
  checking: 'Checking',
  secStore: 'What is saved',
  secStoreText: 'Only your language, 12 or 24 hour choice and compared place, on this device. Nothing is sent to us.',
  clear: 'Delete saved choices',
  cleared: 'Deleted.',
};

const ne: typeof en = {
  title: 'नेपाल, जापान र अमेरिकाको समय',
  tabClock: 'घडी',
  tabSecurity: 'सुरक्षा',
  play: 'चलाउनुहोस्',
  pause: 'रोक्नुहोस्',
  now: 'अहिले',
  sunView: 'सुरुको दृश्य',
  sun: 'सूर्य',
  slider: 'समय अगाडि सार्नुहोस्',
  live: 'यो अहिलेको वास्तविक समय हो।',
  ahead: 'अहिलेभन्दा {t} पछि',
  hint: 'पृथ्वी घुमाउन तान्नुहोस्। समय तुलना गर्न ठाउँ छान्नुहोस्।',
  asia: 'नेपाल र जापान',
  usa: 'अमेरिका',
  day: 'दिन',
  night: 'रात',
  rise: 'सूर्योदय',
  set: 'सूर्यास्त',
  base: 'यहाँबाट तुलना हुँदैछ',
  same: '{c} जस्तै समय',
  later: '{c} भन्दा {t} अगाडि',
  earlier: '{c} भन्दा {t} पछाडि',
  h: 'घण्टा',
  m: 'मिनेट',
  noGlobe: 'यो उपकरणमा 3D पृथ्वी देखिँदैन। घडी भने चल्छ।',
  secTitle: 'यो साइटमा तपाईंको सुरक्षा',
  secIntro: 'यो साइटले समय मात्र देखाउँछ। लगइन, फारम वा विज्ञापन छैन।',
  secChecks: 'तपाईंको उपकरणमा भर्खरै जाँचिएको',
  https: 'सुरक्षित जडान (HTTPS)',
  csp: 'अरू साइटका स्क्रिप्ट रोक्छ (CSP)',
  frame: 'अर्को साइटभित्र लुकाएर देखाउन मिल्दैन',
  cookies: 'कुकी छैन',
  third: 'अरू कम्पनीबाट केही लोड हुँदैन',
  on: 'चालु',
  off: 'यहाँ चालु छैन',
  checking: 'जाँच्दै',
  secStore: 'के सेभ हुन्छ',
  secStoreText: 'भाषा, 12 वा 24 घण्टे घडी र तुलना गर्ने ठाउँ मात्र, यही उपकरणमा। हामीलाई केही पठाइँदैन।',
  clear: 'सेभ भएको मेटाउनुहोस्',
  cleared: 'मेटियो।',
};

const NE_DAYS = ['आइत', 'सोम', 'मंगल', 'बुध', 'बिही', 'शुक्र', 'शनि'];
const NE_MONTHS = ['जनवरी', 'फेब्रुअरी', 'मार्च', 'अप्रिल', 'मे', 'जुन', 'जुलाई', 'अगस्ट', 'सेप्टेम्बर', 'अक्टोबर', 'नोभेम्बर', 'डिसेम्बर'];

/** Written by hand because some browsers have no Nepali dates. The date is a wall clock stored as UTC. */
export function nepaliDate(wall: number): string {
  const d = new Date(wall);
  return `${NE_DAYS[d.getUTCDay()]}, ${NE_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export type Key = keyof typeof en;
const TABLE: Record<Lang, typeof en> = { en, ne };

export function text(lang: Lang, key: Key, values: Record<string, string> = {}): string {
  return TABLE[lang][key].replace(/\{(\w)\}/g, (_, k: string) => values[k] ?? '');
}
