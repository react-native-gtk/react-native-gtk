#include "components/ImageComponentView.h"

#include "mounting/ViewPropsConversions.h"
#include "runtime/MainThread.h"

#include <algorithm>
#include <cstdlib>
#include <string>

namespace rngtk {

using namespace facebook::react;

namespace {

// The pixels per logical pixel of the image at `uri`: N for a file named
// name@Nx.png, as React Native names assets for screen densities, and 1
// otherwise.
float imageScale(const std::string& uri) {
  const auto nameStart = uri.find_last_of('/') + 1;
  const auto at = uri.find('@', nameStart);
  if (at == std::string::npos) {
    return 1;
  }
  char* end = nullptr;
  // With a dot, whatever the user's locale, which GTK sets.
  const auto scale =
      static_cast<float>(g_ascii_strtod(uri.c_str() + at + 1, &end));
  return scale > 0 && *end == 'x' ? scale : 1;
}

// Where an image of `naturalSize` goes in `box`, as `resizeMode` says.
graphene_rect_t imageRect(
    ImageResizeMode resizeMode,
    const graphene_rect_t& box,
    graphene_size_t naturalSize) {
  const float widthRatio = box.size.width / naturalSize.width;
  const float heightRatio = box.size.height / naturalSize.height;
  float scale = 1;
  switch (resizeMode) {
    case ImageResizeMode::Stretch:
      return box;
    case ImageResizeMode::Repeat:
    case ImageResizeMode::None:
      return {box.origin, naturalSize};
    case ImageResizeMode::Contain:
      scale = std::min(widthRatio, heightRatio);
      break;
    case ImageResizeMode::Center:
      // Contained, but never enlarged.
      scale = std::min({widthRatio, heightRatio, 1.0F});
      break;
    case ImageResizeMode::Cover:
      scale = std::max(widthRatio, heightRatio);
      break;
  }
  const graphene_size_t size{
      naturalSize.width * scale, naturalSize.height * scale};
  return {
      {box.origin.x + (box.size.width - size.width) / 2,
       box.origin.y + (box.size.height - size.height) / 2},
      size};
}

} // namespace

// Passes a request's responses, from any thread, to the controller on the
// main thread.
class ImageComponentView::Observer
    : public ImageResponseObserver,
      public std::enable_shared_from_this<ImageComponentView::Observer> {
 public:
  explicit Observer(std::weak_ptr<ImageComponentView> controller)
      : controller_(std::move(controller)) {}

  void didReceiveProgress(float progress, int64_t loaded, int64_t total)
      const override {
    deliver([progress, loaded, total](ImageComponentView& controller) {
      controller.onProgress(progress, loaded, total);
    });
  }

  void didReceiveImage(const ImageResponse& imageResponse) const override {
    deliver([texture = std::static_pointer_cast<GdkTexture>(
                 imageResponse.getImage())](ImageComponentView& controller) {
      controller.onImage(texture);
    });
  }

  void didReceiveFailure(const ImageLoadError& error) const override {
    const auto info =
        std::static_pointer_cast<ImageErrorInfo>(error.getError());
    deliver([info = info ? *info
                         : ImageErrorInfo{}](ImageComponentView& controller) {
      controller.onFailure(info);
    });
  }

 private:
  void deliver(std::function<void(ImageComponentView&)> task) const {
    runOnMainThread([controller = controller_,
                     self = shared_from_this(),
                     task = std::move(task)] {
      auto strongController = controller.lock();
      if (strongController && strongController->observer_ == self) {
        task(*strongController);
      }
    });
  }

  std::weak_ptr<ImageComponentView> controller_;
};

ImageComponentView::ImageComponentView(RngtkView* view) : ComponentView(view) {}

ImageComponentView::~ImageComponentView() {
  unsubscribe();
}

GtkAccessibleRole ImageComponentView::accessibleRole() const {
  const auto& props = propsAs<ImageProps>();
  return props.accessible || !props.accessibilityLabel.empty()
      ? GTK_ACCESSIBLE_ROLE_IMG
      : GTK_ACCESSIBLE_ROLE_GENERIC;
}

void ImageComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  auto newState =
      std::static_pointer_cast<const ImageShadowNode::ConcreteState>(state);
  // Against the state it follows, as a moved view gets its state again.
  if (!newState || newState == state_) {
    return;
  }
  // Before subscribing, which may deliver a cached image at once.
  const auto& source = newState->getData().getImageSource();
  if (const auto* emitter = eventEmitterAs<ImageEventEmitter>();
      emitter != nullptr && source != ImageSource{} &&
      (!state_ || source != state_->getData().getImageSource())) {
    emitter->onLoadStart();
  }
  subscribe(std::move(newState));
}

void ImageComponentView::finalizeUpdates(UpdateMask /*updateMask*/) {
  gtk_widget_queue_draw(GTK_WIDGET(view_));
}

