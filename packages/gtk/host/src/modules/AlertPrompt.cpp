#include "modules/AlertPrompt.h"

#include <gtk/gtk.h>

#include <string>
#include <utility>

namespace rngtk {

namespace {

struct PromptState {
  GtkWidget* window;
  GtkWidget* entry;
  int cancelButton;
  AlertChosen onChosen;
};

// Reports the choice once, and closes the dialog.
void choose(PromptState* state, int button) {
  auto onChosen = std::move(state->onChosen);
  state->onChosen = nullptr;
  if (onChosen) {
    onChosen(button, gtk_editable_get_text(GTK_EDITABLE(state->entry)));
  }
  gtk_window_destroy(GTK_WINDOW(state->window));
}

void onButtonClicked(GtkButton* button, gpointer data) {
  choose(
      static_cast<PromptState*>(data),
      GPOINTER_TO_INT(g_object_get_data(G_OBJECT(button), "rngtk-index")));
}

gboolean onCloseRequest(GtkWindow* /*window*/, gpointer data) {
  auto* state = static_cast<PromptState*>(data);
  choose(state, state->cancelButton);
  return TRUE;
}

gboolean onEscape(GtkWidget* /*widget*/, GVariant* /*args*/, gpointer data) {
  auto* state = static_cast<PromptState*>(data);
  choose(state, state->cancelButton);
  return TRUE;
}

GtkWidget* newLabel(const std::string& text, const char* cssClass) {
  GtkWidget* label = gtk_label_new(text.c_str());
  gtk_label_set_wrap(GTK_LABEL(label), TRUE);
  gtk_label_set_max_width_chars(GTK_LABEL(label), 40);
  gtk_label_set_justify(GTK_LABEL(label), GTK_JUSTIFY_CENTER);
  if (cssClass != nullptr) {
    gtk_widget_add_css_class(label, cssClass);
  }
  return label;
}

} // namespace

void showAlertPrompt(
    GtkWindow* parent,
    const Alert& alert,
    AlertChosen onChosen) {
  GtkWidget* window = gtk_window_new();
  gtk_window_set_modal(GTK_WINDOW(window), TRUE);
  gtk_window_set_transient_for(GTK_WINDOW(window), parent);
  gtk_window_set_resizable(GTK_WINDOW(window), FALSE);
  gtk_window_set_title(GTK_WINDOW(window), alert.title.c_str());
  // The title goes in the dialog, as in GtkAlertDialog.
  gtk_window_set_decorated(GTK_WINDOW(window), FALSE);

  GtkWidget* box = gtk_box_new(GTK_ORIENTATION_VERTICAL, 12);
  gtk_widget_set_margin_top(box, 24);
  gtk_widget_set_margin_bottom(box, 24);
  gtk_widget_set_margin_start(box, 24);
  gtk_widget_set_margin_end(box, 24);
  gtk_box_append(GTK_BOX(box), newLabel(alert.title, "title-2"));
  if (alert.message) {
    gtk_box_append(GTK_BOX(box), newLabel(*alert.message, nullptr));
  }

  GtkWidget* entry =
      alert.textField->secure ? gtk_password_entry_new() : gtk_entry_new();
  gtk_editable_set_text(
      GTK_EDITABLE(entry), alert.textField->defaultValue.c_str());
  gtk_box_append(GTK_BOX(box), entry);

  auto* state = new PromptState{
      .window = window,
      .entry = entry,
      .cancelButton = alert.cancelButton,
      .onChosen = std::move(onChosen)};
  g_object_set_data_full(
      G_OBJECT(window), "rngtk-prompt", state, [](gpointer data) {
        delete static_cast<PromptState*>(data);
      });

  GtkWidget* buttons = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 12);
  gtk_box_set_homogeneous(GTK_BOX(buttons), TRUE);
  gtk_widget_set_margin_top(buttons, 12);
  for (size_t index = 0; index < alert.buttons.size(); ++index) {
    GtkWidget* button = gtk_button_new_with_label(alert.buttons[index].c_str());
    g_object_set_data(
        G_OBJECT(button),
        "rngtk-index",
        GINT_TO_POINTER(static_cast<int>(index)));
    g_signal_connect(button, "clicked", G_CALLBACK(onButtonClicked), state);
    gtk_box_append(GTK_BOX(buttons), button);
    if (static_cast<int>(index) == alert.destructiveButton) {
      gtk_widget_add_css_class(button, "destructive-action");
    } else if (static_cast<int>(index) == alert.defaultButton) {
      gtk_widget_add_css_class(button, "suggested-action");
    }
    if (static_cast<int>(index) == alert.defaultButton) {
      gtk_window_set_default_widget(GTK_WINDOW(window), button);
    }
  }
  gtk_box_append(GTK_BOX(box), buttons);
  gtk_window_set_child(GTK_WINDOW(window), box);

  // Return in the field presses the default button.
  if (alert.textField->secure) {
    gtk_password_entry_set_show_peek_icon(GTK_PASSWORD_ENTRY(entry), TRUE);
    g_object_set(entry, "activates-default", TRUE, nullptr);
  } else {
    gtk_entry_set_activates_default(GTK_ENTRY(entry), TRUE);
  }

  g_signal_connect(window, "close-request", G_CALLBACK(onCloseRequest), state);
  GtkEventController* shortcuts = gtk_shortcut_controller_new();
  gtk_shortcut_controller_add_shortcut(
      GTK_SHORTCUT_CONTROLLER(shortcuts),
      gtk_shortcut_new(
          gtk_keyval_trigger_new(GDK_KEY_Escape, GdkModifierType(0)),
          gtk_callback_action_new(onEscape, state, nullptr)));
  gtk_widget_add_controller(window, shortcuts);

  gtk_window_present(GTK_WINDOW(window));
  gtk_widget_grab_focus(entry);
}

} // namespace rngtk
