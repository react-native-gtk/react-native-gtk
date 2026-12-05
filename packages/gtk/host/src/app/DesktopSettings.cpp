#include "app/DesktopSettings.h"

#include <algorithm>

namespace rngtk {

using facebook::react::FontRendering;
using facebook::react::TextFonts;

DesktopSettings::ColorScheme DesktopSettings::colorScheme() const {
  std::scoped_lock lock(mutex_);
  return colorScheme_;
}

DesktopSettings::Accessibility DesktopSettings::accessibility() const {
  std::scoped_lock lock(mutex_);
  return accessibility_;
}

facebook::react::Size DesktopSettings::scrollbars() const {
  std::scoped_lock lock(mutex_);
  return scrollbars_;
}

float DesktopSettings::fontScale() const {
  std::scoped_lock lock(mutex_);
  return fontScale_;
}

std::shared_ptr<const TextFonts> DesktopSettings::textFonts() const {
  std::scoped_lock lock(mutex_);
  return fonts_;
}

void DesktopSettings::setColorScheme(ColorScheme colorScheme) {
  {
    std::scoped_lock lock(mutex_);
    if (colorScheme_ == colorScheme) {
      return;
    }
    colorScheme_ = colorScheme;
  }
  notify();
}

void DesktopSettings::setAccessibility(const Accessibility& accessibility) {
  {
    std::scoped_lock lock(mutex_);
    if (accessibility_ == accessibility) {
      return;
    }
    accessibility_ = accessibility;
  }
  notify();
}

void DesktopSettings::setScrollbars(facebook::react::Size scrollbars) {
  {
    std::scoped_lock lock(mutex_);
    if (scrollbars_ == scrollbars) {
      return;
    }
    scrollbars_ = scrollbars;
  }
  notify();
}

void DesktopSettings::setFontScale(float fontScale) {
  {
    std::scoped_lock lock(mutex_);
    if (fontScale_ == fontScale) {
      return;
    }
    fontScale_ = fontScale;
  }
  notify();
}

void DesktopSettings::setFonts(
    std::string defaultFamily,
    FontRendering rendering,
    unsigned fontconfigTimestamp) {
  {
    std::scoped_lock lock(mutex_);
    if (fonts_->defaultFamily == defaultFamily &&
        fonts_->rendering == rendering &&
        fontconfigTimestamp_ == fontconfigTimestamp) {
      return;
    }
    fontconfigTimestamp_ = fontconfigTimestamp;
    fonts_ = std::make_shared<const TextFonts>(TextFonts{
        .defaultFamily = std::move(defaultFamily),
        .rendering = std::move(rendering),
        .revision = fonts_->revision + 1});
  }
  notify();
}

void DesktopSettings::addObserver(std::weak_ptr<Observer> observer) const {
  std::scoped_lock lock(mutex_);
  std::erase_if(
      observers_, [](const auto& existing) { return existing.expired(); });
  observers_.push_back(std::move(observer));
}

void DesktopSettings::notify() {
  std::vector<std::shared_ptr<Observer>> observers;
  {
    std::scoped_lock lock(mutex_);
    for (const auto& observer : observers_) {
      if (auto strongObserver = observer.lock()) {
        observers.push_back(std::move(strongObserver));
      }
    }
  }
  for (const auto& observer : observers) {
    observer->desktopSettingsChanged(*this);
  }
}

} // namespace rngtk
