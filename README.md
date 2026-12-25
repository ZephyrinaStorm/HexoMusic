# Hexo Music V2.0.1 — Advanced player (release candidate)

A separate Discord music application with exactly **100 global slash commands** and a six-page branded website. Built on Discord.js 14 and the Lavalink V4 REST/WebSocket protocol. No music or media files are included. Search and URL resolution use the configured Lavalink V4 node only. Use audio you have rights to play; no separate search service or bot-side media host allowlist is required.

| Category | Commands |
|---|---:|
| Playback | 20 |
| Queue | 20 |
| Music Filters | 20 |
| Playlists & Favorites | 15 |
| Config | 20 |
| Info | 5 |

See public/botinfo.html for the generated full command reference. All 40 prior command names remain. Some options now use typed numbers, booleans and choices; old direct/catalog settings are migrated to automatic Lavalink search.

## Install on Bot-Hosting.net

1. Stop the old bot. Back up .env and music-settings.json (or music-data.json). Extract the contents of this ZIP into the Music bot root. Do not replace your token or use the Main/Security bot token.
2. Keep .env private or use hosting environment variables. The supplied example retains your Lavalink host lavalinkv4.serenetia.com, port 443 and SSL. Set DISCORD_TOKEN, CLIENT_ID, LAVALINK_PASSWORD and the host-provided PORT. Do not expose the password on the website.
3. In Discord Developer Portal use Guild Install, scopes bot and applications.commands. Grant View Channel, Send Messages, Embed Links, Attach Files, Read Message History, Connect and Speak. No Administrator or privileged intent required. Join a normal voice channel (not a stage).
4. No media-host or private catalog setting is required. The previous LAVALINK_MEDIA_HOSTS setting is ignored; the node receives public HTTP(S) URLs directly and searches by name using its installed source managers. Auto mode prefers supported standard Lavalink search prefixes and tries the next candidate when there are no results. The optional LAVALINK_SEARCH_PREFIX setting is only needed for a custom installed search plugin; otherwise leave it unset. /searchsource input:auto (default) or a supported prefix selects the per-server preference. If the configured Lavalink node does not have a compatible source manager, it will not be able to resolve some requests. Never use the bot to play content you do not have rights to use. Because a public bot forwards user-controlled public URLs, the node operator should enforce network-layer private-address and redirect protection; simple public-URL validation in the bot is not a complete SSRF defense. This is independent of audio permissions.
5. Run separately in the hosting terminal:

   npm install
   npm test
   npm start

   Or use startup command node index.js. Global command registration automatically syncs after Discord login. Force a refresh with npm run register:global. If an old guild-specific command shadows the global command, run npm run clear:guild -- OLD_SERVER_ID for each old test guild after the global registration succeeds.

6. Test /nodeinfo, /ping, /join and /play with an authorized song name or supported URL. /player opens the active embedded panel. /nowplaying opens the same player. New tracks may automatically create or edit a panel in the request channel or configured /playerchannel. Player button controls enforce voice channel and DJ rules; stale session controls cannot operate a new session. Vote skip uses current non-bot voice listeners. /stay and /idletimeout govern disconnect when no track remains; /autoplay reuses only authorized session history, not external recommendations. /defaultfilter and /defaultvolume apply to new sessions.

## Player and storage

Playback, pause/resume, seek, skip, stop, previous, loop modes, queue paging, move/swap/jump, queue sorting, duplicate removal, export of metadata only, filter toggles and presets, EQ and stereo adjustments, playlist/favorite CRUD, private search select menus. Player updates approximately every 15 seconds and on commands; progress is estimated between node updates. The live player message cannot update if the bot lacks permission or Discord rate limits. Key slider-like adjustments are buttons or slash options. Advanced controls never retransmit media independently: everything goes through your authorized Lavalink node.

Server settings and personal guild-scoped playlists/favorites persist in DATA_FILE (default music-data.json); 20 playlists and 100 tracks per playlist, 100 favorites per user. First startup migrates the old music-settings.json config if the new file is absent. Keep persistent writable storage and backups. Audio is not stored; saved tracks contain metadata and encoded references. Queue and history are in-memory. A Lavalink websocket reconnection tries session resume; if resume fails the old session ends. Single-process operation. For high-volume public use, replace JSON with durable database, add monitoring, retention/deletion workflow and distributed coordination.

Website: same logo and six pages, searchable directory generated from registry (npm run build:site). /api/info and /healthz reveal only public connection states, not credentials. Review draft Terms and Privacy before hosting publicly.

## Validation and limitations

Local mock tests cover the global registry, embed/component serialization, Lavalink name/URL resolution, queue and filters, persistence, voice handoff and stale end events. No live Discord or Lavalink login/playback was performed. Verify that the Lavalink version and Discord voice support (including DAVE where required) are compatible and that your hosting network reaches the node. Real media source availability, large-scale behavior and voice playback are not guaranteed. This is an original advanced music bot, not a clone of another bot.

## V2.0.1 upgrade
Keep your existing Discord and Lavalink credentials, music-data.json and settings. No extra media host setup. Run npm ci, then npm start. The bot will update all 100 global slash commands. Try /play input:your authorized track title or /play input:https://your-public-audio-host.example/track.ogg. The bot sends the identifier to the configured node and uses its returned encoded track for playback. /search opens a result picker. /nodeinfo reports enabled sources and search preference. Actual source support and audio playback depend on the node; no live playback was attempted in local tests.
