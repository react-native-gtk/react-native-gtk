#include "components/ImageComponentView.h"

#include "MainThread.h"
#include "mounting/ViewPropsConversions.h"

#include <cstdlib>
#include <string>

namespace rngtk {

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
  const float scale = std::strtof(uri.c_str() + at + 1, &end);
  return scale > 0 && *end == 'x' ? scale : 1;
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
  updateViewImage();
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
  updateViewImage();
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
  updateViewImage();
  if (const auto* emitter = eventEmitterAs<ImageEventEmitter>()) {
    emitter->onError(error);
    emitter->onLoadEnd();
  }
}

void ImageComponentView::updateViewImage() {
  ViewImage image;
  if (texture_ && props_ && state_) {
    const auto& imageProps = propsAs<ImageProps>();
    image.texture = texture_.get();
    image.scale = imageScale(state_->getData().getImageSource().uri);
    image.resizeMode = imageProps.resizeMode;
    image.insets = layoutMetrics_.contentInsets;
    if (imageProps.tintColor && *imageProps.tintColor) {
      image.tintColor = toGdkRGBA(*imageProps.tintColor, GdkRGBA{});
    }
    image.blurRadius = static_cast<float>(imageProps.blurRadius);
  }
  setViewImage(view_, image);
}

} // namespace rngtk
