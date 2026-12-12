export type Area = { id: string; name: string; ko: string; district: string; lat: number; lng: number };

export type Category = { id: string; label: string; emoji: string; color: string };

/** 장소에 덧붙은 추가 팁. id 는 이 브라우저에서 덧붙인 것에만 있다. */
export type ExtraTip = { id?: string; tip: string; by?: string };

export type Place = {
  id: string;
  /** 영문 이름 */
  name: string;
  /** 한글 상호: 택시 기사나 직원에게 보여주는 용도 */
  ko?: string;
  cat: string;
  lat: number;
  lng: number;
  addr?: string;
  /** 로컬이 알려주는 한 줄 정보 */
  tip: string;
  /** 소주병 등급 (음식점만): 현지인 몰입도. 1 Easy Entry, 2 True Local, 3 Hardcore Master */
  soju?: 1 | 2 | 3;
  /** 외국인에게 중요한 조건 */
  tags?: string[];
  /** 제보자 */
  by?: string;
  /** 데이터 파일에 들어 있는 추가 팁 */
  more?: ExtraTip[];
};

/** 기존 장소에 이 브라우저에서 덧붙인 팁 */
export type MyTip = { id: string; tip: string; by: string };
/** { 장소 id: 덧붙인 팁 목록 } */
export type PlaceTips = Record<string, MyTip[]>;

export type LatLng = { lat: number; lng: number };
