// What a person does in a scenario's steps: the automation tool's actions
// (@react-native-gtk/automation's protocol), which it sends as a person's mouse,
// keyboard and finger, at points in the window, from its top left corner,
// as its screenshots show it. Keys are named as their keysyms are: `Return`,
// `space`, `BackSpace`, `a`.

import type {Action, MemoryWarningLevel, Settings} from '@react-native-gtk/automation';

type Point = [x: number, y: number];

/** Moves the pointer to a point. */
export const move = (x: number, y: number): Action => ({type: 'move', x, y});

/** Clicks at a point, `count` times as one gesture: 2 for a double click. */
export const click = (x: number, y: number, count?: number): Action[] => [
  {type: 'click', x, y, ...(count != null && {count})},
];

/** Clicks the secondary button at a point. */
export const rightClick = (x: number, y: number): Action[] => [
  {type: 'click', x, y, button: 'right'},
];

/** Presses at one point, moves to another, and releases there. */
export const drag = (from: Point, to: Point): Action[] => [
  {type: 'drag', from: {x: from[0], y: from[1]}, to: {x: to[0], y: to[1]}},
];

/** Turns the wheel over a point, in clicks, down for positive ones. */
export const wheel = (x: number, y: number, clicks: number): Action[] => [
  {type: 'scroll', x, y, dy: clicks},
];

/** Taps a finger at a point. */
export const tap = (x: number, y: number): Action[] => [{type: 'tap', x, y}];

/** Holds a finger down at a point for `ms`, then lifts it. */
export const longPress = (x: number, y: number, ms: number): Action[] => [
  {type: 'touchDown', finger: 0, x, y},
  wait(ms),
  {type: 'touchUp', finger: 0},
];

/**
 * Resizes the app's window, as dragging its edge does, down to its minimum
 * size. Only a windowed scenario's window resizes: full screen, it fills the
 * screen.
 */
export const resize = (width: number, height: number): Action[] => [
  {type: 'resize', width, height},
];

/** Presses and releases each key. */
export const keys = (...names: string[]): Action[] => [{type: 'keys', combinations: names}];

/** Presses keys while holding a modifier: Control, Shift, Alt or Super. */
export const chord = (modifier: string, ...names: string[]): Action[] => [
  {type: 'keys', combinations: names.map(name => `${modifier}+${name}`)},
];

/** Presses a key, and holds it until `keyUp`. */
export const keyDown = (key: string): Action => ({type: 'key', key, pressed: true});

/** Releases a key `keyDown` pressed. */
export const keyUp = (key: string): Action => ({type: 'key', key, pressed: false});

/** Types text, with the keys that type each character, Return for a newline. */
export const text = (value: string): Action[] => [{type: 'text', text: value}];

/** Waits, for what takes time on purpose, such as a long press. */
export const wait = (ms: number): Action => ({type: 'wait', ms});

/**
 * Waits for the keyboard's focus to move to another window than had it the
 * last time it moved: a dialog's, which the input opened, or back from one
 * it closed.
 */
export const FOCUS_MOVED: Action = {type: 'focusMoved'};

/**
 * Presses the app's notification with the ID on the desktop, or its button
 * with the label, as a person does in the desktop's list.
 */
export const pressNotification = (id: string, button?: string): Action[] => [
  {type: 'notification', id, ...(button != null && {button})},
];

/** Copies text to the clipboard, as a person does in another app. */
export const copy = (text: string): Action[] => [{type: 'copy', text}];

/**
 * Opens files and URLs with the running app, as a person does from another
 * app: URIs, or absolute paths or paths in the app's home, `~/notes.txt`.
 */
export const open = (...uris: string[]): Action[] => [{type: 'open', uris}];

/**
 * Activates the running app's action, as GNOME Shell's "New Window"
 * activates `new-window`.
 */
export const activate = (action: string): Action[] => [{type: 'activate', action}];

/**
 * Chooses files in the file dialog the app opened last, and presses its
 * button, as a person does: absolute paths, or paths in the app's home,
 * `~/notes.txt`.
 */
export const chooseFiles = (...paths: string[]): Action[] => [{type: 'chooseFiles', paths}];

/** Cancels the file dialog the app opened last. */
export const cancelFileChooser = (): Action[] => [{type: 'cancelFileChooser'}];

/**
 * Changes the desktop's settings while the app runs, as a person does in
 * GNOME's Settings: those given, the others staying as they are.
 */
export const changeSettings = (settings: Settings): Action[] => [
  {type: 'changeSettings', settings},
];

/**
 * Warns the app that memory is low, as the system does when it runs short:
 * `low`, `medium` or `critical`.
 */
export const lowMemoryWarning = (level: MemoryWarningLevel = 'low'): Action[] => [
  {type: 'lowMemoryWarning', level},
];
