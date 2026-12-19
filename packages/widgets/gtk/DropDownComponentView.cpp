#include "DropDownComponentView.h"

#include <algorithm>

namespace rngtk::widgets {

using namespace facebook::react;

namespace {

bool sameItems(
    const std::vector<GtkDropDownItemsStruct>& a,
    const std::vector<GtkDropDownItemsStruct>& b) {
  return std::ranges::equal(a, b, [](const auto& x, const auto& y) {
    return x.value == y.value && x.label == y.label;
  });
}

} // namespace

DropDownComponentView::DropDownComponentView(RngtkView* view)
    : ComponentView(view),
      // GtkDropDown shows a GtkStringList's strings itself.
      dropDown_(GTK_DROP_DOWN(gtk_drop_down_new(nullptr, nullptr))) {
  g_signal_connect(
      dropDown_, "notify::selected", G_CALLBACK(onSelectedNotify), this);
  setViewNativeChild(view_, GTK_WIDGET(dropDown_));
}

DropDownComponentView::~DropDownComponentView() {
  g_signal_handlers_disconnect_by_data(dropDown_, this);
  setViewNativeChild(view_, nullptr);
}

void DropDownComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setValue") {
    value_ = args[0].asString();
    showValue();
  } else {
    ComponentView::handleCommand(commandName, args);
  }
}

void DropDownComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const GtkDropDownProps&>(*props);
  if (!props_ ||
      !sameItems(propsAs<GtkDropDownProps>().items, newProps.items)) {
    updateItems(newProps);
  }
  gtk_widget_set_sensitive(GTK_WIDGET(dropDown_), !newProps.disabled);
  value_ = newProps.value;
  showValue();
}

void DropDownComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void DropDownComponentView::updateItems(const GtkDropDownProps& props) {
  std::vector<const char*> labels;
  labels.reserve(props.items.size() + 1);
  values_.clear();
  for (const auto& item : props.items) {
    labels.push_back(item.label.c_str());
    values_.push_back(item.value);
  }
  labels.push_back(nullptr);
  g_autoptr(GtkStringList) model = gtk_string_list_new(labels.data());
  // Not a person's choice: GTK chooses the first item as it takes a model,
  // which showValue replaces.
  changing_ = true;
  gtk_drop_down_set_model(dropDown_, G_LIST_MODEL(model));
  changing_ = false;
}

void DropDownComponentView::showValue() {
  // The drop-down always shows one of its items: it chooses none only
  // without any.
  const auto it = std::ranges::find(values_, value_);
  changing_ = true;
  gtk_drop_down_set_selected(
      dropDown_,
      it != values_.end()   ? static_cast<guint>(it - values_.begin())
          : values_.empty() ? GTK_INVALID_LIST_POSITION
                            : 0);
  changing_ = false;
}

void DropDownComponentView::onSelectedNotify(
    GObject* /*dropDown*/,
    GParamSpec* /*property*/,
    gpointer self) {
  auto* dropDown = static_cast<DropDownComponentView*>(self);
  const guint selected = gtk_drop_down_get_selected(dropDown->dropDown_);
  if (dropDown->changing_ || selected >= dropDown->values_.size()) {
    return;
  }
  const std::string& value = dropDown->values_[selected];
  if (value == dropDown->value_) {
    return;
  }
  if (const auto* emitter =
          dropDown->eventEmitterAs<GtkDropDownEventEmitter>()) {
    emitter->onValueChange({.value = value});
  }
}

} // namespace rngtk::widgets
