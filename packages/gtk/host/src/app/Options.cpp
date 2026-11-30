#include "app/Options.h"

#include <cstdlib>
#include <iostream>

namespace rngtk {

#ifdef RNGTK_DEV

namespace {

// Whether the app's bundle exists, which a development build then loads
// without --bundle or --dev-server.
bool hasBundle(const std::string& defaultBundle) {
  return !defaultBundle.empty() &&
      g_file_test(defaultBundle.c_str(), G_FILE_TEST_IS_REGULAR);
}

} // namespace

void addOptions(
    GApplication* application,
    const std::string& defaultAppName,
    const std::string& defaultBundle) {
  // Without arg_data, GApplication keeps what the command line gives in the
  // dictionary handle-local-options gets.
  const GOptionEntry entries[] = {
      {"bundle",
       0,
       0,
       G_OPTION_ARG_FILENAME,
       nullptr,
       "Load the app from this bundle file instead of Metro",
       "FILE"},
      {"dev-server",
       0,
       0,
       G_OPTION_ARG_STRING,
       nullptr,
       "Load the app from Metro at this address (default: localhost:8081)",
       "HOST:PORT"},
      {"entry",
       0,
       0,
       G_OPTION_ARG_STRING,
       nullptr,
       "The entry file Metro bundles, without extension (default: the app's)",
       "PATH"},
      // The app's name, which GApplication would otherwise take for a file
      // to open.
      {G_OPTION_REMAINING,
       0,
       0,
       G_OPTION_ARG_STRING_ARRAY,
       nullptr,
       nullptr,
       nullptr},
      // Ends the list. G_OPTION_ENTRY_NULL does not compile as C++.
      {}};
  g_application_add_main_option_entries(application, entries);
  g_application_set_option_context_parameter_string(
      application, defaultAppName.empty() ? "APP-NAME" : "[APP-NAME]");
  g_application_set_option_context_summary(
      application,
      hasBundle(defaultBundle)
          ? "Runs the app registered as APP-NAME. Loads the app's bundle, "
            "unless --bundle or --dev-server says otherwise. With both, the "
            "bundle is the fallback when Metro is not running."
          : "Runs the app registered as APP-NAME. Loads it from Metro, with "
            "reload, Fast Refresh and the debugger, unless --bundle is "
            "given. With both --bundle and --dev-server, the bundle is the "
            "fallback when Metro is not running.");
}

std::optional<Options> readOptions(
    GVariantDict* options,
    const std::string& defaultAppName,
    const std::string& defaultBundle,
    const std::string& defaultEntry) {
  // The strings are the dictionary's; only the array is the caller's.
  const g_autofree gchar** names = nullptr;
  g_variant_dict_lookup(options, G_OPTION_REMAINING, "^a&s", &names);
  const guint nameCount =
      names != nullptr ? g_strv_length(const_cast<gchar**>(names)) : 0;
  std::string appName = nameCount == 1 ? names[0] : defaultAppName;
  if (nameCount > 1) {
    std::cerr << "Give one app name, not " << nameCount << ".\n";
    return std::nullopt;
  }
  if (appName.empty()) {
    std::cerr << "Give the name of the app to run, as AppRegistry registers "
                 "it: "
              << g_get_prgname() << " APP-NAME\n";
    return std::nullopt;
  }

  const char* bundle = nullptr;
  const char* devServer = nullptr;
  const char* entry = nullptr;
  g_variant_dict_lookup(options, "bundle", "^&ay", &bundle);
  g_variant_dict_lookup(options, "dev-server", "&s", &devServer);
  g_variant_dict_lookup(options, "entry", "&s", &entry);
  // Without --bundle or --dev-server, the app's own bundle, if it exists.
  const bool useDefaultBundle =
      bundle == nullptr && devServer == nullptr && hasBundle(defaultBundle);
  Options result{
      .appName = std::move(appName),
      .bundlePath = bundle != nullptr ? bundle
          : useDefaultBundle          ? defaultBundle
                                      : "",
      .entry = entry != nullptr ? entry : defaultEntry};
  if (devServer == nullptr && !result.bundlePath.empty()) {
    return result;
  }
  const std::string address =
      devServer != nullptr ? devServer : "localhost:8081";
  const auto separator = address.rfind(':');
  const auto port = separator == std::string::npos
      ? 0
      : std::strtoul(address.c_str() + separator + 1, nullptr, 10);
  if (port == 0 || port > 65535) {
    std::cerr << "--dev-server must be HOST:PORT, not " << address << '\n';
    return std::nullopt;
  }
  result.devServer = DevServer{
      .host = address.substr(0, separator),
      .port = static_cast<uint32_t>(port)};
  return result;
}

#else

void addOptions(
    GApplication* /*application*/,
    const std::string& /*defaultAppName*/,
    const std::string& /*defaultBundle*/) {}

std::optional<Options> readOptions(
    GVariantDict* /*options*/,
    const std::string& defaultAppName,
    const std::string& defaultBundle,
    const std::string& /*defaultEntry*/) {
  if (defaultAppName.empty() || defaultBundle.empty()) {
    std::cerr << "A release build runs the app it was built for, with its "
                 "bundle, which this one does not name.\n";
    return std::nullopt;
  }
  return Options{.appName = defaultAppName, .bundlePath = defaultBundle};
}

#endif

} // namespace rngtk
