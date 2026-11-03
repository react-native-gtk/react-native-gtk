#pragma once

#include "BoxedListShadowNode.h"

#include <gtk/gtk.h>
#include <rngtk/ComponentView.h>

#include <vector>

namespace rngtk::adwaita {

// Shows a BoxedList as libadwaita's boxed lists are made: a GtkListBox with
// the boxed-list style class, which selects nothing. Its children are rows,
// whose widgets (their containerChild) are its own, as GTK requires of a list
// box's rows. GTK sizes the view, as the list's height for its width.
class BoxedListComponentView : public ComponentView {
 public:
  explicit BoxedListComponentView(RngtkView* view);
  ~BoxedListComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  GtkListBox* const listBox_;
  // The rows' widgets, in order.
  std::vector<GtkWidget*> rows_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
