#include "ButtonLook.h"

#include <adwaita.h>

namespace rngtk::widgets {

void setButtonContent(
    GtkButton* button,
    const std::string& title,
    const std::string& iconName) {
  if (iconName.empty()) {
    gtk_button_set_label(button, title.c_str());
    return;
  }
  if (title.empty()) {
    gtk_button_set_icon_name(button, iconName.c_str());
    return;
  }
  // Both, as libadwaita lays them out: GtkButton itself has one or the other.
  GtkWidget* content = adw_button_content_new();
  adw_button_content_set_icon_name(
      ADW_BUTTON_CONTENT(content), iconName.c_str());
  adw_button_content_set_label(ADW_BUTTON_CONTENT(content), title.c_str());
  gtk_button_set_child(button, content);
}

void replaceStyleClass(
    GtkWidget* widget,
    const char*& applied,
    const char* wanted) {
  if (applied != nullptr) {
    gtk_widget_remove_css_class(widget, applied);
  }
  if (wanted != nullptr) {
    gtk_widget_add_css_class(widget, wanted);
  }
  applied = wanted;
}

} // namespace rngtk::widgets
