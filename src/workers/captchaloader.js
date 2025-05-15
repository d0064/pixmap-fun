/*
 * worker thread for creating captchas
 */

/* eslint-disable no-console */

import fs from 'fs';
import path from 'path';
import ppfunCaptcha from 'ppfun-captcha';
import { isMainThread, parentPort } from 'worker_threads';
import { createCanvas, loadImage } from 'canvas';

import { getRandomString } from '../core/utils';

const FONT_FOLDER = 'captchaFonts';

if (isMainThread) {
  throw new Error(
    'Tilewriter is run as a worker thread, not as own process',
  );
}

const font = fs.readdirSync(path.resolve(__dirname, '..', FONT_FOLDER))
  .filter((e) => e.endsWith('.ttf') || e.endsWith('.otf'))
  .map((e) => ppfunCaptcha.loadFont(
    path.resolve(__dirname, '..', FONT_FOLDER, e),
  ));

async function createCaptcha() {
  // Generate captcha with SVG
  const captcha = ppfunCaptcha.create({
    width: 510,
    height: 320,
    fontSize: 190,
    stroke: '#FFFFFF', // Brighter white for better contrast
    fill: 'none',
    nodeDeviation: 2.5,
    connectionPathDeviation: 10.0,
    style: 'stroke-width: 4;',
    background: '#EFEFEF',
    font,
  });

  // Create canvas and draw the SVG content
  const canvas = createCanvas(510, 320);
  const ctx = canvas.getContext('2d');

  // Fill background
  ctx.fillStyle = '#EFEFEF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw the SVG content
  const svgData = `data:image/svg+xml;base64,${Buffer.from(captcha.data).toString('base64')}`;
  const img = await loadImage(svgData);
  ctx.drawImage(img, 0, 0);

  // Convert to PNG buffer
  const pngBuffer = canvas.toBuffer('image/png');

  return {
    text: captcha.text,
    data: pngBuffer
  };
}

parentPort.on('message', async (msg) => {
  try {
    if (msg === 'createCaptcha') {
      const captcha = await createCaptcha();
      const captchaid = getRandomString();
      parentPort.postMessage([
        null,
        captcha.text,
        captcha.data,
        captchaid,
      ]);
    }
  } catch (error) {
    console.warn(
      `Captchas: Error on createCaptcha: ${error.message}`,
    );
    parentPort.postMessage(['Failure!']);
  }
});
