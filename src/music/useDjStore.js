import { useCallback, useEffect, useState } from 'react';

// All song collections and boards are kept on this device (localStorage).
// Use Export / Import to move them between devices.
const LS_KEY = 'gdj_store_v1';

export const TAGS = ['Walk-Up', 'Goal', 'Stoppage', 'Hype', 'Penalty', 'Win', 'Warm-Up', 'Intermission'];

export const COLORS = ['blue', 'emerald', 'amber', 'rose', 'violet', 'cyan', 'orange', 'slate'];

const uid = () => Math.random().toString(36).slice(2, 10);

const DEFAULT_STATE = {
  songs: {}, // uri -> song { uri, name, artists, image, durationMs, startSec, clipSec, rating, tags[], plays, lastPlayedAt, addedAt, notes }
  boards: [
    { id: 'hockey', name: 'Hockey', kind: 'sound', cues: [] },
    { id: 'walkup', name: 'Walk-Up', kind: 'walkup', cues: [] },
  ],
  settings: { defaultClipSec: 20, walkupClipSec: 15 },
};

function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_STATE,
      ...parsed,
      settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export default function useDjStore() {
  const [state, setState] = useState(load);

  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  }, [state]);

  const upsertSong = useCallback((track, patch = {}) => {
    setState(s => {
      const existing = s.songs[track.uri];
      const song = existing
        ? { ...existing, ...track, ...patch, startSec: patch.startSec ?? existing.startSec }
        : {
            startSec: 0,
            clipSec: null,
            rating: 0,
            tags: [],
            plays: 0,
            lastPlayedAt: null,
            notes: '',
            addedAt: Date.now(),
            ...track,
            ...patch,
          };
      return { ...s, songs: { ...s.songs, [track.uri]: song } };
    });
  }, []);

  const updateSong = useCallback((uri, patch) => {
    setState(s => (s.songs[uri] ? { ...s, songs: { ...s.songs, [uri]: { ...s.songs[uri], ...patch } } } : s));
  }, []);

  const removeSong = useCallback(uri => {
    setState(s => {
      const songs = { ...s.songs };
      delete songs[uri];
      return {
        ...s,
        songs,
        boards: s.boards.map(b => ({ ...b, cues: b.cues.filter(c => c.songUri !== uri) })),
      };
    });
  }, []);

  const markPlayed = useCallback(uri => {
    setState(s =>
      s.songs[uri]
        ? {
            ...s,
            songs: { ...s.songs, [uri]: { ...s.songs[uri], plays: (s.songs[uri].plays || 0) + 1, lastPlayedAt: Date.now() } },
          }
        : s
    );
  }, []);

  const addBoard = useCallback((name, kind = 'sound') => {
    const id = uid();
    setState(s => ({ ...s, boards: [...s.boards, { id, name, kind, cues: [] }] }));
    return id;
  }, []);

  const updateBoard = useCallback((id, patch) => {
    setState(s => ({ ...s, boards: s.boards.map(b => (b.id === id ? { ...b, ...patch } : b)) }));
  }, []);

  const removeBoard = useCallback(id => {
    setState(s => ({ ...s, boards: s.boards.filter(b => b.id !== id) }));
  }, []);

  const addCue = useCallback((boardId, cue) => {
    const id = uid();
    setState(s => ({
      ...s,
      boards: s.boards.map(b => (b.id === boardId ? { ...b, cues: [...b.cues, { id, color: 'blue', label: '', ...cue }] } : b)),
    }));
    return id;
  }, []);

  const updateCue = useCallback((boardId, cueId, patch) => {
    setState(s => ({
      ...s,
      boards: s.boards.map(b =>
        b.id === boardId ? { ...b, cues: b.cues.map(c => (c.id === cueId ? { ...c, ...patch } : c)) } : b
      ),
    }));
  }, []);

  const removeCue = useCallback((boardId, cueId) => {
    setState(s => ({
      ...s,
      boards: s.boards.map(b => (b.id === boardId ? { ...b, cues: b.cues.filter(c => c.id !== cueId) } : b)),
    }));
  }, []);

  const moveCue = useCallback((boardId, cueId, dir) => {
    setState(s => ({
      ...s,
      boards: s.boards.map(b => {
        if (b.id !== boardId) return b;
        const i = b.cues.findIndex(c => c.id === cueId);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= b.cues.length) return b;
        const cues = [...b.cues];
        [cues[i], cues[j]] = [cues[j], cues[i]];
        return { ...b, cues };
      }),
    }));
  }, []);

  const updateSettings = useCallback(patch => {
    setState(s => ({ ...s, settings: { ...s.settings, ...patch } }));
  }, []);

  const exportJson = useCallback(() => JSON.stringify(state, null, 2), [state]);

  const importJson = useCallback(text => {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed.songs !== 'object' || !Array.isArray(parsed.boards)) {
      throw new Error('That file is not a Game Day DJ backup');
    }
    setState({ ...DEFAULT_STATE, ...parsed, settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) } });
  }, []);

  return {
    ...state,
    upsertSong,
    updateSong,
    removeSong,
    markPlayed,
    addBoard,
    updateBoard,
    removeBoard,
    addCue,
    updateCue,
    removeCue,
    moveCue,
    updateSettings,
    exportJson,
    importJson,
  };
}
