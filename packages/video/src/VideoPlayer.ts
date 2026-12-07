import {Image, type EventSubscription} from 'react-native';

import NativeVideoPlayer, {type PlayerStateEvent} from './NativeVideoPlayer';

/**
 * What a player plays: a URL, a file's path or `file` URI, `{uri}` with one,
 * such as a `File` of `@react-native-gtk/file-system`, a `require`d asset, or
 * `null` for nothing.
 */
export type VideoSource = string | number | {uri: string} | null;

/**
 * What a player is doing: nothing to play (`'idle'`), loading, or buffering
 * what it needs to play on (`'loading'`), showing its frame, and playing if
 * it's playing (`'ready'`), or failed, as its `error` says (`'error'`).
 */
export type VideoPlayerStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * What a player says of itself, which {@link useVideoPlayerState} reads: a
 * new object each time it changes.
 */
export type VideoPlayerState = Readonly<{
  /** What it's doing. */
  status: VideoPlayerStatus;
  /**
   * GStreamer's message while the status is `'error'`, such as for a file
   * that doesn't exist, or a format it has no decoder for.
   */
  error: string | null;
  /**
   * Whether it plays, or will once it has loaded or buffered: from `play()`
   * until `pause()`, its end or an error.
   */
  playing: boolean;
  /**
   * Whether it has played to its end, and doesn't loop, until it plays or
   * seeks again.
   */
  ended: boolean;
  /** Where it is, in seconds, as of the last time update. */
  currentTime: number;
  /** Its length in seconds, as soon as the stream says, or 0. */
  duration: number;
  /**
   * Its size in pixels, as it shows, or 0 by 0 until it shows a frame, and
   * for a sound alone.
   */
  naturalSize: Readonly<{width: number; height: number}>;
}>;

/**
 * Called as a player's state changes: its time at each time update, and
 * `ended` as it plays to its end, `state.ended && !previous.ended`.
 */
export type VideoPlayerListener = (state: VideoPlayerState, previous: VideoPlayerState) => void;

/**
 * Plays a video, or a sound alone, with GStreamer, on a thread of its own.
 * {@link VideoView}s show it: none, one, or several at once, and another as
 * it moves, as a video in a chat opens in a media viewer, without loading it
 * again or losing its place. It plays whether a view shows it or not, until
 * it pauses, so pause what the app doesn't show. While it plays with its
 * sound, the screen stays on. The subtitles a video holds show over it.
 *
 * @example
 * ```tsx
 * const player = useVideoPlayer(uri, player => {
 *   player.muted = true;
 *   player.loop = true;
 *   player.play();
 * });
 * ```
 */
export interface VideoPlayer {
  /** What it says of itself, a new object each time it changes. */
  readonly state: VideoPlayerState;
  /**
   * Whether it starts again at its end, without a gap, rather than ending,
   * as an animation a chat sends does.
   *
   * @default false
   */
  loop: boolean;
  /**
   * Whether it plays without sound, which lets the screen turn off while it
   * plays.
   *
   * @default false
   */
  muted: boolean;
  /**
   * Its volume, from 0 to 1, linear.
   *
   * @default 1
   */
  volume: number;
  /**
   * How fast it plays, above 0, at the same pitch.
   *
   * @default 1
   */
  playbackRate: number;
  /**
   * How often `currentTime` updates while it plays, in milliseconds, or 0
   * for only as it loads, seeks, pauses and ends.
   *
   * @default 250
   */
  timeUpdateInterval: number;
  /**
   * Plays, once it has loaded or buffered enough: from its start if it has
   * ended, and loading it again if it has failed.
   */
  play(): void;
  /** Stays where it is. */
  pause(): void;
  /**
   * Moves to the frame at `seconds`, within its duration, once it has
   * loaded. Seeks asked while one runs, as a slider asks, make one, to the
   * last. A stream that doesn't say its length seeks only to its start.
   */
  seek(seconds: number): void;
  /**
   * Plays `source` instead, from its start, if it's another one. It stays
   * playing or paused.
   */
  replace(source: VideoSource): void;
  /**
   * Stops it and frees what it holds. Views that show it show nothing, its
   * state is idle, and it does nothing more.
   */
  release(): void;
  /**
   * Calls `listener` as its state changes.
   *
   * @returns A subscription, to `remove()`.
   */
  addListener(event: 'change', listener: VideoPlayerListener): EventSubscription;
}