void ImageComponentView::subscribe(
    std::shared_ptr<const ImageShadowNode::ConcreteState> state) {
  unsubscribe();
  state_ = std::move(state);
  observer_ = std::make_shared<Observer>(weak_from_this());
  state_->getData().getImageRequest().getObserverCoordinator().addObserver(
      observer_);
}

void ImageComponentView::unsubscribe() {
  if (state_ && observer_) {
    state_->getData().getImageRequest().getObserverCoordinator().removeObserver(
        observer_);
  }
  observer_.reset();
}

void ImageComponentView::onProgress(
    double progress,
    int64_t loaded,
    int64_t total) {
  if (const auto* emitter = eventEmitterAs<ImageEventEmitter>()) {
    emitter->onProgress(progress, loaded, total);
  }
}

void ImageComponentView::onImage(GtkImageLoader::Texture texture) {
  texture_ = std::move(texture);
  gtk_widget_queue_draw(GTK_WIDGET(view_));
  if (const auto* emitter = eventEmitterAs<ImageEventEmitter>();
      emitter != nullptr && state_) {
    auto source = state_->getData().getImageSource();
    const float scale = imageScale(source.uri);
    source.size = {
        .width =
            static_cast<Float>(gdk_texture_get_width(texture_.get())) / scale,
        .height =
            static_cast<Float>(gdk_texture_get_height(texture_.get())) / scale};
    emitter->onLoad(source);
    emitter->onLoadEnd();
  }
}

void ImageComponentView::onFailure(const ImageErrorInfo& error) {
  texture_.reset();
  gtk_widget_queue_draw(GTK_WIDGET(view_));
  if (const auto* emitter = eventEmitterAs<ImageEventEmitter>()) {
    emitter->onError(error);
    emitter->onLoadEnd();
  }
}

void ImageComponentView::snapshotContent(
    GtkSnapshot* snapshot,
    const GskRoundedRect& paddingBox) {
  if (!texture_ || !props_ || !state_) {
    return;
  }
  const auto& imageProps = propsAs<ImageProps>();
  GdkTexture* texture = texture_.get();

  // The content box: the view inside its border and padding.
  const auto& insets = layoutMetrics_.contentInsets;
  GtkWidget* widget = GTK_WIDGET(view_);
  graphene_rect_t box;
  graphene_rect_init(
      &box,
      static_cast<float>(insets.left),
      static_cast<float>(insets.top),
      static_cast<float>(gtk_widget_get_width(widget)) -
          static_cast<float>(insets.left + insets.right),
      static_cast<float>(gtk_widget_get_height(widget)) -
          static_cast<float>(insets.top + insets.bottom));
  const int pixelWidth = gdk_texture_get_width(texture);
  const int pixelHeight = gdk_texture_get_height(texture);
  if (box.size.width <= 0 || box.size.height <= 0 || pixelWidth == 0 ||
      pixelHeight == 0) {
    return;
  }
  const float scale = imageScale(state_->getData().getImageSource().uri);
  const graphene_rect_t rect = imageRect(
      imageProps.resizeMode,
      box,
      {static_cast<float>(pixelWidth) / scale,
       static_cast<float>(pixelHeight) / scale});
  // Trilinear filtering keeps detail when the image is drawn smaller.
  const GskScalingFilter filter = rect.size.width < pixelWidth
      ? GSK_SCALING_FILTER_TRILINEAR
      : GSK_SCALING_FILTER_LINEAR;
  const bool repeats = imageProps.resizeMode == ImageResizeMode::Repeat;
  const auto blurRadius = static_cast<float>(imageProps.blurRadius);

  // Inside the border's rounded corners, as CSS clips images, and inside
  // the content box.
  gtk_snapshot_push_rounded_clip(snapshot, &paddingBox);
  gtk_snapshot_push_clip(snapshot, &box);
  if (blurRadius > 0) {
    gtk_snapshot_push_blur(snapshot, blurRadius);
  }
  if (repeats) {
    gtk_snapshot_push_repeat(snapshot, &box, &rect);
  }
  if (imageProps.tintColor && *imageProps.tintColor) {
    // The image's alpha masks the color.
    const GdkRGBA tintColor = toGdkRGBA(*imageProps.tintColor, GdkRGBA{});
    gtk_snapshot_push_mask(snapshot, GSK_MASK_MODE_ALPHA);
    gtk_snapshot_append_scaled_texture(snapshot, texture, filter, &rect);
    gtk_snapshot_pop(snapshot);
    gtk_snapshot_append_color(snapshot, &tintColor, &rect);
    gtk_snapshot_pop(snapshot);
  } else {
    gtk_snapshot_append_scaled_texture(snapshot, texture, filter, &rect);
  }
  if (repeats) {
    gtk_snapshot_pop(snapshot);
  }
  if (blurRadius > 0) {
    gtk_snapshot_pop(snapshot);
  }
  gtk_snapshot_pop(snapshot);
  gtk_snapshot_pop(snapshot);
}

} // namespace rngtk
