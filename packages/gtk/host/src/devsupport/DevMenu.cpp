#include "devsupport/DevMenu.h"

#include "app/AppWindow.h"

#include <utility>

namespace rngtk {

namespace {

// Whether a shortcut of `window`'s other than `own`'s takes `event`, such as
// the app's own window-wide ones, which GTK's shortcut manager holds in a
// controller of the window's.
bool takenByAnotherShortcut(
    GtkWidget* window,
    GtkEventController* own,
    GdkEvent* event) {
  g_autoptr(GListModel) controllers = gtk_widget_observe_controllers(window);
  for (guint index = 0; index < g_list_model_get_n_items(controllers);
       ++index) {
    g_autoptr(GObject) controller =
        G_OBJECT(g_list_model_get_item(controllers, index));
    if (controller == G_OBJECT(own) ||
        !GTK_IS_SHORTCUT_CONTROLLER(controller)) {
      continue;
    }
    auto* shortcuts = G_LIST_MODEL(controller);
    for (guint item = 0; item < g_list_model_get_n_items(shortcuts); ++item) {
      g_autoptr(GtkShortcut) shortcut =
          GTK_SHORTCUT(g_list_model_get_item(shortcuts, item));
      if (gtk_shortcut_trigger_trigger(
              gtk_shortcut_get_trigger(shortcut), event, FALSE) ==
          GDK_KEY_MATCH_EXACT) {
        return true;
      }
    }
  }
  return false;
}

} // namespace

DevMenu::DevMenu(std::function<std::vector<Item>()> items)
    : items_(std::move(items)),
      menu_([this](int index) { choose(index); }),
      popover_(GTK_WIDGET(
          g_object_ref_sink(gtk_popover_menu_new_from_model(nullptr)))) {
  // Below the window's center, as nothing it points at, without an arrow.
  gtk_popover_set_position(GTK_POPOVER(popover_), GTK_POS_BOTTOM);
  gtk_popover_set_has_arrow(GTK_POPOVER(popover_), FALSE);
  gtk_widget_insert_action_group(
      popover_, Menu::kActionGroupName, menu_.actionGroup());
}

DevMenu::~DevMenu() {
  setWindow(nullptr);
  if (gtk_widget_get_parent(popover_) != nullptr) {
    gtk_widget_unparent(popover_);
  }
  g_clear_object(&popover_);
}

void DevMenu::setWindow(AppWindow* window) {
  if (window == window_) {
    return;
  }
  gtk_popover_popdown(GTK_POPOVER(popover_));
  if (window_ != nullptr) {
    gtk_widget_remove_controller(GTK_WIDGET(window_->window()), shortcut_);
    shortcut_ = nullptr;
  }
  window_ = window;
  if (window_ == nullptr) {
    return;
  }
  // In the bubble phase, after the focused widget's shortcuts.
  shortcut_ = gtk_shortcut_controller_new();
  gtk_shortcut_controller_add_shortcut(
      GTK_SHORTCUT_CONTROLLER(shortcut_),
      gtk_shortcut_new(
          gtk_keyval_trigger_new(GDK_KEY_m, GDK_CONTROL_MASK),
          gtk_callback_action_new(onShortcut, this, nullptr)));
  gtk_widget_add_controller(GTK_WIDGET(window_->window()), shortcut_);
}

// As Android opens its menu for the keys no view took. GTK runs the window's
// newest controller first, so the menu's leaves the key to the app's own
// window-wide shortcuts, which GTK runs after it.
gboolean
DevMenu::onShortcut(GtkWidget* window, GVariant* /*args*/, gpointer data) {
  auto* menu = static_cast<DevMenu*>(data);
  GdkEvent* event = gtk_event_controller_get_current_event(menu->shortcut_);
  if (event != nullptr &&
      takenByAnotherShortcut(window, menu->shortcut_, event)) {
    return FALSE;
  }
  menu->show();
  return TRUE;
}

void DevMenu::show() {
  GtkWidget* surfaceView =
      window_ != nullptr ? window_->surfaceView() : nullptr;
  if (surfaceView == nullptr) {
    return;
  }
  shown_ = items_();
  std::vector<MenuItem> items;
  items.reserve(shown_.size());
  for (const auto& item : shown_) {
    items.push_back(item.item);
  }
  if (menu_.update(items)) {
    gtk_popover_menu_set_menu_model(GTK_POPOVER_MENU(popover_), menu_.model());
  }
  // The surface's view presents it, as it does a context menu's.
  if (gtk_widget_get_parent(popover_) != surfaceView) {
    if (gtk_widget_get_parent(popover_) != nullptr) {
      gtk_widget_unparent(popover_);
    }
    gtk_widget_set_parent(popover_, surfaceView);
  }
  const GdkRectangle center{
      .x = gtk_widget_get_width(surfaceView) / 2,
      .y = gtk_widget_get_height(surfaceView) / 2,
      .width = 1,
      .height = 1};
  gtk_popover_set_pointing_to(GTK_POPOVER(popover_), &center);
  gtk_popover_popup(GTK_POPOVER(popover_));
}

void DevMenu::choose(int index) {
  if (index < 0 || static_cast<size_t>(index) >= shown_.size()) {
    return;
  }
  // What it does may open the menu again, which replaces the items.
  auto choose = shown_[index].choose;
  choose();
}

} // namespace rngtk
