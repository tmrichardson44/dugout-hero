import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Square, Play, Shuffle, Speaker, Pencil, Plus, Search, Star, X, Trash2, ChevronLeft, ChevronRight,
  Music2, Download, Upload, LogOut, RefreshCw, ListMusic, Volume2, Flag, Check, Settings,
} from 'lucide-react';
import {
  beginLogin, getClientId, setClientId, hasBuiltInClientId, getRedirectUri, handleRedirectCallback,
  isLoggedIn, logout, searchTracks, getMyPlaylists, getPlaylistTracks, createPlaylistWithTracks,
} from '../music/spotify';
import usePlayer, { BROWSER_DEVICE_NAME } from '../music/usePlayer';
import useDjStore, { TAGS, COLORS } from '../music/useDjStore';

// ---------- small helpers ----------

const COLOR_CLASSES = {
  blue: 'bg-blue-600 hover:bg-blue-500 active:bg-blue-700',
  emerald: 'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700',
  amber: 'bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950',
  rose: 'bg-rose-600 hover:bg-rose-500 active:bg-rose-700',
  violet: 'bg-violet-600 hover:bg-violet-500 active:bg-violet-700',
  cyan: 'bg-cyan-600 hover:bg-cyan-500 active:bg-cyan-700',
  orange: 'bg-orange-600 hover:bg-orange-500 active:bg-orange-700',
  slate: 'bg-slate-600 hover:bg-slate-500 active:bg-slate-700',
};
const SWATCH = {
  blue: 'bg-blue-600', emerald: 'bg-emerald-600', amber: 'bg-amber-500', rose: 'bg-rose-600',
  violet: 'bg-violet-600', cyan: 'bg-cyan-600', orange: 'bg-orange-600', slate: 'bg-slate-600',
};

const fmt = sec => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function Stars({ value, onChange, size = 'w-5 h-5' }) {
  return (
    <div className="flex items-center" onClick={e => e.stopPropagation()}>
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          type="button"
          aria-label={`${n} stars`}
          onClick={() => onChange(value === n ? 0 : n)}
          className="p-0.5"
        >
          <Star className={`${size} ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-600'}`} />
        </button>
      ))}
    </div>
  );
}

function Modal({ title, onClose, children, wide }) {
  return (
    <div className="fixed inset-0 z-[200] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className={`bg-slate-900 border border-slate-700 w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-2xl`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 sticky top-0 bg-slate-900 z-10">
          <h3 className="text-lg font-bold text-white">{title}</h3>
          <button onClick={onClose} className="p-2 -m-2 text-slate-400 hover:text-white" aria-label="Close">
            <X className="w-6 h-6" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function Toast({ message, onClose }) {
  useEffect(() => {
    if (!message) return undefined;
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [message, onClose]);
  if (!message) return null;
  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[300] max-w-md w-[92%] bg-rose-600 text-white px-4 py-3 rounded-xl shadow-xl flex items-start gap-3">
      <span className="flex-1 text-sm font-medium">{message}</span>
      <button onClick={onClose} aria-label="Dismiss"><X className="w-5 h-5" /></button>
    </div>
  );
}

// ---------- setup / login screens ----------

function SetupScreen({ onSaved }) {
  const [id, setId] = useState(getClientId());
  const redirect = getRedirectUri();
  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
      <div className="max-w-xl w-full space-y-6">
        <div className="flex items-center gap-3">
          <Music2 className="w-10 h-10 text-emerald-400" />
          <h1 className="text-3xl font-extrabold text-white">Game Day DJ</h1>
        </div>
        <p className="text-slate-400">One-time setup: connect this app to Spotify. It takes about two minutes.</p>
        <ol className="list-decimal list-inside space-y-3 text-sm bg-slate-900 border border-slate-800 rounded-xl p-5">
          <li>
            Go to <a className="text-emerald-400 underline" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">developer.spotify.com/dashboard</a> and log in.
          </li>
          <li>Click <b>Create app</b>. Any name works (e.g. "Game Day DJ"). Tick <b>Web API</b> and <b>Web Playback SDK</b>.</li>
          <li>
            Add this exact <b>Redirect URI</b>:
            <code className="block mt-2 bg-slate-950 border border-slate-700 rounded px-3 py-2 text-emerald-300 break-all select-all">{redirect}</code>
          </li>
          <li>Save, then copy the app's <b>Client ID</b> and paste it below.</li>
          <li>Under <b>User Management</b>, add the Spotify email of anyone else who will run the music.</li>
        </ol>
        <form
          onSubmit={e => {
            e.preventDefault();
            if (!id.trim()) return;
            setClientId(id);
            onSaved();
          }}
          className="flex gap-2"
        >
          <input
            value={id}
            onChange={e => setId(e.target.value)}
            placeholder="Spotify Client ID"
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-emerald-500"
          />
          <button className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 rounded-lg">Save</button>
        </form>
        <p className="text-xs text-slate-500">
          Playing music needs Spotify Premium. Spotify Redirect URIs must use https, or http://127.0.0.1 for local testing (not "localhost").
        </p>
      </div>
    </div>
  );
}

function LoginScreen({ onChangeClientId, error }) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center space-y-6">
        <Music2 className="w-16 h-16 text-emerald-400 mx-auto" />
        <h1 className="text-4xl font-extrabold text-white">Game Day DJ</h1>
        <p className="text-slate-400">Walk-up songs and stoppage music, one tap away.</p>
        {error && <p className="text-rose-400 text-sm">{error}</p>}
        <button
          onClick={() => beginLogin()}
          className="w-full bg-[#1DB954] hover:brightness-110 text-black font-extrabold text-lg py-4 rounded-full"
        >
          Connect Spotify
        </button>
        {!hasBuiltInClientId() && (
          <button onClick={onChangeClientId} className="text-xs text-slate-500 underline">
            Change Spotify Client ID
          </button>
        )}
        <div>
          <Link to="/" className="text-xs text-slate-500 underline">Back to Lineup Hero</Link>
        </div>
      </div>
    </div>
  );
}

