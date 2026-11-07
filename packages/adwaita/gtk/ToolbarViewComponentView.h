#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>

#include <utility>
#include <vector>

namespace rngtk::adwaita {

// Shows a ToolbarView as an AdwToolbarView, which lays its children out: its
// content, the "content" slot among the children, between the bars, which
// GTK fills it on, the children before it at the top and those after it at
// the bottom.
class ToolbarViewComponentView : public ComponentView {
 public:
  explicit ToolbarViewComponentView(RngtkView* view);
  ~ToolbarViewComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  enum class Part { TopBar, Content, BottomBar };
  using Placement = std::vector<std::pair<RngtkView*, Part>>;

  // Puts the children where they go, moving them only when that changes.
  void placeChildren();
  void place(RngtkView* child, Part part);
  void remove(RngtkView* child, Part part);

  AdwToolbarView* toolbarView_;
  // The React children, in order.
  std::vector<RngtkView*> children_;
  // Where they are in the toolbar view.
  Placement placement_;
};

} // namespace rngtk::adwaita
