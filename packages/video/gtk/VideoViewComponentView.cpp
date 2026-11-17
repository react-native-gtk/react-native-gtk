#include "VideoViewComponentView.h"

namespace rngtk::video {

using namespace facebook::react;

namespace {

GtkContentFit contentFitOf(RNGtkVideoViewContentFit contentFit) {
  switch (contentFit) {
    case RNGtkVideoViewContentFit::Cover:
      return GTK_CONTENT_FIT_COVER;
    case RNGtkVideoViewContentFit::Fill:
      return GTK_CONTENT_FIT_FILL;
    default:
      return GTK_CONTENT_FIT_CONTAIN;
  }
}

} // namespace

VideoViewComponentView::VideoViewComponentView(RngtkView* view)
    : ComponentView(view), picture_(gtk_picture_new()) {
  gtk_picture_set_can_shrink(GTK_PICTURE(picture_), TRUE);
  setViewNativeChild(view_, picture_);
}

VideoViewComponentView::~VideoViewComponentView() {
  if (player_ != 0) {
    VideoPlayers::shared().disconnect(player_, this);
  }
  setViewNativeChild(view_, nullptr);
}

GtkAccessible* VideoViewComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(picture_);
}

void VideoViewComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const RNGtkVideoViewProps&>(*props);
  gtk_picture_set_content_fit(
      GTK_PICTURE(picture_), contentFitOf(newProps.contentFit));
  if (newProps.player != player_) {
    if (player_ != 0) {
      VideoPlayers::shared().disconnect(player_, this);
    }
    player_ = newProps.player;
    if (player_ != 0) {
      VideoPlayers::shared().connect(player_, this);
    }
  }
}

void VideoViewComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void VideoViewComponentView::showFrames(GdkPaintable* frames) {
  gtk_picture_set_paintable(GTK_PICTURE(picture_), frames);
}

} // namespace rngtk::video
