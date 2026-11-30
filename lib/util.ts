import type { LatLng } from "./types";

export const STORE_KEY = "localguide.myTips.v1"; // 내가 추가한 장소
export const PLACE_TIPS_KEY = "localguide.placeTips.v1"; // 기존 장소에 덧붙인 팁
export const NAME_KEY = "localguide.myName"; // 제보자 이름

export const QUICK_TAGS = ["English menu", "English spoken", "Foreign cards OK", "Apple Pay OK", "Solo-friendly", "Vegetarian option", "24h", "Tax refund"];

export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const store = {
  get<T>(key: string, fallback: T): T {
    try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback; } catch { return fallback; }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: keep in memory */ }
  },
};

/** 두 좌표 사이 거리(m) */
export function meters(a: LatLng, b: LatLng) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const fmtDist = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
export const walkMin = (m: number) => Math.max(1, Math.round(m / 75)); // ~4.5 km/h

/** Leaflet 말풍선은 HTML 문자열로 만들기 때문에 직접 이스케이프한다 */
export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export const hasApplePay = (tags?: string[]) => (tags || []).some(t => /apple\s*pay/i.test(t));
