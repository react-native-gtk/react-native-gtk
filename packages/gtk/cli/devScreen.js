/**
 * What `run-gtk` shows in a terminal while a development build runs: its keys,
 * which reload the app, open DevTools, open the dev menu and quit, how
 * bundling goes, and what the app logs, without what only helps when working
 * on the host.
 */

'use strict';

const readline = require('node:readline');
const {styleText} = require('node:util');

const CTRL_C = '\u0003';
const CTRL_D = '\u0004';
// As Metro's terminal keeps a held key from reloading over and over.
const RELOAD_THROTTLE_MS = 500;

// A line glog writes: its level, then the date, time, thread and source.
const GLOG_LINE = /^([IWEF])\d{4} [\d:.]+\s+\d+ \S+:\d+\] (.*)$/;
const JAVASCRIPT_PREFIX = '[JavaScript]: ';
// A line GLib writes, such as (app:123): Gtk-CRITICAL **: 10:00:00.000: what.
const GLIB_LINE = /^\(\S+:\d+\): ([\w-]+-)?(\w+) \*\*: (?:[\d:.]+: )?(.*)$/;
// What graphics drivers say on their own, which no app can do anything about.
const DRIVER_LINE = /^(MESA|Mesa|libEGL|libGL|DRM_IOCTL)\b/;
// How many of the lines it hides the screen keeps, to show if the app fails.
const HIDDEN_LINES = 20;

/**
 * What a line of the app's output is for the person running it: `kind` is what
 * JavaScript logged (log, warn or error), a problem (error), plain output from
 * the app's own code (output), or nothing to show (null).
 *
 * @param {string} line
 * @returns {{kind: 'log' | 'warn' | 'error' | 'output' | null, text: string}}
 */
function classifyAppLine(line) {
  const glog = line.match(GLOG_LINE);
  if (glog != null) {
    const [, level, message] = glog;
    if (message.startsWith(JAVASCRIPT_PREFIX)) {
      const text = message.slice(JAVASCRIPT_PREFIX.length);
      const kind = level === 'I' ? 'log' : level === 'W' ? 'warn' : 'error';
      return {kind, text};
    }
    return {kind: level === 'E' || level === 'F' ? 'error' : null, text: message};
  }
  const glib = line.match(GLIB_LINE);
  if (glib != null) {
    const [, , level, message] = glib;
    return {kind: level === 'CRITICAL' || level === 'ERROR' ? 'error' : null, text: message};
  }
  if (line.trim() === '' || DRIVER_LINE.test(line)) {
    return {kind: null, text: line};
  }
  return {kind: 'output', text: line};
}

function label(kind) {
  switch (kind) {
    case 'log':
      return styleText('dim', ' LOG  ');
    case 'warn':
      return styleText('yellow', ' WARN ');
    case 'error':
      return styleText('red', ' ERROR');
    default:
      return '      ';
  }
}

/**
 * What the screen says when the app ends on its own, with `code` or killed by
 * `signal`: nothing when it succeeded, and otherwise the last lines it hid,
 * where the reason usually is, such as GTK's warning that it can't open a
 * display.
 *
 * @param {number | null} code
 * @param {string | null} signal
 * @param {string[]} hidden
 * @returns {string[]}
 */
function exitReport(code, signal, hidden) {
  if (code === 0 && signal == null) {
    return [];
  }
  const how = signal != null ? `was killed by ${signal}` : `exited with code ${code}`;
  const report = [`${styleText('red', ' ▲')} The app ${how}`];
  if (hidden.length > 0) {
    report.push(
      '',
      '   What it logged last:',
      ...hidden.map(line => `   ${styleText('dim', line)}`),
      '',
      '   Run it with --verbose to see all it logs.',
    );
  }
  return report;
}

/**
 * Shows the dev screen, until `onQuit`.
 *
 * @param {{
 *   name: string,
 *   port: number,
 *   verbose: boolean,
 *   onQuit: () => void,
 * }} options
 */
