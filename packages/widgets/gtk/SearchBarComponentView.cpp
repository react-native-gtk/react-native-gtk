#include "SearchBarComponentView.h"

#include <glog/logging.h>

namespace rngtk::widgets {

using namespace facebook::react;

namespace {

// The window's focus widget, if `widget` is in a window.
GtkWidget* focusOf(GtkWidget* widget) {
  GtkRoot* root = gtk_widget_get_root(widget);
  return root != nullptr ? gtk_root_get_focus(root) : nullptr;
}

// Gives `widget` the focus back as it had it: a text field keeps its
// selection, rather than selecting all of its text.
bool giveFocusBack(GtkWidget* widget) {
  if (GTK_IS_TEXT(widget)) {
    return gtk_text_grab_focus_without_selecting(GTK_TEXT(widget));
  }
  return gtk_widget_grab_focus(widget);
}

bool isWithin(GtkWidget* widget, GtkWidget* ancestor) {
  return widget != nullptr &&
      (widget == ancestor || gtk_widget_is_ancestor(widget, ancestor));
}

} // namespace

SearchBarComponentView::SearchBarComponentView(RngtkView* view)
    : ComponentView(view),
      bar_(GTK_SEARCH_BAR(g_object_ref_sink(gtk_search_bar_new()))),
      clamp_(ADW_CLAMP(adw_clamp_new())) {
  gtk_search_bar_set_child(bar_, GTK_WIDGET(clamp_));
  g_signal_connect(
      bar_,
      "notify::search-mode-enabled",
      G_CALLBACK(onSearchModeChanged),
      this);
  g_signal_connect(bar_, "map", G_CALLBACK(onMapped), this);
  g_signal_connect(bar_, "unmap", G_CALLBACK(onUnmapped), this);
  setViewNativeChild(view_, GTK_WIDGET(bar_));
}

SearchBarComponentView::~SearchBarComponentView() {
  g_signal_handlers_disconnect_by_data(bar_, this);
  setEntry(nullptr);
  gtk_search_bar_set_key_capture_widget(bar_, nullptr);
  g_clear_object(&previousFocus_);
  setViewNativeChild(view_, nullptr);
  g_clear_object(&bar_);
}

void SearchBarComponentView::mountChild(RngtkView* child, int /*index*/) {
  GtkWidget* entry = containerChildOf(child);
  if (entry == nullptr || !GTK_IS_SEARCH_ENTRY(entry)) {
    LOG(WARNING) << "A SearchBar holds its own entry alone";
    return;
  }
  entryView_ = child;
  setEntry(entry);
}

void SearchBarComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (child == entryView_) {
    entryView_ = nullptr;
    setEntry(nullptr);
  }
}

void SearchBarComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setSearchMode") {
    setSearchMode(args[0].asBool());
  } else {
    ComponentView::handleCommand(commandName, args);
  }
}

void SearchBarComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const GtkSearchBarProps&>(*props);
  const auto* oldProps = props_ ? &propsAs<GtkSearchBarProps>() : nullptr;
  // As Switch's value, searchMode applies only when it changes from what was
  // applied.
  if (oldProps == nullptr || oldProps->searchMode != newProps.searchMode) {
    setSearchMode(newProps.searchMode);
  }
  if (typeToSearch_ != newProps.typeToSearch) {
    typeToSearch_ = newProps.typeToSearch;
    updateKeyCapture();
  }
}

void SearchBarComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void SearchBarComponentView::setSearchMode(bool searchMode) {
  if (searchMode == (gtk_search_bar_get_search_mode(bar_) != 0)) {
    return;
  }
  if (searchMode) {
    rememberFocus();
  }
  settingSearchMode_ = true;
  gtk_search_bar_set_search_mode(bar_, searchMode);
  settingSearchMode_ = false;
}

void SearchBarComponentView::setEntry(GtkWidget* entry) {
  if (entry == entry_) {
    return;
  }
  if (entry_ != nullptr) {
    g_signal_handlers_disconnect_by_data(entry_, this);
    gtk_search_bar_connect_entry(bar_, nullptr);
    adw_clamp_set_child(clamp_, nullptr);
  }
  entry_ = entry;
  if (entry_ != nullptr) {
    // Before the bar's own handler, which moves the focus into the entry.
    g_signal_connect(
        entry_, "input-intercepted", G_CALLBACK(onInputIntercepted), this);
    adw_clamp_set_child(clamp_, entry_);
    gtk_search_bar_connect_entry(bar_, GTK_EDITABLE(entry_));
  }
}

void SearchBarComponentView::updateKeyCapture() {
  GtkWidget* capture = nullptr;
  if (typeToSearch_ && gtk_widget_get_mapped(GTK_WIDGET(bar_))) {
    capture = GTK_WIDGET(gtk_widget_get_root(GTK_WIDGET(bar_)));
  }
  gtk_search_bar_set_key_capture_widget(bar_, capture);
}

void SearchBarComponentView::rememberFocus() {
  GtkWidget* focus = focusOf(GTK_WIDGET(bar_));
  // The entry has it already, as the bar opened from what a person typed.
  if (isWithin(focus, GTK_WIDGET(bar_))) {
    return;
  }
  g_set_object(&previousFocus_, focus);
}

void SearchBarComponentView::restoreFocus() {
  g_autoptr(GtkWidget) previousFocus = g_steal_pointer(&previousFocus_);
  GtkRoot* root = gtk_widget_get_root(GTK_WIDGET(bar_));
  if (root == nullptr ||
      !isWithin(gtk_root_get_focus(root), GTK_WIDGET(bar_))) {
    return;
  }
  // Nowhere, as it was, or as what had it is gone.
  if (previousFocus == nullptr || gtk_widget_get_root(previousFocus) != root ||
      !giveFocusBack(previousFocus)) {
    gtk_root_set_focus(root, nullptr);
  }
}

void SearchBarComponentView::onSearchModeChanged(
    GObject* /*bar*/,
    GParamSpec* /*pspec*/,
    gpointer self) {
  auto* barView = static_cast<SearchBarComponentView*>(self);
  const bool searchMode = gtk_search_bar_get_search_mode(barView->bar_) != 0;
  if (!searchMode) {
    barView->restoreFocus();
  }
  if (const auto* emitter = barView->eventEmitterAs<GtkSearchBarEventEmitter>();
      !barView->settingSearchMode_ && emitter != nullptr) {
    emitter->onSearchModeChange({.searchMode = searchMode});
  }
}

void SearchBarComponentView::onInputIntercepted(
    GtkEditable* /*entry*/,
    gpointer self) {
  static_cast<SearchBarComponentView*>(self)->rememberFocus();
}

void SearchBarComponentView::onMapped(GtkWidget* /*bar*/, gpointer self) {
  static_cast<SearchBarComponentView*>(self)->updateKeyCapture();
}

void SearchBarComponentView::onUnmapped(GtkWidget* /*bar*/, gpointer self) {
  static_cast<SearchBarComponentView*>(self)->updateKeyCapture();
}

} // namespace rngtk::widgets
