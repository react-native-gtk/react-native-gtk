import {
  createVideoPlayer,
  useVideoPlayer,
  useVideoPlayerState,
  VideoView,
  type VideoPlayer,
  type VideoPlayerListener,
  type VideoSource,
} from '@react-native-gtk/video';
import {Activity, StrictMode, useEffect, useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {useLogWhenDone} from '../support/useLogWhenDone';

// The Videos screen's 2 second clip, and a 1 second tone, a sound alone.
const clip = require('../assets/ball.webm');
const tone = require('../assets/tone.webm');
const SERVER = 'http://127.0.0.1:47613';

// What players do, a line each at x 24, y 24, once they have: one from the
// network, sent without a length, so it can't seek, and one from there that
// loops, one whose source comes after it mounts, one played again after its
// end, one hidden in an Activity once it has ended and shown and played
// again, one of a sound alone, one played again after it failed, one asked to
// seek past its ends, one asked three seeks at once, one at twice the rate,
// one without time updates, one released, one that seeks and is hidden in an
// Activity and shown again, and one in Strict Mode, whose view, 160 by 90 at
// x 24, y 340, shows its last frame.
// Logs "Video playback: done" once every line is there.
export default function VideoPlayback() {
  const [hidden, setHidden] = useShownAgain();
  const [endedHidden, setEndedHidden] = useShownAgain();
  const [resumed, setResumed] = useState('');
  const [resumedEnded, setResumedEnded] = useState('');
  const [strict, setStrict] = useState('');
  const lines = [
    useNetwork(),
    useNetworkLoop(),
    useReplace(),
    useRestart(),
    resumedEnded,
    useSound(),
    useRetry(),
    useClamp(),
    useCoalesce(),
    useRate(),
    useQuiet(),
    useReleased(),
    resumed,
    strict,
  ];
  useLogWhenDone(
    'Video playback: done',
    lines.every(line => line !== ''),
  );

  return (
    <View style={styles.screen}>
      <Text style={styles.lines}>{lines.join('\n')}</Text>
      <Activity mode={hidden ? 'hidden' : 'visible'}>
        <HiddenPlayer onSeeked={() => setHidden(true)} onResumed={setResumed} />
      </Activity>
      <Activity mode={endedHidden ? 'hidden' : 'visible'}>
        <HiddenEndedPlayer onEnded={() => setEndedHidden(true)} onResumed={setResumedEnded} />
      </Activity>
      <StrictMode>
        <StrictPlayer onEnd={() => setStrict('strict: played to its end')} />
      </StrictMode>
    </View>
  );
}

// Whether an Activity hides what it holds, which shows again as soon as it
// has been hidden.
function useShownAgain(): [boolean, (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (hidden) {
      setHidden(false);
    }
  }, [hidden]);
  return [hidden, setHidden];
}

function useNetwork(): string {
  const player = useVideoPlayer(`${SERVER}/ball.webm`, created => {
    created.muted = true;
    created.play();
  });
  const [result, setResult] = useState('');
  useEnd(player, () => {
    const {currentTime, duration} = player.state;
    setResult(
      `network: played to ${currentTime.toFixed(1)}s, of a length ` +
        (duration > 0 ? `of ${duration.toFixed(1)}s` : 'it never said'),
    );
  });
  return result;
}

function useNetworkLoop(): string {
  const player = useVideoPlayer(`${SERVER}/ball.webm`, created => {
    created.muted = true;
    created.loop = true;
    created.play();
  });
  // Its statuses once it has started again, which it does without loading
  // again.
  const statuses = useStatuses(player);
  const [looped, setLooped] = useState<string | null>(null);
  useListener(player, (state, previous) => {
    if (state.currentTime < previous.currentTime && looped == null) {
      setLooped(`${statuses.join(', ')}, ${state.playing ? 'playing' : 'paused'}`);
    }
  });
  return looped != null ? `network loop: started again, ${looped}` : '';
}

