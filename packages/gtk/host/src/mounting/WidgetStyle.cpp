#include <rngtk/WidgetStyle.h>

#include "mounting/ViewPropsConversions.h"

#include <deque>
#include <list>
#include <unordered_map>
#include <vector>

namespace rngtk {

namespace {

constexpr char kStyleKey[] = "rngtk-style";

// How many styles a provider holds. A new style reloads one provider, so this
// is what bounds its cost, however many styles the app shows.
constexpr size_t kStylesPerProvider = 32;

struct Style {
  std::string css;
  // Its class, which it keeps as another style takes its place.
  std::string name;
  // How many widgets it styles.
  int widgets{0};
  size_t provider{0};
};

// The distinct styles in use, and those that have been, until a new one takes
// their place: a color that changes every frame reuses them, rather than adding
// rules for good.
struct Stylesheet {
  std::list<Style> styles;
  std::unordered_map<std::string, Style*> byCss;
  std::vector<GtkCssProvider*> providers;
  std::vector<std::vector<Style*>> stylesOfProvider;
  // Those no widget uses, the longest unused first.
  std::deque<Style*> unused;
};

Stylesheet& stylesheet() {
  // Never destroyed: widgets release their styles as they finalize, whenever
  // that is.
  static auto* instance = new Stylesheet();
  return *instance;
}

std::string rulesOf(const Style& style) {
  std::string rules = style.css;
  const std::string selector = kWidgetStyleSelector;
  for (auto position = rules.find(selector); position != std::string::npos;
       position = rules.find(selector, position + style.name.size() + 1)) {
    rules.replace(position, selector.size(), "." + style.name);
  }
  return rules;
}

void reload(size_t provider) {
  auto& sheet = stylesheet();
  std::string rules;
  for (const Style* style : sheet.stylesOfProvider[provider]) {
    rules += rulesOf(*style) + "\n";
  }
  gtk_css_provider_load_from_string(sheet.providers[provider], rules.c_str());
}

// A style to hold a new one: one no widget uses, or a new one.
Style& vacantStyle() {
  auto& sheet = stylesheet();
  if (!sheet.unused.empty()) {
    Style* style = sheet.unused.front();
    sheet.unused.pop_front();
    sheet.byCss.erase(style->css);
    return *style;
  }
  if (sheet.providers.empty() ||
      sheet.stylesOfProvider.back().size() == kStylesPerProvider) {
    GtkCssProvider* provider = gtk_css_provider_new();
    gtk_style_context_add_provider_for_display(
        gdk_display_get_default(),
        GTK_STYLE_PROVIDER(provider),
        GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
    sheet.providers.push_back(provider);
    sheet.stylesOfProvider.emplace_back();
  }
  auto& style = sheet.styles.emplace_back();
  style.name = "rngtk-style-" + std::to_string(sheet.styles.size());
  style.provider = sheet.providers.size() - 1;
  sheet.stylesOfProvider.back().push_back(&style);
  return style;
}

// Takes a reference to the style for `css`, adding it if it's new.
Style* acquireStyle(const std::string& css) {
  auto& sheet = stylesheet();
  if (auto existing = sheet.byCss.find(css); existing != sheet.byCss.end()) {
    Style* style = existing->second;
    if (style->widgets++ == 0) {
      std::erase(sheet.unused, style);
    }
    return style;
  }
  Style& style = vacantStyle();
  style.css = css;
  style.widgets = 1;
  sheet.byCss.emplace(css, &style);
  reload(style.provider);
  return &style;
}

void releaseStyle(gpointer data) {
  auto* style = static_cast<Style*>(data);
  if (--style->widgets == 0) {
    stylesheet().unused.push_back(style);
  }
}

} // namespace

void setWidgetStyle(GtkWidget* widget, const std::string& css) {
  auto* current =
      static_cast<Style*>(g_object_get_data(G_OBJECT(widget), kStyleKey));
  // Before the current one is released, so it isn't what makes way for this.
  Style* style = css.empty() ? nullptr : acquireStyle(css);
  if (style == current) {
    if (style != nullptr) {
      releaseStyle(style);
    }
    return;
  }
  if (current != nullptr) {
    gtk_widget_remove_css_class(widget, current->name.c_str());
  }
  if (style != nullptr) {
    gtk_widget_add_css_class(widget, style->name.c_str());
  }
  g_object_set_data_full(G_OBJECT(widget), kStyleKey, style, releaseStyle);
}

std::string cssColor(const GdkRGBA& color) {
  g_autofree gchar* text = gdk_rgba_to_string(&color);
  return text;
}

std::string cssColor(const facebook::react::SharedColor& color) {
  return cssColor(toGdkRGBA(color, GdkRGBA{}));
}

} // namespace rngtk
