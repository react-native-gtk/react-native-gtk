#include <rngtk/HeldViews.h>

#include <algorithm>
#include <ranges>

namespace rngtk {

namespace {

void align(GtkWidget* view, const HeldAlignment& alignment) {
  gtk_widget_set_halign(view, alignment.horizontal);
  gtk_widget_set_valign(view, alignment.vertical);
}

// What GTK holds for a view: the widget its component has a container hold in
// its place, or the view.
GtkWidget* heldWidgetOf(RngtkView* view) {
  GtkWidget* containerChild = containerChildOf(view);
  return containerChild != nullptr ? containerChild : GTK_WIDGET(view);
}

} // namespace

HeldView::HeldView(HeldAlignment alignment, Set set)
    : alignment_(alignment), set_(std::move(set)) {}

void HeldView::set(RngtkView* view) {
  if (view == view_) {
    return;
  }
  view_ = view;
  if (view_ != nullptr) {
    align(GTK_WIDGET(view_), alignment_);
  }
  set_(view_ != nullptr ? GTK_WIDGET(view_) : nullptr);
}

HeldViews::HeldViews(Adds adds, HeldAlignment alignment, Call add, Call remove)
    : adds_(adds),
      alignment_(alignment),
      add_(std::move(add)),
      remove_(std::move(remove)) {}

void HeldViews::set(std::vector<RngtkView*> views) {
  // What stays: the views before the first place that changes, as `add` puts
  // a view after them, or those after the last, as it puts one before them.
  const auto kept = static_cast<size_t>(
      adds_ == Adds::Last
          ? std::ranges::mismatch(views_, views).in1 - views_.begin()
          : std::ranges::mismatch(
                std::views::reverse(views_), std::views::reverse(views))
                  .in1 -
              views_.rbegin());
  const size_t removed = views_.size() - kept;
  const size_t added = views.size() - kept;
  if (removed == 0 && added == 0) {
    return;
  }
  // The keyboard focus, which the window moves elsewhere once it draws if
  // the view that holds it is removed, even to be added again.
  g_autoptr(GtkWidget) focus = nullptr;
  if (removed > 0) {
    const size_t first = adds_ == Adds::Last ? kept : 0;
    if (GtkRoot* root = gtk_widget_get_root(heldWidgetOf(views_[first]))) {
      if (GtkWidget* current = gtk_root_get_focus(root)) {
        focus = GTK_WIDGET(g_object_ref(current));
      }
    }
  }
  const auto addView = [&](RngtkView* view) {
    GtkWidget* widget = heldWidgetOf(view);
    if (widget == GTK_WIDGET(view)) {
      align(widget, alignment_);
    }
    add_(widget);
  };
  if (adds_ == Adds::Last) {
    for (size_t i = kept; i < views_.size(); ++i) {
      remove_(heldWidgetOf(views_[i]));
    }
    for (size_t i = kept; i < views.size(); ++i) {
      addView(views[i]);
    }
  } else {
    for (size_t i = 0; i < removed; ++i) {
      remove_(heldWidgetOf(views_[i]));
    }
    for (size_t i = added; i-- > 0;) {
      addView(views[i]);
    }
  }
  views_ = std::move(views);
  if (focus != nullptr) {
    // Setting it again keeps it where it is, back in the window, and a
    // text's selection, which grabbing the focus would select all of.
    if (GtkRoot* root = gtk_widget_get_root(focus)) {
      gtk_root_set_focus(root, focus);
    }
  }
}

} // namespace rngtk
