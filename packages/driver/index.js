/**
 * Runs React Native GTK apps on a headless desktop of their own (desktop.js),
 * drives them with a person's mouse, keyboard and finger (input.js), and takes
 * what they show: screenshots and accessibility trees (app.js), for tests, and
 * a command at a time, for agents (cli.js, session.js).
 */

'use strict';

const {App, LogWatcher, captureEnv, killApp, runApp} = require('./src/app');
const {run: runCommand} = require('./src/cli');
const {createDesktops} = require('./src/desktop');
const {sessionDir} = require('./src/session');
const {
  FOCUS_MOVED,
  InputClient,
  chord,
  click,
  drag,
  keys,
  longPress,
  rightClick,
  tap,
  text,
  wheel,
} = require('./src/input');

/** @typedef {import('./src/app').AppResult} AppResult */
/** @typedef {import('./src/app').CheckpointKind} CheckpointKind */
/** @typedef {import('./src/desktop').Desktop} Desktop */
/** @typedef {import('./src/desktop').DesktopSettings} DesktopSettings */
/** @typedef {import('./src/desktop').Display} Display */

module.exports = {
  App,
  FOCUS_MOVED,
  InputClient,
  LogWatcher,
  captureEnv,
  chord,
  click,
  createDesktops,
  drag,
  keys,
  killApp,
  longPress,
  rightClick,
  runApp,
  runCommand,
  sessionDir,
  tap,
  text,
  wheel,
};
