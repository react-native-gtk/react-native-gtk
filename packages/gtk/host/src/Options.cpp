#include "Options.h"

#include <glib.h>

#include <cstdlib>
#include <iostream>

namespace rngtk {

std::optional<Options> parseOptions(
    int argc,
    char** argv,
    const std::string& defaultAppName,
    const std::string& defaultBundle) {
  gchar* bundle = nullptr;
#ifdef RNGTK_DEV
  gchar* devServer = nullptr;
  gchar* entry = nullptr;
#endif
  GOptionEntry entries[] = {
      {"bundle",
       0,
       0,
       G_OPTION_ARG_FILENAME,
       &bundle,
#ifdef RNGTK_DEV
       "Load the app from this bundle file instead of Metro",
#else
       "Load the app from this bundle file",
#endif
       "FILE"},
#ifdef RNGTK_DEV
      {"dev-server",
       0,
       0,
       G_OPTION_ARG_STRING,
       &devServer,
       "Load the app from Metro at this address (default: localhost:8081)",
       "HOST:PORT"},
      {"entry",
       0,
       0,
       G_OPTION_ARG_STRING,
       &entry,
       "The entry file Metro bundles, without extension (default: index)",
       "PATH"},
#endif
      // Ends the list. G_OPTION_ENTRY_NULL does not compile as C++.
      {}};
  GOptionContext* context = g_option_context_new(
      defaultAppName.empty() ? "APP-NAME - run a React Native app with GTK"
                             : "[APP-NAME] - run the app with GTK");
#ifdef RNGTK_DEV
  g_option_context_set_summary(
      context,
      defaultBundle.empty()
          ? "Loads the app from Metro, with reload, Fast Refresh and the "
            "debugger, unless --bundle is given. With both --bundle and "
            "--dev-server, the bundle is the fallback when Metro is not "
            "running."
          : "Loads the app's bundle, unless --bundle or --dev-server says "
            "otherwise. With both, the bundle is the fallback when Metro is "
            "not running.");
#else
  g_option_context_set_summary(
      context,
      defaultBundle.empty() ? "Loads the app from the bundle --bundle gives."
                            : "Loads the app's bundle, unless --bundle gives "
                              "another.");
#endif
  g_option_context_add_main_entries(context, entries, nullptr);

  std::optional<Options> options;
  GError* error = nullptr;
  if (!g_option_context_parse(context, &argc, &argv, &error)) {
    std::cerr << error->message << '\n';
    g_error_free(error);
  } else if (argc > 2 || (argc < 2 && defaultAppName.empty())) {
    gchar* help = g_option_context_get_help(context, TRUE, nullptr);
    std::cerr << help;
    g_free(help);
  } else {
#ifdef RNGTK_DEV
    // Without --bundle or --dev-server, the app's own bundle, if it has one.
    const bool useDefaultBundle =
        bundle == nullptr && devServer == nullptr && !defaultBundle.empty();
#else
    const bool useDefaultBundle = bundle == nullptr;
#endif
    options = Options{
        .appName = argc == 2 ? argv[1] : defaultAppName,
        .bundlePath = bundle != nullptr ? bundle
            : useDefaultBundle          ? defaultBundle
                                        : ""};
#ifdef RNGTK_DEV
    options->entry = entry != nullptr ? entry : "index";
    if (devServer != nullptr || options->bundlePath.empty()) {
      const std::string address =
          devServer != nullptr ? devServer : "localhost:8081";
      const auto separator = address.rfind(':');
      const auto port = separator == std::string::npos
          ? 0
          : std::strtoul(address.c_str() + separator + 1, nullptr, 10);
      if (port == 0 || port > 65535) {
        std::cerr << "--dev-server must be HOST:PORT, not " << address << '\n';
        options.reset();
      } else {
        options->devServer = DevServer{
            .host = address.substr(0, separator),
            .port = static_cast<uint32_t>(port)};
      }
    }
#else
    if (options->bundlePath.empty()) {
      std::cerr << "A release build runs a bundle file: give it with "
                   "--bundle.\n";
      options.reset();
    }
#endif
  }
  g_free(bundle);
#ifdef RNGTK_DEV
  g_free(devServer);
  g_free(entry);
#endif
  g_option_context_free(context);
  return options;
}

} // namespace rngtk
