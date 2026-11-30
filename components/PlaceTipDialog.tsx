"use client";

import { useEffect, useRef, useState } from "react";
import type { Place } from "@/lib/types";
import { useDialog } from "./useDialog";

type Props = {
  /** 팁을 덧붙일 장소. null 이면 닫힌 상태 */
  place: Place | null;
  myName: string;
  onSave(tip: string, by: string): void;
  onClose(): void;
};

/** 이미 있는 장소에 팁 하나를 덧붙이는 작은 팝업 */
export default function PlaceTipDialog({ place, myName, onSave, onClose }: Props) {
  const dialog = useDialog(place !== null);
  const tipEl = useRef<HTMLTextAreaElement>(null);
  const [tip, setTip] = useState("");
  const [by, setBy] = useState("");
  const [error, setError] = useState("");

  // 열릴 때마다 비우고, 제보자 이름은 기억해 둔 것으로 채운다
  useEffect(() => {
    if (!place) return;
    setTip(""); setBy(myName); setError("");
    tipEl.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!tip.trim()) {
      setError("Write your tip. 팁을 적어 주세요.");
      return tipEl.current?.focus();
    }
    onSave(tip.trim(), by.trim());
  };

  return (
    <dialog id="placeTipDialog" ref={dialog} aria-labelledby="placeTipTitle" onClose={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg">
        <header>
          <h2 id="placeTipTitle">Add a tip</h2>
          <button id="placeTipClose" type="button" className="x" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="scroll">
          <form id="placeTipForm" className="form" noValidate onSubmit={submit}>
            <p id="placeTipFor" className="status">{place && `For: ${place.name}${place.ko ? ` · ${place.ko}` : ""}`}</p>
            <label>What should a visitor know? <small>in English · 영어로</small>
              <textarea ref={tipEl} name="tip" rows={4} required maxLength={300} placeholder="Go before 11:30 to skip the lunch queue."
                value={tip} onChange={e => { setTip(e.target.value); setError(""); }} /></label>
            <label>Your name <small>제보자 이름</small>
              <input name="by" maxLength={30} value={by} onChange={e => setBy(e.target.value)} /></label>
            {error && <p id="placeTipError" className="error" role="alert">{error}</p>}
          </form>
        </div>
        <footer>
          <button id="placeTipCancel" type="button" onClick={onClose}>Cancel</button>
          <button type="submit" form="placeTipForm" className="primary">Save tip</button>
        </footer>
      </div>
    </dialog>
  );
}
