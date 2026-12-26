/**
 * refresh tokenが無効（400/401）ならnullを返す。再ログインが必要。
 * 通信エラーや5xxなど、時間をおけば直る失敗ではthrowする
 */
export async function refreshTwitchAccessToken(refreshToken: string): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
} | null> {
  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: process.env['AUTH_TWITCH_ID']!,
      client_secret: process.env['AUTH_TWITCH_SECRET']!,
    }),
  });

  if (res.status === 400 || res.status === 401) {
    console.error('Twitch rejected the refresh token', res.status, await res.text());
    return null;
  }
  if (!res.ok) throw new Error(`Twitch token refresh failed: ${res.status} ${await res.text()}`);

  return (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };
}
