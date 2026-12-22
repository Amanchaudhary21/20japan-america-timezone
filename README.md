# Japan and America time

Live clocks for Japan, New York, Chicago, Denver and Los Angeles, with Nepal at the end, on a 3D Earth with real day and night.

- Drag the Earth, or tap a place to compare its time with the others
- Play or slide time forward up to 24 hours
- English and Nepali, 12 and 24 hour clocks

## Run it

```
npm install
npm run dev
```

`npm run build` checks the TypeScript and writes the site to `dist/`.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page structure |
| `src/style.css` | Design and mobile layout |
| `src/main.ts` | Clocks and buttons |
| `src/globe.ts` | 3D Earth, Sun and stars (three.js) |
| `src/sun.ts` | Position of the Sun |
| `src/store.ts` | Saved choices on the device |
| `src/i18n.ts` | English and Nepali text |
| `vercel.json` | Security headers |

Earth images come from the three-globe package and are based on NASA imagery.
