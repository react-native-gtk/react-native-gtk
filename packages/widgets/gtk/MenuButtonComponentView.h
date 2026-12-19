#pragma once

#include <gtk/gtk.h>
#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <rngtk/Menu.h>
#include "PopoverSlot.h"

namespace rngtk::widgets {

// GTK's menu button: `src/MenuButtonNativeComponent.ts`'s spec.
inline constexpr char MenuButtonComponentName[] = "GtkMenuButton";

using MenuButtonShadowNode = SizedByGtkLeafWithSlotsShadowNode<
    MenuButtonComponentName,
    facebook::react::GtkMenuButtonProps,
    facebook::react::GtkMenuButtonEventEmitter>;
using MenuButtonComponentDescriptor =
    SizedByGtkComponentDescriptor<MenuButtonShadowNode>;

// Drives a GtkMenuButton and its GtkPopoverMenu, which shows the items'
// Menu, whose actions are the button's own group, and sends what a person
// chooses as onSelect, from the menu or with an item's shortcut, anywhere in
// the window. With its one slot ('popover'), the button opens a popover of
// that instead (PopoverSlot), which GTK opens and closes as it does a menu's,
// and the closePopover command closes. GTK sizes the view, as the button's
// size where it is. Main thread only.
class MenuButtonComponentView : public ComponentView {
 public:
  explicit MenuButtonComponentView(RngtkView* view);
  ~MenuButtonComponentView() override;

  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;
  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

  // The GtkMenuButton, which describes its role and name.
  GtkAccessible* accessibilityElement() const override;
  // Its title, which names it, rather than its content, which holds its
  // popover's while it shows.
  std::string accessibilityText() const override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  GtkWidget* button_;
  // The items' menu, the button's popover without a slot.
  GtkWidget* popover_;
  Menu menu_;
  PopoverSlot slot_{GTK_ACCESSIBLE(button_)};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::widgets
