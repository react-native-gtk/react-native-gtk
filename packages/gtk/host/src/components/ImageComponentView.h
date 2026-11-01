#pragma once

#include <rngtk/ComponentView.h>

#include <react/renderer/components/image/ImageEventEmitter.h>
#include <react/renderer/components/image/ImageShadowNode.h>
#include <react/renderer/imagemanager/GtkImageLoader.h>

#include <memory>

namespace rngtk {

// Drives the view of an Image component, as iOS's RCTImageComponentView
// does: follows the image request in its state, shows the image, and sends
// onLoadStart, onProgress, onLoad, onError and onLoadEnd. Main thread only.
class ImageComponentView
    : public ComponentView,
      public std::enable_shared_from_this<ImageComponentView> {
 public:
  explicit ImageComponentView(RngtkView* view);
  ~ImageComponentView() override;

  // An image, once it is accessible or labeled, as alt makes it. Otherwise
  // assistive technologies skip it, as decoration.
  GtkAccessibleRole accessibleRole() const override;
  void themeColorsChanged() override {
    gtk_widget_queue_draw(GTK_WIDGET(view_));
  }

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;
  // Draws the image again with the current props, state and layout.
  void finalizeUpdates(UpdateMask updateMask) override;
  // Draws the image in the content box, as resizeMode says, clipped inside
  // the border.
  void snapshotContent(GtkSnapshot* snapshot, const GskRoundedRect& paddingBox)
      override;

 private:
  class Observer;

  void subscribe(
      std::shared_ptr<const facebook::react::ImageShadowNode::ConcreteState>
          state);
  void unsubscribe();

  // From the image request, through the observer.
  void onProgress(double progress, int64_t loaded, int64_t total);
  void onImage(facebook::react::GtkImageLoader::Texture texture);
  void onFailure(const facebook::react::ImageErrorInfo& error);

  // The state whose request the view follows.
  std::shared_ptr<const facebook::react::ImageShadowNode::ConcreteState> state_;
  // Observes the current request; responses from others are ignored.
  std::shared_ptr<Observer> observer_;
  facebook::react::GtkImageLoader::Texture texture_;
};

} // namespace rngtk
