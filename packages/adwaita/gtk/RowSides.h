#pragma once

#include <adwaita.h>
#include <rngtk/HeldViews.h>
#include <rngtk/View.h>

#include <vector>

namespace rngtk::adwaita {

// What an AdwActionRow, or a row derived from it, shows beside its title: a
// row view's children, slots, "prefix", before the title, and "suffix", after
// it, added in their order as libadwaita adds and spaces its own, each as
// large as what it holds, centered down. Main thread only.
class RowSides {
 public:
  explicit RowSides(AdwActionRow* row);

  void mountChild(RngtkView* child, int index);
  void unmountChild(RngtkView* child);
  // Takes every slot out of the row, which its view calls before it lets the
  // row go.
  void clear();

 private:
  // Adds the prefixes and the suffixes in their order among the children.
  void pack();

  // The children, in order.
  std::vector<RngtkView*> children_;
  HeldViews prefixes_;
  HeldViews suffixes_;
};

} // namespace rngtk::adwaita
