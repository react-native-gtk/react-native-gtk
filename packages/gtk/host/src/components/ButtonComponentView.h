#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/view/ViewEventEmitter.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/graphics/Color.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <string>

namespace rngtk {

// GTK's own component: `packages/gtk/button`'s spec, which is also what Button
// from `react-native` shows, and which React Native's specs have no counterpart
// for: its Button is JavaScript on other platforms.
class ButtonProps final : public facebook::react::ViewProps {
 public:
  ButtonProps() = default;
  ButtonProps(
      const facebook::react::PropsParserContext& context,
      const ButtonProps& sourceProps,
      const facebook::react::RawProps& rawProps);

  std::string title;
  std::string iconName;
  std::string appearance;
  std::string shape;
  facebook::react::SharedColor color;
  bool disabled{false};
};

class ButtonEventEmitter final : public facebook::react::ViewEventEmitter {
 public:
  using facebook::react::ViewEventEmitter::ViewEventEmitter;

  void onPress() const;
};

extern const char ButtonComponentName[];

using ButtonShadowNode = SizedByGtkLeafShadowNode<
    ButtonComponentName,
    ButtonProps,
    ButtonEventEmitter>;
using ButtonComponentDescriptor =
    SizedByGtkComponentDescriptor<ButtonShadowNode>;

// Drives a GtkButton: its title, icon, style and color from the props, and its
// clicks as onPress. GTK sizes the view, as the button's size where it is. Main
// thread only.
class ButtonComponentView : public ComponentView {
 public:
  // The natural size of a GtkButton out of any window, which Buttons take until
  // GTK has measured their own. Call on the main thread.
  static facebook::react::Size naturalSize();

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
  void updateContent(const ButtonProps& props);

  GtkWidget* button_;
  // The theme's style classes it has for its appearance and its shape, if
  // any.
  const char* appearanceClass_{nullptr};
  const char* shapeClass_{nullptr};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk
