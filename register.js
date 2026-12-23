import 'dotenv/config';
import {REST,Routes,SlashCommandBuilder,PermissionFlagsBits} from 'discord.js';
import fs from 'node:fs';
const cats=JSON.parse(fs.readFileSync('commands.json'));
const admin=['Config','Moderation','Auto Roles','Reaction Roles','Starboard','Stream Alerts','Giveaways'];
const inputs={play:'Song name or URL',volume:'Volume 0–100',seek:'Position in seconds',remove:'Queue position',equalizer:'Gain -0.25 to 1',defaultvolume:'Default volume 0–100',maxqueue:'Queue limit 1–500',searchsource:'ytsearch, ytmsearch or scsearch',restrictmusic:'true or false'};
const commands=Object.entries(cats).flatMap(([category,names])=>names.map(name=>{let b=new SlashCommandBuilder().setName(name).setDescription(`${category}: ${name}`).setDMPermission(false);if(category==='Config')b.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);if(inputs[name])b.addStringOption(o=>o.setName('input').setDescription(inputs[name]).setRequired(true));if(name==='djrole')b.addRoleOption(o=>o.setName('role').setDescription('DJ role').setRequired(true));if(name==='musicchannel')b.addChannelOption(o=>o.setName('channel').setDescription('Music text channel').setRequired(true));return b.toJSON()}));
const {DISCORD_TOKEN, CLIENT_ID, GUILD_ID} = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID) throw new Error('Set DISCORD_TOKEN and CLIENT_ID.');
const rest = new REST({version:'10'}).setToken(DISCORD_TOKEN);
if (process.argv.includes('--clear-guild')) {
  if (!GUILD_ID) throw new Error('Set GUILD_ID to the old test server ID.');
  await rest.put(Routes.applicationGuildCommands(CLIENT_ID,GUILD_ID),{body:[]});
  console.log('Removed all guild-specific commands for the selected server. Global commands remain.');
} else {
  await rest.put(Routes.applicationCommands(CLIENT_ID),{body:commands});
  console.log(`Registered ${commands.length} global commands.`);
}
