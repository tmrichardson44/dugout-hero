# Game Day DJ

A simple Spotify console for walk-up songs and music between plays. Open it at **`/music`**.

## One-time Spotify setup

1. Go to https://developer.spotify.com/dashboard and click **Create app**.
2. Tick **Web API** and **Web Playback SDK**.
3. Add the Redirect URI shown on the app's setup screen. It is your site's address plus `/music`:
   - Deployed: `https://<your-site>/music`
   - Local testing: `http://127.0.0.1:5173/music` (Spotify does not accept `localhost`; open the app at `127.0.0.1`)
4. Copy the **Client ID** and paste it into the setup screen. You can also build it in by putting
   `VITE_SPOTIFY_CLIENT_ID=...` in a `.env.local` file, so other users skip this step.
5. While the Spotify app is in Development Mode, add each person who will run the music under **User Management**.

Playing music needs **Spotify Premium**.

## Game-time use

- **Tap a button**: the song plays from its start point (the hook, not the intro) and stops on its own after the clip length, with a fade.
- **STOP** (or the space bar) cuts the music at once. **FADE** (or `F`) fades it out over about 2 seconds.
- **Random**: plays a random song from the board, skipping the last few played. Good for hockey stoppages.
- Keyboard: `1` to `9` play the board's buttons, `R` plays a random song.
- **Speaker button**: choose where the music plays. "This device" is the browser. Any phone, laptop or speaker running Spotify also appears there.

## Building boards

- Tap **Edit** to add buttons, rename them, change colors, reorder them, or add a board.
- **Walk-up** boards show player number and name in large type.
- In a button's editor, use **Preview**, then **Mark start here** when the good part hits. Or drag the slider / use ±1s and ±5s.
- Clip length: set per button, per song, or as a board default in Settings. `0` means play until STOP.

## Song Crate (collecting the best songs)

- Search Spotify and **Save** songs. You can also **Import** one of your playlists.
- Rate songs 1 to 5 stars, and tag them (Walk-Up, Goal, Stoppage, Hype…). The crate counts how often each song is played.
- Filter by tag or rating, then **Save to Spotify** to make a playlist of your best picks.

Boards and the crate are stored in this browser. Use **Settings → Export backup / Import backup** to move them to another device.
