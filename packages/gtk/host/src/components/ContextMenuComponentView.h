#pragma once

#include <graphene.h>
#include <gtk/gtk.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/components/view/ViewProps.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>
#include <rngtk/ComponentView.h>

#include "components/Menu.h"

#include <optional>
#include <vector>

namespace rngtk {

// GTK's own component: `packages/gtk/context-menu`'s spec.
class ContextMenuProps final : public facebook::react::ViewProps {
 public:
  ContextMenuProps() = default;
  ContextMenuProps(
      const facebook::react::PropsParserContext& context,
      const ContextMenuProps& sourceProps,
      const facebook::react::RawProps& rawProps);

  std::vector<MenuItem> items;
};

extern const char ContextMenuComponentName[];

using ContextMenuShadowNode = facebook::react::ConcreteViewShadowNode<
    ContextMenuComponentName,
    ContextMenuProps,
    MenuEventEmitter>;
using ContextMenuComponentDescriptor =
    facebook::react::ConcreteComponentDescriptor<ContextMenuShadowNode>;

// A view, laid out as any, with a GtkPopoverMenu of its items' Menu, which
// opens as GTK's widgets open their context menus: at the pointer, on the
// secondary button or a long press of a finger, and over the view, on the
// Menu key or Shift+F10 while the focus is in it, or from assistive
// technologies, as its group's `menu.popup` action. What a widget in it
// handles itself, as a TextInput does its own menu, stays the widget's. It
// sends what a person chooses as onSelect. Main thread only.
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
};

} // namespace rngtk
