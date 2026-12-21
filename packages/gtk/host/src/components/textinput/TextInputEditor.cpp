#include "components/textinput/TextInputEditor.h"

#include "components/textinput/MultilineTextInputEditor.h"
#include "components/textinput/SingleLineTextInputEditor.h"

#include <algorithm>

namespace rngtk {

namespace {

void installStyleSheet() {
  static bool installed = false;
  if (installed) {
    return;
  }
  installed = true;
  g_autoptr(GtkCssProvider) provider = gtk_css_provider_new();
  // React Native draws the background and sizes the editor.
  gtk_css_provider_load_from_string(
      provider,
      "text.rngtk-text-input {"
      "  min-width: 0; min-height: 0; padding: 0; background: none;"
      "}"
      "textview.rngtk-text-input, textview.rngtk-text-input > text {"
      "  background: none;"
      "}");
  gtk_style_context_add_provider_for_display(
      gdk_display_get_default(),
      GTK_STYLE_PROVIDER(provider),
      GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
}

} // namespace

bool isReturnKey(guint keyval) {
  return keyval == GDK_KEY_Return || keyval == GDK_KEY_KP_Enter ||
      keyval == GDK_KEY_ISO_Enter;
}

std::unique_ptr<TextInputEditor> TextInputEditor::create(
    bool multiline,
    const EntryType* entryType,
    Delegate& delegate,
    std::shared_ptr<const facebook::react::TextLayoutManager>
        textLayoutManager) {
  if (multiline) {
    return std::make_unique<MultilineTextInputEditor>(
        delegate, std::move(textLayoutManager));
  }
  return std::make_unique<SingleLineTextInputEditor>(
      entryType, delegate, std::move(textLayoutManager));
}

TextInputEditor::TextInputEditor(
    GtkWidget* widget,
    Delegate& delegate,
    std::shared_ptr<const facebook::react::TextLayoutManager> textLayoutManager)
    : delegate_(delegate),
      textLayoutManager_(std::move(textLayoutManager)),
      widget_(GTK_WIDGET(g_object_ref_sink(widget))) {
  installStyleSheet();
  gtk_widget_add_css_class(widget_, "rngtk-text-input");
  connect(widget_, "map", G_CALLBACK(onMap));

  focusWatch_ = std::make_unique<KeyboardFocusWatch>(
      widget_, /*withinWidget=*/true, [this](bool focused) {
        if (focused) {
          delegate_.textInputDidBeginEditing();
        } else {
          delegate_.textInputDidEndEditing();
        }
      });

  // Sees keys before the editor handles them, as onKeyPress precedes the
  // change on other platforms.
  GtkEventController* key = gtk_event_controller_key_new();
  gtk_event_controller_set_propagation_phase(key, GTK_PHASE_CAPTURE);
  connect(key, "key-pressed", G_CALLBACK(onKeyPressed));
  gtk_widget_add_controller(widget_, key);
}

TextInputEditor::~TextInputEditor() {
  focusWatch_.reset();
  for (gpointer instance : connectedInstances_) {
    g_signal_handlers_disconnect_by_data(instance, this);
  }
  g_clear_object(&widget_);
}

void TextInputEditor::connect(
    gpointer instance,
    const char* signal,
    GCallback callback) {
  g_signal_connect(instance, signal, callback, this);
  if (std::ranges::find(connectedInstances_, instance) ==
      connectedInstances_.end()) {
    connectedInstances_.push_back(instance);
  }
}

PangoAttrList* TextInputEditor::createFragmentAttributes(
    const facebook::react::TextAttributes& fragment,
    const facebook::react::TextAttributes& base) const {
  g_autoptr(PangoAttrList) attributes =
      textLayoutManager_->createTextAttributes(fragment);
  if (fragment.foregroundColor == base.foregroundColor &&
      fragment.opacity == base.opacity) {
    g_autoptr(PangoAttrList) colors = pango_attr_list_filter(
        attributes,
        [](PangoAttribute* attribute, gpointer /*data*/) -> gboolean {
          return attribute->klass->type == PANGO_ATTR_FOREGROUND ||
              attribute->klass->type == PANGO_ATTR_FOREGROUND_ALPHA;
        },
        nullptr);
  }
  return g_steal_pointer(&attributes);
}

void TextInputEditor::onMap(GtkWidget* /*widget*/, gpointer editor) {
  static_cast<TextInputEditor*>(editor)->delegate_.textInputDidAppear();
}

gboolean TextInputEditor::onKeyPressed(
    GtkEventControllerKey* /*key*/,
    guint keyval,
    guint /*keycode*/,
    GdkModifierType state,
    gpointer editor) {
  auto* self = static_cast<TextInputEditor*>(editor);
  self->delegate_.textInputDidPressKey(keyval, state);
  return isReturnKey(keyval) && self->handleReturn(state);
}

} // namespace rngtk
