// Draws the picture link previews show (public/social-preview.png): the
// project's name beside the home page's app. Run it after changing either, and
// commit the result, as the text is set in the machine's Adwaita Sans, which
// the machine that builds the site may not have.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import {socialPreview} from '../src/social-preview.ts';

const website = path.resolve(import.meta.dirname, '..');
const {width, height} = socialPreview;

const logo = fs
  .readFileSync(path.join(website, 'public/favicon.svg'), 'utf8')
  .replace(/<\/?svg[^>]*>/g, '');

function text(y: number, size: number, content: string, weight: number, fill: string) {
  return `<text x="80" y="${y}" font-family="Adwaita Sans" font-size="${size}" font-weight="${weight}" fill="${fill}">${content}</text>`;
}

// The site's dark background, with a glow of the accent color, and its name.
const background = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <radialGradient id="glow" cx="50%" cy="0%" r="80%">
    <stop offset="0" stop-color="#3584e4" stop-opacity="0.28"/>
    <stop offset="1" stop-color="#3584e4" stop-opacity="0"/>
  </radialGradient>
  <rect width="100%" height="100%" fill="#0e0e0e"/>
  <rect width="100%" height="100%" fill="url(#glow)"/>
  <g transform="translate(80 128) scale(1.5)">${logo}</g>
  ${text(326, 68, 'React Native', 800, '#fff')}
  ${text(404, 68, 'GTK', 800, '#fff')}
  ${text(474, 30, 'Native Linux apps,', 400, '#a3a3a3')}
  ${text(514, 30, 'with React Native', 400, '#a3a3a3')}
</svg>`;

// The app's window, which runs off the right and bottom edges.
const left = 680;
const top = 120;
const app = await sharp(path.resolve(website, '../tests/references/router-home-dark.png'))
  .resize({width: 680})
  .extract({left: 0, top: 0, width: width - left, height: height - top})
  .toBuffer();

await sharp(Buffer.from(background))
  .composite([{input: app, left, top}])
  .png({compressionLevel: 9})
  .toFile(path.join(website, 'public', socialPreview.path));
