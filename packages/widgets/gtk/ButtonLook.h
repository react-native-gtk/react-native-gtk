#pragma once

#include <gtk/gtk.h>

#include <string>

namespace rngtk::widgets {

// What Button and ToggleButton have in common, on a GtkButton or a
// GtkToggleButton: what they show, and the theme's style classes they have.

// Shows its title, its icon from the icon theme, or both, as libadwaita lays
// them out.
void setButtonContent(
    GtkButton* button,
    const std::string& title,
    const std::string& iconName);

// Replaces the style class `applied` with `wanted`, either of which may be
// null.
void replaceStyleClass(
    GtkWidget* widget,
    const char*& applied,
    const char* wanted);

// The theme's style class for a shape of a button's spec, if any.
template <typename Shape>
const char* shapeStyleClass(Shape shape) {
  switch (shape) {
    case Shape::None:
      return nullptr;
    case Shape::Pill:
      return "pill";
    case Shape::Circular:
      return "circular";
  }
  return nullptr;
}

} // namespace rngtk::widgets
