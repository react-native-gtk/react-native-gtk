import {Button} from '@react-native-gtk/gtk/components';
import {useVideoPlayer, useVideoPlayerState, VideoView} from '@react-native-gtk/video';
import {advanceVideo, failVideo, loadVideo} from '@react-native-gtk/video/jest';
import {render, screen, userEvent} from '@testing-library/react-native';
import {Text} from 'react-native';

const SOURCE = 'https://example.com/video.webm';

function Player() {
  const player = useVideoPlayer(SOURCE);
  const {status, playing, ended, currentTime, error} = useVideoPlayerState(player);
  return (
    <>
      <VideoView player={player} />
      <Text>{`${status} ${playing ? 'playing' : 'paused'} ${ended ? 'ended ' : ''}${currentTime}`}</Text>
      {error != null && <Text>{error}</Text>}
      <Button
        title={playing ? 'Pause' : 'Play'}
        onPress={() => (playing ? player.pause() : player.play())}
      />
    </>
  );
}

test('loads and plays only as the test moves it forward', async () => {
  await render(<Player />);
  expect(screen.getByText('loading paused 0')).toBeOnTheScreen();

  await loadVideo(SOURCE, {duration: 10, width: 1280, height: 720});
  await userEvent.press(screen.getByRole('button', {name: 'Play'}));
  expect(screen.getByText('ready playing 0')).toBeOnTheScreen();

  await advanceVideo(SOURCE, 4);
  expect(screen.getByText('ready playing 4')).toBeOnTheScreen();
  await advanceVideo(SOURCE, 10);
  expect(screen.getByText('ready paused ended 10')).toBeOnTheScreen();
});

test('fails as GStreamer says', async () => {
  await render(<Player />);
  await failVideo(SOURCE, 'Resource not found.');
  expect(screen.getByText('Resource not found.')).toBeOnTheScreen();
});
