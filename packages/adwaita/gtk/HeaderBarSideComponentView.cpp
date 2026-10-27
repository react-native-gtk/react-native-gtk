#include "HeaderBarSideComponentView.h"

#include <utility>

namespace rngtk {

HeaderBarSideComponentView::HeaderBarSideComponentView(
    RngtkView* view,
    GtkPackType packType)
    : ComponentView(view), packType_(packType) {}

void HeaderBarSideComponentView::setOnResize(std::function<void()> onResize) {
  onResize_ = std::move(onResize);
}

void HeaderBarSideComponentView::updateLayoutMetrics(
    const LayoutMetrics& layoutMetrics,
    const LayoutMetrics& oldLayoutMetrics) {
  // The view measures as its new frame already.
  if (onResize_ && layoutMetrics.frame.size != oldLayoutMetrics.frame.size) {
    onResize_();
  }
}

} // namespace rngtk
