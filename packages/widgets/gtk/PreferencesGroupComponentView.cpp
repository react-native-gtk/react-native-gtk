#include "PreferencesGroupComponentView.h"

#include <glog/logging.h>
#include <rngtk/Slot.h>

#include <algorithm>

namespace rngtk::widgets {

using namespace facebook::react;

namespace {

// Whether a child is a row, which the group's list holds in its view's place.
bool isRow(RngtkView* child) {
  GtkWidget* widget = containerChildOf(child);
  return widget != nullptr && GTK_IS_LIST_BOX_ROW(widget);
}

// The group reads its title and description as Pango markup.
void setPlainText(
    void (*set)(AdwPreferencesGroup*, const char*),
    AdwPreferencesGroup* group,
    const std::string& text) {
  g_autofree char* markup = g_markup_escape_text(text.c_str(), -1);
  set(group, markup);
}

} // namespace

PreferencesGroupComponentView::PreferencesGroupComponentView(RngtkView* view)
    : ComponentView(view),
      group_(ADW_PREFERENCES_GROUP(
          g_object_ref_sink(adw_preferences_group_new()))),
      // The group adds each row after the others, to its list.
      rows_(
          HeldViews::Adds::Last,
          {},
          [this](GtkWidget* row) { adw_preferences_group_add(group_, row); },
          [this](GtkWidget* row) {
            adw_preferences_group_remove(group_, row);
          }),
      // As large as what it holds, which the header centers down at its end.
      headerSuffix_(
          {.horizontal = GTK_ALIGN_END, .vertical = GTK_ALIGN_CENTER},
          [this](GtkWidget* suffix) {
            adw_preferences_group_set_header_suffix(group_, suffix);
          }),
      // As wide as the group, as tall as what it holds, below the rows.
      footer_(
          {.horizontal = GTK_ALIGN_FILL, .vertical = GTK_ALIGN_START},
          [this](GtkWidget* footer) {
            if (footerWidget_ != nullptr) {
              adw_preferences_group_remove(group_, footerWidget_);
            }
            footerWidget_ = footer;
            if (footer != nullptr) {
              adw_preferences_group_add(group_, footer);
            }
          }) {
  setViewNativeChild(view_, GTK_WIDGET(group_));
}

PreferencesGroupComponentView::~PreferencesGroupComponentView() {
  rows_.set({});
  headerSuffix_.set(nullptr);
  footer_.set(nullptr);
  sizedByGtk_.setContainerChild(nullptr);
  setViewNativeChild(view_, nullptr);
  g_clear_object(&group_);
}

void PreferencesGroupComponentView::holdInContainer() {
  if (isHeldByContainer_) {
    return;
  }
  isHeldByContainer_ = true;
  setViewNativeChild(view_, nullptr);
  sizedByGtk_.setContainerChild(GTK_WIDGET(group_));
}

void PreferencesGroupComponentView::mountChild(RngtkView* child, int index) {
  const auto slot = slotName(child);
  if (slot == "header-suffix") {
    headerSuffix_.set(child);
  } else if (slot == "footer") {
    footer_.set(child);
  } else if (!isRow(child)) {
    LOG(WARNING) << "A PreferencesGroup's children must be rows, such as "
                    "ActionRow";
  }
  // Every child, so the indexes of those after it stay React's.
  children_.insert(
      children_.begin() +
          std::clamp(index, 0, static_cast<int>(children_.size())),
      child);
  packRows();
}

void PreferencesGroupComponentView::unmountChild(
    RngtkView* child,
    int /*index*/) {
  if (child == headerSuffix_.get()) {
    headerSuffix_.set(nullptr);
  } else if (child == footer_.get()) {
    footer_.set(nullptr);
  }
  std::erase(children_, child);
  packRows();
}

void PreferencesGroupComponentView::packRows() {
  std::vector<RngtkView*> rows;
  std::ranges::copy_if(children_, std::back_inserter(rows), isRow);
  rows_.set(std::move(rows));
}

void PreferencesGroupComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwPreferencesGroupProps&>(*props);
  setPlainText(adw_preferences_group_set_title, group_, newProps.title);
  setPlainText(
      adw_preferences_group_set_description, group_, newProps.description);
  adw_preferences_group_set_separate_rows(group_, newProps.separateRows);
}

void PreferencesGroupComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

} // namespace rngtk::widgets
