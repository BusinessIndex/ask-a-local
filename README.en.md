[한국어](README.md) | **English**

# Ask a Local · Seoul

A map of tips from people who actually live here, for visitors to Seoul.

Pick a neighborhood and see nearby restaurants, cafes, convenience stores, banks/ATMs and pharmacies, each with a one-line tip on what you should know before you go.

> ⚠️ The `[Sample]` places in `lib/data.ts` are **samples** for checking the layout. They are not real businesses and the coordinates are arbitrary. Only the 100-Year Shops are real data.

## Run

This is a Next.js app (App Router, TypeScript). You need Node.js 20 or later.

```bash
npm install
```

```bash
npm run dev
```

The place search in the add-a-tip popup uses Kakao place search. Create a `.env.local` file in the folder with your Kakao JavaScript key (it is not committed):

```
NEXT_PUBLIC_KAKAO_JS_KEY=<Kakao JavaScript key>
```

Get the key from [Kakao Developers](https://developers.kakao.com) and register the addresses the app runs on (`http://localhost:3000`, your deployed URL, etc.) under **Platform → Web**. Without a key, or on an unregistered address, it falls back to OpenStreetMap address search.

Open `http://localhost:3000`. Map tiles (OpenStreetMap) load from the internet, so you need to be online.

## Build and deploy

The app uses no server features, so it is exported as static files (`output: "export"` in `next.config.ts`).

```bash
npm run build
```

The Kakao key is baked in at build time. If Cloudflare builds the app, add `NEXT_PUBLIC_KAKAO_JS_KEY` to its build environment variables.

The result is written to `out/`. Cloudflare serves `out/` as-is, per `wrangler.jsonc`.

```bash
npx wrangler deploy
```

## Features

- **Neighborhood search**: works in English or Korean (`Yeoksam`, `역삼동`). "Near me" uses your current location.
- **Filters**: category, radius (500 m / 1 km / 2 km), and whether Apple Pay is accepted.
- **Place cards**: English name, Korean name (to show a taxi driver or staff), tip, tags, distance and walking time, and a KakaoMap directions link.
- **Add a tip**: "Add a tip" → search a place name or address (picking one fills in the location, Korean name and category), or tap the location on the map → fill in the form. Tips are saved in that browser only; "Export my tips" downloads them as JSON.
- **Add a tip to an existing place**: open a place's popup and press "Add a tip for this place" to attach another tip to it.

## Adding places

The data everyone sees lives in one file, [`lib/data.ts`](lib/data.ts).

1. Add the place in the app with "Add a tip" (the coordinates are captured for you).
2. Download `my-tips.json` with "Export my tips".
3. Paste the file's `places` entries into `SEED_PLACES` in `lib/data.ts` and commit.
4. `placeTips` holds tips added to existing places, keyed by place `id`. Copy them onto that place's entry as `more: [{ tip: "...", by: "..." }]`.

Entry format:

```js
{ id: "s1", name: "Pork soup & rice", ko: "돼지국밥집", cat: "food",
  lat: 37.5012, lng: 127.0351,
  tip: "Order at the kiosk by the door — it has an English button.",
  tags: ["English kiosk", "Apple Pay OK"], by: "Chulhee" }
```

- `cat`: one of `food`, `cafe`, `store`, `bank`, `pharmacy`, `heritage`. Add a line to `CATEGORIES` to create a new one.
- `tags`: conditions that matter to visitors. A tag containing `Apple Pay` is picked up by the Apple Pay filter.
- Searchable neighborhoods are in `AREAS`: currently five in Gangnam, plus Hongdae, Itaewon, Myeong-dong and Seongsu.

## 100-Year Shop data

98 of Seoul's 100-Year Shops (백년가게: government-designated businesses that have run for 30+ years) are included under the "100-Year Shop" category.

- Source: Korea's public data portal, [nationwide list of designated 100-Year Shops](https://www.data.go.kr/data/15132695/fileData.do) (as of 2026-08-20, no usage restrictions).
- The source has only names and addresses, so addresses were geocoded with OpenStreetMap. Of 181 shops in Seoul, only the 98 that matched at building level are included; the other 83 are listed in [`tools/baeknyeon-unmatched.csv`](tools/baeknyeon-unmatched.csv).
- English names are a mechanical romanization of the Korean name and may differ from a shop's official English name.
- To refresh: download a new CSV from the portal and run `python3 tools/import_baeknyeon.py <file.csv>` to regenerate `lib/baeknyeon.json`.

## Files

| File | Contents |
| --- | --- |
| `app/` | Page shell (`layout.tsx`, `page.tsx`) and styles (`globals.css`) |
| `components/App.tsx` | The whole screen: search, filters, list, state |
| `components/MapView.tsx` | Map, pins, popups (Leaflet) |
| `components/AddTipDialog.tsx` | Add-a-tip popup (add, edit, delete, export) |
| `components/PlaceTipDialog.tsx` | Popup for adding a tip to an existing place |
| `lib/data.ts` | Neighborhoods, categories, places |
| `lib/kakao.ts` | Kakao place search |
| `lib/baeknyeon.json` | 100-Year Shop data (generated) |
| `tools/` | 100-Year Shop import script and geocode cache |

## Not there yet

- There is no server, so tips added in the app are not visible to anyone else. To share one, put it in `lib/data.ts`.
- Map labels are shown in Korean.
