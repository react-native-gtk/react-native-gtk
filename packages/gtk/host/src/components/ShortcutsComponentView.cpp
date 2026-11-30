#include "components/ShortcutsComponentView.h"

#include "mounting/ViewWidget.h"

#include <glog/logging.h>
#include <react/renderer/components/RNGtkSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkSpec/Props.h>

namespace rngtk {

using namespace facebook::react;

namespace {

// What a shortcut's action has: the component view, which outlives its
// controller, and the trigger as the prop gave it.
struct ShortcutData {
  ShortcutsComponentView* view;
  std::string trigger;
};

// Not while a modal's layer covers the view: its keys go on, to the layer's.
gboolean
onShortcutActivated(GtkWidget* widget, GVariant* /*args*/, gpointer data) {
  if (isUnderSurfaceLayer(widget)) {
    return FALSE;
  }
  const auto* shortcut = static_cast<ShortcutData*>(data);
  return shortcut->view->activated(shortcut->trigger) ? TRUE : FALSE;
}

} // namespace

ShortcutsComponentView::ShortcutsComponentView(RngtkView* view)
    : ComponentView(view),
      shortcuts_(g_list_store_new(GTK_TYPE_SHORTCUT)),
      controller_(
          gtk_shortcut_controller_new_for_model(G_LIST_MODEL(shortcuts_))) {
  gtk_widget_add_controller(GTK_WIDGET(view_), controller_);
}

ShortcutsComponentView::~ShortcutsComponentView() {
  gtk_widget_remove_controller(GTK_WIDGET(view_), controller_);
  g_clear_object(&shortcuts_);
}

void ShortcutsComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const GtkShortcutsProps&>(*props);
  gtk_shortcut_controller_set_scope(
      GTK_SHORTCUT_CONTROLLER(controller_),
      newProps.scope == GtkShortcutsScope::View ? GTK_SHORTCUT_SCOPE_LOCAL
                                                : GTK_SHORTCUT_SCOPE_GLOBAL);
  if (newProps.triggers != triggers_) {
    replaceShortcuts(newProps.triggers);
  }
}

void ShortcutsComponentView::replaceShortcuts(
    const std::vector<std::string>& triggers) {
  triggers_ = triggers;
  g_list_store_remove_all(shortcuts_);
  for (const auto& text : triggers) {
    GtkShortcutTrigger* trigger =
        gtk_shortcut_trigger_parse_string(text.c_str());
    if (trigger == nullptr) {
      LOG(WARNING) << "A shortcut has a trigger GTK cannot read: " << text;
      continue;
    }
    g_autoptr(GtkShortcut) shortcut = gtk_shortcut_new(
        trigger,
        gtk_callback_action_new(
            onShortcutActivated,
            new ShortcutData{.view = this, .trigger = text},
            [](gpointer data) { delete static_cast<ShortcutData*>(data); }));
    g_list_store_append(shortcuts_, shortcut);
  }
}

bool ShortcutsComponentView::activated(const std::string& trigger) {
  const auto* emitter = eventEmitterAs<GtkShortcutsEventEmitter>();
  if (emitter == nullptr) {
    return false;
  }
  emitter->onShortcut({.trigger = trigger});
  return true;
}

} // namespace rngtk
