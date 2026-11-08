#include "components/ContextMenuComponentView.h"

#include <react/renderer/core/propsConversions.h>

#include <string>

namespace rngtk {

using namespace facebook::react;

const char ContextMenuComponentName[] = "GtkContextMenu";

namespace {

// The action that opens the menu, in the menu's group, as a GtkLabel's and a
// GtkText's own is `menu.popup`.
constexpr char kPopupActionName[] = "popup";

void onPopupActivated(
    GSimpleAction* /*action*/,
    GVariant* /*parameter*/,
    gpointer data) {
  static_cast<ContextMenuComponentView*>(data)->showMenu(std::nullopt);
}

void pressed(
    GtkGestureClick* gesture,
    int /*pressCount*/,
    double x,
    double y,
    gpointer data) {
  static_cast<ContextMenuComponentView*>(data)->onPressed(gesture, x, y);
}

void longPressed(
    GtkGestureLongPress* gesture,
    double x,
    double y,
    gpointer data) {
  static_cast<ContextMenuComponentView*>(data)->onLongPressed(gesture, x, y);
}

} // namespace

ContextMenuProps::ContextMenuProps(
    const PropsParserContext& context,
    const ContextMenuProps& sourceProps,
    const RawProps& rawProps)
    : ViewProps(context, sourceProps, rawProps),
      items(convertRawProp(
          context,
          rawProps,
          "items",
          sourceProps.items,
          std::vector<MenuItem>{})) {}

ContextMenuComponentView::ContextMenuComponentView(RngtkView* view)
    : ComponentView(view),
      popover_(gtk_popover_menu_new_from_model(nullptr)),
      menu_([this](int index) {
        if (const auto* emitter = eventEmitterAs<MenuEventEmitter>()) {
          emitter->onSelect(index);
        }
      }),
      popupAction_(g_simple_action_new(kPopupActionName, nullptr)),
      clickGesture_(GTK_EVENT_CONTROLLER(gtk_gesture_click_new())),
      longPressGesture_(GTK_EVENT_CONTROLLER(gtk_gesture_long_press_new())),
      shortcuts_(gtk_shortcut_controller_new()) {
  auto* widget = GTK_WIDGET(view_);
  // Below where it points, from its start, as GTK's text widgets show theirs.
  gtk_widget_set_parent(popover_, widget);
  gtk_popover_set_position(GTK_POPOVER(popover_), GTK_POS_BOTTOM);
  gtk_popover_set_has_arrow(GTK_POPOVER(popover_), FALSE);
  gtk_widget_set_halign(popover_, GTK_ALIGN_START);

  g_signal_connect(
      popupAction_, "activate", G_CALLBACK(onPopupActivated), this);
  g_action_map_add_action(
      G_ACTION_MAP(menu_.actionGroup()), G_ACTION(popupAction_));
  gtk_widget_insert_action_group(
      widget, Menu::kActionGroupName, menu_.actionGroup());

  // Any button, as GDK decides which opens a context menu.
  gtk_gesture_single_set_button(GTK_GESTURE_SINGLE(clickGesture_), 0);
  g_signal_connect(clickGesture_, "pressed", G_CALLBACK(pressed), this);
  gtk_widget_add_controller(widget, clickGesture_);

  gtk_gesture_single_set_touch_only(
      GTK_GESTURE_SINGLE(longPressGesture_), TRUE);
  g_signal_connect(longPressGesture_, "pressed", G_CALLBACK(longPressed), this);
  gtk_widget_add_controller(widget, longPressGesture_);

  // As GTK's widgets bind their own, after the focused widget's, which may
  // have its own menu.
  GtkShortcutTrigger* trigger = gtk_alternative_trigger_new(
      gtk_keyval_trigger_new(GDK_KEY_Menu, GdkModifierType{}),
      gtk_keyval_trigger_new(GDK_KEY_F10, GDK_SHIFT_MASK));
  const std::string popup =
      std::string(Menu::kActionGroupName) + "." + kPopupActionName;
  gtk_shortcut_controller_add_shortcut(
      GTK_SHORTCUT_CONTROLLER(shortcuts_),
      gtk_shortcut_new(trigger, gtk_named_action_new(popup.c_str())));
  gtk_widget_add_controller(widget, shortcuts_);
}

ContextMenuComponentView::~ContextMenuComponentView() {
  auto* widget = GTK_WIDGET(view_);
  gtk_widget_remove_controller(widget, clickGesture_);
  gtk_widget_remove_controller(widget, longPressGesture_);
  gtk_widget_remove_controller(widget, shortcuts_);
  gtk_widget_insert_action_group(widget, Menu::kActionGroupName, nullptr);
  g_signal_handlers_disconnect_by_data(popupAction_, this);
  g_object_unref(popupAction_);
  gtk_widget_unparent(popover_);
}

void ContextMenuComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const ContextMenuProps&>(*props);
  if (menu_.update(newProps.items)) {
    gtk_popover_menu_set_menu_model(GTK_POPOVER_MENU(popover_), menu_.model());
  }
  g_simple_action_set_enabled(popupAction_, !menu_.empty());
  if (menu_.empty()) {
    gtk_popover_popdown(GTK_POPOVER(popover_));
  }
}

void ContextMenuComponentView::showMenu(std::optional<graphene_point_t> point) {
  if (menu_.empty()) {
    return;
  }
  if (point) {
    const GdkRectangle rectangle{
        .x = static_cast<int>(point->x),
        .y = static_cast<int>(point->y),
        .width = 1,
        .height = 1};
    gtk_popover_set_pointing_to(GTK_POPOVER(popover_), &rectangle);
  } else {
    gtk_popover_set_pointing_to(GTK_POPOVER(popover_), nullptr);
  }
  gtk_popover_popup(GTK_POPOVER(popover_));
}

void ContextMenuComponentView::onPressed(
    GtkGestureClick* gesture,
    double x,
    double y) {
  auto* base = GTK_GESTURE(gesture);
  auto* sequence =
      gtk_gesture_single_get_current_sequence(GTK_GESTURE_SINGLE(gesture));
  if (menu_.empty() ||
      !gdk_event_triggers_context_menu(
          gtk_gesture_get_last_event(base, sequence))) {
    gtk_gesture_set_state(base, GTK_EVENT_SEQUENCE_DENIED);
    return;
  }
  // Claiming it cancels React Native's touch, as a native view intercepting
  // a touch does.
  gtk_gesture_set_state(base, GTK_EVENT_SEQUENCE_CLAIMED);
  showMenu(graphene_point_t{static_cast<float>(x), static_cast<float>(y)});
}

void ContextMenuComponentView::onLongPressed(
    GtkGestureLongPress* gesture,
    double x,
    double y) {
  if (menu_.empty()) {
    return;
  }
  gtk_gesture_set_state(GTK_GESTURE(gesture), GTK_EVENT_SEQUENCE_CLAIMED);
  showMenu(graphene_point_t{static_cast<float>(x), static_cast<float>(y)});
}

} // namespace rngtk
