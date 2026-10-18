#include "mounting/WidgetStyle.h"

#include <unordered_map>

namespace rngtk {

namespace {

constexpr char kStyleClassKey[] = "rngtk-style-class";

struct Stylesheet {
  GtkCssProvider* provider{nullptr};
  std::string rules;
  // The class of each distinct style.
  std::unordered_map<std::string, std::string> classes;
};

// Adds `css` to the stylesheet once, and returns its class.
const std::string& styleClass(const std::string& css) {
  static Stylesheet stylesheet;
  if (auto existing = stylesheet.classes.find(css);
      existing != stylesheet.classes.end()) {
    return existing->second;
  }
  if (stylesheet.provider == nullptr) {
    stylesheet.provider = gtk_css_provider_new();
    gtk_style_context_add_provider_for_display(
        gdk_display_get_default(),
        GTK_STYLE_PROVIDER(stylesheet.provider),
        GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
  }
  const std::string name =
      "rngtk-style-" + std::to_string(stylesheet.classes.size());
  std::string rules = css;
  const std::string selector = kWidgetStyleSelector;
  for (auto position = rules.find(selector); position != std::string::npos;
       position = rules.find(selector, position + name.size() + 1)) {
    rules.replace(position, selector.size(), "." + name);
  }
  stylesheet.rules += rules + "\n";
  gtk_css_provider_load_from_string(
      stylesheet.provider, stylesheet.rules.c_str());
  return stylesheet.classes.emplace(css, name).first->second;
}

} // namespace

void setWidgetStyle(GtkWidget* widget, const std::string& css) {
  if (const auto* current = static_cast<const char*>(
          g_object_get_data(G_OBJECT(widget), kStyleClassKey))) {
    gtk_widget_remove_css_class(widget, current);
  }
  if (css.empty()) {
    g_object_set_data(G_OBJECT(widget), kStyleClassKey, nullptr);
    return;
  }
  const std::string& name = styleClass(css);
  gtk_widget_add_css_class(widget, name.c_str());
  g_object_set_data_full(
      G_OBJECT(widget), kStyleClassKey, g_strdup(name.c_str()), g_free);
}

std::string cssColor(const GdkRGBA& color) {
  gchar* text = gdk_rgba_to_string(&color);
  std::string result = text;
  g_free(text);
  return result;
}

} // namespace rngtk
