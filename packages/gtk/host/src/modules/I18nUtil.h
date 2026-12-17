#pragma once

#include <glib.h>

#include <mutex>
#include <string>

namespace rngtk {

// Whether the app lays out right to left, as Android's I18nUtil decides it:
// in a language GTK writes right to left (gtk_get_locale_direction), unless
// the app has turned that off (allowRTL), or always, if the app forces it
// (forceRTL). What the app sets is kept in a key file in its data directory,
// as Android keeps it in its shared preferences, for the next React instance,
// after a reload or at the next launch. Any thread.
class I18nUtil {
 public:
  // The app's, in the host's context container.
  static constexpr const char* kContextContainerKey = "rngtk.I18nUtil";

  // How a React instance lays out, decided as it starts.
  struct Layout {
    // In the instance's context container.
    static constexpr const char* kContextContainerKey = "rngtk.I18nUtil.Layout";

    bool isRTL{false};
    // Whether left and right styles mean start and end while it lays out
    // right to left.
    bool doLeftAndRightSwapInRTL{true};
  };

  // Keeps what the app sets in the key file at `path`. Main thread, where it
  // reads GTK's direction for the person's language.
  explicit I18nUtil(std::string path);
  ~I18nUtil();
  I18nUtil(const I18nUtil&) = delete;
  I18nUtil& operator=(const I18nUtil&) = delete;

  Layout layout() const;
  void allowRTL(bool allow);
  void forceRTL(bool force);
  void swapLeftAndRightInRTL(bool swap);

 private:
  bool get(const char* key, bool defaultValue) const;
  void set(const char* key, bool value);

  const std::string path_;
  const bool isLanguageRTL_;
  mutable std::mutex mutex_;
  GKeyFile* keyFile_;
};

} // namespace rngtk
