/**
 * The API reference's Astro integration: before the site builds or serves,
 * it copies the screenshot tests' references and writes the reference's
 * pages, and while it serves, it writes them again as the packages' code
 * changes, so editing a doc comment updates its page.
 */

import fs from 'node:fs';
import path from 'node:path';

import type {AstroIntegration, AstroIntegrationLogger} from 'astro';

import {copyScreenshots} from '../copy-screenshots.ts';
import {PACKAGES} from './pages.mts';
import {writeSite} from './render-site.mts';

const REPOSITORY = path.resolve(import.meta.dirname, '../../../..');

// The packages' directories, whose code the reference is written from.
function packageDirectories(): string[] {
  return PACKAGES.map(config =>
    fs.realpathSync(path.join(REPOSITORY, 'node_modules', config.package)),
  );
}

function write(logger: AstroIntegrationLogger, fail: boolean) {
  const errors = writeSite();
  if (errors.length === 0) {
    return;
  }
  const message = `The API reference has errors:\n${errors.map(each => `  ${each}`).join('\n')}`;
  if (fail) {
    throw new Error(message);
  }
  logger.warn(message);
}

export function reference(): AstroIntegration {
  return {
    name: 'api-reference',
    hooks: {
      'astro:config:setup': ({command, updateConfig, logger}) => {
        copyScreenshots();
        write(logger, command === 'build');
        if (command !== 'dev') {
          return;
        }
        const directories = packageDirectories();
        let timer: ReturnType<typeof setTimeout> | undefined;
        updateConfig({
          vite: {
            plugins: [
              {
                name: 'api-reference-watch',
                configureServer(server) {
                  server.watcher.add(directories);
                  const changed = (file: string) => {
                    if (
                      /\.tsx?$/.test(file) &&
                      !file.includes(`${path.sep}node_modules${path.sep}`) &&
                      directories.some(directory => file.startsWith(directory + path.sep))
                    ) {
                      clearTimeout(timer);
                      timer = setTimeout(() => write(logger, false), 200);
                    }
                  };
                  server.watcher.on('add', changed);
                  server.watcher.on('change', changed);
                  server.watcher.on('unlink', changed);
                },
              },
            ],
          },
        });
      },
    },
  };
}
