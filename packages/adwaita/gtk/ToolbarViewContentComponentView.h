#pragma once

#include "ToolbarViewContentShadowNode.h"

#include <rngtk/ComponentView.h>

namespace rngtk::adwaita {

// Shows a toolbar view's content, which GTK sizes, between the bars, and
// gives its shadow node each size GTK allocates it.
class ToolbarViewContentComponentView : public ComponentView {
 public:
  explicit ToolbarViewContentComponentView(RngtkView* view);

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