const IDLE: VideoPlayerState = {
  status: 'idle',
  error: null,
  playing: false,
  ended: false,
  currentTime: 0,
  duration: 0,
  naturalSize: {width: 0, height: 0},
};

// The players with a native player, by its ID, which their events say.
const players = new Map<number, Player>();
NativeVideoPlayer.onState(event => players.get(event.id)?.receive(event));

function uriOf(source: VideoSource): string {
  if (source == null) {
    return '';
  }
  if (typeof source === 'string') {
    return source;
  }
  return (typeof source === 'number' ? Image.resolveAssetSource(source)?.uri : source.uri) ?? '';
}

// A player, whose native player plays from attach() until detach(): a
// component's from its mount until its unmount, so a render React discards
// holds nothing. What it is asked before then, it asks its native player as
// it attaches.
export class Player implements VideoPlayer {
  // The native player's ID, which VideoViews show it by, or 0 without one.
  id = 0;
  // What VideoViews of it learn a new ID by.
  readonly idListeners = new Set<() => void>();
  private released = false;
  private uri: string;
  private current: VideoPlayerState;
  // Where its native player starts as it attaches: where seek() asked to
  // move to before then, or where it was before it detached.
  private pendingSeek: number | null = null;
  private loopValue = false;
  private mutedValue = false;
  private volumeValue = 1;
  private playbackRateValue = 1;
  private timeUpdateIntervalValue = 250;
  private readonly listeners = new Set<VideoPlayerListener>();

  constructor(source: VideoSource) {
    this.uri = uriOf(source);
    this.current = this.unloaded(false);
  }

  get state(): VideoPlayerState {
    return this.current;
  }

  get loop(): boolean {
    return this.loopValue;
  }
  set loop(loop: boolean) {
    this.loopValue = loop;
    this.call(id => NativeVideoPlayer.setLoop(id, loop));
  }

  get muted(): boolean {
    return this.mutedValue;
  }
  set muted(muted: boolean) {
    this.mutedValue = muted;
    this.call(id => NativeVideoPlayer.setMuted(id, muted));
  }

  get volume(): number {
    return this.volumeValue;
  }
  set volume(volume: number) {
    if (!Number.isNaN(volume)) {
      this.volumeValue = Math.min(Math.max(volume, 0), 1);
      this.call(id => NativeVideoPlayer.setVolume(id, this.volumeValue));
    }
  }

  get playbackRate(): number {
    return this.playbackRateValue;
  }
  set playbackRate(rate: number) {
    if (rate > 0 && Number.isFinite(rate)) {
      this.playbackRateValue = rate;
      this.call(id => NativeVideoPlayer.setPlaybackRate(id, rate));
    }
  }

  get timeUpdateInterval(): number {
    return this.timeUpdateIntervalValue;
  }
  set timeUpdateInterval(milliseconds: number) {
    if (Number.isFinite(milliseconds)) {
      this.timeUpdateIntervalValue = Math.max(Math.round(milliseconds), 0);
      this.call(id => NativeVideoPlayer.setTimeUpdateInterval(id, this.timeUpdateIntervalValue));
    }
  }

  play(): void {
    this.setPlaying(true);
  }

  pause(): void {
    this.setPlaying(false);
  }

  seek(seconds: number): void {
    if (this.id !== 0) {
      NativeVideoPlayer.seek(this.id, seconds);
    } else if (!this.released) {
      this.pendingSeek = seconds;
    }
  }

  replace(source: VideoSource): void {
    const uri = uriOf(source);
    if (uri !== this.uri && !this.released) {
      this.uri = uri;
      this.pendingSeek = null;
      this.update(this.unloaded(this.current.playing));
      this.call(id => NativeVideoPlayer.setSource(id, uri));
    }
  }