// The statuses `player` has gone through.
function useStatuses(player: VideoPlayer): string[] {
  const [statuses, setStatuses] = useState(() => [player.state.status]);
  useListener(player, (state, previous) => {
    if (state.status !== previous.status) {
      setStatuses(list => [...list, state.status]);
    }
  });
  return statuses;
}

function useReplace(): string {
  const [source, setSource] = useState<VideoSource>(null);
  const player = useVideoPlayer(source);
  const statuses = useStatuses(player);
  useEffect(() => setSource(clip), []);
  return statuses.at(-1) === 'ready' ? `replace: ${statuses.join(', ')}` : '';
}

function useRestart(): string {
  const player = useVideoPlayer(clip, created => {
    created.muted = true;
    created.play();
  });
  const [ends, setEnds] = useState(0);
  // Whether its state said it played as soon as play() returned.
  const playedAtOnce = useRef(false);
  useEnd(player, () => setEnds(count => count + 1));
  useEffect(() => {
    if (ends === 1) {
      player.play();
      playedAtOnce.current = player.state.playing;
    }
  }, [ends, player]);
  return ends === 2
    ? `restart: ended twice, ${playedAtOnce.current ? 'playing at once' : 'playing later'}`
    : '';
}

function useSound(): string {
  const player = useVideoPlayer(tone, created => {
    created.muted = true;
    created.play();
  });
  const [result, setResult] = useState('');
  useEnd(player, () => {
    const {duration, naturalSize} = player.state;
    setResult(
      `sound: played its ${duration.toFixed(1)}s, ${naturalSize.width}x${naturalSize.height}`,
    );
  });
  return result;
}

function useRetry(): string {
  const player = useVideoPlayer('/nonexistent/video.webm', created => created.play());
  const statuses = useStatuses(player);
  const failures = statuses.filter(status => status === 'error').length;
  useEffect(() => {
    if (failures === 1) {
      player.play();
    }
  }, [failures, player]);
  return failures === 2
    ? `retry: ${statuses.join(', ')}, ${player.state.playing ? 'playing' : 'paused'}`
    : '';
}

// Where `player` moves to: `onReady` seeks once it's ready, and `onTime`
// at each time it reaches.
function useTimes(
  player: VideoPlayer,
  onReady: () => void,
  onTime: (seconds: number) => void = () => {},
): string[] {
  const [times, setTimes] = useState<string[]>([]);
  useListener(player, (state, previous) => {
    if (state.status === 'ready' && previous.status !== 'ready') {
      onReady();
    } else if (state.currentTime !== previous.currentTime) {
      setTimes(list => [...list, `${state.currentTime.toFixed(1)}s`]);
      onTime(state.currentTime);
    }
  });
  return times;
}

function useClamp(): string {
  const player = useVideoPlayer(clip);
  const times = useTimes(
    player,
    () => player.seek(99),
    seconds => seconds > 1.9 && player.seek(-5),
  );
  return times.length === 2 ? `clamp: ${times.join(', then ')}` : '';
}

function useCoalesce(): string {
  const player = useVideoPlayer(clip);
  const times = useTimes(player, () => {
    player.seek(0.5);
    player.seek(1);
    player.seek(1.5);
  });
  return times.at(-1) === '1.5s' ? `coalesce: ${times.join(', ')}` : '';
}

function useRate(): string {
  const player = useVideoPlayer(clip, created => {
    created.muted = true;
    created.playbackRate = 2;
    created.play();
  });
  const readyAt = useRef(0);
  const [result, setResult] = useState('');
  useListener(player, (state, previous) => {
    if (state.status === 'ready' && previous.status !== 'ready') {
      readyAt.current = Date.now();
    }
  });
  useEnd(player, () => {
    const elapsed = Date.now() - readyAt.current;
    setResult(elapsed < 1500 ? 'rate: twice as fast' : `rate: ended after ${elapsed} ms`);
  });
  return result;
}

