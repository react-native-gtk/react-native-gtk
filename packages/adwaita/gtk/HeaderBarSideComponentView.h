#pragma once

#include <rngtk/ComponentView.h>

namespace rngtk {

using namespace facebook::react;

// Shows a HeaderBarStart or a HeaderBarEnd: a view, laid out by React
// Native, which the header bar packs at its start or end.
class HeaderBarSideComponentView : public ComponentView {
 public:
  HeaderBarSideComponentView(RngtkView* view, GtkPackType packType);

  GtkPackType packType() const {
    return packType_;
  }

 private:
  const GtkPackType packType_;
};

} // namespace rngtk
