// Licensed under the Mozilla Public License, v. 2.0
// Source code privately hosted on GitHub by SwingTheVine

const { registerFont, createCanvas } = require('canvas');
const fs = require('fs');
const path = require('path');
const fontkit = require('fontkit');
import { buffer } from 'stream/consumers';
import logger from '../core/logger';

function getColors(textHueDeviation) {

  const backgroundHue = Math.floor(Math.random() * 360); // hue: 0-359
  const minSaturation = 80; // Minimum saturation value (inclusive)
  const maxSaturation = 90; // Maximum saturation value (inclusive)

  const minLightness = 80; // Minimum lightness value (inclusive)
  const maxLightness = 90; // Maximum lightness value (inclusive)

  // Generate random saturation and lightness within the defined range
  const saturation = minSaturation + Math.floor(Math.random() * (maxSaturation - minSaturation + 1)); 
  const lightness = minLightness + Math.floor(Math.random() * (maxLightness - minLightness + 1)); 
  const textHue = (backgroundHue + (textHueDeviation * (Math.random() < 0.5 ? -1 : 1))) % 360; // Hue deviation from background

  return {
    background: 'hsl(' + backgroundHue + ', ' + saturation + '%, ' + (lightness-10) + '%)', 
    text: 'hsl(' + textHue + ', ' + saturation + '%, ' + lightness + '%)', 
  };
}

function log(message, logType, enableLogs) {

  if (!enableLogs) return; // Terminate self if logging is disabled

  // Log based on type with fallback to info
  switch ((logType || '').toLowerCase()) {
    case 'error':
      logger.error(message);
      break;
    default:
      logger.info(message);
      break;
  }
}

/** Generates the captcha image.
 * Any input can be passed in as 'undefined' to use the default values.
 * 
 * @param {number} [imageSizeX=300] - Width of the image (5:3 x:y ratio recommended). Default is 300.
 * @param {number} [imageSizeY=180] - Height of the image (5:3 x:y ratio recommended). Default is 180.
 * @param {Array} [fonts=["Arial", "Consolas", "Courier New", "Times New Roman"]] - Array of default OS font names to use. All fonts in the "captcha-Swing-Fonts" folder will be included.
 * @param {number} [textX=300*0.2] - X coordinate of the text. Default is 20% of the image width.
 * @param {number} [textY=180*0.6] - Y coordinate of the text. Default is 60% of the image height.
 * @param {number} [textCoordDeviation=0.45] - Deviation of the text from the middle of the image as a decimal percentage. Default is 0.45.
 * @param {number} [noiseAlpha=0.3] - Alpha value for the noise layer as a decimal percentage. Default is 0.3.
 * @param {number} [textHueDeviation=30] - Hue deviation for the text color from the background as degrees. Default is 30.
 * @param {number} [captchaLength=5+Math.round(Math.random())] - Length of the captcha text. Default is 5 with a 50% chance of being 6.
 * @param {string} [fontFolderDir='./captcha-Swing-Fonts'] - Directory where the fonts are stored. Default is './captcha-Swing-Fonts'.
 * @param {boolean} [enableLogs=false] - Enable logs for debugging. Default is false.
 * @returns {Buffer} Generated captcha as png buffer
 * @throws {Error} Throws an error if the script is run directly
 */
