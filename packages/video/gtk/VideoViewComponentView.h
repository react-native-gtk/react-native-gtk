#pragma once

#include "VideoPlayers.h"

#include <react/renderer/components/RNGtkVideoSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkVideoSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::video {

inline constexpr char VideoViewComponentName[] = "RNGtkVideoView";

// A VideoView measures as its GtkPicture: nothing until its player has
// loaded, then the video's natural size, and its height for its width at its
// aspect ratio.
using VideoViewShadowNode = SizedByGtkLeafShadowNode<
    VideoViewComponentName,
    facebook::react::RNGtkVideoViewProps,
    facebook::react::RNGtkVideoViewEventEmitter>;

using VideoViewComponentDescriptor =
    SizedByGtkComponentDescriptor<VideoViewShadowNode>;

// Shows a player's frames in a GtkPicture, and the view's background while
// it has none.
class VideoViewComponentView : public ComponentView, private VideoOutput {
 public:
  explicit VideoViewComponentView(RngtkView* view);
  ~VideoViewComponentView() override;

  // The GtkPicture, an image to assistive technologies.
  GtkAccessible* accessibilityElement() const override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  void showFrames(GdkPaintable* frames) override;

  GtkWidget* const picture_;
  // The ID of the player it shows, or 0.
  int player_ = 0;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::video
