/** Made by SwingTheVine :3
 * This file contains the functions required to send messages into Discord channels.
 * This is done using a Discord Webhook(s).
*/

// Import lines
import { DISCORD_HOOK_MLOG } from '../core/config';
import canvases from './canvases';
const axios = require('axios');
const FormData = require('form-data');
const { EmbedBuilder } = require('discord.js');
const { createCanvas } = require('canvas');

/** Capitalizes the first letter of a string
 * @param {string} string - The string to capitalize
 * @return {string} The string with the first letter capitalized
 * @example
 * console.log(capitalizeFirstLetter('hello')); // 'Hello'
*/ 
function capitalizeFirstLetter(string) {
  return string.charAt(0).toUpperCase() + string.slice(1);
}

/** Creates the image for the ReplaceColor
 * @param {*} sourceColorRGB Source Color RGB Array
 * @param {*} targetColorRGB Target Color RGB Array
 * @param {Number} canvasSize Size of the image in pixels. The image is a square
 * @returns PNG Buffer
 * @example
 * const pngBuffer = imageCreate_ReplaceColor([0,0,0], [255,255,255], 100);
 */
function imageCreate_ReplaceColor(sourceColorRGB, targetColorRGB, canvasSize) {
  const colorCanvas = createCanvas(canvasSize, canvasSize); // Creates the (square) canvas
  const colorCtx = colorCanvas.getContext('2d'); // Declares that the canvas is 2d
  colorCtx.font = `${canvasSize*0.2}px Arial`; // Font height is 20% of canvas size
  colorCtx.textAlign = 'center'; // Text X anchor is the center, as opposed to the left of the text
  colorCtx.textBaseline = 'middle'; // Text Y anchor is the middle, as opposed to the bottom of the text

  // Source Color Background
  colorCtx.fillStyle = `rgb(${sourceColorRGB[0]}, ${sourceColorRGB[1]}, ${sourceColorRGB[2]})`;
  colorCtx.fillRect(0, 0, canvasSize, canvasSize/2);

  // Target Color Background
  colorCtx.fillStyle = `rgb(${targetColorRGB[0]}, ${targetColorRGB[1]}, ${targetColorRGB[2]})`;
  colorCtx.fillRect(0, canvasSize/2, canvasSize, canvasSize/2); // Bottom half
  
  // Source Color Text
  colorCtx.fillStyle = ((299*sourceColorRGB[0] + 587*sourceColorRGB[1] + 114*sourceColorRGB[2])/1000 > 128) ? Colors.BLACK : Colors.WHITE; // Chooses black or white, whichever contrasts better
  colorCtx.fillText('Before', canvasSize/2, canvasSize/4);

  // Target Color Text
  colorCtx.fillStyle = ((299*targetColorRGB[0] + 587*targetColorRGB[1] + 114*targetColorRGB[2])/1000 > 128) ? Colors.BLACK : Colors.WHITE; // Chooses black or white, whichever contrasts better
  colorCtx.fillText('After', canvasSize/2, canvasSize*0.75);

  return colorCanvas.toBuffer('image/png'); // Returns a PNG Buffer
}

/** Custom colors for the Discord embed
 * 
 * **Key**: Color common name
 * 
 * **Value**: Color hexadecimal code
 * @type {Object<string, string>}
 * @example
 * console.log(Colors.RED); // '#cf0000'
 */
