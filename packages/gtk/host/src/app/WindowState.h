#pragma once

#include <react/renderer/graphics/Size.h>

#include <memory>
#include <mutex>
#include <vector>

namespace rngtk {

// What React Native's DeviceInfo, AppState, Appearance and AccessibilityInfo
// modules report about the app's window: its size and the screen's, its scale
// and font scale, whether it is active, its color scheme, and the desktop's
// accessibility settings. The host sets it on the main thread as these
// change; the modules read it on any thread, and hear of changes to report to
// JavaScript.
class WindowState {
 public:
  // Where the host's context container holds it, as a
  // std::shared_ptr<const WindowState>.
  static constexpr char kContextContainerKey[] = "RNGtkWindowState";

  struct Metrics {
    facebook::react::Size window;
    facebook::react::Size screen;
    // Device pixels per logical pixel.
    float scale{1};
    // How much text is enlarged, from the desktop's text scaling.
    float fontScale{1};

    bool operator==(const Metrics& other) const = default;
  };

  // As React Native names them: active while the window has the focus,
  // inactive while it is visible without it, background while it is not
  // visible.
  enum class Activity { Active, Inactive, Background };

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
    virtual void windowStateChanged(const WindowState& state) = 0;
  };

  Metrics metrics() const;
  Activity activity() const;
  ColorScheme colorScheme() const;
  Accessibility accessibility() const;

  void setMetrics(const Metrics& metrics);
  void setActivity(Activity activity);
  void setColorScheme(ColorScheme colorScheme);
  void setAccessibility(const Accessibility& accessibility);

  // Held weakly, so an observer goes when its owner lets it go.
  void addObserver(std::weak_ptr<Observer> observer) const;

 private:
  void notify();

  mutable std::mutex mutex_;
  Metrics metrics_;
  Activity activity_{Activity::Active};
  ColorScheme colorScheme_{ColorScheme::Light};
  Accessibility accessibility_;
  // Observing changes nothing of the state.
  mutable std::vector<std::weak_ptr<Observer>> observers_;
};

} // namespace rngtk
