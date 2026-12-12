#include "ComboRowComponentView.h"

#include <algorithm>
#include <vector>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

bool sameItems(
    const std::vector<AdwComboRowItemsStruct>& a,
    const std::vector<AdwComboRowItemsStruct>& b) {
  return std::ranges::equal(a, b, [](const auto& x, const auto& y) {
    return x.value == y.value && x.label == y.label;
  });
}

} // namespace

ComboRowComponentView::ComboRowComponentView(RngtkView* view)
    : ComponentView(view),
      row_(ADW_COMBO_ROW(g_object_ref_sink(adw_combo_row_new()))) {
  // Its title and subtitle are the app's text, not Pango markup.
  adw_preferences_row_set_use_markup(ADW_PREFERENCES_ROW(row_), FALSE);
  // The labels, which the row shows, and searches with enableSearch.
  g_autoptr(GtkExpression) label =
      gtk_property_expression_new(GTK_TYPE_STRING_OBJECT, nullptr, "string");
  adw_combo_row_set_expression(row_, label);
  g_signal_connect(
      row_, "notify::selected", G_CALLBACK(onSelectedNotify), this);
  sizedByGtk_.setContainerChild(GTK_WIDGET(row_));
}

ComboRowComponentView::~ComboRowComponentView() {
  g_signal_handlers_disconnect_by_data(row_, this);
  sides_.clear();
  sizedByGtk_.setContainerChild(nullptr);
  g_clear_object(&row_);
}

void ComboRowComponentView::mountChild(RngtkView* child, int index) {
  sides_.mountChild(child, index);
}

void ComboRowComponentView::unmountChild(RngtkView* child, int /*index*/) {
  sides_.unmountChild(child);
}

void ComboRowComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setValue") {
    value_ = args[0].asString();
    showValue();
  } else {
    ComponentView::handleCommand(commandName, args);
  }
}

void ComboRowComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwComboRowProps&>(*props);
  // None of it is a person's choice: libadwaita chooses an item of its own as
  // it takes a model, and as use-subtitle changes, which showValue replaces.
  changing_ = true;
  adw_preferences_row_set_title(
      ADW_PREFERENCES_ROW(row_), newProps.title.c_str());
  if (!props_ ||
      !sameItems(propsAs<AdwComboRowProps>().items, newProps.items)) {
    updateItems(newProps);
  }
  adw_combo_row_set_use_subtitle(row_, newProps.useSubtitle);
  // With use-subtitle, the row shows the chosen item's label there itself.
  if (!newProps.useSubtitle) {
    adw_action_row_set_subtitle(
        ADW_ACTION_ROW(row_), newProps.subtitle.c_str());
  }
  adw_combo_row_set_enable_search(row_, newProps.enableSearch);
  gtk_widget_set_sensitive(GTK_WIDGET(row_), !newProps.disabled);
  changing_ = false;
  value_ = newProps.value;
  showValue();
}

void ComboRowComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void ComboRowComponentView::updateItems(const AdwComboRowProps& props) {
  std::vector<const char*> labels;
  labels.reserve(props.items.size() + 1);
  values_.clear();
  for (const auto& item : props.items) {
    labels.push_back(item.label.c_str());
    values_.push_back(item.value);
  }
  labels.push_back(nullptr);
  g_autoptr(GtkStringList) model = gtk_string_list_new(labels.data());
  adw_combo_row_set_model(row_, G_LIST_MODEL(model));
}

void ComboRowComponentView::showValue() {
  // The row always shows one of its items: it chooses none only without
  // any.
  const auto it = std::ranges::find(values_, value_);
  changing_ = true;
  adw_combo_row_set_selected(
      row_,
      it != values_.end()   ? static_cast<guint>(it - values_.begin())
          : values_.empty() ? GTK_INVALID_LIST_POSITION
                            : 0);
  changing_ = false;
}

void ComboRowComponentView::onSelectedNotify(
    GObject* /*row*/,
    GParamSpec* /*property*/,
    gpointer self) {
  auto* comboRow = static_cast<ComboRowComponentView*>(self);
  const guint selected = adw_combo_row_get_selected(comboRow->row_);
  if (comboRow->changing_ || selected >= comboRow->values_.size()) {
    return;
  }
  const std::string& value = comboRow->values_[selected];
  if (value == comboRow->value_) {
    return;
  }
  if (const auto* emitter =
          comboRow->eventEmitterAs<AdwComboRowEventEmitter>()) {
    emitter->onValueChange({.value = value});
  }
}

} // namespace rngtk::adwaita
