import {SlashCommandBuilder,PermissionFlagsBits} from 'discord.js';
import fs from 'node:fs';
const cats=JSON.parse(fs.readFileSync(new URL('./commands.json',import.meta.url)));
const admin=['Config','Moderation','Auto Roles','Reaction Roles','Starboard','Stream Alerts','Giveaways'];
const inputs={play:'Song name or URL',volume:'Volume 0–100',seek:'Position in seconds',remove:'Queue position',equalizer:'Gain -0.25 to 1',defaultvolume:'Default volume 0–100',maxqueue:'Queue limit 1–500',searchsource:'ytsearch, ytmsearch or scsearch',restrictmusic:'true or false'};
const commands=Object.entries(cats).flatMap(([category,names])=>names.map(name=>{let b=new SlashCommandBuilder().setName(name).setDescription(`${category}: ${name}`).setIntegrationTypes(0).setContexts(0);if(category==='Config')b.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);if(inputs[name])b.addStringOption(o=>o.setName('input').setDescription(inputs[name]).setRequired(true));if(name==='djrole')b.addRoleOption(o=>o.setName('role').setDescription('DJ role').setRequired(true));if(name==='musicchannel')b.addChannelOption(o=>o.setName('channel').setDescription('Music text channel').setRequired(true));return b.toJSON()}));

export const registration = () => JSON.parse(JSON.stringify(commands));
