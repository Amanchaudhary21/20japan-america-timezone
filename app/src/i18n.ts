export type Lang = 'en' | 'ne';

const en = {
  title: 'Japan and America time',
  play: 'Play',
  pause: 'Pause',
  now: 'Now',
  orbitView: 'Sun and Earth',
  earthView: 'Earth close up',
  worldView: 'World map',
  photoLook: 'Satellite',
  mapLook: 'Map',
  areas: 'Places',
  loadingMap: 'Loading the map…',
  noMap: 'The map could not load. Check the internet and try again.',
  asia: 'Asia',
  europe: 'Europe',
  africa: 'Africa',
  northAmerica: 'North America',
  southAmerica: 'South America',
  oceania: 'Oceania',
  antarctica: 'Antarctica',
  search: 'Search',
  searchPlace: 'Country, city or place',
  searching: 'Searching…',
  pressSearch: 'Press Search to look for this place.',
  notFound: 'No place found. Try the English spelling.',
  noSearch: 'Search did not work. Check the internet and try again.',
  sun: 'Sun',
  note: 'Real speed: the Earth turns once in 24 hours and circles the Sun in 1 year. Sizes are not to scale.',
  slider: 'Move time forward',
  live: 'Live. This is the real time now.',
  ahead: '{t} from now',
  japan: 'Japan',
  nepal: 'Nepal',
  usa: 'America',
  day: 'Day',
  night: 'Night',
  base: 'Comparing from here',
  same: 'Same time as {c}',
  later: '{t} ahead of {c}',
  earlier: '{t} behind {c}',
  h: 'h',
  m: 'min',
  noGlobe: 'This device cannot show the 3D Earth. The clocks still work.',
};

const ne: typeof en = {
  title: 'जापान र अमेरिकाको समय',
  play: 'चलाउनुहोस्',
  pause: 'रोक्नुहोस्',
  now: 'अहिले',
  orbitView: 'सूर्य र पृथ्वी',
  earthView: 'पृथ्वी नजिकबाट',
  worldView: 'संसारको नक्सा',
  photoLook: 'साँचो फोटो',
  mapLook: 'नक्सा',
  areas: 'ठाउँहरू',
  loadingMap: 'नक्सा खुल्दैछ…',
  noMap: 'नक्सा खुलेन। इन्टरनेट जाँचेर फेरि प्रयास गर्नुहोस्।',
  asia: 'एसिया',
  europe: 'युरोप',
  africa: 'अफ्रिका',
  northAmerica: 'उत्तर अमेरिका',
  southAmerica: 'दक्षिण अमेरिका',
  oceania: 'ओसियानिया',
  antarctica: 'अन्टार्कटिका',
  search: 'खोज्नुहोस्',
  searchPlace: 'देश, सहर वा ठाउँ',
  searching: 'खोज्दैछ…',
  pressSearch: 'यो ठाउँ खोज्न "खोज्नुहोस्" थिच्नुहोस्।',
  notFound: 'ठाउँ भेटिएन। अंग्रेजीमा लेखेर हेर्नुहोस्।',
  noSearch: 'खोज्न सकिएन। इन्टरनेट जाँचेर फेरि प्रयास गर्नुहोस्।',
  sun: 'सूर्य',
  note: 'वास्तविक गति: पृथ्वी 24 घण्टामा आफैँ घुम्छ र 1 वर्षमा सूर्यलाई घुम्छ। आकार वास्तविक नापमा छैन।',
  slider: 'समय अगाडि सार्नुहोस्',
  live: 'यो अहिलेको वास्तविक समय हो।',
  ahead: 'अहिलेभन्दा {t} पछि',
  japan: 'जापान',
  nepal: 'नेपाल',
  usa: 'अमेरिका',
  day: 'दिन',
  night: 'रात',
  base: 'यहाँबाट तुलना हुँदैछ',
  same: '{c} जस्तै समय',
  later: '{c} भन्दा {t} अगाडि',
  earlier: '{c} भन्दा {t} पछाडि',
  h: 'घण्टा',
  m: 'मिनेट',
  noGlobe: 'यो उपकरणमा 3D पृथ्वी देखिँदैन। घडी भने चल्छ।',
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
