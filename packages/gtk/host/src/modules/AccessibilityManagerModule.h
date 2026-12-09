#pragma once

#include "app/DesktopSettings.h"
#include "mounting/GtkMountingManager.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <mutex>
#include <string>

namespace rngtk {

// AccessibilityInfo's module, as iOS's RCTAccessibilityManager, whose spec
// upstream's JavaScript takes on gtk: the desktop's accessibility settings,
// with an event as each changes, announcements, which assistive technologies
// read out, and moving the focus to a view. GTK has no counterpart for bold
// text, grayscale, inverted colors, reduced transparency or cross-fade
// transitions, which are off.
class AccessibilityManagerModule
    : public facebook::react::NativeAccessibilityManagerCxxSpec<
          AccessibilityManagerModule>,
      public DesktopSettings::Observer {
 public:
  AccessibilityManagerModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<const DesktopSettings> desktopSettings,
      std::weak_ptr<GtkMountingManager> mountingManager)
      : NativeAccessibilityManagerCxxSpec(std::move(jsInvoker)),
        desktopSettings_(std::move(desktopSettings)),
        mountingManager_(std::move(mountingManager)),
        lastAccessibility_(desktopSettings_->accessibility()) {}

  void getCurrentBoldTextState(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Function onSuccess,
      facebook::jsi::Function onError);
  void getCurrentGrayscaleState(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Function onSuccess,
      facebook::jsi::Function onError);
  void getCurrentInvertColorsState(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Function onSuccess,
      facebook::jsi::Function onError);
  // Whether the desktop turns animations off.
  void getCurrentReduceMotionState(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Function onSuccess,
      facebook::jsi::Function onError);
  // Whether the desktop prefers more contrast, as GNOME's high contrast.
  void getCurrentDarkerSystemColorsState(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Function onSuccess,
      facebook::jsi::Function onError);
  void getCurrentPrefersCrossFadeTransitionsState(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Function onSuccess,
      facebook::jsi::Function onError);
  void getCurrentReduceTransparencyState(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Function onSuccess,
      facebook::jsi::Function onError);
  // iOS's Show Borders, which GNOME has no setting for.
  void getCurrentShowBordersState(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Function onSuccess,
      facebook::jsi::Function onError);
  // Whether a screen reader runs.
  void getCurrentVoiceOverState(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Function onSuccess,
      facebook::jsi::Function onError);
  // iOS's Dynamic Type sizes. GTK's text scaling is the font scale instead.
  void setAccessibilityContentSizeMultipliers(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Object multipliers);
  // Gives the keyboard focus to the view, where assistive technologies
  // follow it, if it can take it.
  void setAccessibilityFocus(facebook::jsi::Runtime& rt, double reactTag);
  void announceForAccessibility(
      facebook::jsi::Runtime& rt,
      const std::string& announcement);
  // With its priority; GTK queues every announcement.
  void announceForAccessibilityWithOptions(
      facebook::jsi::Runtime& rt,
      const std::string& announcement,
      facebook::jsi::Object options);

  void desktopSettingsChanged(const DesktopSettings& settings) override;

 private:
  DesktopSettings::Accessibility read();
  static void announce(
      const std::string& announcement,
      GtkAccessibleAnnouncementPriority priority);

  std::shared_ptr<const DesktopSettings> desktopSettings_;
  std::weak_ptr<GtkMountingManager> mountingManager_;
  // What JavaScript heard of last: read on its thread, changed on the main
  // thread.
  std::mutex mutex_;
  DesktopSettings::Accessibility lastAccessibility_;
};

} // namespace rngtk
