#pragma once

#include <adwaita.h>
#include <rngtk/ComponentView.h>
#include <rngtk/GRef.h>

#include <vector>

namespace rngtk::adwaita {

// Shows a NavigationView as an AdwNavigationView, whose navigation stack is
// its children, NavigationPages, but those the user popped. Once a
// transaction has mounted, it changes the stack to match, as one push or
// pop, which libadwaita animates, when the change is one, or at once
// otherwise. The user's pops change the stack first: each popped page sends
// onPopped, and stays out of the stack until it is unmounted.
class NavigationViewComponentView : public ComponentView,
                                    public MountingTransactionObserving {
 public:
  explicit NavigationViewComponentView(RngtkView* view);
  ~NavigationViewComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

  void mountingTransactionWillMount(
      const facebook::react::MountingTransaction& transaction) override;
  void mountingTransactionDidMount(
      const facebook::react::MountingTransaction& transaction) override;

 private:
  struct Page {
    RngtkView* view;
    GObjectRef<AdwNavigationPage> page;
    bool popped{false};
  };

  // Changes the navigation stack to the pages not popped.
  void updateStack();
  // Replaces the navigation stack with `stack`, unless it is that already.
  void replaceStack(std::vector<AdwNavigationPage*> stack);
  // Shows what the page shows now, as a picture, in place of its views,
  // which the transaction deletes, so it slides out as it was, as
  // react-native-screens' screens on iOS do.
  void freeze(const Page& page);

  static void onPopped(
      AdwNavigationView* navigationView,
      AdwNavigationPage* page,
      gpointer self);

  AdwNavigationView* const navigationView_;
  // The pages mounted, in order.
  std::vector<Page> pages_;
  // References to the pages unmounted in the current transaction, which
  // updateStack may still slide out.
  std::vector<GObjectRef<AdwNavigationPage>> unmountedPages_;
  // Whether updateStack is changing the stack, whose pops are not the
  // user's.
  bool updatingStack_{false};
};

} // namespace rngtk::adwaita
