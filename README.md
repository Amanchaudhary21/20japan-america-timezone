# Japan and America time

**Open the site:** https://20japan-america-timezone.vercel.app/ or https://amanchaudhary21.github.io/20japan-america-timezone/

Live clocks for Japan, New York, Chicago, Denver and Los Angeles, with Nepal at the end, on a 3D Earth with real day and night.

- See the Earth go around the Sun at its real speed: one turn in 24 hours, one orbit in a year (sizes are not to scale)
- Open the close-up view and drag the Earth, or tap a place to compare its time with the others
- Open the world map to zoom from the whole Earth to the streets, see it as a photo or a map, and find any country, city or place
- Zoom in to a town to see real photos of it, and open Street View there
- Press My location to go to where you are now
- Play or slide time forward up to 24 hours
- English and Nepali, 12 and 24 hour clocks

## Run it

```
npm install
npm run dev
```

`npm run build` checks the TypeScript and writes the site to `docs/`, which GitHub Pages shows. Run it before you push a change.

## Files

| File | What it does |
| --- | --- |
| `app/index.html` | Page structure |
| `app/src/style.css` | Design and mobile layout |
| `app/src/main.ts` | Clocks and buttons |
| `app/src/globe.ts` | The Sun with the whole orbit (three.js) |
| `app/src/closeup.ts` | The Earth close up |
| `app/src/world.ts` | World map with zoom (MapLibre) |
| `app/src/photos.ts` | Photos of the places on the map, and the Street View link |
| `app/src/areas.ts` | List of continents and countries, and the search |
| `app/src/countries.ts` | Country names, capitals and positions |
| `app/src/marks.ts` | Dots and names on the Earth |
| `app/src/stars.ts` | Stars |
| `app/src/sun.ts` | Position of the Sun |
| `app/src/store.ts` | Saved choices on the device |
| `app/src/i18n.ts` | English and Nepali text |
| `index.html` | Sends GitHub Pages visitors to `docs/` |
| `docs/` | The built site |
| `vercel.json` | Security headers |

Earth images come from the three-globe package and are based on NASA imagery.

The world map needs the internet. It uses [OpenFreeMap](https://openfreemap.org) with OpenStreetMap data, [Sentinel-2 cloudless](https://s2maps.eu) photos by EOX (CC BY 4.0, modified Copernicus Sentinel data 2016 and 2017), and [Photon](https://photon.komoot.io) for the search. The country list comes from [world-countries](https://github.com/mledoze/countries) (ODbL). Place photos come from [Wikimedia Commons](https://commons.wikimedia.org), each shown with its author and licence. Street View opens in Google Maps.
