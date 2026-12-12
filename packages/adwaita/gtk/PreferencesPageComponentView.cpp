#include "PreferencesPageComponentView.h"

#include "PreferencesGroupComponentView.h"

#include <glog/logging.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>

#include <algorithm>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

// The group a child shows, once the page holds it.
AdwPreferencesGroup* groupOf(RngtkView* child) {
  return ADW_PREFERENCES_GROUP(containerChildOf(child));
}

// Whether a child is a group the page holds.
bool isGroup(RngtkView* child) {
  GtkWidget* widget = containerChildOf(child);
  return widget != nullptr && ADW_IS_PREFERENCES_GROUP(widget);
}

} // namespace

PreferencesPageComponentView::PreferencesPageComponentView(RngtkView* view)
    : ComponentView(view),
      page_(ADW_PREFERENCES_PAGE(adw_preferences_page_new())) {
  setViewNativeChild(view_, GTK_WIDGET(page_));
}

PreferencesPageComponentView::~PreferencesPageComponentView() {
  for (RngtkView* child : children_) {
    if (isGroup(child)) {
      adw_preferences_page_remove(page_, groupOf(child));
    }
  }
  setViewNativeChild(view_, nullptr);
}

void PreferencesPageComponentView::mountChild(RngtkView* child, int index) {
  // Every child, so the indexes of those after it stay React's.
  children_.insert(
      children_.begin() +
          std::clamp(index, 0, static_cast<int>(children_.size())),
      child);
  auto* group =
      dynamic_cast<PreferencesGroupComponentView*>(componentViewOf(child));
  if (group == nullptr) {
    LOG(WARNING) << "A PreferencesPage's children must be PreferencesGroups";
    return;
  }
  group->holdInContainer();
  // Among the groups before it.
  const auto position = std::ranges::count_if(
      children_.begin(), std::ranges::find(children_, child), isGroup);
  adw_preferences_page_insert(
      page_, groupOf(child), static_cast<int>(position));
}

void PreferencesPageComponentView::unmountChild(
    RngtkView* child,
    int /*index*/) {
  std::erase(children_, child);
  if (isGroup(child)) {
    adw_preferences_page_remove(page_, groupOf(child));
  }
}

void PreferencesPageComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwPreferencesPageProps&>(*props);
  // The page reads its description as Pango markup.
  g_autofree char* description =
      g_markup_escape_text(newProps.description.c_str(), -1);
  adw_preferences_page_set_description(page_, description);
  adw_preferences_page_set_description_centered(
      page_, newProps.descriptionCentered);
}

} // namespace rngtk::adwaita
