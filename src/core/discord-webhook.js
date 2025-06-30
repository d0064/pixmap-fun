/** Made by SwingTheVine :3
 * This file contains the functions required to send messages into Discord channels.
 * This is done using a Discord Webhook(s).
*/

// Import lines
import { DISCORD_HOOK_MLOG } from '../core/config';
const axios = require('axios');
const FormData = require('form-data');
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
 * @param {string} [commandDescription] - Any comment provided by the executor of the command. This can be a reason for executing the command, or data (Optional)
 * @param {*} [commandFile] - Any related file buffer (Optional)
 * @param {number} [timestamp] - The time the command was executed (Optional)
 */
export default async function logModerationCommands({
  executorId = '', executorName = '',
  command = '',
  targetName = '', targetId = '',
  coordinates = '',
  consequenceLength = '',
  commandDescription = '',
  commandFile = null,
  timestamp = ''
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
        if (consequenceLength && (consequenceLength < 1439)) {return;} // Does not log mutes shorter than 1 day, but ensures that infinite mutes (0) are logged
        color = '#eb5d05'; // Orange color for mutes
        message = `**${targetName}** (${targetId}) was muted by **${executorName}** (${executorId}) for **${consequenceLength ? consequenceLength + ' minutes' : 'forever'}**.\nThe mute will end ${consequenceLength ? '<t:' + Math.floor(parseInt((timestamp)/1000) + (parseInt(consequenceLength)*60)) + ':R>' : '**never**'}.`;
        break;
      case 'unmute':
        color = '#02fa23'; // Green color for unmuting
        message = `**${targetName}** (${targetId}) was unmuted by **${executorName}** (${executorId}).`;
        break;
      case 'banid':
        color = '#cf0000'; // Red color for bans
        message = `**${targetName}** (${targetId}) was banned by **${executorName}** (${executorId}) for **${parseInt(consequenceLength) ? Math.floor((consequenceLength - new Date()) / 60000) + ' minutes' : 'forever'}**.` + (commandDescription ? `\n**${targetName}** (${targetId}) was banned because: ${commandDescription}` : `No reason was provided.`) + `\nThe ban will end ${parseInt(consequenceLength) ? '<t:' + ((parseInt(Math.floor((consequenceLength - new Date()) / 1000))) + parseInt(timestamp/1000)) + ':R>' : '**never**'}.`;
        break;
      case 'unbanid':
        color = '#02fa23'; // Green color for unbans
        message = `**${targetName}** (${targetId}) was unbanned by **${executorName}** (${executorId})` + (commandDescription ? ` for the reason: ${commandDescription}` : `.`);
        break;
      case 'build':
        command = 'Image Upload (Build)'; // Change command name
        color = '#69a832'; // Vomit color for image uploads
        const [width, height, totalPixels] = commandDescription.split(','); // Retrieve data from commandDescription
        const x = parseInt(coordinates.substring(0, coordinates.indexOf('_'))); // Image top left X coordinate
        const y = parseInt(coordinates.substring(coordinates.indexOf('_') + 1)); // Image top left Y coordinate
        message = `**${executorName}** (${executorId}) uploaded an image to the **${targetId}** canvas.\nThe image has a width of **${width}** pixels, a height of **${height}** pixels, and is **${width*height}** total pixels.\n[Link to top left corner](https://pixmap.fun/#${targetId},${x},${y},16) ----- [Link to center](https://pixmap.fun/#${targetId},${x + Math.round(width/2)},${y + Math.round(height/2)},16)`;
        break;
    }

    // Constructs the embed
    const modLogEmbed = new EmbedBuilder()
    .setColor(color)
    .setTitle(capitalizeFirstLetter(command))
    .setDescription(message + (timestamp ? `\n**${executorName}** sent this command at <t:${Math.floor(timestamp / 1000)}:f>.` : `We do not know when **${executorName}** sent this command.`))
    .setImage(commandFile ? 'attachment://image.png' : null);

    const form = new FormData(); // Creates a new FormData object for the request

    // Appends a file structure to the FormData only if commandFile has a Buffer
    if (commandFile) {form.append('file', Buffer.from(commandFile), 'image.png');}

    // Appends the JSON payload (of the embed) to the FormData
    form.append('payload_json', JSON.stringify({
      embeds: [modLogEmbed.toJSON()]
    }));

    // POSTs the FormData to the Discord Webhook
    axios.post(DISCORD_HOOK_MLOG, form, {
      headers: form.getHeaders(),
    })
    .then(res => console.log('Sent successfully:', res.data))
    .catch(err => console.error('Error sending webhook:', err.response?.data || err.message));

    /* OLD Pre-File Upload version that will work without form-data, but can not upload files
    // Send the Webhook message
    const response = await axios.post(DISCORD_HOOK_MLOG, { embeds: [modLogEmbed], files: [commandFile] });
    
    if (response.status === 204) {
      console.log(`Logged moderation command executed by ${executorName} (${executorId})`);
    } else {
      console.log(`Failed to send Webhook message. Status code: ${response.status}`);
      console.log(response.data);
    }*/
  } catch (error) {
    console.error(`Error occured while logging a moderation command: ${error.message}`);
  }
}
