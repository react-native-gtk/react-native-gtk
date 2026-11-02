#include "AdwaitaFontsModule.h"

#include <adwaita.h>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

struct Font {
  std::string family;
  double size;
};

// A font name, such as "Adwaita Sans 11", as libadwaita's stylesheet sizes
// it: points at 96 dots per inch, which is what React Native's pixels are
// before the font scale.
Font parseFont(const char* name) {
  PangoFontDescription* description =
      pango_font_description_from_string(name != nullptr ? name : "");
  const char* family = pango_font_description_get_family(description);
  const double size =
      static_cast<double>(pango_font_description_get_size(description)) /
      PANGO_SCALE;
  Font font{
      .family = family != nullptr ? family : "",
      .size = pango_font_description_get_size_is_absolute(description)
          ? size
          : size * 96 / 72};
  pango_font_description_free(description);
  return font;
}

} // namespace

AdwaitaFonts readFonts() {
  gchar* interfaceName = nullptr;
  g_object_get(
      gtk_settings_get_default(), "gtk-font-name", &interfaceName, nullptr);
  const Font interfaceFont = parseFont(interfaceName);
  g_free(interfaceName);

  AdwStyleManager* styleManager = adw_style_manager_get_default();
  const Font document =
      parseFont(adw_style_manager_get_document_font_name(styleManager));
  const Font monospace =
      parseFont(adw_style_manager_get_monospace_font_name(styleManager));
  return AdwaitaFonts{
      .interfaceFontSize = interfaceFont.size,
      .documentFontFamily = document.family,
      .documentFontSize = document.size,
      .monospaceFontFamily = monospace.family,
      .monospaceFontSize = monospace.size};
}

} // namespace rngtk::adwaita
