#pragma once

#include <gtk/gtk.h>
#include <rngtk/ComponentView.h>

#include "PopoverSlot.h"

namespace rngtk::widgets {

// Shows GTK's own component, `packages/gtk/popover`'s spec, whose shadow node
// is codegen's: a view, laid out as any, with a popover of its slot
// ('popover', PopoverSlot), which points at the view, below it unless there
// is no room there. Its other children are the view's own. The popover shows
// while its props say it is visible, once the view is in a window. GTK closes
// it as it closes its popovers, on Escape or a press outside it, which asks
// JavaScript to (onRequestClose); the setVisible command shows it again if
// JavaScript keeps it visible, as a Modal stays. Main thread only.
class PopoverComponentView : public ComponentView {
 public:
  explicit PopoverComponentView(RngtkView* view);
  ~PopoverComponentView() override;

  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;
  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void finalizeUpdates(UpdateMask updateMask) override;

 private:
  // Shows or hides the popover as `visible_` says, once the view is in a
  // window and the popover has its slot.
  void updateVisibility();

  static void onViewMapped(GtkWidget* view, gpointer self);
  static void onClosed(GtkPopover* popover, gpointer self);

  PopoverSlot slot_{GTK_ACCESSIBLE(view_)};
  // Whether it shows: as its props said last, or the setVisible command, and
  // not once GTK has closed it.
  bool visible_{false};
};

} // namespace rngtk::widgets
