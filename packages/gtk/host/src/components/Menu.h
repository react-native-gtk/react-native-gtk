#pragma once

#include <gio/gio.h>
#include <react/renderer/components/view/ViewEventEmitter.h>
#include <react/renderer/core/PropsParserContext.h>
#include <react/renderer/core/RawValue.h>

#include <functional>
#include <string>
#include <vector>

namespace rngtk {

// An item of a menu, or of one of its submenus, as `packages/gtk/menu`
// flattens them, in the order they show.
struct MenuItem {
  std::string label;
  // Its menu's section, from 0.
  int section{0};
  // The index of the item whose submenu holds it, or -1 for the menu's own.
  int parent{-1};
  bool disabled{false};
  bool checkable{false};
  bool checked{false};

  bool operator==(const MenuItem& other) const = default;
};

void fromRawValue(
    const facebook::react::PropsParserContext& context,
    const facebook::react::RawValue& value,
    MenuItem& result);

// What a component showing a menu sends: MenuButton's and ContextMenu's.
class MenuEventEmitter final : public facebook::react::ViewEventEmitter {
 public:
  using facebook::react::ViewEventEmitter::ViewEventEmitter;

  // A person chose the item at `index`, which has no submenu.
  void onSelect(int index) const;
};

// A menu's items as GTK's popover menus show them: a GMenu, each item without
// a submenu an action of the menu's own group, which a person choosing it
// activates. An item with a check mark is a boolean action, whose state is
// its prop: choosing it does not change it. Main thread only.
class Menu {
 public:
  // The name of the group of the items' actions, which a popover showing the
  // model finds on its parent, where the component inserts it.
  static constexpr char kActionGroupName[] = "menu";

  // `onSelect` gets the index of the item a person chose.
  explicit Menu(std::function<void(int)> onSelect);
  ~Menu();

  Menu(const Menu&) = delete;
  Menu& operator=(const Menu&) = delete;

  GActionGroup* actionGroup() const {
    return G_ACTION_GROUP(actions_);
  }

  // The model of the items last updated, null before.
  GMenuModel* model() const {
    return model_ != nullptr ? G_MENU_MODEL(model_) : nullptr;
  }

  // Shows `items`: a new model when they show differently, otherwise only
  // their actions' states change. Returns whether the model is new.
  bool update(const std::vector<MenuItem>& items);

  bool empty() const {
    return items_.empty();
  }

  // From an item's action.
  void onActivated(GSimpleAction* action);

 private:
  // Whether `items` show as the model has them.
  bool showsSameModel(const std::vector<MenuItem>& items) const;
  void replaceModel(const std::vector<MenuItem>& items);
  void updateActions(const std::vector<MenuItem>& items);

  std::function<void(int)> onSelect_;
  GSimpleActionGroup* actions_;
  GMenu* model_{nullptr};
  std::vector<MenuItem> items_;
  // Each item's action, null for an item with a submenu, by its index.
  std::vector<GSimpleAction*> itemActions_;
};

} // namespace rngtk
