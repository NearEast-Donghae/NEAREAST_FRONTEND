import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const sessionCookie = "neareast_session";

async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  if (path.some((segment) => !/^[a-zA-Z0-9_:-]+$/.test(segment))) {
    return NextResponse.json({ detail: "Invalid API path" }, { status: 400 });
  }
  const writing = !["GET", "HEAD"].includes(request.method);
  if (writing && request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json(
      { detail: "Invalid request origin" },
      { status: 403 },
    );
  }
  const base = process.env.NEAREAST_API_URL ?? "http://127.0.0.1:8020/api/v1";
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const token = request.cookies.get(sessionCookie)?.value;
  if (token) headers.set("authorization", `Bearer ${token}`);
  try {
    const body = writing ? await request.arrayBuffer() : undefined;
    if (body && body.byteLength > 11 * 1024 * 1024) {
      return NextResponse.json(
        { detail: "파일은 10MB 이하로 올려 주세요." },
        { status: 413 },
      );
    }
    const upstream = await fetch(
      `${base.replace(/\/$/, "")}/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`,
      {
        method: request.method,
        headers,
        body,
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(30000),
      },
    );
    let response: NextResponse;
    if (
      path.join("/") === "sessions" &&
      request.method === "POST" &&
      upstream.ok
    ) {
      const session = await upstream.json();
      response = NextResponse.json(
        { expiresAt: session.expiresAt },
        { status: upstream.status },
      );
      response.cookies.set(sessionCookie, session.accessToken, {
        httpOnly: true,
        secure: request.nextUrl.protocol === "https:",
        sameSite: "lax",
        path: "/",
        expires: new Date(session.expiresAt),
      });
    } else {
      const responseHeaders = new Headers({ "Cache-Control": "no-store" });
      for (const name of ["content-type", "location"]) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders.set(name, value);
      }
      response = new NextResponse(
        upstream.status === 204 ? null : upstream.body,
        {
          status: upstream.status,
          headers: responseHeaders,
        },
      );
    }
    if (
      upstream.status === 401 ||
      (request.method === "DELETE" && path.join("/") === "sessions/current") ||
      // 탈퇴에 성공하면 세션도 함께 사라지므로 쿠키를 남겨 두지 않는다
      (request.method === "DELETE" && path.join("/") === "users/me" && upstream.ok)
    ) {
      response.cookies.delete(sessionCookie);
    }
    return response;
  } catch {
    return NextResponse.json(
      { detail: "백엔드에 연결할 수 없어요. 서버 실행 상태를 확인해 주세요." },
      { status: 502 },
    );
  }
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
};
