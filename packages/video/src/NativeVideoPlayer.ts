import {type CodegenTypes, type TurboModule, TurboModuleRegistry} from 'react-native';

// What a player says of itself, as it changes: its time once it has loaded,
// every time update interval while it plays, once a seek has finished, as it
// pauses and ends.
export type PlayerStateEvent = {
  id: number;
  // The source it plays, as setSource gave it, which the rest is of.
  uri: string;
  // 'idle', 'loading', 'ready' or 'error'.
  status: string;
  // GStreamer's message, while the status is 'error'; empty otherwise.
  error: string;
  playing: boolean;
  ended: boolean;
  // The video's size in pixels, as it shows, or 0 by 0 until it shows a
  // frame.
  naturalWidth: number;
  naturalHeight: number;
  // Where it is, in seconds.
  currentTime: number;
  // Its length in seconds, or 0 until the stream says.
  duration: number;
};

// The players, which the main thread keeps by their IDs, which VideoView
// shows by them.
export interface Spec extends TurboModule {
  // A new player, with nothing to play: its ID.
  createPlayer(): number;
  // Stops the player and frees it. Views that show it show nothing.
  release(id: number): void;
  // What it plays: an http(s) or file URI, or a file's path, or '' for
  // nothing. It loads from the start, paused unless it plays.
  setSource(id: number, uri: string): void;
  play(id: number): void;
  pause(id: number): void;
  // To the frame at `seconds`, within its duration, once it has loaded.
  seek(id: number, seconds: number): void;
  setLoop(id: number, loop: boolean): void;
  setMuted(id: number, muted: boolean): void;
  // From 0 to 1, linear.
  setVolume(id: number, volume: number): void;
  // Above 0, at the same pitch.
  setPlaybackRate(id: number, rate: number): void;
  // How often onState says its time while it plays, in milliseconds, or 0
  // for never.
  setTimeUpdateInterval(id: number, milliseconds: number): void;
  readonly onState: CodegenTypes.EventEmitter<PlayerStateEvent>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('RNGtkVideoPlayer');
