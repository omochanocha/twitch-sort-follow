export const TOKEN_REFRESH_BUFFER_MS = 60000;

/** この期間アプリを開かなければログアウトする（開くたびに延長される） */
export const SESSION_MAX_AGE_SECONDS = 24 * 60 * 60;

export const API_BASE_URL = process.env['API_URL']! || 'http://localhost:3000';
