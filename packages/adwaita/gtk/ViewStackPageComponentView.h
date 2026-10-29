#pragma once

#include "ViewStackPageShadowNode.h"

#include <adwaita.h>
#include <rngtk/ComponentView.h>

namespace rngtk::adwaita {

// Shows a ViewStackPage, a view the view stack it is a child of shows as a
// page, whose AdwViewStackPage it gives its name, title, icon, badge,
// whether it needs attention, and the section it starts. GTK sizes the view, as
// the view stack sizes its pages.
class ViewStackPageComponentView : public ComponentView {
 public:
  explicit ViewStackPageComponentView(RngtkView* view);

  // The view stack's page for the view, or null while it is in none.
  void setPage(AdwViewStackPage* page);

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  void updatePage(const facebook::react::AdwViewStackPageProps& props);

  AdwViewStackPage* page_{nullptr};
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
