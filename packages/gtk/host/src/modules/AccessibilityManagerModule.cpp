#include "modules/AccessibilityManagerModule.h"

#include "app/AppWindow.h"
#include "runtime/MainThread.h"

namespace rngtk {

using namespace facebook::react;

namespace {

void resolve(
    facebook::jsi::Runtime& rt,
    const facebook::jsi::Function& onSuccess,
    bool value) {
  onSuccess.call(rt, value);
}

} // namespace

DesktopSettings::Accessibility AccessibilityManagerModule::read() {
  std::scoped_lock lock(mutex_);
  return lastAccessibility_;
}

void AccessibilityManagerModule::getCurrentBoldTextState(
    facebook::jsi::Runtime& rt,
    facebook::jsi::Function onSuccess,
    facebook::jsi::Function /*onError*/) {
  resolve(rt, onSuccess, false);
}

void AccessibilityManagerModule::getCurrentGrayscaleState(
    facebook::jsi::Runtime& rt,
    facebook::jsi::Function onSuccess,
    facebook::jsi::Function /*onError*/) {
  resolve(rt, onSuccess, false);
}

void AccessibilityManagerModule::getCurrentInvertColorsState(
    facebook::jsi::Runtime& rt,
    facebook::jsi::Function onSuccess,
    facebook::jsi::Function /*onError*/) {
  resolve(rt, onSuccess, false);
}

void AccessibilityManagerModule::getCurrentReduceMotionState(
    facebook::jsi::Runtime& rt,
    facebook::jsi::Function onSuccess,
    facebook::jsi::Function /*onError*/) {
  resolve(rt, onSuccess, read().reduceMotion);
}

void AccessibilityManagerModule::getCurrentDarkerSystemColorsState(
    facebook::jsi::Runtime& rt,
    facebook::jsi::Function onSuccess,
    facebook::jsi::Function /*onError*/) {
  resolve(rt, onSuccess, read().highContrast);
}

void AccessibilityManagerModule::getCurrentPrefersCrossFadeTransitionsState(
    facebook::jsi::Runtime& rt,
    facebook::jsi::Function onSuccess,
    facebook::jsi::Function /*onError*/) {
  resolve(rt, onSuccess, false);
}

void AccessibilityManagerModule::getCurrentReduceTransparencyState(
    facebook::jsi::Runtime& rt,
    facebook::jsi::Function onSuccess,
    facebook::jsi::Function /*onError*/) {
  resolve(rt, onSuccess, false);
}

void AccessibilityManagerModule::getCurrentShowBordersState(
    facebook::jsi::Runtime& rt,
    facebook::jsi::Function onSuccess,
    facebook::jsi::Function /*onError*/) {
  resolve(rt, onSuccess, false);
}

void AccessibilityManagerModule::getCurrentVoiceOverState(
    facebook::jsi::Runtime& rt,
    facebook::jsi::Function onSuccess,
    facebook::jsi::Function /*onError*/) {
  resolve(rt, onSuccess, read().screenReaderEnabled);
}

void AccessibilityManagerModule::setAccessibilityContentSizeMultipliers(
    facebook::jsi::Runtime& /*rt*/,
    facebook::jsi::Object /*multipliers*/) {}

void AccessibilityManagerModule::setAccessibilityFocus(
    facebook::jsi::Runtime& /*rt*/,
    double reactTag) {
  runOnMainThread(
      [mountingManager = mountingManager_, tag = static_cast<Tag>(reactTag)] {
        if (auto strongMountingManager = mountingManager.lock()) {
          strongMountingManager->sendAccessibilityEvent(tag, "focus");
        }
      });
}

void AccessibilityManagerModule::announceForAccessibility(
    facebook::jsi::Runtime& /*rt*/,
    const std::string& announcement) {
  announce(announcement, GTK_ACCESSIBLE_ANNOUNCEMENT_PRIORITY_MEDIUM);
}

void AccessibilityManagerModule::announceForAccessibilityWithOptions(
    facebook::jsi::Runtime& rt,
    const std::string& announcement,
    facebook::jsi::Object options) {
  auto priority = GTK_ACCESSIBLE_ANNOUNCEMENT_PRIORITY_MEDIUM;
  if (auto value = options.getProperty(rt, "priority"); value.isString()) {
    const auto name = value.getString(rt).utf8(rt);
    if (name == "low") {
      priority = GTK_ACCESSIBLE_ANNOUNCEMENT_PRIORITY_LOW;
    } else if (name == "high") {
      priority = GTK_ACCESSIBLE_ANNOUNCEMENT_PRIORITY_HIGH;
    }
  }
  announce(announcement, priority);
}

void AccessibilityManagerModule::announce(
    const std::string& announcement,
    GtkAccessibleAnnouncementPriority priority) {
  // Through the window, as iOS announces through the screen.
  runOnMainThread([announcement, priority] {
    if (GtkWindow* window = activeAppWindow()) {
      gtk_accessible_announce(
          GTK_ACCESSIBLE(window), announcement.c_str(), priority);
    }
  });
}

void AccessibilityManagerModule::desktopSettingsChanged(
    const DesktopSettings& settings) {
  const auto accessibility = settings.accessibility();
  DesktopSettings::Accessibility previous;
  {
    std::scoped_lock lock(mutex_);
    if (accessibility == lastAccessibility_) {
      return;
    }
    previous = lastAccessibility_;
    lastAccessibility_ = accessibility;
  }
  const auto send = [this, &previous, &accessibility](
                        const char* eventName,
                        bool DesktopSettings::Accessibility::* setting) {
    if (previous.*setting == accessibility.*setting) {
      return;
    }
    emitDeviceEvent(
        eventName,
        [value = accessibility.*setting](
            facebook::jsi::Runtime& /*rt*/,
            std::vector<facebook::jsi::Value>& args) {
          args.emplace_back(value);
        });
  };
  send("reduceMotionChanged", &DesktopSettings::Accessibility::reduceMotion);
  send(
      "darkerSystemColorsChanged",
      &DesktopSettings::Accessibility::highContrast);
  send(
      "screenReaderChanged",
      &DesktopSettings::Accessibility::screenReaderEnabled);
}

} // namespace rngtk
