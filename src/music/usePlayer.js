import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken, getDevices, pause, playTrack, setRemoteVolume, api } from './spotify';

const LS_DEVICE = 'gdj_device_id';
const SDK_SRC = 'https://sdk.scdn.co/spotify-player.js';
export const BROWSER_DEVICE_NAME = 'Dugout Hero DJ (this device)';

function loadSdk() {
  if (window.Spotify) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const prev = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      prev?.();
      resolve();
    };
    if (!document.querySelector(`script[src="${SDK_SRC}"]`)) {
      const s = document.createElement('script');
      s.src = SDK_SRC;
      s.async = true;
      s.onerror = () => reject(new Error('Could not load the Spotify player'));
      document.body.appendChild(s);
    }
  });
}

/**
 * Playback controller. Plays on the in-browser Spotify player when possible
 * (needs Spotify Premium) or on any Spotify Connect device (phone, speaker, laptop app).
 */
export default function usePlayer({ enabled, onError }) {
  const [browserDeviceId, setBrowserDeviceId] = useState(null);
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceIdState] = useState(() => localStorage.getItem(LS_DEVICE) || '');
  const [nowPlaying, setNowPlaying] = useState(null); // { cue, song, startedAt, clipMs }
  const [isPlaying, setIsPlaying] = useState(false);
  const [fading, setFading] = useState(false);
  const [sdkError, setSdkError] = useState('');

  const playerRef = useRef(null);
  const stopTimer = useRef(null);
  const fadeTimer = useRef(null);
  const volumeRef = useRef(1);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const setDeviceId = useCallback(id => {
    setDeviceIdState(id);
    if (id) localStorage.setItem(LS_DEVICE, id);
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      const list = await getDevices();
      setDevices(list);
      return list;
    } catch (e) {
      onErrorRef.current?.(e.message);
      return [];
    }
  }, []);

  // Boot the in-browser player.
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    loadSdk()
      .then(() => {
        if (cancelled) return;
        const player = new window.Spotify.Player({
          name: BROWSER_DEVICE_NAME,
          getOAuthToken: cb => {
            getAccessToken().then(cb).catch(() => {});
          },
          volume: volumeRef.current,
        });
        player.addListener('ready', ({ device_id }) => {
          setBrowserDeviceId(device_id);
          setSdkError('');
          setDeviceIdState(cur => {
            const saved = localStorage.getItem(LS_DEVICE);
            // Default to the browser player unless the user picked something else.
            if (!cur || !saved) {
              localStorage.setItem(LS_DEVICE, device_id);
              return device_id;
            }
            return cur;
          });
          refreshDevices();
        });
        player.addListener('not_ready', () => setBrowserDeviceId(null));
        player.addListener('initialization_error', ({ message }) => setSdkError(message));
        player.addListener('authentication_error', ({ message }) => setSdkError(message));
        player.addListener('account_error', () =>
          setSdkError('In-browser playback needs Spotify Premium. You can still control your phone or another Spotify app.')
        );
        player.addListener('player_state_changed', state => {
          if (!state) return;
          setIsPlaying(!state.paused);
        });
        player.connect();
        playerRef.current = player;
      })
      .catch(e => setSdkError(e.message));
    return () => {
      cancelled = true;
      playerRef.current?.disconnect();
      playerRef.current = null;
    };
  }, [enabled, refreshDevices]);

  // Poll remote devices for play state while something is playing elsewhere.
  useEffect(() => {
    if (!enabled || !isPlaying || deviceId === browserDeviceId) return undefined;
    const t = setInterval(async () => {
      try {
        const state = await api('/me/player');
        if (state && !state.is_playing) setIsPlaying(false);
      } catch {
        /* ignore polling errors */
      }
    }, 3000);
    return () => clearInterval(t);
  }, [enabled, isPlaying, deviceId, browserDeviceId]);

  const clearTimers = () => {
    clearTimeout(stopTimer.current);
    clearInterval(fadeTimer.current);
    stopTimer.current = null;
    fadeTimer.current = null;
  };

  const isBrowser = deviceId && deviceId === browserDeviceId;

  const restoreVolume = useCallback(async () => {
    if (playerRef.current && isBrowser) {
      await playerRef.current.setVolume(volumeRef.current).catch(() => {});
    }
  }, [isBrowser]);

  const stop = useCallback(async () => {
    clearTimers();
    setFading(false);
    setIsPlaying(false);
    try {
      if (playerRef.current && isBrowser) {
        await playerRef.current.pause();
        await restoreVolume();
      } else {
        await pause(deviceId || undefined);
      }
    } catch (e) {
      onErrorRef.current?.(e.message);
    }
  }, [deviceId, isBrowser, restoreVolume]);

  const fadeOut = useCallback(
    async (ms = 2500) => {
      if (!isPlaying || fading) return stop();
      clearTimers();
      setFading(true);
      const steps = 12;
      const startVol = volumeRef.current;
      let i = 0;
      if (playerRef.current && isBrowser) {
        fadeTimer.current = setInterval(async () => {
          i++;
          await playerRef.current?.setVolume(Math.max(0, startVol * (1 - i / steps))).catch(() => {});
          if (i >= steps) {
            clearInterval(fadeTimer.current);
            await stop();
          }
        }, ms / steps);
      } else {
        // Remote devices: fewer volume steps to stay under API rate limits.
        const remoteSteps = 4;
        const startPct = Math.round(volumeRef.current * 100);
        fadeTimer.current = setInterval(async () => {
          i++;
          try {
            await setRemoteVolume(Math.max(0, startPct * (1 - i / remoteSteps)), deviceId || undefined);
          } catch {
            /* some devices don't allow volume control */
          }
          if (i >= remoteSteps) {
            clearInterval(fadeTimer.current);
            await stop();
            setRemoteVolume(startPct, deviceId || undefined).catch(() => {});
          }
        }, ms / remoteSteps);
      }
      return undefined;
    },
    [isPlaying, fading, stop, isBrowser, deviceId]
  );

  const play = useCallback(
    async (song, { cue, clipSec, fadeAtEnd = true } = {}) => {
      clearTimers();
      setFading(false);
      const target = deviceId || browserDeviceId || undefined;
      try {
        if (playerRef.current && target === browserDeviceId) {
          // Browsers block audio until a user gesture; this call is made from a click.
          await playerRef.current.activateElement?.();
          await playerRef.current.setVolume(volumeRef.current).catch(() => {});
        }
        await playTrack({ uri: song.uri, positionMs: (song.startSec || 0) * 1000, deviceId: target });
      } catch (e) {
        if (e.status === 404) {
          onErrorRef.current?.(
            'No active Spotify device. Open Spotify on your phone/computer, or pick a device from the speaker menu.'
          );
          refreshDevices();
        } else if (e.status === 403) {
          onErrorRef.current?.('Spotify refused playback. Controlling playback requires Spotify Premium.');
        } else {
          onErrorRef.current?.(e.message);
        }
        return;
      }
      const clip = Number(clipSec ?? song.clipSec) || 0;
      setNowPlaying({ song, cue, startedAt: Date.now(), clipMs: clip * 1000 });
      setIsPlaying(true);
      if (clip > 0) {
        // Begin the fade a couple of seconds before the clip ends.
        const fadeMs = fadeAtEnd ? Math.min(2500, clip * 400) : 0;
        stopTimer.current = setTimeout(() => {
          stopTimer.current = null;
          if (fadeMs) fadeOutRef.current?.(fadeMs);
          else stopRef.current?.();
        }, clip * 1000 - fadeMs);
      }
    },
    [deviceId, browserDeviceId, refreshDevices]
  );

  // Refs so the auto-stop timer always calls the latest versions.
  const fadeOutRef = useRef(fadeOut);
  const stopRef = useRef(stop);
  fadeOutRef.current = fadeOut;
  stopRef.current = stop;

  const setVolume = useCallback(
    async v => {
      volumeRef.current = v;
      if (playerRef.current && isBrowser) await playerRef.current.setVolume(v).catch(() => {});
      else setRemoteVolume(v * 100, deviceId || undefined).catch(() => {});
    },
    [isBrowser, deviceId]
  );

  /** Current playback position in ms (used for "mark the start of the hook here"). */
  const getPosition = useCallback(async () => {
    if (playerRef.current && isBrowser) {
      const st = await playerRef.current.getCurrentState();
      return st?.position ?? null;
    }
    const st = await api('/me/player');
    return st?.progress_ms ?? null;
  }, [isBrowser]);

  useEffect(() => () => clearTimers(), []);

  return {
    devices,
    deviceId,
    setDeviceId,
    browserDeviceId,
    refreshDevices,
    sdkError,
    nowPlaying,
    isPlaying,
    fading,
    play,
    stop,
    fadeOut,
    setVolume,
    volumeRef,
    getPosition,
  };
}
