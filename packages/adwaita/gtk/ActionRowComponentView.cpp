#include "ActionRowComponentView.h"

namespace rngtk::adwaita {

using namespace facebook::react;

ActionRowComponentView::ActionRowComponentView(RngtkView* view)
    : ComponentView(view),
      row_(ADW_ACTION_ROW(g_object_ref_sink(adw_action_row_new()))) {
  // Its title and subtitle are the app's text, not Pango markup.
  adw_preferences_row_set_use_markup(ADW_PREFERENCES_ROW(row_), FALSE);
  g_signal_connect(row_, "activated", G_CALLBACK(onActivated), this);
  sizedByGtk_.setContainerChild(GTK_WIDGET(row_));
}

ActionRowComponentView::~ActionRowComponentView() {
  g_signal_handlers_disconnect_by_data(row_, this);
  sides_.clear();
  sizedByGtk_.setContainerChild(nullptr);
  g_clear_object(&row_);
}

void ActionRowComponentView::mountChild(RngtkView* child, int index) {
  sides_.mountChild(child, index);
}

void ActionRowComponentView::unmountChild(RngtkView* child, int /*index*/) {
  sides_.unmountChild(child);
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
