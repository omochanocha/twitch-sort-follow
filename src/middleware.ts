// export { auth as middleware } from '@/auth';

import { type NextRequest, NextResponse } from 'next/server';

import { auth } from '@/auth';

const authMiddleware = auth((req) => {
  // トークンの更新に失敗したセッションではTwitch APIを呼べないので未ログイン扱いにする
  const isAuth = req.auth != null && req.auth.twitchError == null;
  const isAuthPage = req.nextUrl.pathname.startsWith('/login');

  if (isAuthPage) {
    if (isAuth) {
      return NextResponse.redirect(new URL('/', req.url));
    }

    return NextResponse.next();
  }

  if (!isAuth) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  return NextResponse.next();
});

export default async function middleware(req: NextRequest): Promise<Response> {
  const res = await authMiddleware(req, { params: Promise.resolve({}) });
  if (!res) return NextResponse.next();
  if (res.headers.has('location')) return res;

  // Set-Cookieがブラウザから送られてくるのは次のリクエストから。
  // 更新したトークンをこのリクエストの描画でも使えるように、リクエスト側のcookieも差し替える
  for (const { name, value } of new NextResponse(null, res).cookies.getAll()) {
    req.cookies.set(name, value);
  }

  const next = NextResponse.next({ request: { headers: req.headers } });
  for (const cookie of res.headers.getSetCookie()) next.headers.append('set-cookie', cookie);
  return next;
}

export const config = {
  matcher: ['/', '/login'],
};
