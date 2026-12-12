#pragma once

// Views a GTK widget holds: how a component's container adds the views it
// holds, its slots (<rngtk/Slot.h>) or its children's views, with the
// widget's own calls, so GTK lays them out and the theme spaces them. Part of
// the host's public API, versioned with the platform.

#include <rngtk/View.h>

#include <functional>
#include <vector>

namespace rngtk {

// How a container aligns a view it holds, as GTK's containers align their
// children. GTK sizes the view as SizedByGtk says: along each axis it is
// filled on, at what GTK allocates it, and along the others at the size of
// what it holds. The host fills it again once the container lets it go.
struct HeldAlignment {
  GtkAlign horizontal{GTK_ALIGN_FILL};
  GtkAlign vertical{GTK_ALIGN_FILL};
};

// The one view a GTK widget holds in one place, as a status page holds its
// child, given the widget's call that sets it there, or none. Main thread
// only.
class HeldView {
 public:
  using Set = std::function<void(GtkWidget* view)>;

  HeldView(HeldAlignment alignment, Set set);

  // Holds `view`, or none. The container sets none before it lets its widget
  // go.
  void set(RngtkView* view);
  RngtkView* get() const {
    return view_;
  }

 private:
  const HeldAlignment alignment_;
  const Set set_;
  RngtkView* view_{nullptr};
};

// The views a GTK widget holds many of in one place (`Slots` in JavaScript),
// as a header bar holds its start's widgets, each added with the widget's own
// call. That call puts a view after those it holds (`Adds::Last`), as
// adw_header_bar_pack_start does, or before them (`Adds::First`), as
// adw_header_bar_pack_end does, and none puts one between them: HeldViews
// keeps them in React's order by adding again those after a view that comes
// or goes, or before it. For a view whose component a container holds in its
// place (containerChildOf), as a preferences group holds its rows, the calls
// get that widget, whose alignment stays its component's. Main thread only.
class HeldViews {
 public:
  enum class Adds { Last, First };
  using Call = std::function<void(GtkWidget* view)>;

  HeldViews(Adds adds, HeldAlignment alignment, Call add, Call remove);

  // Holds `views`, in their order, removing and adding only those whose
  // places change. One that moves with the keyboard focus keeps it. The
  // container sets none before it lets its widget go.
  void set(std::vector<RngtkView*> views);
  const std::vector<RngtkView*>& get() const {
    return views_;
  }

 private:
  const Adds adds_;
  const HeldAlignment alignment_;
  const Call add_;
  const Call remove_;
  std::vector<RngtkView*> views_;
};

} // namespace rngtk
