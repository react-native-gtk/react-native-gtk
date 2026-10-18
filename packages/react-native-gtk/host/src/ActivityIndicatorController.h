#pragma once

#include "ViewWidget.h"

#include <react/renderer/mounting/ShadowView.h>

namespace rngtk {

using namespace facebook::react;

// Drives the GtkSpinner of an ActivityIndicator view, as iOS's
// RCTActivityIndicatorViewComponentView drives its indicator: animating,
// hidesWhenStopped and color. Main thread only.
class ActivityIndicatorController {
 public:
  explicit ActivityIndicatorController(RngtkView* view);
  ~ActivityIndicatorController();

  ActivityIndicatorController(const ActivityIndicatorController&) = delete;
  ActivityIndicatorController& operator=(const ActivityIndicatorController&) =
      delete;

  void update(const ShadowView& shadowView);

 private:
  RngtkView* view_;
  GtkWidget* spinner_;
};

} // namespace rngtk