function createDevScreen({name, port, verbose, onQuit}) {
  const serverUrl = `http://localhost:${port}`;
  // What's on the last line, which what comes next writes over.
  let progress = null;
  let bundleStartedAt = 0;
  let lastReload = 0;
  // The last lines of the app's output it didn't show.
  const hidden = [];

  const write = text => {
    process.stdout.write(progress != null ? `\r\x1b[K${text}\n${progress}` : `${text}\n`);
  };
  const setProgress = text => {
    progress = text;
    process.stdout.write(`\r\x1b[K${text ?? ''}`);
  };

  // Sends the app Metro's message, as Metro's own terminal does, or says what
  // it can't do when Metro isn't answering.
  const sendToApp = (method, cannot) => {
    const socket = new WebSocket(`ws://localhost:${port}/message`);
    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({version: 2, method}));
      socket.close();
    });
    socket.addEventListener('error', () => {
      write(`${label('error')} Metro isn't answering, so the app can't ${cannot}`);
    });
  };

  const reload = () => {
    const now = Date.now();
    if (now - lastReload <= RELOAD_THROTTLE_MS) {
      return;
    }
    lastReload = now;
    write(`${styleText('blueBright', ' ◇')} Reloading`);
    sendToApp('reload', 'reload');
  };

  const openDevMenu = () => {
    write(`${styleText('blueBright', ' ◇')} Opening the dev menu`);
    sendToApp('devMenu', 'open its dev menu');
  };

  const openDevTools = async () => {
    write(`${styleText('blueBright', ' ◇')} Opening DevTools`);
    try {
      const list = await fetch(`${serverUrl}/json/list`, {method: 'POST'});
      const targets = await list.json();
      if (!Array.isArray(targets) || targets.length === 0) {
        write(`${label('warn')} The app isn't connected yet: try again once it shows`);
        return;
      }
      const opened = await fetch(
        `${serverUrl}/open-debugger?target=${encodeURIComponent(targets[0].id)}`,
        {method: 'POST'},
      );
      if (!opened.ok) {
        write(`${label('error')} DevTools didn't open: ${await opened.text()}`);
      }
    } catch (/** @type {any} */ error) {
      write(`${label('error')} DevTools didn't open: ${error.message}`);
    }
  };

  const onKey = (_text, key) => {
    switch (key.sequence) {
      case 'r':
        reload();
        break;
      case 'j':
        void openDevTools();
        break;
      case 'd':
        openDevMenu();
        break;
      case 'q':
      case CTRL_C:
      case CTRL_D:
        onQuit();
        break;
    }
  };

  const keyName = text => styleText(['bold', 'inverse'], ` ${text} `);
  const blue = text => styleText('blueBright', text);
  console.log(`
${blue('   ╭───────╮')}
${blue('   │ ᵔ ᴗ ᵔ │')}  ${styleText('bold', name)} is running
${blue('   ╰───────╯')}

   ${keyName('r')} reload    ${keyName('j')} open DevTools    ${keyName('d')} dev menu    ${keyName('q')} quit
`);
  readline.emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.on('keypress', onKey);
  // Raw mode outlasts the process, however it ends.
  const restoreTerminal = () => {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
  };
  process.once('exit', restoreTerminal);

  return {
    /** A line of the app's output. @param {string} line */
    appLine(line) {
      if (verbose) {
        write(line);
        return;
      }
      const {kind, text} = classifyAppLine(line);
      if (kind != null) {
        write(`${label(kind)} ${text}`);
      } else if (line.trim() !== '') {
        hidden.push(line);
        if (hidden.length > HIDDEN_LINES) {
          hidden.shift();
        }
      }
    },

    /** A line of what metroReporter.js sends. @param {string} line */
    metroLine(line) {
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        // Something of Metro's or the CLI's own, as what's wrong goes to stderr.
        if (verbose) {
          write(line);
        }
        return;
      }
      switch (event.type) {
        case 'bundleStarted':
          bundleStartedAt = Date.now();
          setProgress(`${blue(' ◒')} Bundling`);
          break;
        case 'bundleProgressed':
          if (event.total > 0) {
            const percent = Math.floor((event.done / event.total) * 100);
            setProgress(`${blue(' ◒')} Bundling ${percent}%`);
          }
          break;
        case 'bundleDone': {
          const seconds = ((Date.now() - bundleStartedAt) / 1000).toFixed(1);
          setProgress(null);
          write(`${styleText('green', ' ◇')} Bundled in ${seconds}s`);
          break;
        }
        case 'bundleFailed':
          setProgress(null);
          write(`${styleText('red', ' ▲')} Bundling failed`);
          break;
        case 'error':
          setProgress(null);
          write(`${label('error')} ${event.message}`);
          break;
      }
    },

    /**
     * Closes the screen, with what it has to say if the app ended on its own,
     * with `code` or killed by `signal`, rather than because it was stopped.
     *
     * @param {{code: number | null, signal: string | null} | null} ended
     */
    close(ended) {
      process.stdin.off('keypress', onKey);
      restoreTerminal();
      // So that nothing keeps the process alive, or waits for a key.
      process.stdin.pause();
      setProgress(null);
      if (ended != null) {
        for (const line of exitReport(ended.code, ended.signal, hidden)) {
          write(line);
        }
      }
    },
  };
}

module.exports = {classifyAppLine, createDevScreen, exitReport};