// ---------- main page ----------

export default function GameDayDJ() {
  const [phase, setPhase] = useState(() => (!getClientId() ? 'setup' : 'checking'));
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    if (phase !== 'checking') return;
    handleRedirectCallback()
      .then(() => setPhase(isLoggedIn() ? 'ready' : 'login'))
      .catch(e => {
        setAuthError(e.message);
        setPhase('login');
      });
  }, [phase]);

  if (phase === 'setup') return <SetupScreen onSaved={() => setPhase('checking')} />;
  if (phase === 'checking') return <div className="min-h-screen bg-slate-950" />;
  if (phase === 'login') return <LoginScreen error={authError} onChangeClientId={() => setPhase('setup')} />;
  return <Console onLoggedOut={() => setPhase('login')} />;
}

function Console({ onLoggedOut }) {
  const store = useDjStore();
  const [error, setError] = useState('');
  const clearError = useCallback(() => setError(''), []);
  const player = usePlayer({ enabled: true, onError: setError });

  const [selectedView, setView] = useState(store.boards[0]?.id || 'crate'); // board id or 'crate'
  const [editMode, setEditMode] = useState(false);
  const [showDevices, setShowDevices] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [pickerFor, setPickerFor] = useState(null); // { boardId, cueId? }
  const [editingCue, setEditingCue] = useState(null); // { boardId, cueId }
  const [editingSong, setEditingSong] = useState(null); // uri
  const recent = useRef([]);

  // If the selected board was deleted, fall back to the first one.
  const board = selectedView === 'crate' ? null : store.boards.find(b => b.id === selectedView) || store.boards[0] || null;
  const view = board ? board.id : 'crate';

  const playCue = useCallback(
    (b, cue) => {
      const song = store.songs[cue.songUri];
      if (!song) return;
      const fallbackClip = b.kind === 'walkup' ? store.settings.walkupClipSec : store.settings.defaultClipSec;
      const clipSec = cue.clipSec ?? song.clipSec ?? fallbackClip;
      player.play(song, { cue: { ...cue, boardName: b.name }, clipSec });
      store.markPlayed(song.uri);
      recent.current = [cue.id, ...recent.current.filter(id => id !== cue.id)].slice(0, 5);
    },
    [player, store]
  );

  const playRandom = useCallback(
    b => {
      const cues = b.cues.filter(c => store.songs[c.songUri]);
      if (!cues.length) return;
      const avoid = new Set(recent.current.slice(0, Math.min(3, cues.length - 1)));
      const pool = cues.filter(c => !avoid.has(c.id));
      const pick = pool[Math.floor(Math.random() * pool.length)] || cues[0];
      playCue(b, pick);
    },
    [store.songs, playCue]
  );

  // Keyboard shortcuts: Space/Esc stop, F fade, R random, 1-9 cues.
  useEffect(() => {
    const onKey = e => {
      if (e.target.closest('input, textarea, select')) return;
      if (e.code === 'Space' || e.key === 'Escape') {
        e.preventDefault();
        player.stop();
      } else if (e.key === 'f' || e.key === 'F') {
        player.fadeOut();
      } else if ((e.key === 'r' || e.key === 'R') && board) {
        playRandom(board);
      } else if (/^[1-9]$/.test(e.key) && board && !editMode) {
        const cue = board.cues[Number(e.key) - 1];
        if (cue) playCue(board, cue);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [player, board, playRandom, playCue, editMode]);

  const deviceName = useMemo(() => {
    if (player.deviceId && player.deviceId === player.browserDeviceId) return 'This device';
    return player.devices.find(d => d.id === player.deviceId)?.name || 'Pick a speaker';
  }, [player.deviceId, player.browserDeviceId, player.devices]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-40 select-none">
      <Toast message={error} onClose={clearError} />

      {/* Top bar */}
      <header className="sticky top-0 z-50 bg-slate-950/95 backdrop-blur border-b border-slate-800">
        <div className="flex items-center gap-2 px-3 sm:px-5 py-2.5">
          <Music2 className="w-6 h-6 text-emerald-400 shrink-0" />
          <span className="font-extrabold text-white hidden sm:inline">Game Day DJ</span>
          <div className="flex-1" />
          <button
            onClick={() => { setShowDevices(true); player.refreshDevices(); }}
            className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 rounded-full px-3 py-2 text-sm max-w-[45vw]"
          >
            <Speaker className={`w-4 h-4 shrink-0 ${player.deviceId ? 'text-emerald-400' : 'text-amber-400'}`} />
            <span className="truncate">{deviceName}</span>
          </button>
          <button
            onClick={() => setEditMode(m => !m)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold ${editMode ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700'}`}
          >
            {editMode ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
            <span className="hidden sm:inline">{editMode ? 'Done' : 'Edit'}</span>
          </button>
          <button onClick={() => setShowMenu(true)} className="bg-slate-800 hover:bg-slate-700 rounded-full p-2" aria-label="Settings">
            <Settings className="w-5 h-5" />
          </button>
        </div>
        {/* Tabs */}
        <nav className="flex gap-1 px-2 sm:px-4 overflow-x-auto no-scrollbar">
          {store.boards.map(b => (
            <button
              key={b.id}
              onClick={() => setView(b.id)}
              className={`px-4 py-2.5 text-sm font-bold whitespace-nowrap border-b-2 ${view === b.id ? 'border-emerald-400 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
            >
              {b.name}
            </button>
          ))}
          {editMode && (
            <button
              onClick={() => {
                const name = prompt('Board name (e.g. "Goal Songs", "Varsity Walk-Ups")');
                if (!name) return;
                const kind = confirm('Is this a walk-up board (one song per player)?\nOK = Walk-up, Cancel = regular sound board') ? 'walkup' : 'sound';
                setView(store.addBoard(name.trim(), kind));
              }}
              className="px-3 py-2.5 text-sm text-amber-400 whitespace-nowrap flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Board
            </button>
          )}
          <div className="flex-1" />
          <button
            onClick={() => setView('crate')}
            className={`px-4 py-2.5 text-sm font-bold whitespace-nowrap border-b-2 flex items-center gap-1.5 ${view === 'crate' ? 'border-amber-400 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
          >
            <Star className="w-4 h-4" /> Song Crate
          </button>
        </nav>
      </header>

      {player.sdkError && !player.devices.length && (
        <div className="mx-3 sm:mx-5 mt-3 text-xs bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-lg px-3 py-2">
          {player.sdkError}
        </div>
      )}

      <main className="px-3 sm:px-5 pt-4">
        {view === 'crate' ? (
          <Crate store={store} player={player} onError={setError} onEditSong={setEditingSong} />
        ) : board ? (
          <BoardView
            board={board}
            store={store}
            editMode={editMode}
            nowPlayingCueId={player.isPlaying ? player.nowPlaying?.cue?.id : null}
            onPlay={cue => playCue(board, cue)}
            onRandom={() => playRandom(board)}
            onAdd={() => setPickerFor({ boardId: board.id })}
            onEditCue={cue => setEditingCue({ boardId: board.id, cueId: cue.id })}
          />
        ) : null}
      </main>

      <NowPlayingBar player={player} />

      {showDevices && <DevicePicker player={player} onClose={() => setShowDevices(false)} />}
      {showMenu && <MenuModal store={store} onClose={() => setShowMenu(false)} onLoggedOut={onLoggedOut} onError={setError} />}
      {pickerFor && (
        <SongPicker
          store={store}
          onError={setError}
          onClose={() => setPickerFor(null)}
          onPick={track => {
            store.upsertSong(track);
            const b = store.boards.find(x => x.id === pickerFor.boardId);
            if (pickerFor.cueId) {
              store.updateCue(pickerFor.boardId, pickerFor.cueId, { songUri: track.uri });
            } else {
              const cueId = store.addCue(pickerFor.boardId, {
                songUri: track.uri,
                label: '',
                color: COLORS[(b?.cues.length || 0) % COLORS.length],
              });
              // Walk-up buttons need a player name and number, so open the editor right away.
              if (b?.kind === 'walkup') setEditingCue({ boardId: pickerFor.boardId, cueId });
            }
            setPickerFor(null);
          }}
        />
      )}
      {editingCue && (
        <CueEditor
          store={store}
          player={player}
          {...editingCue}
          onClose={() => setEditingCue(null)}
          onChangeSong={() => {
            setPickerFor(editingCue);
            setEditingCue(null);
          }}
        />
      )}
      {editingSong && store.songs[editingSong] && (
        <SongEditor song={store.songs[editingSong]} store={store} player={player} onClose={() => setEditingSong(null)} />
      )}
    </div>
  );
}

// ---------- board ----------

function BoardView({ board, store, editMode, nowPlayingCueId, onPlay, onRandom, onAdd, onEditCue }) {
  const isWalkup = board.kind === 'walkup';
  const playable = board.cues.filter(c => store.songs[c.songUri]);

  return (
    <div className="space-y-4">
      {!isWalkup && playable.length > 1 && !editMode && (
        <button
          onClick={onRandom}
          className="w-full flex items-center justify-center gap-3 bg-gradient-to-r from-emerald-600 to-cyan-600 hover:brightness-110 active:brightness-90 rounded-2xl py-5 text-xl font-extrabold shadow-lg"
        >
          <Shuffle className="w-7 h-7" /> Random {board.name} Song
        </button>
      )}

      {board.cues.length === 0 && (
        <div className="text-center py-16 border-2 border-dashed border-slate-800 rounded-2xl text-slate-400">
          <p className="font-semibold text-slate-300 mb-1">This board is empty</p>
          <p className="text-sm mb-5">
            {isWalkup ? 'Add a walk-up song for each player.' : 'Add songs for stoppages, goals, penalties…'}
          </p>
          <button onClick={onAdd} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-3 rounded-xl inline-flex items-center gap-2">
            <Plus className="w-5 h-5" /> Add {isWalkup ? 'player' : 'song'}
          </button>
        </div>
      )}

      <div className={`grid gap-3 ${isWalkup ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'}`}>
        {board.cues.map((cue, i) => {
          const song = store.songs[cue.songUri];
          const active = nowPlayingCueId === cue.id;
          return (
            <div key={cue.id} className="relative">
              <button
                onClick={() => (editMode ? onEditCue(cue) : onPlay(cue))}
                disabled={!song && !editMode}
                className={`w-full min-h-[120px] sm:min-h-[140px] rounded-2xl p-3 text-left flex flex-col justify-between shadow-lg transition-transform active:scale-[0.97] text-white ${COLOR_CLASSES[cue.color] || COLOR_CLASSES.blue} ${active ? 'ring-4 ring-white scale-[1.02]' : ''} ${editMode ? 'ring-2 ring-amber-400/70' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  {isWalkup ? (
                    <div className="min-w-0">
                      {cue.number !== undefined && cue.number !== '' && (
                        <div className="text-3xl sm:text-4xl font-black leading-none">#{cue.number}</div>
                      )}
                      <div className="text-lg sm:text-xl font-extrabold leading-tight truncate">{cue.playerName || 'Player'}</div>
                    </div>
                  ) : (
                    <div className="text-lg sm:text-xl font-extrabold leading-tight line-clamp-2">
                      {cue.label || song?.name || 'Missing song'}
                    </div>
                  )}
                  {i < 9 && !editMode && <span className="text-xs font-mono opacity-60 shrink-0">{i + 1}</span>}
                  {editMode && <Pencil className="w-4 h-4 shrink-0 opacity-80" />}
                </div>
                {song && (
                  <div className="flex items-center gap-2 mt-2 min-w-0">
                    {song.imageSmall && <img src={song.imageSmall} alt="" className="w-8 h-8 rounded shrink-0" />}
                    <div className="min-w-0 text-xs opacity-90">
                      {(isWalkup || cue.label) && <div className="truncate font-semibold">{song.name}</div>}
                      <div className="truncate opacity-80">{song.artists}</div>
                    </div>
                  </div>
                )}
              </button>
              {editMode && (
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                  <button onClick={() => store.moveCue(board.id, cue.id, -1)} className="bg-slate-800 border border-slate-600 rounded-full p-1" aria-label="Move left">
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button onClick={() => store.moveCue(board.id, cue.id, 1)} className="bg-slate-800 border border-slate-600 rounded-full p-1" aria-label="Move right">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {editMode && board.cues.length > 0 && (
          <button
            onClick={onAdd}
            className="min-h-[120px] sm:min-h-[140px] rounded-2xl border-2 border-dashed border-slate-700 hover:border-emerald-500 text-slate-400 hover:text-emerald-400 flex flex-col items-center justify-center gap-2"
          >
            <Plus className="w-8 h-8" />
            <span className="font-semibold">Add {isWalkup ? 'player' : 'song'}</span>
          </button>
        )}
      </div>

      {editMode && (
        <BoardSettings board={board} store={store} />
      )}
      {!editMode && board.cues.length > 0 && (
        <p className="text-center text-xs text-slate-600 pt-4 hidden sm:block">
          Keys: <b>Space</b> stop · <b>F</b> fade out · <b>1–9</b> play button · <b>R</b> random
        </p>
      )}
    </div>
  );
}

function BoardSettings({ board, store }) {
  return (
    <div className="mt-8 p-4 border border-slate-800 rounded-xl flex flex-wrap items-center gap-3 text-sm">
      <span className="text-slate-400">Board:</span>
      <input
        value={board.name}
        onChange={e => store.updateBoard(board.id, { name: e.target.value })}
        className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
      />
      <select
        value={board.kind}
        onChange={e => store.updateBoard(board.id, { kind: e.target.value })}
        className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
      >
        <option value="sound">Sound board</option>
        <option value="walkup">Walk-up (players)</option>
      </select>
      <div className="flex-1" />
      <button
        onClick={() => {
          if (confirm(`Delete the "${board.name}" board? Songs stay in your Song Crate.`)) store.removeBoard(board.id);
        }}
        className="text-rose-400 hover:text-rose-300 flex items-center gap-1"
      >
        <Trash2 className="w-4 h-4" /> Delete board
      </button>
    </div>
  );
}

// ---------- now playing / stop ----------

function NowPlayingBar({ player }) {
  const { nowPlaying, isPlaying, fading } = player;
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!isPlaying) return undefined;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [isPlaying]);

  const song = nowPlaying?.song;
  const elapsed = nowPlaying ? Math.max(0, (now - nowPlaying.startedAt) / 1000) : 0;
  const clip = nowPlaying?.clipMs ? nowPlaying.clipMs / 1000 : 0;
  const pct = clip ? Math.min(100, (elapsed / clip) * 100) : 0;
  const cue = nowPlaying?.cue;
  const title = cue?.playerName ? `${cue.number ? `#${cue.number} ` : ''}${cue.playerName}` : cue?.label || song?.name;

  return (
    <div className="fixed bottom-0 inset-x-0 z-[100] bg-slate-900/95 backdrop-blur border-t border-slate-700 pb-[env(safe-area-inset-bottom)]">
      {isPlaying && clip > 0 && (
        <div className="h-1.5 bg-slate-800">
          <div className={`h-full ${fading ? 'bg-amber-400' : 'bg-emerald-400'} transition-[width] duration-200`} style={{ width: `${pct}%` }} />
        </div>
      )}
      <div className="flex items-center gap-3 px-3 sm:px-5 py-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {song?.imageSmall ? (
            <img src={song.imageSmall} alt="" className={`w-12 h-12 rounded-lg shrink-0 ${isPlaying ? '' : 'opacity-40'}`} />
          ) : (
            <div className="w-12 h-12 rounded-lg bg-slate-800 shrink-0 flex items-center justify-center">
              <Music2 className="w-6 h-6 text-slate-600" />
            </div>
          )}
          <div className="min-w-0">
            {song ? (
              <>
                <div className={`font-bold truncate ${isPlaying ? 'text-white' : 'text-slate-500'}`}>{title}</div>
                <div className="text-xs text-slate-400 truncate">
                  {isPlaying ? (fading ? 'Fading out…' : clip ? `${fmt(clip - elapsed)} left` : fmt(elapsed)) : 'Stopped'}
                  {' · '}
                  {song.name} — {song.artists}
                </div>
              </>
            ) : (
              <div className="text-slate-500 text-sm">Tap a button to play</div>
            )}
          </div>
        </div>
        <button
          onClick={() => player.fadeOut()}
          disabled={!isPlaying}
          className="h-16 px-4 sm:px-6 rounded-2xl bg-slate-700 hover:bg-slate-600 disabled:opacity-30 font-bold text-sm sm:text-base"
        >
          FADE
        </button>
        <button
          onClick={() => player.stop()}
          className={`h-16 w-28 sm:w-40 rounded-2xl font-black text-xl sm:text-2xl flex items-center justify-center gap-2 shadow-lg transition-colors ${isPlaying ? 'bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white' : 'bg-slate-800 text-slate-500'}`}
        >
          <Square className="w-6 h-6 fill-current" /> STOP
        </button>
      </div>
    </div>
  );
}

// ---------- device picker ----------

function DevicePicker({ player, onClose }) {
  const [vol, setVol] = useState(Math.round(player.volumeRef.current * 100));
  const list = [...player.devices];
  if (player.browserDeviceId && !list.some(d => d.id === player.browserDeviceId)) {
    list.unshift({ id: player.browserDeviceId, name: BROWSER_DEVICE_NAME, type: 'Computer' });
  }
  return (
    <Modal title="Play music on…" onClose={onClose}>
      <div className="space-y-2">
        {list.map(d => (
          <button
            key={d.id}
            onClick={() => { player.setDeviceId(d.id); onClose(); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left ${player.deviceId === d.id ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-700 hover:bg-slate-800'}`}
          >
            <Speaker className="w-5 h-5 text-slate-400" />
            <div className="flex-1">
              <div className="font-semibold text-white">{d.id === player.browserDeviceId ? 'This device (browser)' : d.name}</div>
              <div className="text-xs text-slate-500">{d.type}</div>
            </div>
            {player.deviceId === d.id && <Check className="w-5 h-5 text-emerald-400" />}
          </button>
        ))}
        {!list.length && <p className="text-slate-400 text-sm">No speakers found.</p>}
      </div>
      <button onClick={player.refreshDevices} className="mt-4 flex items-center gap-2 text-sm text-emerald-400">
        <RefreshCw className="w-4 h-4" /> Refresh
      </button>
      <p className="text-xs text-slate-500 mt-3">
        Plugging into the PA? Pick "This device", or open the Spotify app on the phone/laptop connected to the speaker and pick it here.
      </p>
      <div className="mt-5 flex items-center gap-3">
        <Volume2 className="w-5 h-5 text-slate-400" />
        <input
          type="range" min="0" max="100" value={vol}
          onChange={e => setVol(Number(e.target.value))}
          onMouseUp={() => player.setVolume(vol / 100)}
          onTouchEnd={() => player.setVolume(vol / 100)}
          onKeyUp={() => player.setVolume(vol / 100)}
          className="flex-1 accent-emerald-500"
        />
        <span className="text-sm w-10 text-right">{vol}%</span>
      </div>
    </Modal>
  );
}

// ---------- song search / picker ----------

function useSpotifySearch(onError) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!q.trim()) { setResults([]); return undefined; }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        setResults(await searchTracks(q.trim()));
      } catch (e) {
        onError(e.message);
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [q, onError]);
  return { q, setQ, results, loading };
}

function TrackRow({ track, right, onClick }) {
  return (
    <div onClick={onClick} className={`flex items-center gap-3 p-2 rounded-xl ${onClick ? 'hover:bg-slate-800 cursor-pointer' : ''}`}>
      {track.imageSmall ? <img src={track.imageSmall} alt="" className="w-11 h-11 rounded" /> : <div className="w-11 h-11 rounded bg-slate-800" />}
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-white truncate">
          {track.name} {track.explicit && <span className="text-[10px] bg-slate-600 text-slate-200 px-1 rounded align-middle">E</span>}
        </div>
        <div className="text-xs text-slate-400 truncate">{track.artists}</div>
      </div>
      {right}
    </div>
  );
}

function SongPicker({ store, onPick, onClose, onError }) {
  const { q, setQ, results, loading } = useSpotifySearch(onError);
  const [filter, setFilter] = useState('');
  const crate = Object.values(store.songs)
    .filter(s => !filter || s.tags?.includes(filter))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.plays || 0) - (a.plays || 0));

  return (
    <Modal title="Add a song" onClose={onClose} wide>
      <div className="relative mb-4">
        <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input
          autoFocus
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search Spotify…"
          className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-10 pr-4 py-3 text-white focus:outline-none focus:border-emerald-500"
        />
      </div>
      {q ? (
        <div className="space-y-1">
          {loading && <p className="text-slate-500 text-sm">Searching…</p>}
          {results.map(t => (
            <TrackRow key={t.uri} track={t} onClick={() => onPick(t)} right={<Plus className="w-5 h-5 text-emerald-400" />} />
          ))}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">From your Song Crate</span>
            <TagFilter value={filter} onChange={setFilter} />
          </div>
          {crate.length === 0 && <p className="text-slate-500 text-sm py-4">Your crate is empty. Search above to find songs.</p>}
          <div className="space-y-1">
            {crate.map(s => (
              <TrackRow
                key={s.uri}
                track={s}
                onClick={() => onPick(s)}
                right={s.rating ? <span className="text-amber-400 text-xs flex items-center gap-0.5">{s.rating}<Star className="w-3 h-3 fill-current" /></span> : null}
              />
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}

function TagFilter({ value, onChange }) {
  return (
    <div className="flex gap-1.5 flex-wrap">
      {['', ...TAGS].map(t => (
        <button
          key={t || 'all'}
          onClick={() => onChange(t)}
          className={`text-xs px-2.5 py-1 rounded-full border ${value === t ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-700 text-slate-400 hover:text-white'}`}
        >
          {t || 'All'}
        </button>
      ))}
    </div>
  );
}

// ---------- cue editor ----------

function CueEditor({ store, player, boardId, cueId, onClose, onChangeSong }) {
  const board = store.boards.find(b => b.id === boardId);
  const cue = board?.cues.find(c => c.id === cueId);
  if (!board || !cue) return null;
  const song = store.songs[cue.songUri];
  const isWalkup = board.kind === 'walkup';
  const set = patch => store.updateCue(boardId, cueId, patch);
  const input = 'w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:border-emerald-500';

  return (
    <Modal title={isWalkup ? 'Player walk-up' : 'Button'} onClose={onClose}>
      <div className="space-y-4">
        {isWalkup ? (
          <div className="flex gap-3">
            <label className="w-24">
              <span className="text-xs text-slate-400">Number</span>
              <input className={input} value={cue.number || ''} inputMode="numeric" onChange={e => set({ number: e.target.value })} />
            </label>
            <label className="flex-1">
              <span className="text-xs text-slate-400">Player name</span>
              <input className={input} value={cue.playerName || ''} autoFocus onChange={e => set({ playerName: e.target.value })} />
            </label>
          </div>
        ) : (
          <label className="block">
            <span className="text-xs text-slate-400">Button label (optional, e.g. "GOAL!", "Power Play")</span>
            <input className={input} value={cue.label || ''} autoFocus onChange={e => set({ label: e.target.value })} />
          </label>
        )}

        <div>
          <span className="text-xs text-slate-400">Color</span>
          <div className="flex gap-2 mt-1">
            {COLORS.map(c => (
              <button
                key={c}
                onClick={() => set({ color: c })}
                className={`w-9 h-9 rounded-full ${SWATCH[c]} ${cue.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''}`}
                aria-label={c}
              />
            ))}
          </div>
        </div>

        <div className="border border-slate-800 rounded-xl p-3">
          {song ? <TrackRow track={song} /> : <p className="text-slate-500 text-sm">No song</p>}
          <div className="flex gap-2 mt-2">
            <button onClick={onChangeSong} className="flex-1 bg-slate-800 hover:bg-slate-700 rounded-lg py-2 text-sm font-semibold">Change song</button>
            {song && (
              <button onClick={() => player.play(song, { cue, clipSec: 0 })} className="flex-1 bg-slate-800 hover:bg-slate-700 rounded-lg py-2 text-sm font-semibold flex items-center justify-center gap-1">
                <Play className="w-4 h-4" /> Preview
              </button>
            )}
          </div>
          {song && <StartTimeControl song={song} store={store} player={player} />}
        </div>

        <label className="block">
          <span className="text-xs text-slate-400">
            Auto-stop after (seconds) — leave blank to use the song's / board default ({isWalkup ? store.settings.walkupClipSec : store.settings.defaultClipSec}s), 0 = play until STOP
          </span>
          <input
            className={input}
            inputMode="numeric"
            value={cue.clipSec ?? ''}
            onChange={e => set({ clipSec: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value) || 0) })}
          />
        </label>

        <div className="flex justify-between pt-2">
          <button
            onClick={() => { store.removeCue(boardId, cueId); onClose(); }}
            className="text-rose-400 hover:text-rose-300 flex items-center gap-1 text-sm"
          >
            <Trash2 className="w-4 h-4" /> Remove from board
          </button>
          <button onClick={onClose} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-2.5 rounded-lg">Done</button>
        </div>
      </div>
    </Modal>
  );
}

/** Pick where the song starts (skip the intro, jump to the hook). */
function StartTimeControl({ song, store, player }) {
  const max = Math.max(1, Math.floor((song.durationMs || 0) / 1000) - 5);
  const start = song.startSec || 0;
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
        <span className="flex items-center gap-1"><Flag className="w-3.5 h-3.5" /> Start at <b className="text-white text-sm">{fmt(start)}</b></span>
        <span>{fmt(song.durationMs / 1000)}</span>
      </div>
      <input
        type="range" min="0" max={max} value={start}
        onChange={e => store.updateSong(song.uri, { startSec: Number(e.target.value) })}
        onMouseUp={() => player.play({ ...song, startSec: start }, { clipSec: 0 })}
        onTouchEnd={() => player.play({ ...song, startSec: start }, { clipSec: 0 })}
        className="w-full accent-emerald-500"
      />
      <div className="flex gap-2 mt-2">
        {[-5, -1, 1, 5].map(d => (
          <button
            key={d}
            onClick={() => store.updateSong(song.uri, { startSec: Math.min(max, Math.max(0, start + d)) })}
            className="flex-1 bg-slate-800 hover:bg-slate-700 rounded-lg py-1.5 text-xs font-mono"
          >
            {d > 0 ? `+${d}` : d}s
          </button>
        ))}
        <button
          onClick={async () => {
            const pos = await player.getPosition().catch(() => null);
            if (pos != null && player.nowPlaying?.song?.uri === song.uri) {
              store.updateSong(song.uri, { startSec: Math.floor(pos / 1000) });
            }
          }}
          className="flex-[2] bg-emerald-700 hover:bg-emerald-600 rounded-lg py-1.5 text-xs font-semibold"
          title="While previewing, tap when the good part hits"
        >
          Mark start here
        </button>
      </div>
      <p className="text-[11px] text-slate-500 mt-1.5">Tip: hit Preview, then tap "Mark start here" right when the good part hits.</p>
    </div>
  );
}

// ---------- song crate (collect the best songs) ----------

function Crate({ store, player, onError, onEditSong }) {
  const { q, setQ, results, loading } = useSpotifySearch(onError);
  const [sort, setSort] = useState('rating');
  const [tag, setTag] = useState('');
  const [minStars, setMinStars] = useState(0);
  const [addTo, setAddTo] = useState(null); // song for "add to board"
  const [showImport, setShowImport] = useState(false);
  const [exporting, setExporting] = useState(false);

  const songs = useMemo(() => {
    const list = Object.values(store.songs).filter(s => (!tag || s.tags?.includes(tag)) && (s.rating || 0) >= minStars);
    const by = {
      rating: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.plays || 0) - (a.plays || 0),
      plays: (a, b) => (b.plays || 0) - (a.plays || 0),
      recent: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
      name: (a, b) => a.name.localeCompare(b.name),
    }[sort];
    return list.sort(by);
  }, [store.songs, sort, tag, minStars]);

  const exportPlaylist = async () => {
    if (!songs.length) return;
    const name = prompt('Playlist name', `Game Day DJ${tag ? ` – ${tag}` : ''}${minStars ? ` (${minStars}★+)` : ''}`);
    if (!name) return;
    setExporting(true);
    try {
      await createPlaylistWithTracks(name, songs.map(s => s.uri), 'Made with Game Day DJ');
      alert(`Saved "${name}" to your Spotify with ${songs.length} songs.`);
    } catch (e) {
      onError(e.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <section>
        <h2 className="text-xl font-extrabold text-white mb-1">Song Crate</h2>
        <p className="text-sm text-slate-400 mb-3">Collect and rate the best songs for game day. Find one, save it, tag it, star it.</p>
        <div className="relative">
          <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search Spotify to add songs…"
            className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-10 py-3 text-white focus:outline-none focus:border-emerald-500"
          />
          {q && (
            <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" aria-label="Clear">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        {q && (
          <div className="mt-2 bg-slate-900 border border-slate-800 rounded-xl p-2 space-y-1">
            {loading && <p className="text-slate-500 text-sm p-2">Searching…</p>}
            {results.map(t => {
              const saved = Boolean(store.songs[t.uri]);
              return (
                <TrackRow
                  key={t.uri}
                  track={t}
                  right={
                    <div className="flex gap-1">
                      <button onClick={() => player.play(t, { clipSec: 0 })} className="p-2 rounded-lg hover:bg-slate-700" aria-label="Preview">
                        <Play className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => (saved ? onEditSong(t.uri) : store.upsertSong(t))}
                        className={`px-3 py-2 rounded-lg text-sm font-semibold ${saved ? 'bg-slate-700 text-emerald-300' : 'bg-emerald-600 hover:bg-emerald-500 text-white'}`}
                      >
                        {saved ? 'Saved' : 'Save'}
                      </button>
                    </div>
                  }
                />
              );
            })}
          </div>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <TagFilter value={tag} onChange={setTag} />
        </div>
        <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
          <select value={sort} onChange={e => setSort(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2">
            <option value="rating">Top rated</option>
            <option value="plays">Most played</option>
            <option value="recent">Recently added</option>
            <option value="name">A–Z</option>
          </select>
          <select value={minStars} onChange={e => setMinStars(Number(e.target.value))} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2">
            <option value={0}>Any rating</option>
            {[3, 4, 5].map(n => <option key={n} value={n}>{n}★ and up</option>)}
          </select>
          <div className="flex-1" />
          <button onClick={() => setShowImport(true)} className="bg-slate-800 hover:bg-slate-700 rounded-lg px-3 py-2 flex items-center gap-1.5">
            <ListMusic className="w-4 h-4" /> Import playlist
          </button>
          <button
            onClick={exportPlaylist}
            disabled={!songs.length || exporting}
            className="bg-[#1DB954] hover:brightness-110 text-black font-semibold rounded-lg px-3 py-2 disabled:opacity-40"
          >
            {exporting ? 'Saving…' : `Save ${songs.length} to Spotify`}
          </button>
        </div>

        {songs.length === 0 && (
          <div className="text-center text-slate-500 py-12 border-2 border-dashed border-slate-800 rounded-2xl">
            {Object.keys(store.songs).length ? 'No songs match this filter.' : 'No songs yet. Search above or import one of your playlists.'}
          </div>
        )}

        <div className="space-y-2">
          {songs.map(s => (
            <div key={s.uri} className="bg-slate-900 border border-slate-800 rounded-xl p-3">
              <div className="flex items-center gap-3">
                <button onClick={() => player.play(s, { clipSec: 0 })} className="relative shrink-0 group" aria-label="Play">
                  {s.imageSmall ? <img src={s.imageSmall} alt="" className="w-12 h-12 rounded" /> : <div className="w-12 h-12 rounded bg-slate-800" />}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/40 rounded opacity-0 group-hover:opacity-100">
                    <Play className="w-5 h-5 fill-white" />
                  </span>
                </button>
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onEditSong(s.uri)}>
                  <div className="font-semibold text-white truncate">{s.name}</div>
                  <div className="text-xs text-slate-400 truncate">
                    {s.artists}
                    {s.startSec ? ` · starts ${fmt(s.startSec)}` : ''}
                    {s.plays ? ` · played ${s.plays}×` : ''}
                  </div>
                </div>
                <div className="hidden sm:block">
                  <Stars value={s.rating || 0} onChange={r => store.updateSong(s.uri, { rating: r })} />
                </div>
                <button onClick={() => setAddTo(s)} className="bg-slate-800 hover:bg-slate-700 rounded-lg p-2" aria-label="Add to board" title="Add to board">
                  <Plus className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <div className="sm:hidden">
                  <Stars value={s.rating || 0} onChange={r => store.updateSong(s.uri, { rating: r })} />
                </div>
                {TAGS.map(t => {
                  const on = s.tags?.includes(t);
                  return (
                    <button
                      key={t}
                      onClick={() => store.updateSong(s.uri, { tags: on ? s.tags.filter(x => x !== t) : [...(s.tags || []), t] })}
                      className={`text-[11px] px-2 py-0.5 rounded-full border ${on ? 'bg-cyan-600/30 border-cyan-500 text-cyan-200' : 'border-slate-700 text-slate-500 hover:text-slate-300'}`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {addTo && (
        <Modal title={`Add "${addTo.name}" to…`} onClose={() => setAddTo(null)}>
          <div className="space-y-2">
            {store.boards.map(b => (
              <button
                key={b.id}
                onClick={() => {
                  store.addCue(b.id, { songUri: addTo.uri, color: COLORS[b.cues.length % COLORS.length] });
                  setAddTo(null);
                }}
                className="w-full text-left px-4 py-3 rounded-xl border border-slate-700 hover:bg-slate-800 flex justify-between"
              >
                <span className="font-semibold">{b.name}</span>
                <span className="text-slate-500 text-sm">{b.cues.length} buttons</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-3">For walk-up boards, tap Edit on that board to set the player's name and number.</p>
        </Modal>
      )}
      {showImport && <ImportPlaylist store={store} onError={onError} onClose={() => setShowImport(false)} />}
    </div>
  );
}

function SongEditor({ song, store, player, onClose }) {
  return (
    <Modal title="Song" onClose={onClose}>
      <TrackRow track={song} right={
        <button onClick={() => player.play(song, { clipSec: 0 })} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700" aria-label="Preview">
          <Play className="w-5 h-5" />
        </button>
      } />
      <div className="mt-3"><Stars value={song.rating || 0} onChange={r => store.updateSong(song.uri, { rating: r })} size="w-7 h-7" /></div>
      <StartTimeControl song={song} store={store} player={player} />
      <label className="block mt-4">
        <span className="text-xs text-slate-400">Auto-stop after (seconds, blank = board default, 0 = until STOP)</span>
        <input
          inputMode="numeric"
          value={song.clipSec ?? ''}
          onChange={e => store.updateSong(song.uri, { clipSec: e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0) })}
          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-white"
        />
      </label>
      <label className="block mt-4">
        <span className="text-xs text-slate-400">Notes (e.g. "clean version", "crowd loves it")</span>
        <textarea
          value={song.notes || ''}
          onChange={e => store.updateSong(song.uri, { notes: e.target.value })}
          rows={2}
          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-white"
        />
      </label>
      <div className="flex justify-between mt-5">
        <button
          onClick={() => { if (confirm('Remove this song from your crate and all boards?')) { store.removeSong(song.uri); onClose(); } }}
          className="text-rose-400 text-sm flex items-center gap-1"
        >
          <Trash2 className="w-4 h-4" /> Remove
        </button>
        <button onClick={onClose} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-2.5 rounded-lg">Done</button>
      </div>
    </Modal>
  );
}

function ImportPlaylist({ store, onError, onClose }) {
  const [playlists, setPlaylists] = useState(null);
  const [busy, setBusy] = useState('');
  const [tag, setTag] = useState('');
  useEffect(() => {
    getMyPlaylists().then(setPlaylists).catch(e => { onError(e.message); setPlaylists([]); });
  }, [onError]);

  const doImport = async p => {
    setBusy(p.id);
    try {
      const tracks = await getPlaylistTracks(p.id);
      tracks.forEach(t => store.upsertSong(t, tag && !store.songs[t.uri] ? { tags: [tag] } : {}));
      alert(`Added ${tracks.length} songs from "${p.name}".`);
      onClose();
    } catch (e) {
      onError(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <Modal title="Import from your Spotify playlists" onClose={onClose}>
      <div className="mb-3">
        <span className="text-xs text-slate-400 block mb-1">Tag imported songs as (optional)</span>
        <div className="flex gap-1.5 flex-wrap">
          {['', ...TAGS].map(t => (
            <button key={t || 'none'} onClick={() => setTag(t)} className={`text-xs px-2.5 py-1 rounded-full border ${tag === t ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-700 text-slate-400'}`}>
              {t || 'No tag'}
            </button>
          ))}
        </div>
      </div>
      {!playlists && <p className="text-slate-500 text-sm">Loading…</p>}
      <div className="space-y-1">
        {playlists?.map(p => (
          <button
            key={p.id}
            disabled={Boolean(busy)}
            onClick={() => doImport(p)}
            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-slate-800 text-left disabled:opacity-50"
          >
            {p.images?.[0]?.url ? <img src={p.images[p.images.length - 1].url} alt="" className="w-11 h-11 rounded" /> : <div className="w-11 h-11 rounded bg-slate-800" />}
            <span className="flex-1 font-semibold truncate">{p.name}</span>
            {busy === p.id && <RefreshCw className="w-4 h-4 animate-spin" />}
          </button>
        ))}
      </div>
    </Modal>
  );
}

// ---------- settings menu ----------

function MenuModal({ store, onClose, onLoggedOut, onError }) {
  const fileRef = useRef(null);
  const input = 'w-20 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white';
  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-3">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Default auto-stop for sound boards (sec, 0 = never)</span>
            <input className={input} inputMode="numeric" value={store.settings.defaultClipSec}
              onChange={e => store.updateSettings({ defaultClipSec: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Default walk-up length (sec, 0 = never)</span>
            <input className={input} inputMode="numeric" value={store.settings.walkupClipSec}
              onChange={e => store.updateSettings({ walkupClipSec: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
        </div>

        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-500 mb-2">Your boards and songs are saved on this device. Back them up or move them to another device:</p>
          <div className="flex gap-2">
            <button
              onClick={() => {
                const blob = new Blob([store.exportJson()], { type: 'application/json' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = `game-day-dj-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(a.href);
              }}
              className="flex-1 bg-slate-800 hover:bg-slate-700 rounded-lg py-2.5 text-sm flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" /> Export backup
            </button>
            <button onClick={() => fileRef.current?.click()} className="flex-1 bg-slate-800 hover:bg-slate-700 rounded-lg py-2.5 text-sm flex items-center justify-center gap-2">
              <Upload className="w-4 h-4" /> Import backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async e => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  if (!confirm('Replace your current boards and songs with this backup?')) return;
                  store.importJson(await f.text());
                  onClose();
                } catch (err) {
                  onError(err.message);
                } finally {
                  e.target.value = '';
                }
              }}
            />
          </div>
        </div>

        <div className="border-t border-slate-800 pt-4 flex justify-between items-center">
          <Link to="/" className="text-sm text-slate-400 underline">Back to Lineup Hero</Link>
          <button
            onClick={() => { logout(); onLoggedOut(); }}
            className="text-sm text-rose-400 flex items-center gap-1"
          >
            <LogOut className="w-4 h-4" /> Disconnect Spotify
          </button>
        </div>
      </div>
    </Modal>
  );
}