function useQuiet(): string {
  const player = useVideoPlayer(clip, created => {
    created.muted = true;
    created.timeUpdateInterval = 0;
    created.play();
  });
  const times = useRef<string[]>([]);
  const [result, setResult] = useState('');
  useListener(player, (state, previous) => {
    if (state.currentTime !== previous.currentTime) {
      times.current.push(`${state.currentTime.toFixed(1)}s`);
    }
  });
  // As it loads, where it may have played a little, and at its end, rather
  // than each 250 ms.
  useEnd(player, () =>
    setResult(
      times.current.length <= 2
        ? 'quiet: no time updates while it played'
        : `quiet: times ${times.current.join(', ')}`,
    ),
  );
  return result;
}

function useReleased(): string {
  const [result, setResult] = useState('');
  useEffect(() => {
    const player = createVideoPlayer(clip);
    player.muted = true;
    player.play();
    const subscription = player.addListener('change', state => {
      if (state.status === 'ready') {
        player.release();
      } else if (state.status === 'idle') {
        setResult(`released: idle, ${state.playing ? 'playing' : 'paused'}`);
      }
    });
    return () => {
      subscription.remove();
      player.release();
    };
  }, []);
  return result;
}

// A player that seeks once it's ready, then, once its Activity has hidden and
// shown it again, says where it is.
function HiddenPlayer({
  onSeeked,
  onResumed,
}: {
  onSeeked: () => void;
  onResumed: (line: string) => void;
}) {
  const player = useVideoPlayer(clip);
  const seeked = useRef(false);
  useListener(player, (state, previous) => {
    if (state.status !== 'ready') {
      return;
    }
    if (previous.status !== 'ready' && !seeked.current) {
      player.seek(1.5);
    } else if (state.currentTime !== previous.currentTime && !seeked.current) {
      seeked.current = true;
      onSeeked();
    } else if (state.currentTime !== previous.currentTime) {
      onResumed(`hidden: at ${state.currentTime.toFixed(1)}s again`);
    }
  });
  return null;
}

// A player that plays to its end, then, once its Activity has hidden and
// shown it again, plays again and says whether it played its middle, as it
// does from its start.
function HiddenEndedPlayer({
  onEnded,
  onResumed,
}: {
  onEnded: () => void;
  onResumed: (line: string) => void;
}) {
  const player = useVideoPlayer(clip, created => {
    created.muted = true;
    created.play();
  });
  const ends = useRef(0);
  const playedMiddle = useRef(false);
  useListener(player, (state, previous) => {
    if (ends.current === 1 && state.status === 'ready' && previous.status !== 'ready') {
      player.play();
    } else if (ends.current === 1 && state.currentTime > 0.5 && state.currentTime < 1.5) {
      playedMiddle.current = true;
    }
  });
  useEnd(player, () => {
    ends.current += 1;
    if (ends.current === 1) {
      onEnded();
    } else {
      onResumed(
        playedMiddle.current
          ? 'hidden at its end: played again from its start'
          : 'hidden at its end: ended again at once',
      );
    }
  });
  return null;
}

function StrictPlayer({onEnd}: {onEnd: () => void}) {
  const player = useVideoPlayer(clip, created => {
    created.muted = true;
    created.play();
  });
  useEnd(player, onEnd);
  return <VideoView player={player} style={styles.clip} />;
}

// Calls the latest `listener` as `player`'s state changes.
function useListener(player: VideoPlayer, listener: VideoPlayerListener) {
  const latest = useRef(listener);
  latest.current = listener;
  useEffect(() => {
    const subscription = player.addListener('change', (state, previous) =>
      latest.current(state, previous),
    );
    return () => subscription.remove();
  }, [player]);
}

// Calls the latest `onEnd` as `player` plays to its end.
function useEnd(player: VideoPlayer, onEnd: () => void) {
  useListener(player, (state, previous) => {
    if (state.ended && !previous.ended) {
      onEnd();
    }
  });
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  lines: {position: 'absolute', left: 24, top: 24},
  clip: {position: 'absolute', left: 24, top: 340, width: 160, height: 90, backgroundColor: '#ccc'},
});