export default async function generateCaptcha({
  imageSizeX=300, imageSizeY=180,
  fonts=["Arial", "Consolas", "Courier New", "Times New Roman"],
  textX=300*0.2, textY=180*0.6,
  textCoordDeviation=0.45,
  noiseAlpha=0.3,
  textHueDeviation=30,
  captchaLength=5+Math.round(Math.random()),
  fontFolderDir='./captcha-Swing-Fonts',
  enableLogs=false} = {}) {

  try {
  
    // Check if the script is being run directly
    if (require.main === module) {
      log('This script is not meant to be run directly.', 'error', enableLogs);
      //logger.error('This script is not meant to be run directly.');
      //console.log('This script is not meant to be run directly.');
      return;
    }

    // Custom font handler
    const fontsFolder = path.join(__dirname, fontFolderDir);
    let customFonts = [];
    fs.readdirSync(fontsFolder).forEach(file => {
      const ext = path.extname(file).toLowerCase();
      if (ext === '.ttf' || ext === '.otf') {
        const fontPath = path.join(fontsFolder, file);
        try {
          const font = fontkit.openSync(fontPath);
          const familyName = font.familyName;

          // Register the font using the correct family name
          registerFont(fontPath, { family: familyName });

          customFonts.push(familyName);

          //console.log(`✅ Registered font: ${familyName} from ${file}`);
        } catch (err) {
          console.error(`❌ Error loading font ${file}:`, err);
        }
      }
    });

    const colors = getColors(textHueDeviation); // Gets text and background colors

    fonts = fonts.concat(customFonts); // Adds custom fonts to the list of default OS fonts

    // Text X/Y coords with deviation
    textX *= (1 - textCoordDeviation) + Math.random() * ((1 + textCoordDeviation) - (1 - textCoordDeviation));
    textY *= (1 - textCoordDeviation) + Math.random() * ((1 + textCoordDeviation) - (1 - textCoordDeviation));

    const finalCanvas = createCanvas(imageSizeX, imageSizeY);
    const finalCtx = finalCanvas.getContext('2d');

    // Background
    const backgroundCanvas = createCanvas(imageSizeX, imageSizeY);
    const backgroundCtx = backgroundCanvas.getContext('2d');
    backgroundCtx.fillStyle = colors.background; // Background contrasting color
    backgroundCtx.fillRect(0, 0, imageSizeX, imageSizeY);

    // Masks
    const maskBgCanvas = createCanvas(imageSizeX, imageSizeY);
    const maskTxtCanvas = createCanvas(imageSizeX, imageSizeY);

    const maskBgCtx = maskBgCanvas.getContext('2d');
    const maskTxtCtx = maskTxtCanvas.getContext('2d');

    const gradientBg = maskBgCtx.createRadialGradient(imageSizeX/2, imageSizeY/2, 10, imageSizeX/2, imageSizeY/2, Math.min(imageSizeY, imageSizeX));
    const gradientTxt = maskTxtCtx.createRadialGradient(imageSizeX/2, imageSizeY/2, 10, imageSizeX/2, imageSizeY/2, Math.min(imageSizeY, imageSizeX));

    let middleIsWhite = Math.round(Math.random() + 0.2); // 30% chance inverted mask; 70% chance ormal mask
    let white = '255, 255, 255, 0.3';
    let black = '0, 0, 0, 0.95';

    gradientBg.addColorStop(0, 'rgba(' + (middleIsWhite ? white : black) + ')'); // Center color
    gradientBg.addColorStop(middleIsWhite ? 0.7 : 0.7, 'rgba(' + (middleIsWhite ? black : white) + ')'); // Outside color

    // Vars change for txt
    middleIsWhite = !middleIsWhite;
    white = colors.text;
    black = 'rgba(0, 0, 0, 0.9)';
    //console.log(white);

    gradientTxt.addColorStop(0, middleIsWhite ? white : 'rgba(0, 0, 0, 0.75)'); // Center color
    gradientTxt.addColorStop(middleIsWhite ? 0.5 : 0.7, middleIsWhite ? black : white); // Outside color

    maskBgCtx.fillStyle = gradientBg;
    maskTxtCtx.fillStyle = gradientTxt;

    maskBgCtx.fillRect(0, 0, imageSizeX, imageSizeY);
    maskTxtCtx.fillRect(0, 0, imageSizeX, imageSizeY);

    // Text
    const textCanvas = createCanvas(imageSizeX, imageSizeY);
    const textCtx = textCanvas.getContext('2d');
    const fontSize = (0.3 * Math.min(imageSizeY, imageSizeX)) + 'px';
    const textFont = fontSize + ' "' + fonts[Math.floor(Math.random()*fonts.length)] + '"'; // Chooses a random font
    textCtx.font = textFont; 
    textCtx.fillStyle = gradientTxt;
    //console.log(textFont);

    // Generate random captcha text
    //const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789';
    const chars = 'QMTARZELVH';
    const captchaBlacklist = ['nigg', 'ass', 'bitch', 'fuck', 'damn', '2g1c', 'anal', 'anus', 'boob', 'clit', 'cock', 'cum', 'dick', 'fag', 'jizz', 'rape', 'shit', 'tit', 'pedo', 'n1gg', 'b1tch', 'cl1t', 'c0ck', 'ana1', 'c1it', 'd1ck', 'j1zz', 'sh1t', 't1t'];
    let captchaText = '';

    // Rerolls the captcha if it contains something in the blacklist
    do {
      captchaText = '';
      for (let i = 0; i < captchaLength; i++) {
        captchaText += chars[Math.floor(Math.random() * chars.length)];
      }
      //console.log(captchaText);
    } while (captchaBlacklist.some(blacklisted => captchaText.includes(blacklisted)));

    //const letter = captchaText;

    for (const letter of captchaText) {
      textCtx.save(); // Save so we can do save-scumming like Omega Flowey

      const offsetDegrees = 5;

      const angle = ((Math.random() * (offsetDegrees*2)) - offsetDegrees) * Math.PI / 180; // +-5 degrees

      const metrics = textCtx.measureText(letter); // Width of character

      const offsetLetterWidth = metrics.width * 0.3;
      //console.log(offsetLetterWidth);

      const offsetX = (Math.random() * (offsetLetterWidth*2)) - offsetLetterWidth;
      const offsetY = (Math.random() * (offsetLetterWidth*2)) - offsetLetterWidth;

      // Character specific manipulation
      //textCtx.translate(textX + offsetX + metrics.width/2, textY + offsetY);

      textCtx.rotate(angle);

      //textCtx.fillStyle = gradientTxt;
      textCtx.fillText(letter, textX + offsetX + metrics.width/2, textY + offsetY);

      textCtx.restore(); // Save-scum

      textX += metrics.width;
    }


    //textCtx.fillText(captchaText, textX, textY);

    // Noise
    const noiseCanvas = createCanvas(imageSizeX, imageSizeY);
    const noiseCtx = noiseCanvas.getContext('2d');
    const noiseCanvasData = noiseCtx.createImageData(imageSizeX, imageSizeY);
    const noiseData = noiseCanvasData.data;

    // Loop through each pixel and set random RGB values
    for (let i = 0; i < noiseData.length; i += 4) {
      const r = Math.floor(Math.random() * 256); // Red
      const g = Math.floor(Math.random() * 256); // Green
      const b = Math.floor(Math.random() * 256); // Blue
      const a = 255 * noiseAlpha; // Alpha * percent

      // Set pixel color
      noiseData[i] = r;     // Red
      noiseData[i + 1] = g; // Green
      noiseData[i + 2] = b; // Blue
      noiseData[i + 3] = a; // Alpha
    }

    // Put the generated noise image data onto the canvas
    noiseCtx.putImageData(noiseCanvasData, 0, 0);

    // Now merge all layers into the final canvas
    finalCtx.drawImage(backgroundCanvas, 0, 0); // Draw background
    finalCtx.drawImage(maskBgCanvas, 0, 0); // Draw mask
    finalCtx.drawImage(textCanvas, 0, 0); // Draw text
    finalCtx.drawImage(noiseCanvas, 0, 0); // Draw noise

    // Save the final image as PNG
    const bufferImage = finalCanvas.toBuffer('image/png');

    log(`Swing's Captcha: Buffer Length: ${bufferImage.length} bytes; Text: ${captchaText}`, 'info', enableLogs);
    //logger.info(`Swing's Captcha: Buffer Length: ${bufferImage.length} bytes; Text: ${captchaText}`);
    //console.log(`Swing's Captcha: Buffer Length: ${bufferImage.length} bytes; Text: ${captchaText}`);

    return {bufferImage, captchaText}; // Export the png & captcha text
    //fs.writeFileSync('captcha.png', buffer); // Save the image to a file
  } catch (error) {
    const bufferImage = 'Error generating captcha';
    const captchaText = error;
    return {bufferImage, captchaText}; // Export the png & captcha text
  }
}