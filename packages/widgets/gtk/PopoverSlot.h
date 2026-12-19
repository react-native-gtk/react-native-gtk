#pragma once

#include <gtk/gtk.h>
#include <rngtk/HeldViews.h>

namespace rngtk::widgets {

// The GtkPopover a component shows its `popover` slot in, as a MenuButton and
// a Popover do: as large as what the slot holds, with the theme's padding,
// and the slot takes the input on it (setViewTakesSurfaceInput), in the
// popover's own surface. To assistive technologies, it's a dialog, named by
// `anchor`, what it points at. The component sets where the popover points,
// and when it shows. Main thread only.
class PopoverSlot {
 public:
  explicit PopoverSlot(GtkAccessible* anchor);
  ~PopoverSlot();

  PopoverSlot(const PopoverSlot&) = delete;
  PopoverSlot& operator=(const PopoverSlot&) = delete;

  // Holds `slot`, or none. The component sets none before it lets the slot
  // go.
  void set(RngtkView* slot);
  RngtkView* get() const {
    return slot_.get();
  }

  GtkPopover* popover() const {
    return popover_;
  }

 private:
  GtkPopover* popover_;
  HeldView slot_;
};

} // namespace rngtk::widgets
