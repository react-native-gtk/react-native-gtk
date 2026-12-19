#pragma once

// What a native package, such as @react-native-gtk/adwaita, builds on: the
// native components and modules it provides, and the application's signals.
// Part of the host's public API, versioned with the platform, with React
// Native's own C++ API, such as TurboModule and the component descriptors
// codegen generates.

#include <React/NativeModuleCore.h>
#include <gtk/gtk.h>
#include <rngtk/ComponentRegistry.h>
#include <rngtk/ReactContext.h>

#include <memory>
#include <string>

namespace rngtk {

class Package {
 public:
  virtual ~Package() = default;

  // The package's npm name, for errors.
  virtual std::string name() const = 0;

  // Adds the package's components: the descriptor of each, as codegen
  // generates it from the component's spec, and the ComponentView that shows
  // its instances. Called once, on the main thread, after the host's own
  // components, in the order packages are linked.
  virtual void registerComponents(ComponentRegistry& /*registry*/) {}

  // The native module called `name` for the React instance `context`, if
  // the package provides it, or null, as Android's packages' getModule. Each
  // instance asks packages in the order they are linked, the host's own
  // first (CorePackage), once for each module, which it keeps.
  virtual std::shared_ptr<facebook::react::TurboModule> getTurboModule(
      const std::string& /*name*/,
      const ReactContext& /*context*/) {
    return nullptr;
  }

  // Hands the package the application, before it runs, to connect to GTK's own
  // signals: `startup`, once GTK is ready, and only in the primary instance, as
  // to set up a library it uses, and to keep the app running once its window
  // closes, with g_application_hold, as the host hides the window then and
  // shows it again at the next launch; and `shutdown`, as to save what it
  // holds. The instance's JavaScript has stopped by `shutdown`, or stops with
  // its current task, and GTK still runs. The host destroys no native modules
  // as the app ends. Called on the main thread, once, after the host connects
  // its own handlers, in the order packages are linked.
  virtual void applicationCreated(GtkApplication* /*application*/) {}
};

} // namespace rngtk
