// Client Componentから読み込むとビルドが失敗する。アクセストークンをブラウザ側のコードに持ち込まないため
// eslint-disable-next-line import/no-unresolved -- Next.jsが内蔵しているためインストール不要
import 'server-only';

import {
  Follows,
  FollowsResponseSchema,
  TwitchResponseList,
  User,
  UsersResponseSchema,
} from '@/types';

const TWITCH_API_BASE = 'https://api.twitch.tv/helix';
/** Twitch APIが1リクエストで返せる最大件数 */
const PAGE_SIZE = 100;

async function twitchFetch(url: URL, accessToken: string): Promise<unknown> {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: {
      'Client-Id': process.env['AUTH_TWITCH_ID']!,
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`Twitch API ${url.pathname} failed: ${res.status} ${await res.text()}`);
  }

  return res.json();
}

/**
 * フォロー中のチャンネルを全件取得する。
 * 戻り値はClient Componentに渡る（=ブラウザに届く）ので、トークンなどを含めないこと
 */
export async function fetchFollowedChannels(
  userId: string,
  accessToken: string,
): Promise<TwitchResponseList> {
  const allFollows: Follows[] = [];
  let cursor: string | undefined;

  do {
    const followsUrl = new URL(`${TWITCH_API_BASE}/channels/followed`);
    followsUrl.searchParams.set('user_id', userId);
    followsUrl.searchParams.set('first', String(PAGE_SIZE));
    if (cursor != null) followsUrl.searchParams.set('after', cursor);

    const follows = FollowsResponseSchema.parse(await twitchFetch(followsUrl, accessToken));

    allFollows.push(...follows.data);
    cursor = follows.pagination.cursor;
  } while (cursor != null);

  const allUsers: User[] = [];

  for (let i = 0; i < allFollows.length; i += PAGE_SIZE) {
    const usersUrl = new URL(`${TWITCH_API_BASE}/users`);
    for (const f of allFollows.slice(i, i + PAGE_SIZE)) {
      usersUrl.searchParams.append('id', f.broadcaster_id);
    }

    allUsers.push(...UsersResponseSchema.parse(await twitchFetch(usersUrl, accessToken)).data);
  }

  /**
   * userのidをキーに、バリューにはそのidのuserのデータいろいろを持つようなMapオブジェクト
   */
  const userById = new Map(allUsers.map((u) => [u.id, u] as const));

  return allFollows
    .map((f) => {
      const u = userById.get(f.broadcaster_id);
      if (!u) return;
      return {
        id: u.id,
        display_name: u.display_name,
        login: u.login,
        profile_image_url: u.profile_image_url,
        offline_image_url: u.offline_image_url,
        followed_at: f.followed_at,
      };
    })
    .filter((x) => x != null);
}
