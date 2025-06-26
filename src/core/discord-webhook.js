import { DISCORD_HOOK_MLOG } from '../core/config';

const axios = require('axios');
const { EmbedBuilder } = require('discord.js');

// Capitalizes the first letter of a string
function capitalizeFirstLetter(string) {
  return string.charAt(0).toUpperCase() + string.slice(1);
}

// Logs moderation
export default async function logModerationCommands({
  executorId = '', // The ID of the user who executed the command
  executorName = '', // The common name of the user who executed the command
  command = '', // The command that was ran by the executor
  targetName = '', // (Optional) The common name of the target user
  targetId = '', // (Optional) The ID of the target user
  consequenceLength = '', // (Optional) The length of TIME the command will have an effect. Unit varies be command
  timestamp = '' // (Optional) The time the command was executed
} = {}) {

  // Fail silently if any required parameters were not passed in
  if (executorId === '') {
    console.error(`logModerationCommands() was called, but the "executorId" is not defined!`);
    return;
  } else if (executorName === '') {
    console.error(`logModerationCommands() was called, but the "executorName" is not defined!`);
    return;
  } else if (command === '') {
    console.error(`logModerationCommands() was called, but the "command" is not defined!`);
    return;
  }

  // If the secret of "Discord Webhook Moderation Log" is a populated string...
  if ((typeof DISCORD_HOOK_MLOG === 'string') && (DISCORD_HOOK_MLOG.length > 0)) {
    try {

      let color = '#000000'; // Default color for the embed
      let message = `A moderation command was executed by **${executorName}** (${executorId}). We do not know what the command was...`; // Default message

      // Different messages based on the command executed
      switch (command) {
        case 'mute':
          color = '#eb5d05';
          message = `**${targetName}** (${targetId}) was muted by **${executorName}** (${executorId}) for **${consequenceLength ? consequenceLength + ' minutes' : 'forever'}**.\nThe mute will end ${consequenceLength ? '<t:' + Math.floor(parseInt((timestamp)/1000) + (parseInt(consequenceLength)*60)) + ':R>' : '**never**'}.`;
          break;
        case 'unmute':
          color = '#02fa23';
          message = `**${targetName}** (${targetId}) was unmuted by **${executorName}** (${executorId}).`;
          break;
      }

      const modLogEmbed = new EmbedBuilder()
      .setColor(color)
      .setTitle(capitalizeFirstLetter(command))
      .setDescription(message + `\n**${executorName}** sent this command at <t:${Math.floor(timestamp / 1000)}:f>.`);

      // Send the WebHook message
      const response = await axios.post(DISCORD_HOOK_MLOG, { embeds: [modLogEmbed] });
      if (response.status === 204) {
        console.log(`Logged moderation command executed by ${executorName} (${executorId})`);
      } else {
        console.log(`❌ Failed to send Webhook message. Status code: ${response.status}`);
        console.log(response.data);
      }
    } catch (error) {
      console.error(`Error occured while logging a moderation command: ${error.message}`);
    }
  }
}
