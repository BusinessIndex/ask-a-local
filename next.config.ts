import type { NextConfig } from "next";

// 서버 기능을 쓰지 않는 앱이라 정적 파일(out/)로 내보낸다. Cloudflare 는 out/ 을 그대로 올린다.
const config: NextConfig = {
  output: "export",
};

export default config;
