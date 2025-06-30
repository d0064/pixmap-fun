/** Made by SwingTheVine :3
 * This file contains the functions required to send messages into Discord channels.
 * This is done using a Discord Webhook(s).
*/

// Import lines
import { DISCORD_HOOK_MLOG } from '../core/config';
import canvases from './canvases';
const axios = require('axios');
const { EmbedBuilder } = require('discord.js');

/** Capitalizes the first letter of a string
 * @param {string} string - The string to capitalize
 * @return {string} The string with the first letter capitalized
 * @example 'foobar' -> 'Foobar'
*/ 
function capitalizeFirstLetter(string) {
  return string.charAt(0).toUpperCase() + string.slice(1);
}

/** Logs moderations commands to a Discord channel using a Webhook.
 * All parameters default to empty strings!
 * @param {string} executorId - The ID of the user who executed the command
 * @param {string} executorName - The name of the user who executed the command
 * @param {string} command - The command that was executed
 * @param {string} [targetName] - The name of the target user/canvas (Optional)
 * @param {string} [targetId] - The ID of the target user/canvas (Optional)
 * @param {string} [coordinates] - The coordinates affected by the command (Optional)
 * @param {string} [consequenceLength] - The length of time the command will have an effect (Optional)
 * @param {string} [commandDescription] - Any comment provided by the executor of the command (Optional)
 * @param {number} [timestamp] - The time the command was executed (Optional)
 */
export default async function logModerationCommands({
  executorId = '', // The ID of the user who executed the command
  executorName = '', // The common name of the user who executed the command
  command = '', // The command that was ran by the executor
  targetName = '', // (Optional) The common name of the target user
  targetId = '', // (Optional) The ID of the target. This can be a user ID, or canvas ID
  coordinates = '', // (Optional) The affected coordinates
  consequenceLength = '', // (Optional) The length of TIME the command will have an effect. Unit varies be command
  commandDescription = '', // (Optional) Any comment provided by the executor. E.g. a reason for a ban
  timestamp = '' // (Optional) The time the command was executed
} = {}) {

  // If the secret of "Discord Webhook Moderation Log" is NOT a populated string...
  // Note: NOT string, NOR empty string
  if (!(typeof DISCORD_HOOK_MLOG === 'string') && !(DISCORD_HOOK_MLOG.length > 0)) {
    console.warn(`logModerationCommands() was called, but the Webhook secret is empty or missing!`);
    return; // Kills itself
  }

  // Fail silently if any required parameters were not passed in
  if (executorId === '') {
    console.error(`logModerationCommands() was called, but the "executorId" is not defined!`);
    return; // Kills itself
  } else if (executorName === '') {
    console.error(`logModerationCommands() was called, but the "executorName" is not defined!`);
    return; // Kills itself
  } else if (command === '') {
    console.error(`logModerationCommands() was called, but the "command" is not defined!`);
    return; // Kills itself
  }

  try {

    let color = '#000000'; // Default color for the embed
    let message = `A moderation command was executed by **${executorName}** (${executorId}). We do not know what the command was...`; // Default message

    // Different messages based on the command executed
    // TODO: Eventually move this to where logModerationCommands() is called
    switch (command) {
      case 'mute':
        if (consequenceLength < 1439) {return;} // Does not log mutes shorter than 1 day
        color = '#eb5d05'; // Orange color for mutes
        message = `**${targetName}** (${targetId}) was muted by **${executorName}** (${executorId}) for **${consequenceLength ? consequenceLength + ' minutes' : 'forever'}**.\nThe mute will end ${consequenceLength ? '<t:' + Math.floor(parseInt((timestamp)/1000) + (parseInt(consequenceLength)*60)) + ':R>' : '**never**'}.`;
        break;
      case 'unmute':
        color = '#02fa23'; // Green color for unmuting
        message = `**${targetName}** (${targetId}) was unmuted by **${executorName}** (${executorId}).`;
        break;
      case 'banid':
        color = '#cf0000'; // Red color for bans
        console.log(`consequenceLength: ${consequenceLength}`);
        message = `**User ${targetId}** was banned by **User ${executorId}** for **${parseInt(consequenceLength) ? Math.floor((consequenceLength - new Date()) / 60000) + ' minutes' : 'forever'}**.` + (commandDescription ? `\n**User ${targetId}** was banned because: ${commandDescription}` : `No reason was provided.`) + `\nThe ban will end ${parseInt(consequenceLength) ? '<t:' + ((parseInt(Math.floor((consequenceLength - new Date()) / 1000))) + parseInt(timestamp/1000)) + ':R>' : '**never**'}.`;
        break;
      case 'unbanid':
        color = '#02fa23'; // Green color for unbans
        message = `**User ${targetId}** was unbanned by **User ${executorId}**` + (commandDescription ? ` for the reason: ${commandDescription}` : `.`);
        break;
      case 'build':
        command = 'Image Upload (Build)';
        color = '#69a832'; // Vomit color for image uploads
        const canvasId = canvases[targetId]; // Get the canvas name from the canvas ID
        message = `**${executorName}** (${executerId}) uploaded an image to the **${canvasId}** canvas.\nhttps://pixmap.fun/${canvasId},${coordinates.substring(0, coordinates.indexOf('_'))},${coordinates.substring(coordinates.indexOf('_') + 1)}`;
        break;
    }

    const modLogEmbed = new EmbedBuilder()
    .setColor(color)
    .setTitle(capitalizeFirstLetter(command))
    .setDescription(message + (timestamp ? `\n**${executorName}** sent this command at <t:${Math.floor(timestamp / 1000)}:f>.` : `We do not know when **${executorName}** sent this command.`));

    // Send the Webhook message
    const response = await axios.post(DISCORD_HOOK_MLOG, { embeds: [modLogEmbed] });
    if (response.status === 204) {
      console.log(`Logged moderation command executed by ${executorName} (${executorId})`);
    } else {
      console.log(`Failed to send Webhook message. Status code: ${response.status}`);
      console.log(response.data);
    }
  } catch (error) {
    console.error(`Error occured while logging a moderation command: ${error.message}`);
  }
}
