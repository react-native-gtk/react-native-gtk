#pragma once

#include <adwaita.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <react/renderer/imagemanager/ImageManager.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <memory>
#include <optional>

namespace rngtk::adwaita {

inline constexpr char AvatarComponentName[] = "AdwAvatar";

// An Avatar measures as its AdwAvatar, at its size.
using AvatarShadowNode = SizedByGtkLeafShadowNode<
    AvatarComponentName,
    facebook::react::AdwAvatarProps,
    facebook::react::AdwAvatarEventEmitter>;

using AvatarComponentDescriptor =
    SizedByGtkComponentDescriptor<AvatarShadowNode>;

// Shows an Avatar as an AdwAvatar, with its picture, which React Native's
// image manager loads, as it loads an Image's, once it has loaded.
class AvatarComponentView
    : public ComponentView,
      public std::enable_shared_from_this<AvatarComponentView> {
 public:
  // The natural size of an AdwAvatar of the default size out of any window,
  // which Avatars take until GTK has measured their own. Call on the main
  // thread.
  static facebook::react::Size naturalSize();

  AvatarComponentView(
      RngtkView* view,
      std::shared_ptr<const facebook::react::ImageManager> imageManager);
  ~AvatarComponentView() override;

  // The AdwAvatar, which describes itself as an image named by its text.
  GtkAccessible* accessibilityElement() const override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  class Observer;

  // Loads `source`, or shows no picture for an invalid one.
  void loadImage(const facebook::react::ImageSource& source);
  void stopLoading();
  // From the image request, through the observer.
  void onImage(const std::shared_ptr<GdkTexture>& texture);

  const std::shared_ptr<const facebook::react::ImageManager> imageManager_;
  AdwAvatar* const avatar_;
  // The picture's request, which cancels its load as it goes, and what
  // observes it; responses from others are ignored.
  std::optional<facebook::react::ImageRequest> request_;
  std::shared_ptr<Observer> observer_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
