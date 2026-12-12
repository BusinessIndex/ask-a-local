// 카카오 장소 검색 (Kakao Maps JavaScript SDK 의 services 라이브러리).
// JavaScript 키는 카카오 개발자 사이트에 등록한 도메인에서만 동작하는 공개용 키라 브라우저에서 바로 쓴다.
import type { LatLng } from "./types";

const KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;

/** 검색 결과 한 건 (필요한 필드만) */
export type KakaoPlace = {
  id: string;
  place_name: string;
  address_name: string;
  road_address_name: string;
  category_group_code: string;
  category_name: string;
  phone: string;
  x: string; // 경도
  y: string; // 위도
};

type Status = "OK" | "ZERO_RESULT" | "ERROR";
type KakaoSDK = {
  maps: {
    load(cb: () => void): void;
    LatLng: new (lat: number, lng: number) => unknown;
    services: {
      Status: Record<Status, Status>;
      SortBy: { ACCURACY: string; DISTANCE: string };
      Places: new () => {
        keywordSearch(q: string, cb: (data: KakaoPlace[], status: Status) => void, opts?: Record<string, unknown>): void;
      };
    };
  };
};
declare global { interface Window { kakao?: KakaoSDK } }

/** 카카오 카테고리 그룹 코드 -> 이 앱의 카테고리 */
export const KAKAO_CAT: Record<string, string> = { FD6: "food", CE7: "cafe", CS2: "store", BK9: "bank", PM9: "pharmacy" };

let loading: Promise<KakaoSDK | null> | null = null;

/** SDK 를 한 번만 불러온다. 키가 없거나 불러오지 못하면 null (호출하는 쪽은 OpenStreetMap 검색으로 대신한다) */
export function loadKakao(): Promise<KakaoSDK | null> {
  if (!KEY) return Promise.resolve(null);
  if (window.kakao?.maps?.services) return Promise.resolve(window.kakao);
  loading ??= new Promise(resolve => {
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KEY}&libraries=services&autoload=false`;
    s.onload = () => (window.kakao ? window.kakao.maps.load(() => resolve(window.kakao!)) : resolve(null));
    s.onerror = () => { loading = null; resolve(null); }; // 다음에 다시 시도
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * 가게 이름이나 주소로 찾는다. near 가 있으면 그 근처(20km 안)를 정확도 순으로.
 * 반환: 결과 목록 (없으면 빈 배열), 카카오를 쓸 수 없으면 null.
 */
export async function searchKakao(q: string, near?: LatLng): Promise<KakaoPlace[] | null> {
  const k = await loadKakao();
  if (!k) return null;
  const { services } = k.maps;
  return new Promise(resolve => {
    new services.Places().keywordSearch(
      q,
      (data, status) => resolve(status === services.Status.OK ? data : status === services.Status.ZERO_RESULT ? [] : null),
      { size: 10, ...(near && { location: new k.maps.LatLng(near.lat, near.lng), radius: 20000, sort: services.SortBy.ACCURACY }) },
    );
  });
}
