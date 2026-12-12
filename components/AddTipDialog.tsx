"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { CATEGORIES, CAT_BY_ID, SOJU_LEVELS, sojuBottles } from "@/lib/data";
import type { LatLng, Place, PlaceTips } from "@/lib/types";
import { QUICK_TAGS, TILE_ATTRIBUTION, TILE_URL } from "@/lib/util";
import { KAKAO_CAT, searchKakao } from "@/lib/kakao";
import { pinIcon } from "./MapView";
import { useDialog } from "./useDialog";

// 백년가게는 공공데이터 전용이라 직접 추가할 수 없다
const CATS = CATEGORIES.filter(c => c.id !== "heritage");

const HINT = "Type a place name or address above, or tap the map to drop a pin. 가게 이름이나 주소를 입력하거나 지도를 눌러 핀을 놓으세요.";
const PIN_SET = "📍 Pin set. Drag it to adjust. 핀을 끌어 위치를 고칠 수 있어요.";
const EMPTY = { name: "", ko: "", tip: "", tags: "", by: "" };

/** 검색 결과 한 건. 카카오 결과에는 상호(ko), 카테고리, 주소가 함께 온다. */
type SearchHit = { key: string; title: string; sub: string; lat: number; lng: number; ko?: string; cat?: string; addr?: string };

type Props = {
  /** 팝업이 열려 있으면 지도 화면에서 보고 있던 위치, 닫혀 있으면 null */
  start: LatLng | null;
  mine: Place[];
  placeTips: PlaceTips;
  myName: string;
  onSave(p: Place): void;
  onDelete(id: string): void;
  onClose(): void;
};

