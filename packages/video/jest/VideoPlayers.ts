import {act} from 'react';

import type {PlayerStateEvent, Spec} from '../src/NativeVideoPlayer';

// The native players, which load and play only as the test says: each
// loads its source until the test loads it, and plays only as far as the test
// moves it forward.
type NativePlayer = Omit<PlayerStateEvent, 'id'> & {loop: boolean};

let players = new Map<number, NativePlayer>();
let lastId = 0;
const listeners = new Set<(event: PlayerStateEvent) => void>();

function emit(id: number) {
  const player = players.get(id);
  if (player != null) {
    const {loop, ...state} = player;
    listeners.forEach(listener => listener({id, ...state}));
  }
}

function change(id: number, changes: Partial<NativePlayer>) {
  const player = players.get(id);
  if (player != null) {
    Object.assign(player, changes);
    emit(id);
  }
}

// Each test starts as a new app does: with no players.
export function reset() {
  players = new Map();
}

// Changes each player of the source, as GStreamer would, and the app's state
// with it.
async function changeEach(
  source: string,
  changes: (player: NativePlayer) => Partial<NativePlayer>,
): Promise<void> {
  const ids = [...players].filter(([, player]) => player.uri === source).map(([id]) => id);
  if (ids.length === 0) {
    throw new Error(`No video player has the source ${source}`);
  }
  await act(async () => {
    ids.forEach(id => change(id, changes(players.get(id)!)));
  });
}

// Loads the source in each player of it: it's ready, with its duration and
// its size, in seconds and pixels.
export function loadVideo(
  source: string,
  {duration = 0, width = 0, height = 0}: {duration?: number; width?: number; height?: number} = {},
): Promise<void> {
  return changeEach(source, () => ({
    status: 'ready',
    error: '',
    duration,
    naturalWidth: width,
    naturalHeight: height,
  }));
}

// Moves each player of the source that plays forward by the seconds: to its
// end, where it ends, or starts again if it loops.
export function advanceVideo(source: string, seconds: number): Promise<void> {
  return changeEach(source, player => {
    if (!player.playing || player.status !== 'ready') {
      return {};
    }
    const time = player.currentTime + seconds;
    if (player.duration <= 0 || time < player.duration) {
      return {currentTime: time};
    }
    return player.loop
      ? {currentTime: time % player.duration}
      : {currentTime: player.duration, playing: false, ended: true};
  });
}

// Fails each player of the source, with GStreamer's message.
export function failVideo(source: string, error: string): Promise<void> {
  return changeEach(source, () => ({status: 'error', error, playing: false}));
}

export default {
  createPlayer() {
    lastId += 1;
    players.set(lastId, {
      uri: '',
      status: 'idle',
      error: '',
      playing: false,
      ended: false,
      naturalWidth: 0,
      naturalHeight: 0,
      currentTime: 0,
      duration: 0,
      loop: false,
    });
    return lastId;
  },
  release(id) {
    players.delete(id);
  },
  setSource(id, uri) {
    change(id, {
      uri,
      status: uri === '' ? 'idle' : 'loading',
      error: '',
      ended: false,
      currentTime: 0,
      duration: 0,
      naturalWidth: 0,
      naturalHeight: 0,
    });
  },
  play(id) {
    const player = players.get(id);
    change(id, player?.ended ? {playing: true, ended: false, currentTime: 0} : {playing: true});
  },
  pause(id) {
    change(id, {playing: false});
  },
  seek(id, seconds) {
    const player = players.get(id);
    if (player != null) {
      const time = Math.max(0, player.duration > 0 ? Math.min(seconds, player.duration) : seconds);
      change(id, {currentTime: time, ended: false});
    }
  },
  setLoop(id, loop) {
    const player = players.get(id);
    if (player != null) {
      player.loop = loop;
    }
  },
  setMuted() {},
  setVolume() {},
  setPlaybackRate() {},
  setTimeUpdateInterval() {},
  onState(listener: (event: PlayerStateEvent) => void) {
    listeners.add(listener);
    return {remove: () => listeners.delete(listener)};
  },
} as Spec;
