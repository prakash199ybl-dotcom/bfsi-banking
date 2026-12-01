const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const ACCESS_KEY = 'bfsi.access';
const REFRESH_KEY = 'bfsi.refresh';
const USER_KEY = 'bfsi.user';

export const apiBase = BASE;

export function getAccessToken() {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(tokens) {
  if (!tokens) return;
  if (tokens.access_token) localStorage.setItem(ACCESS_KEY, tokens.access_token);
  if (tokens.refresh_token) localStorage.setItem(REFRESH_KEY, tokens.refresh_token);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

export function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function storeUser(user) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

let refreshing = null;

async function refreshAccessToken() {
  if (refreshing) return refreshing;
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error('No refresh token');

  refreshing = (async () => {
    const res = await fetch(`${BASE}/auth/refresh-token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) throw new Error('Session expired');
    const data = await res.json();
    setTokens(data.tokens);
    if (data.user) storeUser(data.user);
    return data.tokens.access_token;
  })();

  try {
    return await refreshing;
  } finally {
    refreshing = null;
  }
}

async function parseBody(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function api(path, { method = 'GET', body, auth = true, retry = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (auth) {
    const token = getAccessToken();
    if (token) headers.authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    const err = new Error('Cannot reach the server. Is the backend running?');
    err.status = 0;
    throw err;
  }

  if (res.status === 401 && auth && retry && getRefreshToken()) {
    try {
      await refreshAccessToken();
      return api(path, { method, body, auth, retry: false });
    } catch {
      clearTokens();
      window.dispatchEvent(new Event('bfsi:logout'));
      const err = new Error('Session expired. Please sign in again.');
      err.status = 401;
      throw err;
    }
  }

  const data = await parseBody(res);

  if (!res.ok) {
    const message = (data && data.error) || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export async function downloadFile(path, fallbackName = 'download') {
  let res = await fetch(`${BASE}${path}`, {
    headers: { authorization: `Bearer ${getAccessToken()}` },
  });

  if (res.status === 401 && getRefreshToken()) {
    try {
      await refreshAccessToken();
      res = await fetch(`${BASE}${path}`, {
        headers: { authorization: `Bearer ${getAccessToken()}` },
      });
    } catch {
      clearTokens();
      window.dispatchEvent(new Event('bfsi:logout'));
      throw new Error('Session expired. Please sign in again.');
    }
  }

  if (!res.ok) {
    const data = await parseBody(res);
    throw new Error((data && data.error) || 'Download failed');
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const filename = match ? match[1] : fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}
