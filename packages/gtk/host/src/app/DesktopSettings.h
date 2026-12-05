#pragma once

#include <react/renderer/graphics/Size.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

#include <cstdint>
#include <memory>
#include <mutex>
#include <string>
#include <vector>

namespace rngtk {

// What the desktop's settings give the whole app, whatever its windows: the
// color scheme, which Appearance reports, the accessibility settings,
// AccessibilityInfo's, the room scrollbars take, which ScrollViews lay out
// with, how much text is enlarged, and the fonts text takes. The host sets
// it on the main thread as they change (GtkSettingsWatch); the modules, the
// shadow tree and text read it on any thread, and hear of changes.
class DesktopSettings : public facebook::react::TextFontsSource {
 public:
  // Where the host's context container holds it, as a
  // std::shared_ptr<const DesktopSettings>. Text finds it under
  // facebook::react::TextFontsKey too.
  static constexpr char kContextContainerKey[] = "RNGtkDesktopSettings";

  // As React Native names them. Light unless dark is preferred, as on iOS.
  enum class ColorScheme { Light, Dark };

  // What AccessibilityInfo reports, from the desktop's settings.
  struct Accessibility {
    // Animations are reduced or turned off (prefersReducedMotion).
    bool reduceMotion{false};
    // More contrast is preferred (gtk-interface-contrast).
    bool highContrast{false};
    // A screen reader runs, as AT-SPI reports.
    bool screenReaderEnabled{false};

    bool operator==(const Accessibility& other) const = default;
  };

  class Observer {
   public:
    virtual ~Observer() = default;
    // On the main thread.
    virtual void desktopSettingsChanged(const DesktopSettings& settings) = 0;
  };

  ColorScheme colorScheme() const;
  Accessibility accessibility() const;
  // The room GTK's scrollbars take beside what they scroll: a vertical one's
  // width and a horizontal one's height. None while they overlay it, as
  // GNOME's do unless its Overlay Scrollbars setting is off.
  facebook::react::Size scrollbars() const;
  // How much text is enlarged, from the desktop's text scaling.
  float fontScale() const;
  std::shared_ptr<const facebook::react::TextFonts> textFonts() const override;

  void setColorScheme(ColorScheme colorScheme);
  void setAccessibility(const Accessibility& accessibility);
  void setScrollbars(facebook::react::Size scrollbars);
  void setFontScale(float fontScale);
  // The fonts, under a new revision if they changed: the interface font's
  // family, how text renders, and the installed fonts, which GTK's fontconfig
  // timestamp follows.
  void setFonts(
      std::string defaultFamily,
      facebook::react::FontRendering rendering,
      unsigned fontconfigTimestamp);

  // Held weakly, so an observer goes when its owner lets it go.
  void addObserver(std::weak_ptr<Observer> observer) const;

 private:
  void notify();

  mutable std::mutex mutex_;
  ColorScheme colorScheme_{ColorScheme::Light};
  Accessibility accessibility_;
  facebook::react::Size scrollbars_;
  float fontScale_{1};
  std::shared_ptr<const facebook::react::TextFonts> fonts_{
      std::make_shared<const facebook::react::TextFonts>()};
  unsigned fontconfigTimestamp_{0};
  // Observing changes nothing of the settings.
  mutable std::vector<std::weak_ptr<Observer>> observers_;
};

} // namespace rngtk