const Colors = {
  RED: '#cf0000',
  ORANGE: '#eb5d05',
  YELLOW: '#e8e40c',
  GREEN: '#02fa23',
  BLUE_LIGHT: '#07ddf5',
  BLUE_DARK: '#0f07f5',
  PURPLE: '#9a07f5',
  PINK: '#f507cd',
  LIME: '#87a832',
  BLACK: '#000000',
  WHITE: '#ffffff',
  GRAY: '#636363'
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

    let color = Colors.BLACK; // Default color for the embed
    let message = `A moderation command was executed by **${executorName}** (${executorId}). We do not know what the command was...`; // Default message

    // Different messages based on the command executed
    // TODO: Eventually move this to where logModerationCommands() is called
    switch (command) {
      case 'forbidden':
        color = Colors.RED;
        message = `**${executorName}**${commandDescription === 'userlvl' ? ` (${executorId}) ` : ` `}tried to access the Moderator Tools, but they ${commandDescription === 'userlvl' ? 'are don\'t have permission' : 'are not logged in'}!`;
        break;

      case 'mute':
        if (consequenceLength && (consequenceLength < 1439)) {return;} // Does not log mutes shorter than 1 day, but ensures that infinite mutes (0) are logged
        color = Colors.ORANGE;
        message = `**${targetName}** (${targetId}) was muted by **${executorName}** (${executorId}) for **${consequenceLength ? consequenceLength + ' minutes' : 'forever'}**.\nThe mute will end ${consequenceLength ? '<t:' + Math.floor(parseInt((timestamp)/1000) + (parseInt(consequenceLength)*60)) + ':R>' : '**never**'}.`;
        break;
      
      case 'unmute':
        color = Colors.GREEN;
        message = `**${targetName}** (${targetId}) was unmuted by **${executorName}** (${executorId}).`;
        break;
      
      case 'banid':
        color = Colors.RED;
        message = `**${targetName}** (${targetId}) was banned by **${executorName}** (${executorId}) for **${parseInt(consequenceLength) ? Math.floor((consequenceLength - new Date()) / 60000) + ' minutes' : 'forever'}**.` + (commandDescription ? `\n**${targetName}** (${targetId}) was banned because: ${commandDescription}` : `No reason was provided.`) + `\nThe ban will end ${parseInt(consequenceLength) ? '<t:' + ((parseInt(Math.floor((consequenceLength - new Date()) / 1000))) + parseInt(timestamp/1000)) + ':R>' : '**never**'}.`;
        break;
      
      case 'unbanid':
        color = Colors.GREEN;
        message = `**${targetName}** (${targetId}) was unbanned by **${executorName}** (${executorId})` + (commandDescription ? ` for the reason: ${commandDescription}` : `.`);
        break;
      
      case 'build': // "Falls" into the next case below
      case 'protect': // "Falls" into the next case below
      case 'wipe': { // THIS CASE IS BLOCK-SCOPED!!! All variables declared in here are local
        const flavor = command === 'build' ? 'non-virgin pixels' : command === 'protect' ? 'non-virgin protected pixels' : 'virgin pixels'; // Text that discriminates between the three image upload options
        command = `Image Upload (${capitalizeFirstLetter(command)})`; // Format command name
        color = Colors.LIME;
        const [width, height] = commandDescription.split(','); // Retrieve data from commandDescription
        const x = parseInt(coordinates.substring(0, coordinates.indexOf('_'))); // Canvas top left X coordinate
        const y = parseInt(coordinates.substring(coordinates.indexOf('_') + 1)); // Canvas top left Y coordinate
        message = `**${executorName}** (${executorId}) uploaded (with ${flavor}) an image to the **${targetId}** canvas.\nThe image has a width of **${width}** pixels, a height of **${height}** pixels, and is **${width*height}** total pixels.\n[Link to top left corner](https://pixmap.fun/#${targetId},${x},${y},16) ----- [Link to center](https://pixmap.fun/#${targetId},${x + Math.round(width/2)},${y + Math.round(height/2)},16)`;
        break;
      }
      
      case 'Pixel Protect': // "Falls" into the next case below
      case 'unprotect': { // THIS CASE IS BLOCK-SCOPED!!! All variables declared in here are local
        color = command == 'unprotect' ? Colors.GREEN : Colors.ORANGE; // Unprotect is green, otherwise orange.
        const isProtect = command != 'unprotect'; // (BOOLEAN) True if anything other than "unprotect"
        command = command == 'unprotect' ? 'Pixel Unprotect' : command; // Format command name
        const [width, height] = commandDescription.split(','); // Retrieve data from commandDescription
        const x = parseInt(coordinates.substring(0, coordinates.indexOf('_'))); // Canvas top left X coordinate
        const y = parseInt(coordinates.substring(coordinates.indexOf('_') + 1)); // Canvas top left Y coordinate
        message = `**${executorName}** (${executorId}) has ${command.substring(command.indexOf(' ') + 1).toLowerCase()}ed an area on the **${targetId}** canvas between (**${x}**, **${y}**) and (**${x + parseInt(width)}**, **${y + parseInt(height)}**).\nThe area has a width of **${width}** pixels, a height of **${height}** pixels, and is **${width*height}** total pixels.\n[Link to top left corner](https://pixmap.fun/#${targetId},${x},${y},16) ----- [Link to center](https://pixmap.fun/#${targetId},${x + Math.round(width/2)},${y + Math.round(height/2)},16)`;
        break;
      }

      case 'spare': // "Falls" into the next case below
      case 'spareext': // "Falls" into the next case below
      case 'spareextu': // "Falls" into the next case below
      case 'makenull': // "Falls" into the next case below
      case 'makeblank': { // THIS CASE IS BLOCK-SCOPED!!! All variables declared in here are local
        color = Colors.BLUE_LIGHT;
        const [width, height] = commandDescription.split(','); // Retrieve data from commandDescription. Ignores all data after the first two CSV
        const x = parseInt(coordinates.substring(0, coordinates.indexOf('_'))); // Canvas top left X coordinate
        const y = parseInt(coordinates.substring(coordinates.indexOf('_') + 1)); // Canvas top left Y coordinate
        message = `**${executorName}** (${executorId}) has activated the **${command}** canvas cleaner on the **${targetId}** canvas.\n The canvas cleaner is running between (**${x}**, **${y}**) and (**${x + parseInt(width)}**, **${y + parseInt(height)}**).\nThe area has a width of **${width}** pixels, a height of **${height}** pixels, and is **${width*height}** total pixels.\n[Link to top left corner](https://pixmap.fun/#${targetId},${x},${y},16) ----- [Link to center](https://pixmap.fun/#${targetId},${x + Math.round(width/2)},${y + Math.round(height/2)},16)`;
        command = `Canvas Cleaner (${capitalizeFirstLetter(command)})`; // Format command name
        break;
      }

      case 'replacecolor': { // THIS IS BLOCK-SCOPED!!! All variables declared in here are local
        color = Colors.BLUE_LIGHT;
        const [width, height, sourceColor, targetColor] = commandDescription.split(','); // Retrieve data from commandDescription
        const sourceColorRGB = canvases[targetId].colors[sourceColor]; // Source Color Array RGB
        const targetColorRGB = canvases[targetId].colors[targetColor]; // Target Color Array RGB
        const x = parseInt(coordinates.substring(0, coordinates.indexOf('_'))); // Canvas top left X coordinate
        const y = parseInt(coordinates.substring(coordinates.indexOf('_') + 1)); // Canvas top left Y coordinate
        message = `**${executorName}** (${executorId}) replaced the RGB color **${sourceColorRGB}** (#${sourceColor}) with **${targetColorRGB}** (#${targetColor}) between (**${x}**, **${y}**) and (**${x + parseInt(width)}**, **${y + parseInt(height)}**) on the **${canvases[targetId].ident}** canvas.\nThe area has a width of **${width}** pixels, a height of **${height}** pixels, and is **${width*height}** total pixels.\n[Link to top left corner](https://pixmap.fun/#${targetId},${x},${y},16) ----- [Link to center](https://pixmap.fun/#${targetId},${x + Math.round(width/2)},${y + Math.round(height/2)},16)`;
        command = `Canvas Cleaner (Replace Color)`;  // Custom command name
        commandFile = imageCreate_ReplaceColor(sourceColorRGB, targetColorRGB, 100); // Creates the image for "Replace Color"
        break;
      }

      case 'rollback': { // THIS IS BLOCK-SCOPED!!! All variables declared in here are local
        color = Colors.RED;
        const [width, height, date, time] = commandDescription.split(','); // Retrieve data from commandDescription
        const x = parseInt(coordinates.substring(0, coordinates.indexOf('_'))); // Canvas top left X coordinate
        const y = parseInt(coordinates.substring(coordinates.indexOf('_') + 1)); // Canvas top left Y coordinate
        message = `**${executorName}** (${executorId}) rolledback the area between (**${x}**, **${y}**) and (**${x + parseInt(width)}**, **${y + parseInt(height)}**) on the **${canvases[targetId].ident}** canvas.\nThe area was rolledback to ${date} -- ${time}\nThe area has a width of **${width}** pixels, a height of **${height}** pixels, and is **${width*height}** total pixels.\n[Link to top left corner](https://pixmap.fun/#${targetId},${x},${y},16) ----- [Link to center](https://pixmap.fun/#${targetId},${x + Math.round(width/2)},${y + Math.round(height/2)},16)`;
        break;
      }

      case 'makemod':
        color = Colors.PURPLE;
        message = `**${executorName}** (${executorId}) has made **${targetName}** (${targetId}) a moderator.`;
        command = `Make Moderator`; // Custom command name
        break;

      case 'revmod':
        color = Colors.RED;
        message = `**${executorName}** (${executorId}) has removed moderator permissions from **${targetName}** (${targetId})!`;
        command = `Remove Moderator`; // Custom command name
        break;
      
      case 'popup': // "Falls" into the next case below
      case 'banner':
        color = Colors.YELLOW;
        message = `**${executorName}** (${executorId}) has made an announcement.\nMessage: ${commandDescription}`;
        command = `Announcement (${capitalizeFirstLetter(command)})`;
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
    // https://discordjs.guide/popular-topics/embeds.html#attaching-images
    if (commandFile) {form.append('file', Buffer.from(commandFile), 'image.png');}

    // Appends the JSON payload (of the embed) to the FormData
    form.append('payload_json', JSON.stringify({
      embeds: [modLogEmbed.toJSON()]
    }));

    // POSTs the FormData to the Discord Webhook
    axios.post(DISCORD_HOOK_MLOG, form, {
      headers: form.getHeaders(),
    })
    .then(res => console.log('Sent Webhook message successfully:', res.data))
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
    console.error(`Error occured while logging a moderation command: ${error.message}\n${error.stack}`);
  }
}
