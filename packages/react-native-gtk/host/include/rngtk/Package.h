#pragma once

// What a native package, such as react-native-adwaita, builds on: the hooks
// it sets to change the application. Part of the host's public API, versioned
// with the platform.

#include <gtk/gtk.h>

#include <functional>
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
};

class Package {
 public:
  virtual ~Package() = default;

  // The package's npm name, for errors.
  virtual std::string name() const = 0;

  // Sets the application hooks the package needs.
  virtual void configureApplication(ApplicationConfig& /*config*/) {}
};

} // namespace rngtk
