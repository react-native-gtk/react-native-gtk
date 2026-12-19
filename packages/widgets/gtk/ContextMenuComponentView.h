#pragma once

#include <graphene.h>
#include <gtk/gtk.h>
#include <rngtk/ComponentView.h>

#include <rngtk/Menu.h>

#include <optional>

namespace rngtk::widgets {

// Shows GTK's own component, `packages/gtk/context-menu`'s spec, whose shadow
// node is codegen's: a view, laid out as any, with a GtkPopoverMenu of its
// items' Menu, which opens as GTK's widgets open their context menus: at the
// pointer, on the secondary button or a long press of a finger, and over the
// view, on the Menu key or Shift+F10 while the focus is in it, or from
// assistive technologies, as its group's `menu.popup` action. What a widget in
// it handles itself, as a TextInput does its own menu, stays the widget's. It
// sends what a person chooses as onSelect, from the menu or with an item's
// shortcut while the focus is in the view. Main thread only.
class ContextMenuComponentView : public ComponentView {
 public:
  explicit ContextMenuComponentView(RngtkView* view);
  ~ContextMenuComponentView() override;

  // Opens the menu, pointing at `point` in the view's coordinates, or at the
  // whole view. Nothing without items.
  void showMenu(std::optional<graphene_point_t> point);

  // From the gestures.
  void onPressed(GtkGestureClick* gesture, double x, double y);
  void onLongPressed(GtkGestureLongPress* gesture, double x, double y);

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  GtkWidget* popover_;
  Menu menu_;
  GSimpleAction* popupAction_;
  GtkEventController* clickGesture_;
  GtkEventController* longPressGesture_;
  GtkEventController* shortcuts_;
  GtkEventController* itemShortcuts_;
};

} // namespace rngtk::widgets
