#include "components/ParagraphComponentView.h"

namespace rngtk {

void ParagraphComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  state_ =
      std::static_pointer_cast<const ParagraphShadowNode::ConcreteState>(state);
}

void ParagraphComponentView::finalizeUpdates(UpdateMask updateMask) {
  if ((updateMask & (kUpdateMaskState | kUpdateMaskLayoutMetrics)) == 0 ||
      !state_) {
    return;
  }
  const auto& data = state_->getData();
  auto textLayoutManager = data.layoutManager.lock();
  if (!textLayoutManager) {
    return;
  }

  // Text goes inside the paragraph's padding and border.
  const auto& layout = layoutMetrics_;
  const auto& insets = layout.contentInsets;
  graphene_rect_t contentBox;
  graphene_rect_init(
      &contentBox,
      static_cast<float>(insets.left),
      static_cast<float>(insets.top),
      static_cast<float>(layout.frame.size.width - insets.left - insets.right),
      static_cast<float>(
          layout.frame.size.height - insets.top - insets.bottom));

  const auto& paragraphAttributes = data.paragraphAttributes;
  // numberOfLines without an ellipsis cuts the text at the paragraph's
  // bottom, which Pango cannot do by itself.
  clip_.reset();
  if (paragraphAttributes.maximumNumberOfLines > 0 &&
      paragraphAttributes.ellipsizeMode == EllipsizeMode::Clip) {
    clip_ = contentBox;
  }
  origin_ = contentBox.origin;
  layout_ = textLayoutManager->createLayout(
      data.attributedString, paragraphAttributes, contentBox.size.width);
  gtk_widget_queue_draw(GTK_WIDGET(view_));
}

void ParagraphComponentView::snapshotContent(
    GtkSnapshot* snapshot,
    const GskRoundedRect& /*paddingBox*/) {
  if (!layout_) {
    return;
  }
  if (clip_) {
    gtk_snapshot_push_clip(snapshot, &*clip_);
  }
  gtk_snapshot_save(snapshot);
  gtk_snapshot_translate(snapshot, &origin_);
  // Runs that set no color take the theme's text color.
  GdkRGBA themeColor;
  gtk_widget_get_color(GTK_WIDGET(view_), &themeColor);
  gtk_snapshot_append_layout(snapshot, layout_.get(), &themeColor);
  gtk_snapshot_restore(snapshot);
  if (clip_) {
    gtk_snapshot_pop(snapshot);
  }
}

} // namespace rngtk
