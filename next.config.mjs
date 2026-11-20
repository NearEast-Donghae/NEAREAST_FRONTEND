// 브라우저는 같은 출처의 /api 로만 요청하고 Next가 백엔드(NEAREAST_BACK)로 넘긴다.
// 출처가 하나여야 백엔드 로그인 쿠키(SameSite=Lax)가 그대로 동작한다.
// 백엔드 API 주소는 .env의 NEAREAST_API_URL에서 읽는다 (예: http://127.0.0.1:8020/api/v1)
const API_URL = (process.env.NEAREAST_API_URL ?? "http://127.0.0.1:8012/api/v1").replace(/\/$/, "")

/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: `${API_URL}/:path*` },
    ]
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ]
  },
}

export default nextConfig
