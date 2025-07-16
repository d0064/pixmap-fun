/** This page is the formatted moderation LOG page.
 * You can find it at {@link https://pixmap.fun/moderation/}
 */

import { log } from 'console';
import e from 'express';
import express from 'express';
import fs from 'fs/promises';
import path from 'path';

/*
import fs from 'fs/promises';
import path from 'path';

const moderationLogPath = path.join(process.cwd(), 'moderation.html');
let moderationHtml = null;

fs.readFile(moderationLogPath, 'utf8').then((data) => {
  moderationHtml = data;
}).catch((err) => {
  console.error('Error reading moderation log file:', err);
  moderationHtml = '<h1>Moderation Log</h1><p>Error loading log data.</p>';
});
*/

const moderationLogRoot = 'log/moderation/'; // Relative to dist

async function getModerationHtml(source) {
  try {
    let logFiles = await fs.readdir(source);

    // Filters out files we don't want to display
    logFiles = logFiles?.filter(file => 
      file.endsWith('.log') && !file.includes('dev')
    );
    
    return logFiles;
  } catch (exception) {
    console.error('Error reading moderation log directory:', exception);
    return [];
  }
  
}

async function getModerationLogContent(filePath) {
  try {
    const content = await fs.readFile(filePath, 'utf8');
    return content;
  } catch (error) {
    console.error(`Error reading file ${filePath}:`, error);
    return `<p>Error loading log data for ${filePath}.</p>`;
  }
}

export default async (req, res) => {

  const moderationPath = path.join(process.cwd(), moderationLogRoot); // Full moderation path

  const logFiles = await getModerationHtml(moderationPath);

  res.type('html').send(`
    <h1>Moderation Logs</h1>
    ${logFiles.map((file) => {
      return `<a href="${file}">${file}</span>`;
    }).join('<br>')}
  `);
}