  release(): void {
    this.released = true;
    this.detach();
    this.update(IDLE);
  }

  addListener(_event: 'change', listener: VideoPlayerListener): EventSubscription {
    this.listeners.add(listener);
    return {remove: () => this.listeners.delete(listener)};
  }

  // Creates its native player, which plays what it was asked to.
  attach(): void {
    if (this.id !== 0 || this.released) {
      return;
    }
    const id = NativeVideoPlayer.createPlayer();
    this.id = id;
    players.set(id, this);
    // Its source first, so its state goes from loading on.
    NativeVideoPlayer.setSource(id, this.uri);
    NativeVideoPlayer.setLoop(id, this.loopValue);
    NativeVideoPlayer.setMuted(id, this.mutedValue);
    NativeVideoPlayer.setVolume(id, this.volumeValue);
    NativeVideoPlayer.setPlaybackRate(id, this.playbackRateValue);
    NativeVideoPlayer.setTimeUpdateInterval(id, this.timeUpdateIntervalValue);
    if (this.pendingSeek != null) {
      NativeVideoPlayer.seek(id, this.pendingSeek);
      this.pendingSeek = null;
    }
    if (this.current.playing) {
      NativeVideoPlayer.play(id);
    }
    this.idListeners.forEach(listener => listener());
  }

  // Frees its native player. It starts where it was as it attaches again,
  // as after Strict Mode's unmount, or once a hidden Activity shows again,
  // or from its start if it had ended.
  detach(): void {
    if (this.id === 0) {
      return;
    }
    players.delete(this.id);
    NativeVideoPlayer.release(this.id);
    this.id = 0;
    this.idListeners.forEach(listener => listener());
    const {currentTime, ended, playing} = this.current;
    this.pendingSeek = currentTime > 0 && !ended ? currentTime : null;
    this.update(this.released ? IDLE : this.unloaded(playing));
  }

  // What its native player says of the source it plays. What it said of
  // another, before replace(), is late.
  receive(event: PlayerStateEvent): void {
    if (event.uri !== this.uri) {
      return;
    }
    const {naturalSize} = this.current;
    this.update({
      status: event.status as VideoPlayerStatus,
      error: event.status === 'error' ? event.error : null,
      playing: event.playing,
      ended: event.ended,
      currentTime: event.currentTime,
      duration: event.duration,
      naturalSize:
        event.naturalWidth === naturalSize.width && event.naturalHeight === naturalSize.height
          ? naturalSize
          : {width: event.naturalWidth, height: event.naturalHeight},
    });
  }

  // Says it plays or pauses at once, as its native player will, or will as
  // it attaches.
  private setPlaying(playing: boolean): void {
    if (!this.released) {
      this.update({playing});
      this.call(id => (playing ? NativeVideoPlayer.play : NativeVideoPlayer.pause)(id));
    }
  }

  // Its state without a native player: loading what it plays, as it will
  // once it has one.
  private unloaded(playing: boolean): VideoPlayerState {
    return {...IDLE, status: this.uri !== '' ? 'loading' : 'idle', playing};
  }

  private call(method: (id: number) => void): void {
    if (this.id !== 0) {
      method(this.id);
    }
  }

  private update(changes: Partial<VideoPlayerState>): void {
    const previous = this.current;
    const changed = (Object.keys(changes) as (keyof VideoPlayerState)[]).some(
      key => changes[key] !== previous[key],
    );
    if (changed) {
      this.current = {...previous, ...changes};
      this.listeners.forEach(listener => listener(this.current, previous));
    }
  }
}

/**
 * A player for `source`, which lives until its `release()`, which the app
 * calls once it's done with it: for a player that outlives the component that
 * creates it, as a video that opens in a media viewer from a message in a
 * list that can unmount the message as it scrolls. A component's own player
 * comes from {@link useVideoPlayer}.
 */
export function createVideoPlayer(source: VideoSource): VideoPlayer {
  const player = new Player(source);
  player.attach();
  return player;
}
