#include "components/ParagraphComponentView.h"

#include <react/renderer/components/text/ParagraphState.h>
#include <react/renderer/core/ConcreteState.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

#include <optional>

namespace rngtk {

using namespace facebook::react;

void ParagraphComponentView::update(const ShadowView& shadowView) {
  auto state = std::dynamic_pointer_cast<const ConcreteState<ParagraphState>>(
      shadowView.state);
  if (!state) {
    return;
  }
  const auto& data = state->getData();
  auto textLayoutManager = data.layoutManager.lock();
  if (!textLayoutManager) {
    return;
  }

  // Text goes inside the paragraph's padding and border.
  const auto& layout = shadowView.layoutMetrics;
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
  std::optional<graphene_rect_t> clip;
  if (paragraphAttributes.maximumNumberOfLines > 0 &&
      paragraphAttributes.ellipsizeMode == EllipsizeMode::Clip) {
    clip = contentBox;
  }

  setViewText(
      view_,
      ViewText{
          .layout = textLayoutManager
                        ->createLayout(
                            data.attributedString,
                            paragraphAttributes,
                            contentBox.size.width)
                        .release(),
          .origin = contentBox.origin,
          .clip = clip});
}

} // namespace rngtk
