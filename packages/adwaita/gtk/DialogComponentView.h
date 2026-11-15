#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>
#include <rngtk/HeldViews.h>

#include <memory>

namespace rngtk::adwaita {

// Shows a Dialog as an AdwDialog, presented over the window while its props
// say it is visible, holding its slot ('child'), which takes the input on it
// (setViewTakesSurfaceInput). The slot fills the dialog along each axis its
// props give a content size on, and is as large as what it holds along the
// others, which the dialog then follows. The user's ways to close it ask
// JavaScript to (onRequestClose), as a Modal's do; it closes once its props
// say it is hidden, then sends onDismiss.
class DialogComponentView : public ComponentView {
 public:
  explicit DialogComponentView(RngtkView* view);
  ~DialogComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void finalizeUpdates(UpdateMask updateMask) override;

 private:
  // Holds `child` aligned as the props say, or none.
  void hold(RngtkView* child);
  // Presents or closes the dialog as the props say, once the view is in a
  // window.
  void updatePresentation();

  static void onViewMapped(GtkWidget* view, gpointer self);
  static void onCloseAttempt(AdwDialog* dialog, gpointer self);
  static void onClosed(AdwDialog* dialog, gpointer self);

  AdwDialog* const dialog_;
  std::unique_ptr<HeldView> child_;
  HeldAlignment alignment_;
  bool presented_{false};
};

} // namespace rngtk::adwaita
