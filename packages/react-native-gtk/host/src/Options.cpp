#include "Options.h"

#include <glib.h>

#include <cstdlib>
#include <iostream>

namespace rngtk {

std::optional<Options> parseOptions(int argc, char** argv) {
  gchar* bundle = nullptr;
  gchar* devServer = nullptr;
  gchar* entry = nullptr;
  GOptionEntry entries[] = {
      {"bundle",
       0,
       0,
       G_OPTION_ARG_FILENAME,
       &bundle,
       "Load the app from this bundle file instead of Metro",
       "FILE"},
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
      // Ends the list. G_OPTION_ENTRY_NULL does not compile as C++.
      {}};
  GOptionContext* context =
      g_option_context_new("APP-NAME - run a React Native app with GTK");
  g_option_context_set_summary(
      context,
      "Loads the app from Metro, with reload, Fast Refresh and the debugger, "
      "unless --bundle is given. With both --bundle and --dev-server, the "
      "bundle is the fallback when Metro is not running.");
  g_option_context_add_main_entries(context, entries, nullptr);

  std::optional<Options> options;
  GError* error = nullptr;
  if (!g_option_context_parse(context, &argc, &argv, &error)) {
    std::cerr << error->message << '\n';
    g_error_free(error);
  } else if (argc != 2) {
    gchar* help = g_option_context_get_help(context, TRUE, nullptr);
    std::cerr << help;
    g_free(help);
  } else {
    options = Options{
        .appName = argv[1],
        .bundlePath = bundle != nullptr ? bundle : "",
        .entry = entry != nullptr ? entry : "index"};
    if (devServer != nullptr || bundle == nullptr) {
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
  }
  g_free(bundle);
  g_free(devServer);
  g_free(entry);
  g_option_context_free(context);
  return options;
}

} // namespace rngtk
