#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>
#include <rngtk/GRef.h>

#include <vector>

namespace rngtk::adwaita {

// Shows a NavigationSplitView as an AdwNavigationSplitView, whose sidebar
// and content are its children, two NavigationPages, in that order. While
// collapsed, it shows the page its props say; the user goes back from the
// content to the sidebar, which sends onShowContentChange, and
// setShowContent shows the props' page again.
class NavigationSplitViewComponentView : public ComponentView {
 public:
  explicit NavigationSplitViewComponentView(RngtkView* view);
  ~NavigationSplitViewComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;
  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  // Makes the first page mounted the sidebar, and the second the content.
  void updatePages();
  void setShowContent(bool showContent);

  static void
  onShowContentChanged(GObject* splitView, GParamSpec* property, gpointer self);

  AdwNavigationSplitView* const splitView_;
  struct Page {
    RngtkView* view;
    GObjectRef<AdwNavigationPage> page;
  };

  // The pages mounted, in order.
  std::vector<Page> pages_;
  bool showContent_{false};
  // Whether it is changing the page shown, which the user is not.
  bool changing_{false};
};

} // namespace rngtk::adwaita
