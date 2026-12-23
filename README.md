# Website branding update
New dedicated six-page website. Replace only the public folder on the existing Bot-Hosting.net deployment to update the website; keep .env and stored bot data. No command or playback code changed. The logo.png file can also be uploaded as the Discord application icon in the Developer Portal. Set public/site-config.js inviteUrl for a different invite; Music can discover CLIENT_ID via the existing /api/info runtime endpoint.

# Hexo Music 1.0 release candidate
Node.js 22+. Copy .env.example to .env and fill Discord token, application ID and Lavalink password. Run npm install, npm run register:global, npm start separately. Keep music-settings.json across deployments. Enable Connect, Speak, View Channel and Send Messages permissions. Use a separate Discord application from Hexo Community.
40 global commands. /musicconfig shows settings; /djrole and /restrictmusic input:true enforce DJ access; /musicchannel sets text channel; /defaultvolume applies to new sessions. /nodeinfo reports node version and sources.
Queues are in memory. Filters replace each other. Live playback, DAVE compatibility and dependency installation are not verified here. Use a DAVE-compatible Lavalink build and source plugins. Test /join, /play and /nodeinfo before public release.
