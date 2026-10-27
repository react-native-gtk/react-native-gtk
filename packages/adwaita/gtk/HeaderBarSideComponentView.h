#pragma once

#include <rngtk/ComponentView.h>

#include <functional>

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

  // Runs whenever its size changes, which the header bar's height follows.
  void setOnResize(std::function<void()> onResize);

 protected:
  void updateLayoutMetrics(
      const LayoutMetrics& layoutMetrics,
      const LayoutMetrics& oldLayoutMetrics) override;

 private:
  const GtkPackType packType_;
  std::function<void()> onResize_;
};

} // namespace rngtk
