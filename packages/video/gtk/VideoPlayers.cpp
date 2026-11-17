#include "VideoPlayers.h"

#include <rngtk/ActiveWindow.h>

#include <utility>

namespace rngtk::video {

VideoPlayers& VideoPlayers::shared() {
  static VideoPlayers players;
  return players;
}

void VideoPlayers::create(int id, VideoPlayer::Callbacks callbacks) {
  callbacks.onState = [this, id, onState = std::move(callbacks.onState)](
                          const VideoPlayerState& state) {
    setPlayingVideo(
        id,
        state.status == VideoPlayerState::Status::Ready && state.playing &&
            !state.muted && state.naturalWidth > 0);
    onState(state);
  };
  callbacks.onFrames = [this, id] { showFrames(entries_.at(id)); };
  auto& entry = entries_[id];
  entry.player = std::make_unique<VideoPlayer>(std::move(callbacks));
}

void VideoPlayers::release(int id) {
  auto found = entries_.find(id);
  if (found == entries_.end()) {
    return;
  }
  found->second.player.reset();
  setPlayingVideo(id, false);
  showFrames(found->second);
  forgetIfUnused(id);
}

void VideoPlayers::releaseAll() {
  std::vector<int> ids;
  for (const auto& [id, entry] : entries_) {
    if (entry.player != nullptr) {
      ids.push_back(id);
    }
  }
  for (int id : ids) {
    release(id);
  }
  VideoPlayer::waitUntilStopped();
}

VideoPlayer* VideoPlayers::find(int id) const {
  auto found = entries_.find(id);
  return found != entries_.end() ? found->second.player.get() : nullptr;
}

void VideoPlayers::connect(int id, VideoOutput* output) {
  auto& entry = entries_[id];
  entry.outputs.push_back(output);
  output->showFrames(
      entry.player != nullptr ? entry.player->frames() : nullptr);
}

void VideoPlayers::disconnect(int id, VideoOutput* output) {
  auto found = entries_.find(id);
  if (found == entries_.end()) {
    return;
  }
  std::erase(found->second.outputs, output);
  output->showFrames(nullptr);
  forgetIfUnused(id);
}

void VideoPlayers::showFrames(const Entry& entry) {
  GdkPaintable* frames =
      entry.player != nullptr ? entry.player->frames() : nullptr;
  for (VideoOutput* output : entry.outputs) {
    output->showFrames(frames);
  }
}

void VideoPlayers::forgetIfUnused(int id) {
  auto found = entries_.find(id);
  if (found != entries_.end() && found->second.player == nullptr &&
      found->second.outputs.empty()) {
    entries_.erase(found);
  }
}

void VideoPlayers::setPlayingVideo(int id, bool playing) {
  if (playing) {
    playingVideo_.insert(id);
  } else {
    playingVideo_.erase(id);
  }
  auto* application = GTK_APPLICATION(g_application_get_default());
  if (!playingVideo_.empty() && inhibitCookie_ == 0) {
    inhibitCookie_ = gtk_application_inhibit(
        application,
        activeAppWindow(),
        GTK_APPLICATION_INHIBIT_IDLE,
        "Playing a video");
  } else if (playingVideo_.empty() && inhibitCookie_ != 0) {
    gtk_application_uninhibit(application, std::exchange(inhibitCookie_, 0));
  }
}

} // namespace rngtk::video
