#pragma once

#include <adwaita.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <string>

namespace rngtk::adwaita {

inline constexpr char ToggleGroupComponentName[] = "AdwToggleGroup";

// A ToggleGroup measures as its AdwToggleGroup, unless its style sizes it,
// or at the size GTK gives it, as a header bar's title widget.
using ToggleGroupShadowNode = SizedByGtkLeafShadowNode<
    ToggleGroupComponentName,
    facebook::react::AdwToggleGroupProps,
    facebook::react::AdwToggleGroupEventEmitter>;

using ToggleGroupComponentDescriptor =
    SizedByGtkComponentDescriptor<ToggleGroupShadowNode>;

// Shows a ToggleGroup as an AdwToggleGroup, with an AdwToggle for each of
// its props' toggles, and the one its props name active. When the user makes
// another one active, it sends onActiveChange, and setActive makes the
// props' toggle active again.
class ToggleGroupComponentView : public ComponentView {
 public:
  explicit ToggleGroupComponentView(RngtkView* view);
  ~ToggleGroupComponentView() override;

  // The AdwToggleGroup, whose toggles describe themselves.
  GtkAccessible* accessibilityElement() const override;
  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  void updateToggles(const facebook::react::AdwToggleGroupProps& props);
  // Makes the toggle `active_` names active, or none.
  void showActive();

  static void
  onActiveChanged(GObject* group, GParamSpec* property, gpointer self);

  AdwToggleGroup* const group_;
  std::string active_;
  // Whether it is changing the toggles or the active one, which the user is
  // not.
  bool changing_{false};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