export default function AddTipDialog({ start, mine, placeTips, myName, onSave, onDelete, onClose }: Props) {
  const open = start !== null;
  const dialog = useDialog(open);
  const scroll = useRef<HTMLDivElement>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pin = useRef<L.Marker | null>(null);

  const [latlng, setLatlng] = useState<LatLng | null>(null);
  const [cat, setCat] = useState(CATS[0].id);
  const [tags, setTags] = useState<string[]>([]);
  const [soju, setSoju] = useState<0 | 1 | 2 | 3>(0); // 0 = 안 매김
  const [f, setF] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState({ msg: HINT, ok: false });
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [addr, setAddr] = useState(""); // 카카오 검색으로 고른 곳의 주소 (말풍선에 표시)
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  const seq = useRef(0); // 늦게 도착한 이전 검색 결과는 버린다

  const field = (k: keyof typeof EMPTY) => ({
    name: k,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setF(v => ({ ...v, [k]: e.target.value })); setError(""); },
  });

  const reset = () => {
    setLatlng(null); setCat(CATS[0].id); setTags([]); setSoju(0); setEditing(null);
    setF({ ...EMPTY, by: myName }); // 제보자 이름은 기억해 둔 것으로 채운다
    setError(""); setStatus({ msg: HINT, ok: false }); setQuery(""); setHits([]); setAddr("");
    clearTimeout(debounce.current); seq.current++;
  };

  const place = (ll: LatLng, pan = false) => {
    setLatlng({ lat: ll.lat, lng: ll.lng });
    setStatus({ msg: PIN_SET, ok: true });
    setError("");
    if (pan && map.current) map.current.setView([ll.lat, ll.lng], Math.max(map.current.getZoom(), 17), { animate: false });
  };

  // 열릴 때마다: 폼을 비우고, 팝업 안의 작은 지도를 보고 있던 위치에 맞춘다
  useEffect(() => {
    if (!start) return;
    reset();
    if (!map.current) {
      const m = L.map(mapEl.current!, { zoomControl: false }).setView([start.lat, start.lng], 17);
      L.control.zoom({ position: "bottomright" }).addTo(m);
      L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(m);
      m.on("click", e => place(e.latlng));
      map.current = m;
    }
    map.current.invalidateSize(); // dialog 가 열린 뒤에야 크기가 잡힌다
    map.current.setView([start.lat, start.lng], 17, { animate: false });
    if (scroll.current) scroll.current.scrollTop = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  useEffect(() => () => { map.current?.remove(); map.current = null; pin.current = null; }, []);

  // 핀: 위치나 카테고리가 바뀌면 맞춰 그린다
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!latlng) { pin.current?.remove(); pin.current = null; return; }
    const icon = pinIcon(CAT_BY_ID[cat]);
    if (!pin.current) {
      const mk = L.marker([latlng.lat, latlng.lng], { icon, draggable: true }).addTo(m);
      mk.on("dragend", () => place(mk.getLatLng()));
      pin.current = mk;
    } else {
      pin.current.setLatLng([latlng.lat, latlng.lng]).setIcon(icon);
    }
  }, [latlng, cat]);

  // ---------- 가게 이름 / 주소로 찾기 ----------
  // 카카오 장소 검색을 먼저 쓴다: 타이핑하면 지도에서 보고 있는 곳 근처의 가게가 자동으로 뜨고,
  // 고르면 핀(건물 위치), 한글 상호, 카테고리, 주소가 채워진다.
  // 카카오를 쓸 수 없으면(키 없음, 등록 안 된 도메인 등) OpenStreetMap 으로 대신한다.
  // OpenStreetMap 은 정책상 자동완성이 안 되고 길 단위로만 잡히는 경우가 많아, Find 를 눌러야 찾고 핀을 끌어 맞추게 한다.
  const pick = (r: SearchHit) => {
    setHits([]);
    place(r, true);
    if (r.ko !== undefined) {
      setF(v => ({ ...v, ko: r.ko! }));
      if (r.cat && CAT_BY_ID[r.cat]) setCat(r.cat);
      setAddr(r.addr || "");
      setStatus({ msg: `📍 ${r.ko} selected. Korean name${r.cat ? " and category" : ""} filled in. 상호${r.cat ? "와 카테고리" : ""}를 채웠어요.`, ok: true });
    } else {
      setStatus({ msg: "📍 Pin set from search. Check it and drag to the exact spot. 검색 위치에 핀을 놓았어요. 정확한 자리로 끌어 맞춰 주세요.", ok: true });
    }
  };

  async function searchOsm(q: string): Promise<SearchHit[]> {
    const url = "https://nominatim.openstreetmap.org/search?" +
      new URLSearchParams({ q, format: "jsonv2", limit: "5", countrycodes: "kr", "accept-language": "ko,en" });
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const found: { place_id: number; display_name: string; lat: string; lon: string }[] = await res.json();
    return found.map(r => ({ key: "o" + r.place_id, title: r.display_name, sub: "", lat: +r.lat, lng: +r.lon }));
  }

  /** live: 타이핑 중 자동 검색이면 true. 이때는 카카오만 쓰고 결과가 하나여도 자동으로 고르지 않는다. */
  const find = async (q = query.trim(), live = false) => {
    if (!q) { setHits([]); return; }
    const my = ++seq.current;
    setSearching(true);
    if (!live) setStatus({ msg: "Searching… 찾는 중", ok: false });
    try {
      const c = map.current?.getCenter();
      const kakao = await searchKakao(q, c && { lat: c.lat, lng: c.lng });
      let found: SearchHit[];
      if (kakao) {
        found = kakao.map(r => ({
          key: "k" + r.id, title: r.place_name, sub: `${r.category_name.split(" > ").pop()} · ${r.road_address_name || r.address_name}`,
          lat: +r.y, lng: +r.x, ko: r.place_name, cat: KAKAO_CAT[r.category_group_code], addr: r.road_address_name || r.address_name,
        }));
      } else if (live) {
        return; // 카카오를 못 쓰면 자동완성은 하지 않는다
      } else {
        found = await searchOsm(q);
      }
      if (my !== seq.current) return;
      setHits(found);
      if (!found.length) setStatus({ msg: "No match. Try another name or address, or tap the map. 결과가 없어요. 다른 이름이나 주소로 찾거나 지도를 눌러 주세요.", ok: false });
      else if (found.length === 1 && !live) pick(found[0]);
      else setStatus({ msg: "Pick one below. 아래에서 고르세요.", ok: false });
    } catch {
      if (my === seq.current) setStatus({ msg: "Search failed. Tap the map instead. 검색에 실패했어요. 지도를 눌러 주세요.", ok: false });
    } finally {
      if (my === seq.current) setSearching(false);
    }
  };
  const onQuery = (v: string) => {
    setQuery(v);
    clearTimeout(debounce.current);
    if (v.trim().length < 2) { seq.current++; setHits([]); return; }
    debounce.current = setTimeout(() => find(v.trim(), true), 300);
  };
  const nearMe = () => {
    if (!navigator.geolocation) return setError("Location isn't available in this browser.");
    navigator.geolocation.getCurrentPosition(
      pos => place({ lat: pos.coords.latitude, lng: pos.coords.longitude }, true),
      () => setError("Couldn't get your location. Tap the map instead."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  // ---------- 저장 / 수정 / 삭제 ----------
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = f.name.trim(), tip = f.tip.trim();
    if (!latlng) return setError("Set the location first: find an address or tap the map. 주소를 찾거나 지도를 눌러 위치를 먼저 정해 주세요.");
    if (!name) return setError("Add the name in English. 영문 이름을 적어 주세요.");
    if (!tip) return setError("Write your tip. 팁을 적어 주세요.");
    const extra = f.tags.split(",").map(s => s.trim()).filter(Boolean);
    onSave({
      id: editing || "u" + Date.now().toString(36),
      name, ko: f.ko.trim(), cat,
      lat: +latlng.lat.toFixed(6), lng: +latlng.lng.toFixed(6),
      tip,
      tags: [...new Set([...QUICK_TAGS.filter(t => tags.includes(t)), ...extra])],
      by: f.by.trim(),
      ...(addr && { addr }),
      ...(soju && cat === "food" && { soju }), // 소주병 등급은 음식점에만
    });
  };

  const edit = (p: Place) => {
    const all = p.tags || [];
    setEditing(p.id);
    setCat(CAT_BY_ID[p.cat] && p.cat !== "heritage" ? p.cat : CATS[0].id);
    setTags(all.filter(t => QUICK_TAGS.includes(t)));
    setSoju(p.soju || 0);
    setAddr(p.addr || "");
    setF({ name: p.name, ko: p.ko || "", tip: p.tip, tags: all.filter(t => !QUICK_TAGS.includes(t)).join(", "), by: p.by || "" });
    place(p, true);
    scroll.current?.scrollTo({ top: 0, behavior: "smooth" });
  };
  const remove = (p: Place) => {
    if (!confirm(`Delete "${p.name}"?`)) return;
    if (editing === p.id) reset();
    onDelete(p.id);
  };

  const exportTips = () => {
    // places: 새로 추가한 장소, placeTips: 기존 장소에 덧붙인 팁 (장소 id 별)
    const blob = new Blob([JSON.stringify({ places: mine, placeTips }, null, 2)], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "my-tips.json" });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const extra = Object.values(placeTips).reduce((n, a) => n + a.length, 0);

  return (
    <dialog id="addDialog" ref={dialog} aria-labelledby="addTitle" onClose={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg">
        <header>
          <h2 id="addTitle">{editing ? "Edit tip" : "Add a tip"}</h2>
          <button id="addClose" type="button" className="x" aria-label="Close" onClick={onClose}>✕</button>
        </header>

        <div className="scroll" ref={scroll}>
          <form id="tipForm" className="form" noValidate onSubmit={submit}>
            <fieldset>
              <legend>1. Where is it? <small>위치</small></legend>
              <div className="row">
                <input id="addrInput" type="search" autoComplete="off" aria-label="Place name or address"
                  placeholder="Place name or address · 가게 이름이나 주소"
                  value={query} onChange={e => onQuery(e.target.value)}
                  // Enter 는 폼 제출 대신 검색
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(debounce.current); find(); } }} />
                <button id="addrFind" type="button" onClick={() => { clearTimeout(debounce.current); find(); }} disabled={searching}>Find</button>
                <button id="addNearMe" type="button" title="Use my location" aria-label="Use my location" onClick={nearMe}>📍</button>
              </div>
              <ul id="addrResults" hidden={hits.length === 0}>
                {hits.map(r => (
                  <li key={r.key}><button type="button" onClick={() => pick(r)}>
                    <span className="hit">{r.title}</span>{r.sub && <small>{r.sub}</small>}
                  </button></li>
                ))}
              </ul>
              <div id="addMap" ref={mapEl} />
              <p id="locStatus" className={"status" + (status.ok ? " ok" : "")}>{status.msg}</p>
            </fieldset>

            <fieldset>
              <legend>2. What is it? <small>가게 정보</small></legend>
              <label>Name in Korean <small>한글 상호 · shown to taxi drivers and staff</small>
                <input {...field("ko")} maxLength={60} placeholder="돼지국밥집" /></label>
              <label>Name in English <small>영문 이름</small>
                <input {...field("name")} required maxLength={60} placeholder="Pork soup & rice" /></label>
              <div className="label">Category <small>카테고리</small></div>
              <div id="catPick" className="chips pick" role="radiogroup" aria-label="Category">
                {CATS.map(c => (
                  <button key={c.id} type="button" role="radio" data-cat={c.id} aria-checked={c.id === cat} aria-pressed={c.id === cat} onClick={() => setCat(c.id)}>
                    {c.emoji} {c.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend>3. Your tip <small>팁</small></legend>
              <label>What should a visitor know? <small>in English · 영어로</small>
                <textarea {...field("tip")} rows={3} required maxLength={300} placeholder="Order at the kiosk by the door — it has an English button." /></label>
              <div className="count"><span id="tipCount">{f.tip.length}</span>/300</div>
              {cat === "food" && <>
                <div className="label">Soju rating <small>소주병 등급 · how local is it? (optional)</small></div>
                <div id="sojuPick" className="soju pick" role="radiogroup" aria-label="Soju rating">
                  {SOJU_LEVELS.map(l => (
                    <button key={l.n} type="button" role="radio" data-soju={l.n} aria-checked={soju === l.n} aria-pressed={soju === l.n}
                      // 같은 등급을 다시 누르면 해제
                      onClick={() => setSoju(s => (s === l.n ? 0 : l.n))}>
                      <span className="b">{sojuBottles(l.n)}</span>
                      <b>Level {l.n}: {l.title}</b>
                      <small>{l.desc}<br />{l.ko}</small>
                    </button>
                  ))}
                </div>
              </>}
              <div className="label">Good to know <small>해당하는 것 선택</small></div>
              <div id="tagPick" className="chips pick" role="group" aria-label="Tags">
                {QUICK_TAGS.map(t => (
                  <button key={t} type="button" data-tag={t} aria-pressed={tags.includes(t)}
                    onClick={() => setTags(ts => (ts.includes(t) ? ts.filter(x => x !== t) : [...ts, t]))}>{t}</button>
                ))}
              </div>
              <label>Other tags <small>comma separated · 쉼표로 구분</small>
                <input {...field("tags")} placeholder="Late night, Picture menu" /></label>
              <label>Your name <small>제보자 이름</small>
                <input {...field("by")} maxLength={30} /></label>
            </fieldset>

            {error && <p id="formError" className="error" role="alert">{error}</p>}
          </form>

          {/* 기존 장소에 덧붙인 팁만 있어도 내보내기 버튼이 보여야 한다 */}
          <section id="mine" hidden={mine.length === 0 && extra === 0}>
            <h3>My tips <small id="mineCount">({mine.length} place{mine.length === 1 ? "" : "s"}{extra ? `, ${extra} tip${extra === 1 ? "" : "s"} on other places` : ""})</small></h3>
            <ul id="mineList">
              {mine.map(p => {
                const c = CAT_BY_ID[p.cat] || CATS[0];
                return (
                  <li key={p.id} data-id={p.id}>
                    <div className="ico" style={{ background: c.color }}>{c.emoji}</div>
                    <div>
                      <div className="nm">{p.name}</div>
                      {p.ko && <div className="ko">{p.ko}</div>}
                      <p className="tip">{p.tip}</p>
                    </div>
                    <div className="acts">
                      <button type="button" data-act="edit" onClick={() => edit(p)}>Edit</button>
                      <button type="button" data-act="del" onClick={() => remove(p)}>Delete</button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <button id="exportBtn" type="button" onClick={exportTips}>Export my tips (JSON)</button>
            <p className="status">Tips are saved in this browser only. Export and send the file to get them into the shared map.<br />이 브라우저에만 저장됩니다. 내보낸 파일을 보내주면 공유 지도에 반영됩니다.</p>
          </section>
        </div>

        <footer>
          <button id="resetBtn" type="button" onClick={reset}>Clear</button>
          <button id="saveBtn" type="submit" form="tipForm" className="primary">{editing ? "Update tip" : "Save tip"}</button>
        </footer>
      </div>
    </dialog>
  );
}
