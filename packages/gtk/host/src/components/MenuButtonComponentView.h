#pragma once

#include <gio/gio.h>
#include <gtk/gtk.h>
#include <react/renderer/components/view/ViewEventEmitter.h>
#include <react/renderer/components/view/ViewProps.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <string>
#include <vector>

namespace rngtk {

// An item of the menu, or of one of its submenus, as
// `packages/gtk/menu-button` flattens them, in the order they show.
struct MenuButtonItem {
  std::string label;
  // Its menu's section, from 0.
  int section{0};
  // The index of the item whose submenu holds it, or -1 for the menu's own.
  int parent{-1};
  bool disabled{false};
  bool checkable{false};
  bool checked{false};

  bool operator==(const MenuButtonItem& other) const = default;
};

void fromRawValue(
    const facebook::react::PropsParserContext& context,
    const facebook::react::RawValue& value,
    MenuButtonItem& result);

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
  std::vector<MenuButtonItem> items;
};

class MenuButtonEventEmitter final : public facebook::react::ViewEventEmitter {
 public:
  using facebook::react::ViewEventEmitter::ViewEventEmitter;

  void onSelect(int index) const;
};

extern const char MenuButtonComponentName[];

using MenuButtonShadowNode = SizedByGtkLeafShadowNode<
    MenuButtonComponentName,
    MenuButtonProps,
    MenuButtonEventEmitter>;
using MenuButtonComponentDescriptor =
    SizedByGtkComponentDescriptor<MenuButtonShadowNode>;

// Drives a GtkMenuButton and its GtkPopoverMenu: a GMenu of the items, each
// item without a submenu an action of the button's own group, which a
// person choosing it activates as onSelect. An item with a check mark is a
// boolean action, whose state is its prop: choosing it does not change it.
// GTK sizes the view, as the button's size where it is. Main thread only.
class MenuButtonComponentView : public ComponentView {
 public:
  explicit MenuButtonComponentView(RngtkView* view);
  ~MenuButtonComponentView() override;

  // The GtkMenuButton, which describes its role and name.
  GtkAccessible* accessibilityElement() const override;

  // From the item's action.
  void onActivated(GSimpleAction* action);

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  // Whether `items` show as the menu has them, so only their actions'
  // states change.
  bool showsSameMenu(const std::vector<MenuButtonItem>& items) const;
  void replaceMenu(const std::vector<MenuButtonItem>& items);
  void updateActions(const std::vector<MenuButtonItem>& items);

  GtkWidget* button_;
  GtkWidget* popover_;
  GSimpleActionGroup* actions_;
  // Each item's action, null for an item with a submenu, by its index.
  std::vector<GSimpleAction*> itemActions_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk
