"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AREAS, BAEKNYEON_PLACES, CATEGORIES, CAT_BY_ID, SEED_PLACES, SOJU_LEVELS, sojuBottles } from "@/lib/data";
import type { Area, LatLng, Place, PlaceTips } from "@/lib/types";
import { NAME_KEY, PLACE_TIPS_KEY, STORE_KEY, fmtDist, hasApplePay, meters, store, walkMin } from "@/lib/util";
import MapView, { extraTips, type MapHandle } from "./MapView";
import AddTipDialog from "./AddTipDialog";
import PlaceTipDialog from "./PlaceTipDialog";

type Center = LatLng & { label: string };

const norm = (s: string) => s.toLowerCase().replace(/[\s\-()]/g, "");

export default function App() {
  const [center, setCenter] = useState<Center>({ lat: AREAS[0].lat, lng: AREAS[0].lng, label: AREAS[0].name });
  const [radius, setRadius] = useState(1000);
  const [cats, setCats] = useState<string[]>([]); // 비어 있으면 전체
  const [applePay, setApplePay] = useState(false); // true면 "Apple Pay" 태그가 있는 곳만
  // 이 컴포넌트는 브라우저에서만 렌더링되므로(ClientApp 참고) 처음부터 localStorage 를 읽어도 된다
  const [mine, setMine] = useState<Place[]>(() => store.get<Place[]>(STORE_KEY, []));
  const [placeTips, setPlaceTips] = useState<PlaceTips>(() => store.get<PlaceTips>(PLACE_TIPS_KEY, {}));
  const [myName, setMyName] = useState(() => store.get<string>(NAME_KEY, ""));
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const [adding, setAdding] = useState<LatLng | null>(null); // 팁 추가 팝업: 열려 있으면 시작 위치
  const [tipFor, setTipFor] = useState<Place | null>(null); // 기존 장소에 팁 덧붙이기 팝업

  const mapRef = useRef<MapHandle>(null);
  const resultsRef = useRef<HTMLUListElement>(null);

  useEffect(() => store.set(STORE_KEY, mine), [mine]);
  useEffect(() => store.set(PLACE_TIPS_KEY, placeTips), [placeTips]);
  useEffect(() => store.set(NAME_KEY, myName), [myName]);

  const allPlaces = useMemo(() => [...SEED_PLACES, ...BAEKNYEON_PLACES, ...mine], [mine]);

  const list = useMemo(
    () =>
      allPlaces
        .map(p => ({ ...p, d: meters(center, p) }))
        .filter(p => p.d <= radius && (cats.length === 0 || cats.includes(p.cat)))
        .filter(p => !applePay || hasApplePay(p.tags))
        .sort((a, b) => a.d - b.d),
    [allPlaces, center, radius, cats, applePay],
  );

  // 고른 장소가 목록에서 보이게 한다 (핀을 눌러 골랐을 때)
  useEffect(() => {
    if (!selected) return;
    resultsRef.current?.querySelector(`li[data-id="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  const moveTo = (c: Center) => { setCenter(c); setSelected(null); };
  const focusPlace = (id: string) => { setSelected(id); setFocus(f => ({ id, n: (f?.n ?? 0) + 1 })); };
  const toggleCat = (id: string) => setCats(cs => (cs.includes(id) ? cs.filter(c => c !== id) : [...cs, id]));

  // ---------- 동네 검색 ----------
  const [areaQuery, setAreaQuery] = useState(AREAS[0].name);
  const [areaOpen, setAreaOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [filterAreas, setFilterAreas] = useState(false); // 포커스 직후에는 전체 목록, 입력을 시작하면 걸러서 보여준다
  const areaInput = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => {
    const q = filterAreas ? norm(areaQuery) : "";
    return AREAS.filter(a => !q || norm(a.name + a.ko + a.district).includes(q));
  }, [areaQuery, filterAreas]);

  const pickArea = (a?: Area) => {
    if (!a) return;
    setAreaQuery(a.name);
    setAreaOpen(false);
    areaInput.current?.blur();
    moveTo({ lat: a.lat, lng: a.lng, label: a.name });
  };

  const nearMe = () => {
    if (!navigator.geolocation) return alert("Location isn't available in this browser.");
    navigator.geolocation.getCurrentPosition(
      pos => { setAreaQuery(""); moveTo({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: "you" }); },
      () => alert("Couldn't get your location. Pick a neighborhood instead."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  // ---------- 팁 저장 / 삭제 ----------
  const savePlace = (p: Place) => {
    setMine(m => (m.some(x => x.id === p.id) ? m.map(x => (x.id === p.id ? p : x)) : [...m, p]));
    setMyName(p.by || "");
    setAdding(null);
    // 새 팁이 바로 보이도록: 반경 밖이면 그 위치로 옮기고 필터를 푼다
    if (meters(center, p) > radius) { setCenter({ lat: p.lat, lng: p.lng, label: "your tip" }); setAreaQuery(""); }
    setCats([]);
    setApplePay(false);
    focusPlace(p.id);
  };
  const deletePlace = (id: string) => {
    setMine(m => m.filter(x => x.id !== id));
    setPlaceTips(({ [id]: _gone, ...rest }) => rest); // 그 장소에 덧붙인 팁도 함께 지운다
  };
  const addPlaceTip = (tip: string, by: string) => {
    if (!tipFor) return;
    const id = tipFor.id;
    setPlaceTips(t => ({ ...t, [id]: [...(t[id] || []), { id: "t" + Date.now().toString(36), tip, by }] }));
    setMyName(by);
    setTipFor(null);
    focusPlace(id);
  };
  const removePlaceTip = (placeId: string, tipId: string) =>
    setPlaceTips(t => {
      const left = (t[placeId] || []).filter(x => x.id !== tipId);
      const { [placeId]: _old, ...rest } = t;
      return left.length ? { ...rest, [placeId]: left } : rest;
    });

  return (
    <div id="shell">
      <aside id="panel">
        <header>
          <h1>Ask a Local <span>Seoul</span></h1>
          <p className="sub">Tips from people who actually live here.</p>
        </header>

        <div className="search">
          <input
            id="areaInput" ref={areaInput} type="search" autoComplete="off" aria-label="Neighborhood"
            placeholder="Where are you? e.g. Yeoksam, 역삼동"
            value={areaQuery}
            onFocus={e => { e.target.select(); setFilterAreas(false); setActive(0); setAreaOpen(true); }}
            onChange={e => { setAreaQuery(e.target.value); setFilterAreas(true); setActive(0); setAreaOpen(true); }}
            onBlur={() => setAreaOpen(false)}
            onKeyDown={e => {
              if (e.key === "Enter") { e.preventDefault(); pickArea(matches[active]); }
              else if (e.key === "Escape") setAreaOpen(false);
              else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && matches.length) {
                e.preventDefault();
                setActive(i => (i + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
              }
            }}
          />
          <button id="nearMe" type="button" title="Use my location" onClick={nearMe}>📍 Near me</button>
          <ul id="areaList" hidden={!areaOpen}>
            {matches.length ? matches.map((a, i) => (
              // mousedown: input 의 blur 보다 먼저 잡아야 목록이 닫히기 전에 고를 수 있다
              <li key={a.id} className={i === active ? "active" : ""} onMouseDown={e => { e.preventDefault(); pickArea(a); }}>
                {a.name} <small>{a.ko} · {a.district}</small>
              </li>
            )) : <li>No match — we only cover a few neighborhoods so far.</li>}
          </ul>
        </div>

        <div id="chips" className="chips" role="group" aria-label="Categories">
          <button type="button" aria-pressed={cats.length === 0} onClick={() => setCats([])}>All</button>
          {CATEGORIES.map(c => (
            <button key={c.id} type="button" data-cat={c.id} aria-pressed={cats.includes(c.id)} onClick={() => toggleCat(c.id)}>
              {c.emoji} {c.label}
            </button>
          ))}
          <button type="button" data-pay className="pay" aria-pressed={applePay} onClick={() => setApplePay(v => !v)}> Apple Pay</button>
        </div>

        <div className="meta">
          <span id="summary">{list.length} place{list.length === 1 ? "" : "s"} near {center.label}</span>
          <label>within{" "}
            <select id="radius" value={radius} onChange={e => { setRadius(+e.target.value); setSelected(null); }}>
              <option value={500}>500 m</option>
              <option value={1000}>1 km</option>
              <option value={2000}>2 km</option>
            </select>
          </label>
        </div>

        <ul id="results" ref={resultsRef}>
          {list.length ? list.map(p => {
            const c = CAT_BY_ID[p.cat] || CATEGORIES[0];
            const more = extraTips(p, placeTips).length;
            return (
              <li key={p.id} data-id={p.id} className={p.id === selected ? "sel" : ""} onClick={() => focusPlace(p.id)}>
                <div className="ico" style={{ background: c.color }}>{c.emoji}</div>
                <div>
                  <div className="nm">{p.name}</div>
                  {p.ko && <div className="ko">{p.ko}</div>}
                  {p.soju && <div className="sojuBadge" title={SOJU_LEVELS[p.soju - 1].desc}>{sojuBottles(p.soju)} {SOJU_LEVELS[p.soju - 1].title}</div>}
                  <p className="tip">{p.tip}</p>
                  {!!p.tags?.length && <div className="tags">{p.tags.map(t => <span key={t}>{t}</span>)}</div>}
                  {more > 0 && <div className="by">＋{more} more tip{more === 1 ? "" : "s"}</div>}
                </div>
                <div className="dist">{fmtDist(p.d)}<br />🚶 {walkMin(p.d)} min</div>
              </li>
            );
          }) : (
            <li className="empty">No local tips match here yet.<br />Know a good spot? Tap <b>＋ Add a tip</b>.</li>
          )}
        </ul>

        <footer>
          {/* 지금 보고 있는 위치에서 시작하게 넘겨준다 */}
          <button id="addBtn" type="button" className="primary" onClick={() => setAdding(mapRef.current?.getCenter() ?? center)}>＋ Add a tip</button>
        </footer>
      </aside>

      <main>
        <MapView
          ref={mapRef} center={center} radius={radius} places={list} placeTips={placeTips} focus={focus}
          onSelect={setSelected}
          onAddTip={id => setTipFor(allPlaces.find(p => p.id === id) ?? null)}
          onRemoveTip={removePlaceTip}
        />
      </main>

      <AddTipDialog
        start={adding} mine={mine} placeTips={placeTips} myName={myName}
        onSave={savePlace} onDelete={deletePlace} onClose={() => setAdding(null)}
      />
      <PlaceTipDialog place={tipFor} myName={myName} onSave={addPlaceTip} onClose={() => setTipFor(null)} />
    </div>
  );
}
