'use client';

import { signOut } from 'next-auth/react';

import { Button } from '@/components/ui/button';

export default function ErrorPage({ retry }: { retry: () => void }): React.JSX.Element {
  return (
    <div className="flex flex-col items-center gap-6 px-6 pt-9 text-center">
      <h2 className="text-xl font-bold">フォロー一覧を表示できませんでした</h2>
      <p>時間をおいて再試行してください。直らない場合はログインし直してください。</p>
      <div className="flex gap-4">
        <Button onClick={() => retry()}>再試行</Button>
        {/* Twitch側で連携が解除されると、/loginを開いても/に戻されるためここでログアウトする */}
        <Button variant="secondary" onClick={() => void signOut({ redirectTo: '/login' })}>
          ログインし直す
        </Button>
      </div>
    </div>
  );
}
