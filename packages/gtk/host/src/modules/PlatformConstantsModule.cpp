#include "modules/PlatformConstantsModule.h"

#include <cxxreact/ReactNativeVersion.h>
#include <gtk/gtk.h>

#include <string_view>
#include <unordered_map>

namespace rngtk {

using namespace facebook::react;

namespace {

// The system's os-release: in a Flatpak, the one the sandbox has of the
// system it runs on, rather than its runtime's, which is /etc's there.
constexpr const char* kOsReleaseFiles[] = {
    "/run/host/os-release",
    "/etc/os-release",
    "/usr/lib/os-release",
};

// The fields of the first os-release there is, whose values are quoted as a
// shell's, as GLib reads them.
std::unordered_map<std::string, std::string> readOsRelease() {
  std::unordered_map<std::string, std::string> fields;
  for (const char* file : kOsReleaseFiles) {
    g_autofree char* contents = nullptr;
    if (!g_file_get_contents(file, &contents, nullptr, nullptr)) {
      continue;
    }
    g_auto(GStrv) lines = g_strsplit(contents, "\n", -1);
    for (char** line = lines; *line != nullptr; line++) {
      const std::string_view text = *line;
      const auto equals = text.find('=');
      if (text.starts_with('#') || equals == std::string_view::npos) {
        continue;
      }
      g_autofree char* value = g_shell_unquote(*line + equals + 1, nullptr);
      if (value != nullptr) {
        fields.emplace(std::string(text.substr(0, equals)), value);
      }
    }
    break;
  }
  return fields;
}

} // namespace

PlatformConstantsGtk PlatformConstantsModule::getConstants(
    facebook::jsi::Runtime& /*rt*/) {
  auto osRelease = readOsRelease();
  const auto field =
      [&osRelease](const char* key) -> std::optional<std::string> {
    const auto found = osRelease.find(key);
    if (found == osRelease.end() || found->second.empty()) {
      return std::nullopt;
    }
    return found->second;
  };
  const char* desktop = g_getenv("XDG_CURRENT_DESKTOP");
  g_autofree char* gtkVersion = g_strdup_printf(
      "%u.%u.%u",
      gtk_get_major_version(),
      gtk_get_minor_version(),
      gtk_get_micro_version());
  return PlatformConstantsGtk{
      .isTesting = false,
      .reactNativeVersion =
          {
              .major = ReactNativeVersion.Major,
              .minor = ReactNativeVersion.Minor,
              .patch = ReactNativeVersion.Patch,
              .prerelease = ReactNativeVersion.Prerelease.empty()
                  ? std::nullopt
                  : std::optional<std::string>(ReactNativeVersion.Prerelease),
          },
      .gtkVersion = gtkVersion,
      // os-release's default.
      .systemName = field("NAME").value_or("Linux"),
      .osVersion = field("VERSION_ID"),
      .desktop = desktop != nullptr && *desktop != '\0'
          ? std::optional<std::string>(desktop)
          : std::nullopt,
      .isFlatpak = g_file_test("/.flatpak-info", G_FILE_TEST_EXISTS) != FALSE,
  };
}

} // namespace rngtk
