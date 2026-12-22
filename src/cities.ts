export type CityId = 'jp' | 'ny' | 'ch' | 'dn' | 'la' | 'np';

export interface City {
  id: CityId;
  group: 'japan' | 'usa' | 'nepal';
  en: string;
  ne: string;
  /** Short label used on the globe. */
  mark: { en: string; ne: string };
  tz: string;
  lat: number;
  lon: number;
}

export const CITIES: readonly City[] = [
  { id: 'jp', group: 'japan', en: 'Japan', ne: 'जापान', mark: { en: 'Japan', ne: 'जापान' }, tz: 'Asia/Tokyo', lat: 35.68, lon: 139.69 },
  { id: 'ny', group: 'usa', en: 'New York', ne: 'न्युयोर्क', mark: { en: 'NY', ne: 'NY' }, tz: 'America/New_York', lat: 40.71, lon: -74.01 },
  { id: 'ch', group: 'usa', en: 'Chicago', ne: 'शिकागो', mark: { en: 'CHI', ne: 'CHI' }, tz: 'America/Chicago', lat: 41.88, lon: -87.63 },
  { id: 'dn', group: 'usa', en: 'Denver', ne: 'डेनभर', mark: { en: 'DEN', ne: 'DEN' }, tz: 'America/Denver', lat: 39.74, lon: -104.99 },
  { id: 'la', group: 'usa', en: 'Los Angeles', ne: 'लस एन्जलस', mark: { en: 'LA', ne: 'LA' }, tz: 'America/Los_Angeles', lat: 34.05, lon: -118.24 },
  { id: 'np', group: 'nepal', en: 'Nepal', ne: 'नेपाल', mark: { en: 'Nepal', ne: 'नेपाल' }, tz: 'Asia/Kathmandu', lat: 27.72, lon: 85.32 },
];
