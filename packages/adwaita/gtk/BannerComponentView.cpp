#include "BannerComponentView.h"

namespace rngtk::adwaita {

using namespace facebook::react;

BannerComponentView::BannerComponentView(RngtkView* view)
    : ComponentView(view), banner_(ADW_BANNER(adw_banner_new(""))) {
  // Its title is the app's text, not Pango markup.
  adw_banner_set_use_markup(banner_, FALSE);
  g_signal_connect(
      banner_, "button-clicked", G_CALLBACK(onButtonClicked), this);
  setViewNativeChild(view_, GTK_WIDGET(banner_));
}

BannerComponentView::~BannerComponentView() {
  g_signal_handlers_disconnect_by_data(banner_, this);
  setViewNativeChild(view_, nullptr);
}

GtkAccessible* BannerComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(banner_);
}

void BannerComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwBannerProps&>(*props);
  adw_banner_set_title(banner_, newProps.title.c_str());
  adw_banner_set_button_label(banner_, newProps.buttonLabel.c_str());
  // A banner that is not mapped yet, as a new one, shows or hides at once.
  adw_banner_set_revealed(banner_, newProps.revealed);
}

void BannerComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void BannerComponentView::onButtonClicked(
    AdwBanner* /*banner*/,
    gpointer self) {
  auto* bannerView = static_cast<BannerComponentView*>(self);
  if (const auto* emitter =
          bannerView->eventEmitterAs<AdwBannerEventEmitter>()) {
    emitter->onButtonPress({});
  }
}

} // namespace rngtk::adwaita
