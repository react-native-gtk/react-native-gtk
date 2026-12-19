#pragma once

#include <adwaita.h>
#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::widgets {

inline constexpr char BannerComponentName[] = "AdwBanner";

// A Banner measures as its AdwBanner, as tall as it shows while it slides in
// or out, unless its style sizes it, or at the size GTK gives it, as a
// toolbar view's top bar.
using BannerShadowNode = SizedByGtkLeafShadowNode<
    BannerComponentName,
    facebook::react::AdwBannerProps,
    facebook::react::AdwBannerEventEmitter>;

using BannerComponentDescriptor =
    SizedByGtkComponentDescriptor<BannerShadowNode>;

// Shows a Banner as an AdwBanner: its title, as plain text, its button, and
// whether it is revealed, which libadwaita animates once it shows. A press on
// the button sends onButtonPress.
class BannerComponentView : public ComponentView {
 public:
  explicit BannerComponentView(RngtkView* view);
  ~BannerComponentView() override;

  // The AdwBanner, whose title and button describe themselves.
  GtkAccessible* accessibilityElement() const override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  static void onButtonClicked(AdwBanner* banner, gpointer self);

  AdwBanner* const banner_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::widgets
