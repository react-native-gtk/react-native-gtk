#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>

#include <string>
#include <vector>

namespace rngtk::adwaita {

// Shows a ViewStack as an AdwViewStack, whose pages are its children,
// ViewStackPages, in order, and which shows the one its props name. The
// user switches pages from the switchers that name it by its nativeID; it
// then sends onVisiblePageChange, and setVisiblePage shows the props' page
// again.
class ViewStackComponentView : public ComponentView {
 public:
  explicit ViewStackComponentView(RngtkView* view);
  ~ViewStackComponentView() override;

  // The view stack with the nativeID `nativeId` in the window `widget` is
  // in, or null.
  static AdwViewStack* find(const std::string& nativeId, GtkWidget* widget);

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;
  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  void add(RngtkView* page);
  void remove(RngtkView* page);
  // Shows the page the props name, if the stack has it.
  void showVisiblePage();

  static void
  onVisibleChildChanged(GObject* stack, GParamSpec* property, gpointer self);

  AdwViewStack* const stack_;
  // The pages mounted, in order.
  std::vector<RngtkView*> pages_;
  std::string visiblePage_;
  // What find finds it by.
  std::string nativeId_;
  // Whether it is changing the pages or the page shown, which the user is
  // not.
  bool changing_{false};
};

} // namespace rngtk::adwaita
