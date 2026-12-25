# Hexo Music V2.0 — Advanced player (release candidate)

A separate Discord music application with exactly **100 global slash commands** and a six-page branded website. Built on Discord.js 14 and the Lavalink V4 REST/WebSocket protocol. No music or media files are included. Commands support authorized audio from your own trusted media host or private catalog.

| Category | Commands |
|---|---:|
| Playback | 20 |
| Queue | 20 |
| Music Filters | 20 |
| Playlists & Favorites | 15 |
| Config | 20 |
| Info | 5 |

See public/botinfo.html for the generated full command reference. All 40 prior command names remain. Some options now use typed numbers, booleans and choices; old saved search source configuration is migrated to direct authorized URLs.

## Install on Bot-Hosting.net

1. Stop the old bot. Back up .env and music-settings.json (or music-data.json). Extract the contents of this ZIP into the Music bot root. Do not replace your token or use the Main/Security bot token.
2. Keep .env private or use hosting environment variables. The supplied example retains your Lavalink host lavalinkv4.serenetia.com, port 443 and SSL. Set DISCORD_TOKEN, CLIENT_ID, LAVALINK_PASSWORD and the host-provided PORT. Do not expose the password on the website.
3. In Discord Developer Portal use Guild Install, scopes bot and applications.commands. Grant View Channel, Send Messages, Embed Links, Attach Files, Read Message History, Connect and Speak. No Administrator or privileged intent required. Join a normal voice channel (not a stage).
4. Set LAVALINK_MEDIA_HOSTS to comma-separated exact HTTPS hostnames of media sources you own or are authorized to use. By default no arbitrary external media URLs are enabled. Operator must restrict Lavalink source plugins and network egress/redirects to trusted approved endpoints, and ensure those endpoints cannot proxy arbitrary requests. For an authorized searchable private catalog, configure its Lavalink plugin and set LAVALINK_CATALOG_PREFIX to its search prefix (without colon), select /searchsource input:catalog. If your node lacks that catalog plugin, direct approved HTTPS URLs still work with an enabled compatible HTTP source manager. Don't point catalog search at unauthorized content. A public shared node might not allow custom sources or network restrictions; use a trusted node that supports your authorized media and current Discord voice protocol.
5. Run separately in the hosting terminal:

   npm install
   npm test
   npm start

   Or use startup command node index.js. Global command registration automatically syncs after Discord login. Force a refresh with npm run register:global. If an old guild-specific command shadows the global command, run npm run clear:guild -- OLD_SERVER_ID for each old test guild after the global registration succeeds.

6. Test /nodeinfo, /ping, /join and /play with an approved audio URL. /player opens the active embedded panel. /nowplaying opens the same player. New tracks may automatically create or edit a panel in the request channel or configured /playerchannel. Player button controls enforce voice channel and DJ rules; stale session controls cannot operate a new session. Vote skip uses current non-bot voice listeners. /stay and /idletimeout govern disconnect when no track remains; /autoplay reuses only authorized session history, not external recommendations. /defaultfilter and /defaultvolume apply to new sessions.

## Player and storage

Playback, pause/resume, seek, skip, stop, previous, loop modes, queue paging, move/swap/jump, queue sorting, duplicate removal, export of metadata only, filter toggles and presets, EQ and stereo adjustments, playlist/favorite CRUD, private search select menus. Player updates approximately every 15 seconds and on commands; progress is estimated between node updates. The live player message cannot update if the bot lacks permission or Discord rate limits. Key slider-like adjustments are buttons or slash options. Advanced controls never retransmit media independently: everything goes through your authorized Lavalink node.

Server settings and personal guild-scoped playlists/favorites persist in DATA_FILE (default music-data.json); 20 playlists and 100 tracks per playlist, 100 favorites per user. First startup migrates the old music-settings.json config if the new file is absent. Keep persistent writable storage and backups. Audio is not stored; saved tracks contain metadata and encoded references. Queue and history are in-memory. A Lavalink websocket reconnection tries session resume; if resume fails the old session ends. Single-process operation. For high-volume public use, replace JSON with durable database, add monitoring, retention/deletion workflow and distributed coordination.

Website: same logo and six pages, searchable directory generated from registry (npm run build:site). /api/info and /healthz reveal only public connection states, not credentials. Review draft Terms and Privacy before hosting publicly.

## Validation and limitations

Local mock tests cover the global registry, embed/component serialization, source restrictions, queue and filters, persistence, voice handoff and stale end events. No live Discord or Lavalink login/playback was performed. Verify that the Lavalink version and Discord voice support (including DAVE where required) are compatible and that your hosting network reaches the node. Real media source availability, large-scale behavior and voice playback are not guaranteed. This is an original advanced music bot, not a clone of another bot.
