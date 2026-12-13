// Spotify auth (Authorization Code + PKCE, no server / client secret needed)
// and a thin Web API wrapper used by the Game Day DJ page.

const LS_CLIENT_ID = 'gdj_spotify_client_id';
const LS_TOKEN = 'gdj_spotify_token';
const LS_VERIFIER = 'gdj_pkce_verifier';
const LS_STATE = 'gdj_pkce_state';

const SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-private',
  'playlist-modify-public',
].join(' ');

const API = 'https://api.spotify.com/v1';

export function getRedirectUri() {
  return `${window.location.origin}/music`;
}

export function getClientId() {
  return import.meta.env.VITE_SPOTIFY_CLIENT_ID || localStorage.getItem(LS_CLIENT_ID) || '';
}

export function setClientId(id) {
  localStorage.setItem(LS_CLIENT_ID, id.trim());
}

export function hasBuiltInClientId() {
  return Boolean(import.meta.env.VITE_SPOTIFY_CLIENT_ID);
}

function randomString(len = 64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, b => chars[b % chars.length]).join('');
}

async function sha256Base64Url(input) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export async function beginLogin() {
  const clientId = getClientId();
  if (!clientId) throw new Error('Missing Spotify Client ID');
  const verifier = randomString(64);
  const state = randomString(16);
  localStorage.setItem(LS_VERIFIER, verifier);
  localStorage.setItem(LS_STATE, state);
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SCOPES,
    redirect_uri: getRedirectUri(),
    code_challenge_method: 'S256',
    code_challenge: await sha256Base64Url(verifier),
    state,
  });
  window.location.assign(`https://accounts.spotify.com/authorize?${params}`);
}

function saveToken(json, previousRefresh) {
  const token = {
    accessToken: json.access_token,
    refreshToken: json.refresh_token || previousRefresh,
    expiresAt: Date.now() + (json.expires_in - 60) * 1000,
  };
  localStorage.setItem(LS_TOKEN, JSON.stringify(token));
  return token;
}

/** If the URL holds an OAuth callback (?code=...), exchange it. Returns true if handled. */
export async function handleRedirectCallback() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');
  if (!code && !error) return false;

  // Clean the URL right away so a refresh does not reuse the code.
  window.history.replaceState({}, '', url.pathname);
  if (error) throw new Error(`Spotify login was cancelled (${error})`);

  const expectedState = localStorage.getItem(LS_STATE);
  if (expectedState && url.searchParams.get('state') !== expectedState) {
    throw new Error('Spotify login state mismatch, please try again');
  }
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: getRedirectUri(),
      client_id: getClientId(),
      code_verifier: localStorage.getItem(LS_VERIFIER) || '',
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error_description || 'Could not finish Spotify login');
  localStorage.removeItem(LS_VERIFIER);
  localStorage.removeItem(LS_STATE);
  saveToken(json);
  return true;
}

function readToken() {
  try {
    return JSON.parse(localStorage.getItem(LS_TOKEN) || 'null');
  } catch {
    return null;
  }
}

export function isLoggedIn() {
  return Boolean(readToken()?.refreshToken || readToken()?.accessToken);
}

export function logout() {
  localStorage.removeItem(LS_TOKEN);
}

let refreshing = null;

