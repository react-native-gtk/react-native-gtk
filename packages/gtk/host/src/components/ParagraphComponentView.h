#pragma once

#include <rngtk/ComponentView.h>

#include <react/renderer/components/text/ParagraphShadowNode.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

#include <memory>
#include <optional>

namespace rngtk {

// Draws a Text component's paragraph, laid out with the text layout manager
// that measured it, so it is drawn exactly as it was measured.
class ParagraphComponentView : public ComponentView {
 public:
  using ComponentView::ComponentView;

  // A nested Text's, under the point, as iOS's RCTParagraphComponentView
  // finds it, so it gets its own presses; otherwise the paragraph's.
  facebook::react::SharedTouchEventEmitter touchEventEmitterAtPoint(
      facebook::react::Point point) const override;

  // A label, named by its text, as GTK's labels are.
  GtkAccessibleRole accessibleRole() const override;
  std::string accessibilityText() const override;

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;
  // Lays the text out again when its state or the paragraph's layout changed.
  void finalizeUpdates(UpdateMask updateMask) override;
  void themeColorsChanged() override {
    finalizeUpdates(kUpdateMaskState);
  }
  void snapshotContent(GtkSnapshot* snapshot, const GskRoundedRect& paddingBox)
      override;

 private:
  std::shared_ptr<const facebook::react::ParagraphShadowNode::ConcreteState>
      state_;
  // The text, laid out, and where its top left corner goes.
  facebook::react::PangoLayoutPtr layout_;
  graphene_point_t origin_{};
  std::optional<graphene_rect_t> clip_;
  // The text's shadow: the first its fragments set, for the whole paragraph.
  std::optional<GskShadow> shadow_;
};

} // namespace rngtk
