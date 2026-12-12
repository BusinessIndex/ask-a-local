**한국어** | [English](README.en.md)

# Ask a Local · Seoul

A map of tips from people who actually live here, for visitors to Seoul.

로컬이 직접 알려주는 정보를 지도에 모아, 한국을 찾은 외국인에게 보여주는 앱입니다.
동네를 고르면 그 근처의 맛집, 카페, 편의점, 은행/ATM, 약국과 "가보면 알아야 할 것" 한 줄 팁이 나옵니다.

> ⚠️ `lib/data.ts`의 `[Sample]` 장소는 화면 확인용 **샘플**입니다. 실제 가게가 아니고 좌표도 임의입니다. 백년가게(100-Year Shop)만 실제 데이터입니다.

## 실행

Next.js(App Router, TypeScript) 앱입니다. Node.js 20 이상이 필요합니다.

```bash
npm install
```

```bash
npm run dev
```

팁 추가 팝업의 가게 검색은 카카오 장소 검색을 씁니다. 폴더에 `.env.local` 파일을 만들고 카카오 JavaScript 키를 넣습니다(git에는 올라가지 않습니다).

```
NEXT_PUBLIC_KAKAO_JS_KEY=<카카오 JavaScript 키>
```

키는 [카카오 개발자 사이트](https://developers.kakao.com)에서 발급하고, **플랫폼 → Web**에 앱을 띄울 주소(`http://localhost:3000`, 배포 주소 등)를 등록해야 동작합니다. 키가 없거나 등록되지 않은 주소에서는 OpenStreetMap 주소 검색으로 대신합니다.

`http://localhost:3000` 에서 확인합니다. 지도 타일(OpenStreetMap)을 인터넷에서 불러오므로 온라인 상태여야 합니다.

## 빌드와 배포

서버 기능을 쓰지 않아서 정적 파일로 내보냅니다(`next.config.ts`의 `output: "export"`).

```bash
npm run build
```

카카오 키는 빌드할 때 결과물에 들어갑니다. Cloudflare 자동 배포에서 빌드한다면 빌드 환경변수에 `NEXT_PUBLIC_KAKAO_JS_KEY`를 넣어야 합니다.

결과물은 `out/` 폴더에 생깁니다. Cloudflare는 `wrangler.jsonc` 설정대로 `out/`을 그대로 올립니다.

```bash
npx wrangler deploy
```

## 기능

- **동네 검색**: 영문·한글 모두 가능 (`Yeoksam`, `역삼동`). "Near me"는 현재 위치 기준.
- **필터**: 카테고리, 반경(500 m / 1 km / 2 km), Apple Pay 가능 여부.
- **장소 카드**: 영문 이름, 한글 상호(택시 기사나 직원에게 보여주는 용도), 팁, 태그, 거리와 도보 시간, 카카오맵 길찾기 링크.
- **팁 추가**: "Add a tip" → 가게 이름이나 주소 검색(고르면 위치, 한글 상호, 카테고리가 채워짐), 또는 지도에서 위치 선택 → 입력. 그 브라우저에만 저장되며 "Export my tips"로 JSON을 내려받을 수 있습니다.
- **기존 장소에 팁 추가**: 장소의 말풍선에서 "Add a tip for this place"를 누르면 그 장소에 팁을 덧붙일 수 있습니다.

## 장소 추가하기

모두에게 보이는 데이터는 [`lib/data.ts`](lib/data.ts) 하나에 들어 있습니다.

1. 앱에서 "Add a tip"으로 장소를 추가합니다 (좌표가 자동으로 잡힙니다).
2. "Export my tips"로 `my-tips.json`을 내려받습니다.
3. 파일의 `places` 항목을 `lib/data.ts`의 `SEED_PLACES`에 붙여넣고 커밋합니다.
4. `placeTips`는 기존 장소에 덧붙인 팁입니다(장소 `id`별). 해당 장소 항목에 `more: [{ tip: "...", by: "..." }]`로 옮겨 적습니다.

항목 형식:

```js
{ id: "s1", name: "Pork soup & rice", ko: "돼지국밥집", cat: "food",
  lat: 37.5012, lng: 127.0351,
  tip: "Order at the kiosk by the door — it has an English button.",
  tags: ["English kiosk", "Apple Pay OK"], by: "Chulhee" }
```

- `cat`: `food`, `cafe`, `store`, `bank`, `pharmacy`, `heritage` 중 하나. 카테고리는 `CATEGORIES`에 한 줄 추가하면 늘어납니다.
- `tags`: 외국인에게 중요한 조건. 태그에 `Apple Pay`가 들어 있으면 Apple Pay 필터에 잡힙니다.
- 검색되는 동네는 `AREAS`에 있습니다. 현재 강남 5개 동과 홍대, 이태원, 명동, 성수.

## 백년가게 데이터

서울의 백년가게(정부 지정, 30년 이상 운영한 가게) 98곳이 "100-Year Shop" 카테고리로 들어 있습니다.

- 출처: 공공데이터포털 [전국 백년가게 지정리스트 현황 정보](https://www.data.go.kr/data/15132695/fileData.do) (2026-08-20 기준, 이용허락범위 제한 없음)
- 원본에는 상호와 주소만 있어 주소를 OpenStreetMap으로 좌표 변환했습니다. 서울 181곳 중 건물 단위로 정확히 잡힌 98곳만 넣었고, 나머지 83곳은 [`tools/baeknyeon-unmatched.csv`](tools/baeknyeon-unmatched.csv)에 있습니다.
- 영문 이름은 한글 상호를 기계적으로 로마자 변환한 것이라 가게의 공식 영문명과 다를 수 있습니다.
- 갱신: 포털에서 CSV를 새로 받아 `python3 tools/import_baeknyeon.py <파일.csv>` 를 실행하면 `lib/baeknyeon.json`이 다시 만들어집니다.

## 파일

| 파일 | 내용 |
| --- | --- |
| `app/` | 페이지 틀(`layout.tsx`, `page.tsx`)과 스타일(`globals.css`) |
| `components/App.tsx` | 화면 전체: 검색, 필터, 목록, 상태 관리 |
| `components/MapView.tsx` | 지도, 핀, 말풍선 (Leaflet) |
| `components/AddTipDialog.tsx` | 팁 추가 팝업 (추가, 수정, 삭제, 내보내기) |
| `components/PlaceTipDialog.tsx` | 기존 장소에 팁을 덧붙이는 팝업 |
| `lib/data.ts` | 동네, 카테고리, 장소 데이터 |
| `lib/kakao.ts` | 카카오 장소 검색 |
| `lib/baeknyeon.json` | 백년가게 데이터 (자동 생성) |
| `tools/` | 백년가게 가져오기 스크립트와 좌표 캐시 |

## 아직 없는 것

- 서버가 없어서 앱에서 추가한 팁은 다른 사람에게 보이지 않습니다. 공유하려면 `lib/data.ts`에 넣어야 합니다.
- 지도 라벨이 한글로 표시됩니다.
