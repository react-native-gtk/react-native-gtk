#pragma once

#include <rngtk/ComponentView.h>

namespace rngtk::adwaita {

// Shows a Card as its view in libadwaita's .card style, which GTK draws from
// the stylesheet below what the view draws: its background, shadows and
// corners, and, while it is .activatable, the highlights under the pointer
// and as it is pressed (:active, which the view's click gesture sets), and
// the focus ring. Text in it without a color of its own takes the card's,
// which the view's CSS node gives it.
class CardComponentView : public ComponentView {
 public:
  explicit CardComponentView(RngtkView* view);

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
};

} // namespace rngtk::adwaita
