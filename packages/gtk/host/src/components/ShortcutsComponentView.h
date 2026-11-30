#pragma once

#include <gtk/gtk.h>
#include <rngtk/ComponentView.h>

#include <string>
#include <vector>

namespace rngtk {

// Shows GTK's own component, `packages/gtk/shortcuts`'s spec, whose shadow
// node is codegen's: a view, laid out as any, with a GtkShortcutController of
// its triggers, which sends the one a person pressed as onShortcut. Its scope
// is GTK's global one, anywhere in the window, after what has the focus, for
// 'window', and the view's, while the focus is in it, for 'view'. GTK runs
// them only while the view shows, and the host not while a modal's layer
// covers it. Main thread only.
class ShortcutsComponentView : public ComponentView {
 public:
  explicit ShortcutsComponentView(RngtkView* view);
  ~ShortcutsComponentView() override;

  // From a shortcut's action. Whether it was handled.
  bool activated(const std::string& trigger);

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;

 private:
  void replaceShortcuts(const std::vector<std::string>& triggers);

  // The controller's shortcuts, one for each trigger GTK reads.
  GListStore* shortcuts_;
  GtkEventController* controller_;
  std::vector<std::string> triggers_;
};

} // namespace rngtk
