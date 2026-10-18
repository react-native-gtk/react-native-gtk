#pragma once

#include "mounting/ComponentView.h"

#include <react/renderer/components/image/ImageShadowNode.h>
#include <react/renderer/imagemanager/GtkImageLoader.h>
#include <react/renderer/mounting/ShadowView.h>

#include <memory>

namespace rngtk {

using namespace facebook::react;

// Drives the view of an Image component, as iOS's RCTImageComponentView
// does: follows the image request in its state, shows the image, and sends
// onLoadStart, onProgress, onLoad, onError and onLoadEnd. Main thread only.
class ImageComponentView
    : public ComponentView,
      public std::enable_shared_from_this<ImageComponentView> {
 public:
  explicit ImageComponentView(RngtkView* view);
  ~ImageComponentView() override;

  void update(const ShadowView& shadowView) override;

 private:
  class Observer;

  void subscribe(std::shared_ptr<const ImageShadowNode::ConcreteState> state);
  void unsubscribe();

  // From the image request, through the observer.
  void onProgress(double progress, int64_t loaded, int64_t total);
  void onImage(GtkImageLoader::Texture texture);
  void onFailure(const ImageErrorInfo& error);

  void updateViewImage();

  std::shared_ptr<const ImageProps> props_;
  std::shared_ptr<const ImageEventEmitter> eventEmitter_;
  LayoutMetrics layoutMetrics_;
  std::shared_ptr<const ImageShadowNode::ConcreteState> state_;
  // Observes the current request; responses from others are ignored.
  std::shared_ptr<Observer> observer_;
  GtkImageLoader::Texture texture_;
};

} // namespace rngtk
