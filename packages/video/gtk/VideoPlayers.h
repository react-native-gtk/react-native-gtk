#pragma once

#include "VideoPlayer.h"

#include <memory>
#include <unordered_map>
#include <unordered_set>
#include <vector>

namespace rngtk::video {

// What shows a player's frames: a VideoView.
class VideoOutput {
 public:
  virtual ~VideoOutput() = default;

  // The player's frames, or null for none, as it has none yet, or none
  // since it failed, or it is released.
  virtual void showFrames(GdkPaintable* frames) = 0;
};

// The players by their IDs, which JavaScript creates and releases through
// VideoPlayerModule, and the outputs that show each. An output may show a
// player before it is created, as a view's mount can come first, or after it
// is released, and shows its frames while it lives. The screen stays on while
// a video plays with its sound, as one someone watches does, unlike a muted
// animation. Main thread only.
class VideoPlayers {
 public:
  static VideoPlayers& shared();

  // Creates the player `id`, which calls `callbacks` but their onFrames.
  void create(int id, VideoPlayer::Callbacks callbacks);
  void release(int id);
  // Releases every player, and waits until they have stopped, as the app
  // ends.
  void releaseAll();
  // The player `id`, or null if it doesn't live.
  VideoPlayer* find(int id) const;

  // `output` shows the player `id`'s frames, until disconnect.
  void connect(int id, VideoOutput* output);
  void disconnect(int id, VideoOutput* output);

 private:
  struct Entry {
    std::unique_ptr<VideoPlayer> player;
    std::vector<VideoOutput*> outputs;
  };

  void showFrames(const Entry& entry);
  // Forgets the entry `id` once it has no player and no outputs.
  void forgetIfUnused(int id);
  // Whether the player `id` plays a video with its sound, which keeps the
  // screen on.
  void setPlayingVideo(int id, bool playing);

  std::unordered_map<int, Entry> entries_;
  // The players that play a video with its sound.
  std::unordered_set<int> playingVideo_;
  // The application's inhibition of the screen's idling, while they play.
  guint inhibitCookie_ = 0;
};

} // namespace rngtk::video
