#pragma once

#include <RNGtkVideoSpec/RNGtkVideoSpecJSI.h>

#include <functional>
#include <memory>
#include <string>
#include <unordered_set>

namespace facebook::react {

using PlayerStateEvent = NativeVideoPlayerPlayerStateEvent<
    int,
    std::string,
    std::string,
    std::string,
    bool,
    bool,
    int,
    int,
    double,
    double>;

template <>
struct Bridging<PlayerStateEvent>
    : NativeVideoPlayerPlayerStateEventBridging<PlayerStateEvent> {};

} // namespace facebook::react

namespace rngtk::video {

class VideoPlayer;

// src/NativeVideoPlayer.ts: the players JavaScript creates, which
// VideoPlayers keeps on the main thread, where each call goes, and their
// events, which go on to the JavaScript thread. The players the module
// created and hasn't released are released with it, as the React instance
// ends.
class VideoPlayerModule
    : public facebook::react::NativeVideoPlayerCxxSpec<VideoPlayerModule> {
 public:
  explicit VideoPlayerModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker);
  ~VideoPlayerModule() override;

  int createPlayer(facebook::jsi::Runtime& rt);
  void release(facebook::jsi::Runtime& rt, int id);
  void setSource(facebook::jsi::Runtime& rt, int id, const std::string& uri);
  void play(facebook::jsi::Runtime& rt, int id);
  void pause(facebook::jsi::Runtime& rt, int id);
  void seek(facebook::jsi::Runtime& rt, int id, double seconds);
  void setLoop(facebook::jsi::Runtime& rt, int id, bool loop);
  void setMuted(facebook::jsi::Runtime& rt, int id, bool muted);
  void setVolume(facebook::jsi::Runtime& rt, int id, double volume);
  void setPlaybackRate(facebook::jsi::Runtime& rt, int id, double rate);
  void
  setTimeUpdateInterval(facebook::jsi::Runtime& rt, int id, int milliseconds);

 private:
  // Runs `method` with the player `id` on the main thread, if it lives.
  void withPlayer(int id, std::function<void(VideoPlayer&)> method);

  // The players it created and hasn't released. JavaScript thread only.
  std::unordered_set<int> ids_;
};

} // namespace rngtk::video