export async function getAccessToken() {
  const token = readToken();
  if (!token) throw new Error('Not logged in to Spotify');
  if (Date.now() < token.expiresAt) return token.accessToken;
  if (!refreshing) {
    refreshing = (async () => {
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: token.refreshToken,
          client_id: getClientId(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        logout();
        throw new Error('Spotify session expired, please reconnect');
      }
      return saveToken(json, token.refreshToken).accessToken;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

export class SpotifyError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, query } = {}) {
  const accessToken = await getAccessToken();
  const qs = query ? `?${new URLSearchParams(query)}` : '';
  const res = await fetch(`${API}${path}${qs}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204 || res.status === 202) return null;
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new SpotifyError(json?.error?.message || `Spotify error ${res.status}`, res.status);
  }
  return json;
}

// ---------- Helpers for the DJ page ----------

export function simplifyTrack(t) {
  if (!t || !t.uri) return null;
  return {
    uri: t.uri,
    name: t.name,
    artists: (t.artists || []).map(a => a.name).join(', '),
    album: t.album?.name || '',
    image: t.album?.images?.[t.album.images.length > 1 ? 1 : 0]?.url || '',
    imageSmall: t.album?.images?.[t.album.images.length - 1]?.url || '',
    durationMs: t.duration_ms || 0,
    explicit: Boolean(t.explicit),
  };
}

export async function searchTracks(q) {
  const json = await api('/search', { query: { q, type: 'track', limit: '10' } });
  return (json?.tracks?.items || []).map(simplifyTrack).filter(Boolean);
}

export async function getMe() {
  return api('/me');
}

export async function getDevices() {
  const json = await api('/me/player/devices');
  return json?.devices || [];
}

export async function playTrack({ uri, positionMs = 0, deviceId }) {
  return api('/me/player/play', {
    method: 'PUT',
    query: deviceId ? { device_id: deviceId } : undefined,
    body: { uris: [uri], position_ms: Math.max(0, Math.round(positionMs)) },
  });
}

export async function pause(deviceId) {
  try {
    return await api('/me/player/pause', {
      method: 'PUT',
      query: deviceId ? { device_id: deviceId } : undefined,
    });
  } catch (e) {
    // Pausing something that is already paused returns 403; that's fine.
    if (e.status === 403) return null;
    throw e;
  }
}

export async function setRemoteVolume(percent, deviceId) {
  return api('/me/player/volume', {
    method: 'PUT',
    query: { volume_percent: String(Math.round(percent)), ...(deviceId ? { device_id: deviceId } : {}) },
  });
}

export async function getMyPlaylists() {
  const out = [];
  let offset = 0;
  for (let page = 0; page < 5; page++) {
    const json = await api('/me/playlists', { query: { limit: '50', offset: String(offset) } });
    out.push(...(json?.items || []).filter(Boolean));
    if (!json?.next) break;
    offset += 50;
  }
  return out;
}

/** Playlist tracks. Spotify renamed /tracks to /items; try the new path first. */
export async function getPlaylistTracks(playlistId) {
  const out = [];
  let path = `/playlists/${playlistId}/items`;
  let offset = 0;
  for (let page = 0; page < 10; page++) {
    let json;
    try {
      json = await api(path, { query: { limit: '50', offset: String(offset) } });
    } catch (e) {
      if (page === 0 && path.endsWith('/items') && (e.status === 404 || e.status === 400)) {
        path = `/playlists/${playlistId}/tracks`;
        page--;
        continue;
      }
      throw e;
    }
    for (const it of json?.items || []) {
      const t = simplifyTrack(it?.item || it?.track);
      if (t && t.uri.startsWith('spotify:track:')) out.push(t);
    }
    if (!json?.next) break;
    offset += 50;
  }
  return out;
}

/** Create a private playlist with the given track URIs. Returns the playlist object. */
export async function createPlaylistWithTracks(name, uris, description = '') {
  const body = { name, description, public: false };
  let playlist;
  try {
    playlist = await api('/me/playlists', { method: 'POST', body });
  } catch (e) {
    if (e.status !== 404 && e.status !== 405) throw e;
    const me = await getMe();
    playlist = await api(`/users/${encodeURIComponent(me.id)}/playlists`, { method: 'POST', body });
  }
  for (let i = 0; i < uris.length; i += 100) {
    const chunk = uris.slice(i, i + 100);
    try {
      await api(`/playlists/${playlist.id}/items`, { method: 'POST', body: { uris: chunk } });
    } catch (e) {
      if (e.status !== 404 && e.status !== 405) throw e;
      await api(`/playlists/${playlist.id}/tracks`, { method: 'POST', body: { uris: chunk } });
    }
  }
  return playlist;
}
