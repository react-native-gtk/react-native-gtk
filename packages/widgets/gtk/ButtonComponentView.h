#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::widgets {

// GTK's own component: `packages/gtk/components/button`'s spec, which React
// Native's specs have no counterpart for: its Button is JavaScript on other
// platforms, and GTK has none.
inline constexpr char ButtonComponentName[] = "GtkButton";

using ButtonShadowNode = SizedByGtkLeafShadowNode<
    ButtonComponentName,
    facebook::react::GtkButtonProps,
    facebook::react::GtkButtonEventEmitter>;
using ButtonComponentDescriptor =
    SizedByGtkComponentDescriptor<ButtonShadowNode>;

// Drives a GtkButton: its title, icon, style and color from the props, and its
// clicks as onPress. GTK sizes the view, as the button's size where it is. Main
// thread only.
class ButtonComponentView : public ComponentView {
 public:
  explicit ButtonComponentView(RngtkView* view);
  ~ButtonComponentView() override;

  // The GtkButton, which describes its role and name.
  GtkAccessible* accessibilityElement() const override;
  void themeColorsChanged() override {
    updateProps(props_, props_);
  }

  // From the GtkButton.
  void onClicked();

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  void updateContent(const facebook::react::GtkButtonProps& props);

  GtkWidget* button_;
  // The theme's style classes it has for its appearance and its shape, if
  // any.
  const char* appearanceClass_{nullptr};
  const char* shapeClass_{nullptr};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::widgets
