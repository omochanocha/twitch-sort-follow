import { cookies, headers } from 'next/headers';
import { getToken } from 'next-auth/jwt';

import { fetchFollowedChannels } from '@/lib/twitch';

import { ShowFollowChannel } from './ShowFollowChannel';

export async function GetFollows(): Promise<React.JSX.Element> {
  // 本番はhttpsなので、Auth.jsがcookie名に`__Secure-`のプレフィックスを付ける。
  // cookieが大きいと`.0`, `.1`と分割されるので前方一致で見る
  const secureCookie = (await cookies())
    .getAll()
    .some((c) => c.name.startsWith('__Secure-authjs.session-token'));

  // アクセストークンはsession(auth())に載せない。/api/auth/session経由でブラウザから読めてしまうため
  const token = await getToken({
    req: { headers: await headers() },
    secret: process.env['NEXTAUTH_SECRET']!,
    secureCookie,
  });

  // ログイン後じゃないとだめ
  if (token?.twitchUserId == null || token.twitchAccessToken == null) {
    throw new Error('Missing twitchUserId/twitchAccessToken in session token');
  }

  // tokenはここから先のClient Componentに渡さない（propsはHTMLに埋め込まれてブラウザに届く）
  const channels = await fetchFollowedChannels(token.twitchUserId, token.twitchAccessToken);

  return <ShowFollowChannel initialData={channels} />;
}
