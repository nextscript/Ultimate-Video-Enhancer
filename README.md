# UVE Player Plugins

A collection of Windows plugins (Qt/C++ DLL + QML UI) for the **UVE Player**, an mpv-based video player.
Install each ZIP via *Settings → Plugins → Install plugin…* and restart the player.

| Plugin | Version | Type | What it does |
|---|---|---|---|
| **GLSL Manager** | 1.0.1 | GPU effect | Runs the GLSL "Custom Filter Codes" from the *Ultimate Video Enhancer* userscript as mpv shaders. Create, edit, test, reorder, import/export filters; auto-generated sliders for uniforms; also runs mpv hook shaders like Anime4K. Toggle all: `Ctrl+Alt+Shift+G`. |
| **LumaScale** | 1.0.1 | GPU effect | AMD FidelityFX Super Resolution (EASU upscale + RCAS sharpen) applied to the luma plane, with all parameters in its own sidebar tab. |
| **UVEScaly** | 1.0.0 | GPU effect | Port of the WebScaly picture enhancer: denoise + deband, then Spatial Detail, Anime4K (animation) or FSRCNNX (live action) when enlarging, followed by contrast-adaptive sharpening, vibrance, contrast and brightness. Presets (Anime, Live action, Low-res rescue, Battery friendly), comparison split, adaptive load reduction. `Ctrl+Alt+E` / `Ctrl+Alt+V` / `Ctrl+Alt+N`. |
| **UVESwinIR** | 1.1.1 | GPU effect | SwinIR (Swin Transformer image restoration) in two modes: **real time** in the video (`Ctrl+Alt+R`) – a small network trained to imitate SwinIR runs as a GPU shader (1080p→4K in 3–9 ms) – and **still picture** with the full SwinIR (`Ctrl+Alt+I`): the current video frame or a picture file enlarged ×2/×4 while noise, compression artefacts and blur are removed (ONNX Runtime + DirectML, before/after window, save, copy). |
| **UVEFlashVSR** | 1.0.2 | AI tool | FlashVSR v1.1 (diffusion video super-resolution, temporally consistent) in **offline mode**: a local video is enhanced at 1×, 2× or 4× (large pictures automatically in tiles for low VRAM, "same as source" supersampling, detail strength, no ghosting at scene cuts) in the background on the NVIDIA GPU and then played with the original audio, subtitles and chapters. Runtime (~2.9 GB) and model (~6.4 GB) are installed with a button in the settings (SHA-256 checked, resumable). `Ctrl+Alt+F` / `Ctrl+Alt+O`. |
| **UVEBM3D** | 1.0.0 | GPU effect | Real-time BM3D denoising on the GPU: similar 8×8 blocks are grouped and filtered together in the 3D transform domain (hard threshold + Wiener step), separately for luma and colour. Three quality levels (Fast handles 1080p60 on a mid-range GPU). Needs OpenGL 4.3. `Ctrl+Alt+B`. |
| **Twitch Chat** | 2.2.8 | Utility | Native Twitch chat in the sidebar (IRC over WebSocket): see everything without login, sign in only to write. Twitch/BTTV/FFZ/7TV emotes (incl. animated & zero-width), emote picker, spell & grammar check (DE/EN), mentions, AutoMod, moderation. Auto-detects the channel (also when a stream proxy only hands the player a tcp:// or playlist address). *Live on Twitch* window (📺): followed, popular, categories, search – click plays the channel and the chat follows. `Ctrl+Alt+T`. [Details](#twitch-chat) |
| **Kick Chat** | 1.3.2 | Utility | Same idea for kick.com: read without login, write with Kick OAuth. Kick + 7TV emotes, badges, replies, sub/gift events, pinned messages, viewer count, moderation, spell check. Auto-detects the channel. `Ctrl+Alt+K`. |
| **UVETikTok** | 1.0.2 | Utility | Plays TikTok videos, TikTok LIVE streams and whole profiles as a playlist directly in the player – nothing is saved to disk. [Details](#uvetiktok) |
| **UVESpotify** | 1.0.4 | Utility | Plays Spotify tracks, albums and playlists via the matching track on YouTube, without ads. Sign in to play your own playlists and liked songs. [Details](#uvespotify) |
| **UVESuno** | 1.0.1 | Utility | Plays songs, playlists and whole profiles from suno.com as a stream, with titles, lengths and gapless transitions. [Details](#uvesuno) |
| **YouTube** | 1.0.1 | Utility | Browse YouTube inside the player – no sign-in needed: search, trending / *For you*, channels, playlists, plus subscriptions, history, watch later and favourites kept by the plugin. Optional: connect your Google account in your default browser. Hover frames on every thumbnail (8 colours, rainbow, glow, zoom), resizable window. `Ctrl+Alt+Y`. [Details](#youtube) |
| **UVESponsorSkip** | 1.0.2 | Utility | Skips sponsors, intros, outros and more in YouTube videos using the SponsorBlock database – automatically or by key, with *Undo skip*. `Ctrl+Alt+S` / `Ctrl+Alt+Z`. [Details](#uvesponsorskip) |
| **UVEPreview** | 1.0.1 | Utility | Picture preview above the timeline: hovering over or dragging the progress bar shows a small picture of that position with a time stamp (local video files). [Details](#uvepreview) |
| **UVEWatchParty** | 1.0.8 | Utility | Watch together in sync with friends – no server, no account, no port forwarding. Rooms with a 6-character ID and optional password, chat, common start, automatic sync; the host can let others control playback and change the medium. Local files, links (YouTube, Twitch …) and plugin-resolved streams; the host can relay everything so guests need no site plugin. [Details](#uvewatchparty) |
| **UVEinetRadio** | 1.0.3 | Utility | Internet radio from the free Radio Browser catalogue – no account, no API key: search by name, country, language and genre, favourites (also offline), recently played, *Now playing* with artist/title when the station sends them, your own stream addresses and a rotating 3D globe with every station on the map. Plays in the player itself (volume, audio output, playlist). [Details](#uveinetradio) |

## Twitch Chat

Without login (since 2.2.7) you see everything: chat, emotes, badges, sub/raid/bits/bot notices, pinned message, polls and
predictions, viewer count, account age in the user menu, and moderator actions – *message from X deleted*, *X timed out for
10 min*, *X banned*, *chat cleared*. Affected messages stay readable: struck through in a grey box labelled *deleted*,
*Timeout* or *banned*. Signing in is only needed to write and for account-bound things (sending, whispers, subscriber emotes,
*Following*, blocking, moderating). AutoMod boxes and new followers are only sent by Twitch to moderators and the streamer.

Live on Twitch (since 2.2.2): the 📺 icon next to the viewer list (👥) opens a window over the picture (UVE Player ≥ 1.1.3).

- **Tabs:** *Following* (your channels that are live – needs the sign-in in the chat), *Popular* (most watched live channels),
  *Categories* (games/categories with cover art and viewer count – a click shows their live channels) and
  *Search* (channels and matching categories). Popular, Categories and Search work without signing in.
- **Cards:** preview picture, profile picture, name, title, category (a click on it opens the category) and viewer count; the
  channel that is playing is marked.
- **A click on a card** plays the channel through the player's normal playback (quality menu included), the chat switches to the
  same channel and the window closes.
- Modern look with rounded cards; colours follow the player's light or dark theme. Hovering lifts the card and shows a ▶ button.
- Search shows results while you type. Drag the grip in the bottom-right corner to resize the window; the size is remembered.
- Two drop-down menus: ⇅ sort (*Recommended for you* or *Viewers (high → low)*, in every tab including the category list, except
  *Following*, which is always sorted by viewers) and
  🌐 language (all 35 languages Twitch can filter by, independent of the player language; not in *Following*, which always
  shows every followed channel that is live, and not for the category list itself). Both are remembered.
- In *Categories*, *Recommended for you* puts your most-clicked categories first (by number of clicks, even ones outside
  Twitch's top 30), then categories you watched channels in, then the viewer count. A badge on the cover shows why
  (*opened 2×*, *watched*, *followed live*).
- *Recommended for you* is the plugin's own recommendation: Twitch only personalises with its own website sign-in and the official
  API has no recommendations. Channels you follow (when signed in), channels you opened in this window and their categories come
  first, then the viewer count; *Popular* also mixes in live channels from your most-watched categories. Only channel and category
  names with a count are kept, locally in the plugin settings.

## UVETikTok

Open a TikTok link (*File → Open network stream…* or drag it onto the player) and it plays as a stream.

- **Supported links:** videos (`tiktok.com/@name/video/…`), short links (`vm.tiktok.com/…`, `vt.tiktok.com/…`, `tiktok.com/t/…`),
  `m.tiktok.com/v/…` and embed links, LIVE (`tiktok.com/@name/live`) and profiles (`tiktok.com/@name`).
- **Profiles as playlist:** a profile that is live right now plays its LIVE. Otherwise all of the user's videos (newest first, up to
  500, photo slideshows skipped) go into the playlist with titles and lengths (UVE Player ≥ 1.2.1); the first video starts at once,
  every further one is resolved fresh when it plays.
- **Quality:** the highest variant up to the limit you choose (*Best*, 1080p, 720p, 540p, 360p). TikTok's higher qualities are
  picture-only; the plugin adds the separate audio track automatically, so you always get sound.
- **LIVE format:** FLV (low latency, default) or HLS (more stable).
- Private or deleted videos and channels that are not live show a clear message; anything else unknown falls back to yt-dlp.
- Sidebar page *UVETikTok* (quality, LIVE format, status) is hidden by default; show it under *Settings → Plugins*.

## UVESpotify

Spotify audio is copy-protected (DRM) and cannot be played by other players. UVESpotify reads the track name, artist and length from
Spotify and plays the same song from YouTube – **without ads**, with or without a Spotify subscription.

- **Supported links:** tracks, albums, playlists and artists on `open.spotify.com` (also `intl-xx/…` links). Playlists and albums go
  into the playlist completely; the first track starts right away.
- **Playback:** *Audio only* (default) picks the version whose length matches Spotify (no intros or remixes); *Music video* prefers the
  official video.
- **Gapless playback:** while a track plays, the next one in the playlist is already looked up and resolved to its stream. With UVE
  Player ≥ 1.2.2 the player opens it in advance and switches over without any pause; older players start it in about half a second.
- **Spotify account (optional):** click *Sign in* in the sidebar page, log in to Spotify in your browser – done. Your playlists and
  *Liked Songs* appear as cards with covers; a click replaces the current playlist with all tracks, including titles and lengths
  (UVE Player ≥ 1.2.1). Signed in, playlists with more than 100 tracks are read completely. The sign-in is stored encrypted for your
  Windows account and renews itself.
- The built-in Spotify app is in development mode: only accounts the plugin author has added in the Spotify developer dashboard
  (*User Management*, max. 25) can sign in. Links work for everyone without signing in.
- Sidebar page *UVESpotify* is shown by default.

## UVESuno

Open a link from suno.com (*File → Open network stream…* or drag it onto the player) and it plays right away.

- **Supported links:** songs (`suno.com/song/…`), playlists (`suno.com/playlist/…`), profiles (`suno.com/@name` – all songs of the
  creator, up to 500) and short links (`suno.com/s/…`).
- Playlists and profiles go into the playlist completely, with titles and lengths (UVE Player ≥ 1.2.1); the first song starts at once.
- **Gapless:** with UVE Player ≥ 1.2.2 the next song is prepared in advance and follows without a pause.
- Plays what Suno offers openly: the MP3 when the creator allows downloads, otherwise the audio of Suno's official MP4 for sharing.
  Songs that are private, deleted or not finished show a clear message.
- **Picture:** always the song's cover (1024×1024), never Suno's own video – its burned-in text shows Greek, Korean, Cyrillic and
  other non-Latin titles and lyrics as empty boxes. Titles in the player itself are shown correctly in every language.
- Sidebar page *UVESuno* (status) is hidden by default; show it under *Settings → Plugins*.

## YouTube

Open it via *Plugins → Open YouTube …* (also *YouTube: Subscriptions* and *YouTube: Search …*) or `Ctrl+Alt+Y`. A click on a video plays it
in UVE Player; *Settings → YouTube* is the plugin's own settings page.

- **Works without signing in:** search (videos, live, channels, playlists), channel pages and playlists with endless scrolling.
  Search always goes through YouTube's own web interface and uses no API quota; the built-in API key is only used for cheap lists.
  If its daily quota is used up, the plugin switches to the web interface by itself until the quota resets.
- **Trending / For you:** YouTube's trending videos; when they are not available, *For you* shows videos related to what you
  watched, your favourites and your subscriptions.
- **Own library:** subscribe to channels in the plugin (*Subscribe* on a channel page or right-click a video). The subscription
  feed merges the newest videos of all subscriptions via RSS (no quota). History, *Watch later* (◷ on every tile) and favourites
  are stored locally. Public YouTube subscriptions can be imported by channel name (`@name`).
- **Google account (optional):** *Connect with Google* opens your default browser (OAuth 2.0 for desktop apps, authorization code
  flow with PKCE, redirect to `http://127.0.0.1`). Afterwards subscriptions, liked videos and your playlists come straight from
  YouTube – read-only (`youtube.readonly`). Google shows *Google hasn't verified this app* – click *Advanced → Go to UvePly*.
  The redirect is received by `oauth/uve_oauth.dll` (Windows x64); everything else also runs on Linux and macOS.
- **Tiles:** a frame appears around every thumbnail on hover – colour (8 presets, own hex value, animated rainbow, two-tone),
  width, corner radius, glow, zoom and lift, with a live preview on the settings page. ⏭ *Play next*, + *Add to playlist*,
  right-click for more (open channel, copy link, open in browser, hide channel).
- **Window:** drag the right or bottom edge or the bottom-right corner to resize it; the size is remembered, a double-click on an
  edge resets it. Area (*whole player* / *video only*) and mode (*movable*, *fixed*, *fill*) on the settings page.
- **Privacy:** no developer server – data only goes between your computer and Google/YouTube; tokens and the library stay in the
  plugin settings. [Homepage](https://nextscript.github.io/uveply/) · [Privacy policy](https://nextscript.github.io/uveply/privacy.html)

## UVESponsorSkip

Play a YouTube video and UVESponsorSkip looks up its segments in the community database of
[SponsorBlock](https://sponsor.ajay.app) – sponsors, intros, outros and more are skipped as you choose.

- **Per category:** *Automatic* (jump over it right away), *By key* (the OSD shows a hint, `Ctrl+Alt+S` skips) or *Ignore*.
  Defaults: sponsors automatic; self promotion, interaction reminders, intros and outros by key; preview/recap, non-music
  sections in music videos and filler ignored. Segments marked as *mute* in an *Automatic* category switch the sound off instead and back on afterwards.
- **Timeline markers:** every segment appears as a coloured bar in the player's seek bar, in the colour of its category (the same
  colours as on the settings page). Ignored categories are not marked; changes to the settings show up right away.
- **Undo skip:** `Ctrl+Alt+Z` (or the button) jumps back to where the skip happened and plays the section; it is not skipped
  automatically again in this video (`Ctrl+Alt+S` still works). Overlapping or adjacent segments are skipped in one jump.
- `Ctrl+Alt+Shift+S` switches the plugin on and off; all three keys can be changed under *Settings → Shortcuts* and are also in the
  *Plugins* menu.
- **Works with** `youtube.com/watch`, `youtu.be`, Shorts, `/live/`, embed and `music.youtube.com` links, also inside playlists.
- **Privacy:** only the first 4 characters of the SHA-256 hash of the video ID are sent, never the ID itself. Optionally (on by
  default) skipped segments are counted anonymously, like the browser extension does.
- Own settings page *Settings → UVESponsorSkip* (also via the button on the plugin card in *Settings → Plugins*) with the
  categories, the segments of the current video – click to jump to one – and skip/undo buttons.
- Segment data: SponsorBlock, CC BY-NC-SA 4.0.

## UVEPreview

Hover over the progress bar of a local video and a small picture of that position appears above it, with the time
underneath. While dragging, the picture follows the pointer.

- **Separate decoder:** a second, independent libmpv instance (the one the player already ships) opens the file in the
  background. Position, pause, sound and effects of the playback are never touched.
- **Fast:** the first picture usually comes in under 50 ms, later ones from a small memory cache. While dragging quickly,
  only the latest position is decoded. Very short videos use a finer time grid. Large videos (above 1920×1200) longer
  than a minute jump to the nearest keyframe.
- **Network drives** (e.g. RaiDrive): the preview reads the file without disturbing the playback and releases it after
  2.5 s without hovering, so the player can always reload the file (since 1.0.1).
- **Fits the window:** keeps the aspect ratio (portrait and rotated videos too) and stays inside the window, also in full screen.
  HDR videos are tone-mapped to SDR for the preview.
- Click, drag, chapters, A–B loop, SponsorSkip markers, live rewind and the LIVE badge keep working as before. Audio files,
  network and live streams and discs show the normal time tooltip.
- On/off switch on its settings page *Settings → UVEPreview* (on by default).

## UVEWatchParty

Open the *Watch Party* sidebar tab, create a room and send the room ID to your friends – that's all. Nobody needs a server,
an account or a port forwarding.

- **Rooms:** *Create room* (room name, nickname, optionally *Private room* with a password) and *Join room* are two tabs. The
  room ID has 6 characters, e.g. `K7M3QX` (no easily confused characters; upper/lower case doesn't matter). *Copy room ID*
  puts only the ID on the clipboard, never the password. The panel shows members, ready state and connection.
- **Sync:** play, pause and jumps of the host follow on every device. Guests stay in sync automatically – small drift is
  corrected by a slightly changed speed, local pauses or jumps are brought back to the room by themselves. The host's clock is
  the reference; if the host disappears, the longest connected ready member takes over and the room continues.
- **Shared control:** by default only the host controls. The host can allow single members (*Control* box next to the name)
  or everybody (*Everybody may control*) to control the room: their play, pause and seeking apply to everybody, the host
  included, and a file or link they open becomes the room's new medium (a link is opened by everybody, a local file is
  streamed from their device). Rights are checked by the host's plugin and survive a host change.
- **Common start:** when the host starts a new video, it waits at the beginning until everybody has loaded it, then starts for
  all at once (at the latest after 45 s; pressing play starts right away).
- **What can be watched:**
  - *Local files* are streamed from the host automatically – guests without their own copy watch it at once; guests with a
    copy open it and press *Ready*.
  - *Links* (YouTube, Twitch, other streams): every guest opens the same link automatically. Live streams only follow
    play/pause. A room created while something already plays takes it over.
  - *Host as the source:* if a guest's player cannot open a link (e.g. because a site plugin is missing), the host relays it
    automatically. The switch *Stream everything myself as the source (YouTube & co. too)* does this for every medium – the
    guests get exactly the host's video and sound and need no site plugin. Seeking works; HLS/DASH playlists are relayed too.
  - *YouTube & co. relayed by the host:* the host uses the player's own yt-dlp (the auto-updated copy, same quality setting
    and proxy) and gives it exactly what the player plays – so links resolved by another plugin work too, e.g. a Spotify
    track that UVESpotify plays from YouTube. If the chosen quality doesn't exist for a video, the player's default is used.
- **Chat** in the room for everybody, with the last 40 messages for newcomers and join/leave notes; messages from others also
  appear briefly on the video.
- **How it works:** room messages travel end-to-end encrypted (AES-256-GCM, key from room ID + password) over several public
  Nostr relays; each session signs with a fresh random key. Video goes directly between the devices over WebRTC (Cloudflare
  STUN), shared files as a private block swarm with SHA-256 checks. Optional: own relays, STUN or a TURN relay in
  *Settings → Watch Party*.
- **Limits:** a direct connection is not possible in every network (e.g. some mobile carriers); without TURN the panel then
  says so – links still work, because every guest loads them from the source. Relaying needs the host's upload (about the
  video bitrate per viewer).
- **Troubleshooting:** problems are written to the player log (`%APPDATA%\nextscript\UVE Player\logs\uve-player.log`, lines
  starting with `watch party:`), including the exact yt-dlp call and its error message.
- Windows x64 package; Linux x86-64 and macOS ARM64 are added by the plugin build.

## UVEinetRadio

Open it from *Plugins → Internet radio* or the sidebar page *Internet radio*. Opening the page, searching and starring never
start anything – a station plays only with ▶ or a double-click. Closing the page keeps the station playing.

- **Search:** station name plus filters for country, language and genre, sorted by popularity or name; more results load
  while scrolling. Logos load in the background (placeholder letter until then).
- **Favourites:** ☆ on any station, also while the catalogue is offline; kept after a restart and played directly from
  the last address that worked. If a station fails, *Update catalogue entry* fetches its current address.
- **Recent:** the last 20 stations that really started; remove single entries or clear the list.
- **Now playing:** station name and live status (*checking*, *connecting*, *playing* only once the player has loaded the
  stream). Artist/title only from metadata the station actually sends; otherwise the name stays.
- **Own stream:** name + direct HTTP(S) stream address (MP3, AAC, Ogg, HLS, .m3u/.pls), optionally saved as favourite.
  Station web pages are refused with a clear message. HTTPS certificate errors are never ignored; plain HTTP is only
  used for stations you pick yourself.
- **Settings → Internet radio:** report station clicks to Radio Browser (off by default; only for stations played from
  the search) and clear the catalogue and logo caches without touching favourites.
- **Station map (1.0.2):** *Map* in the panel or *Plugins → Internet radio – station map* opens a window over the
  picture with a rotating 3D globe: every green dot is a place with stations (about 11 000 stations in 4 600 places from
  the catalogue). Drag to spin, mouse wheel to zoom, click a dot – or let a dot go under the crosshair, like on
  radio.garden – and the stations there appear on the right; ▶ or a double-click plays. The playing station is marked
  orange, ◎ flies to it. Drag the grip in the bottom-right corner to resize the window (1.0.3); the size is remembered. The world map is built in (Natural Earth), no map service needed; the station positions are
  loaded once and kept for 7 days.
- Catalogue mirrors are found via DNS and switched automatically when one fails. English and German.

## Other files

- `gvf_filter_codes_2026-11-09_01-08.json` – exported filter set in the userscript format (Matrix, FSR 1.0 Luma Upscale, Game Boy, Auto Color Enhance), importable into GLSL Manager.

## Requirements

Windows, UVE Player ≥ 1.0.6 (GLSL Manager ≥ 1.1.5, UVETikTok, UVESpotify, UVESuno and UVESponsorSkip ≥ 1.1.6; titles and lengths for Spotify, Suno and TikTok playlists ≥ 1.2.1; YouTube ≥ 1.3.0; UVEPreview, UVEWatchParty and UVEinetRadio ≥ 1.2.9).
All plugins are MIT-licensed.
