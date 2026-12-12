"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import L from "leaflet";
import { CATEGORIES, CAT_BY_ID, SOJU_LEVELS, sojuBottles } from "@/lib/data";
import type { Category, ExtraTip, LatLng, Place, PlaceTips } from "@/lib/types";
import { TILE_ATTRIBUTION, TILE_URL, esc } from "@/lib/util";

export type MapHandle = { getCenter(): LatLng };

type Props = {
  center: LatLng;
  radius: number;
  /** 지금 필터에 걸린 장소들 */
  places: Place[];
  placeTips: PlaceTips;
  /** 바뀔 때마다 그 장소로 옮겨 말풍선을 연다 (n 은 같은 장소를 다시 누를 때를 위한 카운터) */
  focus: { id: string; n: number } | null;
  onSelect(id: string): void;
  onAddTip(placeId: string): void;
  onRemoveTip(placeId: string, tipId: string): void;
};

export const pinIcon = (cat: Category) =>
  L.divIcon({
    className: "",
    html: `<div class="pin" style="background:${cat.color}"><i>${cat.emoji}</i></div>`,
    iconSize: [34, 34], iconAnchor: [17, 34], popupAnchor: [0, -32],
  });

const tagsHtml = (p: Place) =>
  p.tags?.length ? `<div class="tags">${p.tags.map(t => `<span>${esc(t)}</span>`).join("")}</div>` : "";

/** 데이터 파일의 추가 팁(more)과 이 브라우저에서 덧붙인 팁(지울 수 있음) */
export const extraTips = (p: Place, placeTips: PlaceTips): (ExtraTip & { mine?: boolean })[] => [
  ...(p.more || []),
  ...(placeTips[p.id] || []).map(t => ({ ...t, mine: true })),
];

// Leaflet 말풍선은 React 바깥에서 그려지므로 HTML 문자열로 만든다. 사용자 입력은 모두 esc() 를 거친다.
function popupHtml(p: Place, placeTips: PlaceTips) {
  const dest = encodeURIComponent((p.ko || p.name).replace(/,/g, " "));
  const more = extraTips(p, placeTips).map(t => `<div class="more">
      <p class="tip">${esc(t.tip)}</p>
      <div class="by">${t.by ? `Tip from ${esc(t.by)}` : "Another tip"}${t.mine ? ` · <button type="button" class="link" data-remove-tip="${esc(t.id)}" data-place="${esc(p.id)}">Remove</button>` : ""}</div>
    </div>`).join("");
  return `<div class="nm">${esc(p.name)}</div>
    ${p.ko ? `<div class="ko">${esc(p.ko)}</div>` : ""}
    ${p.addr ? `<div class="by">${esc(p.addr)}</div>` : ""}
    ${p.soju ? `<div class="sojuBadge">${sojuBottles(p.soju)} Level ${p.soju}: ${esc(SOJU_LEVELS[p.soju - 1].title)}<small>${esc(SOJU_LEVELS[p.soju - 1].desc)}</small></div>` : ""}
    <p class="tip">${esc(p.tip)}</p>${tagsHtml(p)}
    ${p.by ? `<div class="by">Tip from ${esc(p.by)}</div>` : ""}
    ${more}
    <button type="button" class="addHere" data-add-tip="${esc(p.id)}">＋ Add a tip for this place</button>
    <a href="https://map.kakao.com/link/to/${dest},${p.lat},${p.lng}" target="_blank" rel="noopener">Directions (KakaoMap) ↗</a>`;
}

const MapView = forwardRef<MapHandle, Props>(function MapView(props, ref) {
  const { center, radius, places, placeTips, focus } = props;
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const circle = useRef<L.Circle | null>(null);
  const here = useRef<L.Marker | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  /** 말풍선이 열려 있는 장소. 핀을 다시 그린 뒤에도 다시 열어 주기 위해 기억한다. */
  const openId = useRef<string | null>(null);
  // 지도 이벤트 핸들러는 한 번만 걸리므로 최신 콜백은 ref 로 읽는다
  const cb = useRef(props);
  cb.current = props;

  useImperativeHandle(ref, () => ({
    getCenter: () => {
      const c = map.current!.getCenter();
      return { lat: c.lat, lng: c.lng };
    },
  }));

  // 지도 만들기 (한 번)
  useEffect(() => {
    const m = L.map(el.current!, { zoomControl: false }).setView([center.lat, center.lng], 16);
    L.control.zoom({ position: "bottomright" }).addTo(m);
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    circle.current = L.circle([center.lat, center.lng], { radius, color: "#e8590c", weight: 1, fillOpacity: 0.05, interactive: false }).addTo(m);
    here.current = L.marker([center.lat, center.lng], {
      icon: L.divIcon({ className: "", html: '<div class="here"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }),
      interactive: false, keyboard: false,
    }).addTo(m);

    // 말풍선 안의 버튼. Leaflet 이 말풍선의 클릭을 밖으로 내보내지 않으므로 말풍선 요소에 직접 건다.
    m.on("popupopen", e => {
      const box = e.popup.getElement();
      if (!box || box.dataset.bound) return;
      box.dataset.bound = "1";
      box.addEventListener("click", ev => {
        const t = ev.target as HTMLElement;
        const add = t.closest<HTMLElement>("[data-add-tip]");
        if (add) return cb.current.onAddTip(add.dataset.addTip!);
        const rm = t.closest<HTMLElement>("[data-remove-tip]");
        if (rm) cb.current.onRemoveTip(rm.dataset.place!, rm.dataset.removeTip!);
      });
    });
    map.current = m;
    return () => { m.remove(); map.current = null; markers.current.clear(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 기준 위치나 반경이 바뀌면 원을 옮기고 반경이 다 보이게 맞춘다.
  // circle.getBounds() 는 현재 줌의 픽셀 반경에 의존해 부정확할 수 있어 직접 계산한다.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    circle.current!.setLatLng([center.lat, center.lng]).setRadius(radius);
    here.current!.setLatLng([center.lat, center.lng]);
    m.fitBounds(L.latLng(center.lat, center.lng).toBounds(radius * 2), { padding: [20, 20] });
  }, [center.lat, center.lng, radius]);

  // 핀 다시 그리기
  useEffect(() => {
    if (!map.current || !layer.current) return;
    const reopen = openId.current; // clearLayers 가 말풍선을 닫기 전에 기억해 둔다
    layer.current.clearLayers();
    markers.current.clear();
    for (const p of places) {
      const mk = L.marker([p.lat, p.lng], { icon: pinIcon(CAT_BY_ID[p.cat] || CATEGORIES[0]), title: p.name })
        .bindPopup(popupHtml(p, placeTips), { maxHeight: 360 })
        .on("click", () => cb.current.onSelect(p.id))
        .on("popupopen", () => { openId.current = p.id; })
        .on("popupclose", () => { if (openId.current === p.id) openId.current = null; });
      mk.addTo(layer.current);
      markers.current.set(p.id, mk);
    }
    if (reopen) markers.current.get(reopen)?.openPopup();
  }, [places, placeTips]);

  // 목록에서 고르거나 새 팁을 저장했을 때: 그 장소로 옮겨 말풍선을 연다 (핀을 다시 그린 뒤에 실행된다)
  useEffect(() => {
    if (!focus || !map.current) return;
    const mk = markers.current.get(focus.id);
    if (!mk) return;
    map.current.panTo(mk.getLatLng());
    mk.openPopup();
  }, [focus]);

  return <div id="map" ref={el} />;
});

export default MapView;
