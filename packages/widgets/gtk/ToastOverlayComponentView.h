#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>
#include <rngtk/GRef.h>
#include <rngtk/HeldViews.h>

#include <unordered_map>

namespace rngtk::widgets {

// Shows a ToastOverlay as an AdwToastOverlay, which fills the view, over its
// slot, "child", which it fills, and the toasts JavaScript adds and
// dismisses by their IDs, which it reports as their buttons are pressed and
// they are dismissed.
class ToastOverlayComponentView : public ComponentView {
 public:
  explicit ToastOverlayComponentView(RngtkView* view);
  ~ToastOverlayComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;
  void handleCommand(const std::string& name, const folly::dynamic& args)
      override;

 private:
  void addToast(
      int id,
      const std::string& title,
      const std::string& buttonLabel,
      bool highPriority,
      int timeout);
  static void onButtonClicked(AdwToast* toast, gpointer self);
  static void onDismissed(AdwToast* toast, gpointer self);
  // The ID JavaScript gave a toast.
  static int idOf(AdwToast* toast);

  AdwToastOverlay* const overlay_;
  HeldView child_;
  // The toasts that show or wait, by their IDs.
  std::unordered_map<int, GObjectRef<AdwToast>> toasts_;
};

} // namespace rngtk::widgets
