#include "AvatarComponentView.h"

#include <rngtk/MainThread.h>

namespace rngtk::adwaita {

using namespace facebook::react;

// Passes a request's picture, from any thread, to the component view on the
// main thread.
class AvatarComponentView::Observer
    : public ImageResponseObserver,
      public std::enable_shared_from_this<AvatarComponentView::Observer> {
 public:
  explicit Observer(std::weak_ptr<AvatarComponentView> view)
      : view_(std::move(view)) {}

  void didReceiveProgress(
      float /*progress*/,
      int64_t /*loaded*/,
      int64_t /*total*/) const override {}

  void didReceiveImage(const ImageResponse& imageResponse) const override {
    runOnMainThread([view = view_,
                     self = shared_from_this(),
                     texture = std::static_pointer_cast<GdkTexture>(
                         imageResponse.getImage())] {
      auto strongView = view.lock();
      if (strongView && strongView->observer_ == self) {
        strongView->onImage(texture);
      }
    });
  }

  // It goes on showing its initials or its icon.
  void didReceiveFailure(const ImageLoadError& /*error*/) const override {}

 private:
  std::weak_ptr<AvatarComponentView> view_;
};

Size AvatarComponentView::naturalSize() {
  GtkWidget* avatar =
      g_object_ref_sink(adw_avatar_new(AdwAvatarProps{}.size, nullptr, FALSE));
  int width = 0;
  int height = 0;
  gtk_widget_measure(
      avatar,
      GTK_ORIENTATION_HORIZONTAL,
      -1,
      nullptr,
      &width,
      nullptr,
      nullptr);
  gtk_widget_measure(
      avatar,
      GTK_ORIENTATION_VERTICAL,
      width,
      nullptr,
      &height,
      nullptr,
      nullptr);
  g_object_unref(avatar);
  return {
      .width = static_cast<Float>(width), .height = static_cast<Float>(height)};
}

AvatarComponentView::AvatarComponentView(
    RngtkView* view,
    std::shared_ptr<const ImageManager> imageManager)
    : ComponentView(view),
      imageManager_(std::move(imageManager)),
      avatar_(
          ADW_AVATAR(adw_avatar_new(AdwAvatarProps{}.size, nullptr, FALSE))) {
  setViewNativeChild(view_, GTK_WIDGET(avatar_));
}

AvatarComponentView::~AvatarComponentView() {
  stopLoading();
  setViewNativeChild(view_, nullptr);
}

GtkAccessible* AvatarComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(avatar_);
}

void AvatarComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& oldProps) {
  const auto& newProps = static_cast<const AdwAvatarProps&>(*props);
  adw_avatar_set_size(avatar_, newProps.size);
  adw_avatar_set_text(avatar_, newProps.text.c_str());
  adw_avatar_set_show_initials(avatar_, newProps.showInitials);
  adw_avatar_set_icon_name(
      avatar_, newProps.iconName.empty() ? nullptr : newProps.iconName.c_str());
  const auto* previousProps =
      static_cast<const AdwAvatarProps*>(oldProps.get());
  if (previousProps == nullptr || newProps.image != previousProps->image) {
    loadImage(newProps.image);
  }
}

void AvatarComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void AvatarComponentView::loadImage(const ImageSource& source) {
  stopLoading();
  adw_avatar_set_custom_image(avatar_, nullptr);
  if (source.type == ImageSource::Type::Invalid || source.uri.empty()) {
    return;
  }
  // The GTK platform's image manager loads alike for every surface.
  request_.emplace(imageManager_->requestImage(source, SurfaceId{}));
  observer_ = std::make_shared<Observer>(weak_from_this());
  request_->getObserverCoordinator().addObserver(observer_);
}

void AvatarComponentView::stopLoading() {
  if (request_ && observer_) {
    request_->getObserverCoordinator().removeObserver(observer_);
  }
  observer_.reset();
  request_.reset();
}

void AvatarComponentView::onImage(const std::shared_ptr<GdkTexture>& texture) {
  adw_avatar_set_custom_image(
      avatar_, texture ? GDK_PAINTABLE(texture.get()) : nullptr);
}

} // namespace rngtk::adwaita
