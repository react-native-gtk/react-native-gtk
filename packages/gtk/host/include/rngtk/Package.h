#pragma once

// What a native package, such as @react-native-gtk/adwaita, builds on: the
// native components and modules it provides, and the hooks it sets to change
// the application. Part of the host's public API, versioned with the platform,
// with React Native's own C++ API, such as TurboModule and the component
// descriptors codegen generates.

#include <ReactCommon/TurboModule.h>
#include <gtk/gtk.h>
#include <rngtk/Alert.h>
#include <rngtk/ComponentRegistry.h>
#include <rngtk/ReactContext.h>
#include <rngtk/Theme.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// How packages change the application. Each hook is exclusive: two packages
// setting the same one is an error at startup that names both.
struct ApplicationConfig {
  // The GtkApplication subclass the host instantiates, such as
  // ADW_TYPE_APPLICATION.
  GType applicationType = GTK_TYPE_APPLICATION;
  // Sets the app's color scheme, as Appearance.setColorScheme asks, or the
  // desktop's for GTK_INTERFACE_COLOR_SCHEME_DEFAULT. Runs on the main
  // thread. Without it, the host sets GTK's gtk-interface-color-scheme.
  std::function<void(GtkInterfaceColorScheme)> setColorScheme;
  // Creates each of the app's windows, such as an AdwApplicationWindow, with
  // `content` as its content: the window's surface, and what shows over it.
  // Runs on the main thread. Without it, the host creates a
  // GtkApplicationWindow.
  std::function<GtkWindow*(GtkApplication* application, GtkWidget* content)>
      createWindow;
  // Shows Alert.alert's dialogs, such as with AdwAlertDialog. Without it,
  // the host shows GTK's alert dialog.
  ShowAlert showAlert;
  // The stylesheet's values the host draws with, such as libadwaita's, for
  // a package that replaces GTK's stylesheet. Without it, GTK's own theme's.
  std::shared_ptr<const Theme> theme;
};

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

  // Sets the application hooks the package needs.
  virtual void configureApplication(ApplicationConfig& /*config*/) {}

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
