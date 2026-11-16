#include "ActionRowComponentView.h"

#include <glog/logging.h>

#include <algorithm>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

// As large as what it holds: GTK would stretch it to the row's height.
constexpr HeldAlignment kSideAlignment{
    .horizontal = GTK_ALIGN_START,
    .vertical = GTK_ALIGN_CENTER};

} // namespace

ActionRowComponentView::ActionRowComponentView(RngtkView* view)
    : ComponentView(view),
      row_(ADW_ACTION_ROW(g_object_ref_sink(adw_action_row_new()))),
      prefixes_(
          HeldViews::Adds::First,
          kSideAlignment,
          [this](GtkWidget* slot) { adw_action_row_add_prefix(row_, slot); },
          [this](GtkWidget* slot) { adw_action_row_remove(row_, slot); }),
      suffixes_(
          HeldViews::Adds::Last,
          kSideAlignment,
          [this](GtkWidget* slot) { adw_action_row_add_suffix(row_, slot); },
          [this](GtkWidget* slot) { adw_action_row_remove(row_, slot); }) {
  // Its title and subtitle are the app's text, not Pango markup.
  adw_preferences_row_set_use_markup(ADW_PREFERENCES_ROW(row_), FALSE);
  g_signal_connect(row_, "activated", G_CALLBACK(onActivated), this);
  sizedByGtk_.setContainerChild(GTK_WIDGET(row_));
}

ActionRowComponentView::~ActionRowComponentView() {
  g_signal_handlers_disconnect_by_data(row_, this);
  prefixes_.set({});
  suffixes_.set({});
  sizedByGtk_.setContainerChild(nullptr);
  g_object_unref(row_);
}

void ActionRowComponentView::mountChild(RngtkView* child, int index) {
  const auto slot = slotName(child);
  if (slot != "prefix" && slot != "suffix") {
    LOG(WARNING) << "An ActionRow's children must be its slots";
  }
  // Every child, so the indexes of those after it stay React's.
  children_.insert(
      children_.begin() +
          std::clamp(index, 0, static_cast<int>(children_.size())),
      child);
  pack();
}

void ActionRowComponentView::unmountChild(RngtkView* child, int /*index*/) {
  std::erase(children_, child);
  pack();
}

void ActionRowComponentView::pack() {
  prefixes_.set(slotsNamed(children_, "prefix"));
  suffixes_.set(slotsNamed(children_, "suffix"));
}

void ActionRowComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwActionRowProps&>(*props);
  adw_preferences_row_set_title(
      ADW_PREFERENCES_ROW(row_), newProps.title.c_str());
  adw_action_row_set_subtitle(row_, newProps.subtitle.c_str());
  if (newProps.appearance == AdwActionRowAppearance::Property) {
    gtk_widget_add_css_class(GTK_WIDGET(row_), "property");
  } else {
    gtk_widget_remove_css_class(GTK_WIDGET(row_), "property");
  }
  gtk_list_box_row_set_activatable(
      GTK_LIST_BOX_ROW(row_), newProps.activatable);
}

void ActionRowComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void ActionRowComponentView::onActivated(AdwActionRow* /*row*/, gpointer self) {
  auto* rowView = static_cast<ActionRowComponentView*>(self);
  if (const auto* emitter =
          rowView->eventEmitterAs<AdwActionRowEventEmitter>()) {
    emitter->onActivate({});
  }
}

} // namespace rngtk::adwaita
