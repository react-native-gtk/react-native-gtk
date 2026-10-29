#pragma once

#include "NavigationPageShadowNode.h"

#include <adwaita.h>
#include <rngtk/ComponentView.h>

namespace rngtk::adwaita {

// Shows a NavigationPage as an AdwNavigationPage, with its title, which the
// navigation view it is a child of shows the view in. GTK sizes the view, as
// the navigation view sizes its pages.
class NavigationPageComponentView : public ComponentView {
 public:
  explicit NavigationPageComponentView(RngtkView* view);
  ~NavigationPageComponentView() override;

  AdwNavigationPage* page() const {
    return page_;
  }

  // Sends onPopped, as the user popped the page.
  void sendPopped() const;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  // A reference, which the navigation view holds one of too while the page
  // is in it.
  AdwNavigationPage* const page_;
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk::adwaita
