import {Image, type EventSubscription} from 'react-native';

import NativeVideoPlayer, {type PlayerStateEvent} from './NativeVideoPlayer';

// What a player plays: a URL or a file's path or URI, `{uri}` with one, such
// as a File, a `require`d asset, or null for nothing.
export type VideoSource = string | number | {uri: string} | null;

export type VideoPlayerStatus =
  // Nothing to play.
  | 'idle'
  // Loading, or buffering what it needs to play on.
  | 'loading'
  // It shows its frame, and plays if it's playing.
  | 'ready'
  // It failed, as `error` says.
  | 'error';

export type VideoPlayerState = Readonly<{
  status: VideoPlayerStatus;
  // GStreamer's message, while the status is 'error'.
  error: string | null;
  // Whether it plays, or will once it has loaded or buffered: from play()
  // until pause(), its end or an error.
  playing: boolean;
  // Whether it has played to its end, and doesn't loop: until it plays or
  // seeks again.
  ended: boolean;
  // In seconds, as of the last time update.
  currentTime: number;
  // Its length in seconds, or 0 until the stream says.
  duration: number;
  // In pixels, as it shows, or 0 by 0 until it shows a frame, or for sound
  // alone.
  naturalSize: Readonly<{width: number; height: number}>;
}>;

// Called as the state changes: its time each time update, and `ended` as it
// plays to its end.
export type VideoPlayerListener = (state: VideoPlayerState, previous: VideoPlayerState) => void;

// Plays a video, which VideoViews show: none, one, or several at once, and
// another as it moves, without loading it again. It lives until release(),
// which useVideoPlayer calls as its component unmounts.
export interface VideoPlayer {
  // What it says of itself, a new object each time it changes.
  readonly state: VideoPlayerState;
  // Whether it starts again at its end, without a gap, rather than ending.
  loop: boolean;
  muted: boolean;
  // From 0 to 1, linear: 1 at first.
  volume: number;
  // How fast it plays, above 0, at the same pitch: 1 at first.
  playbackRate: number;
  // How often `currentTime` updates while it plays, in milliseconds: 250 at
  // first, or 0 for only as it loads, seeks, pauses and ends.
  timeUpdateInterval: number;
  // Plays: from its start if it has ended, and loading it again if it has
  // failed.
  play(): void;
  pause(): void;
  // Moves to the frame at `seconds`, within its duration, once it has
  // loaded.
  seek(seconds: number): void;
  // Plays `source` instead, from its start, if it's another one. It stays
  // playing or paused.
  replace(source: VideoSource): void;
  // Stops it and frees what it holds. Views that show it show nothing, its
  // state is idle, and it does nothing more.
  release(): void;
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

// A player for `source`, which lives until release().
export function createVideoPlayer(source: VideoSource): VideoPlayer {
  const player = new Player(source);
  player.attach();
  return player;
}
