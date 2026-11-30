"use client";

import dynamic from "next/dynamic";

// Leaflet 은 불러오는 순간 window 를 건드려서 서버(빌드 시 사전 렌더링)에서는 못 쓴다. 브라우저에서만 불러온다.
const App = dynamic(() => import("./App"), { ssr: false });

export default function ClientApp() {
  return <App />;
}
