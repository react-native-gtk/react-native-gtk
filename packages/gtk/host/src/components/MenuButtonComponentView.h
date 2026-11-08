#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/view/ViewProps.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include "components/Menu.h"

#include <string>
#include <vector>

namespace rngtk {

// GTK's own component: `packages/gtk/menu-button`'s spec.
class MenuButtonProps final : public facebook::react::ViewProps {
 public:
  MenuButtonProps() = default;
  MenuButtonProps(
      const facebook::react::PropsParserContext& context,
      const MenuButtonProps& sourceProps,
      const facebook::react::RawProps& rawProps);

  std::string title;
  std::string iconName;
  bool primary{false};
  bool disabled{false};
  std::vector<MenuItem> items;
};

extern const char MenuButtonComponentName[];

using MenuButtonShadowNode = SizedByGtkLeafShadowNode<
    MenuButtonComponentName,
    MenuButtonProps,
    MenuEventEmitter>;
using MenuButtonComponentDescriptor =
    SizedByGtkComponentDescriptor<MenuButtonShadowNode>;

// Drives a GtkMenuButton and its GtkPopoverMenu, which shows the items'
// Menu, whose actions are the button's own group, and sends what a person
// chooses as onSelect. GTK sizes the view, as the button's size where it is.
// Main thread only.
class MenuButtonComponentView : public ComponentView {
 public:
  explicit MenuButtonComponentView(RngtkView* view);
  ~MenuButtonComponentView() override;

  // The GtkMenuButton, which describes its role and name.
  GtkAccessible* accessibilityElement() const override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  GtkWidget* button_;
  GtkWidget* popover_;
  Menu menu_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk
