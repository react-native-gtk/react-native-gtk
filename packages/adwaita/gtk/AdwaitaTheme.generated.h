// Generated from libadwaita 1.10.0's stylesheet, in GNOME 51's SDK, by
// packages/adwaita/scripts/generate-style.mts: don't edit it, run that.

#pragma once

// clang-format off

#include <gdk/gdk.h>

#include <array>
#include <string_view>

namespace rngtk::adwaita::generated {

// Where a color comes from.
enum class ColorSource {
  // The stylesheet's, in `variants`.
  Fixed,
  // The accent the user picked.
  Accent,
  // adw_rgba_to_standalone of the background in `variants`.
  Standalone,
  // adw_rgba_to_standalone of the accent.
  AccentStandalone,
};

// An outline: the color of the table it takes, at an opacity, its width, and
// how far out from the box it starts, inside it for less than zero.
struct AdwaitaThemeOutline {
  std::string_view color;
  float opacity;
  float width;
  float offset;
};

// A color libadwaita's stylesheet has, by its variable's name without its
// dashes, PlatformColor's, in each variant, in ThemeVariant::index's order.
struct AdwaitaThemeColor {
  std::string_view name;
  ColorSource source;
  std::array<GdkRGBA, 4> variants;
};

// By name. Without those that depend on the color of the text they're drawn
// with: --border-color.
inline constexpr std::array<AdwaitaThemeColor, 105> kAdwaitaThemeColors{{
    {"accent-bg-color", ColorSource::Accent, {{{}, {}, {}, {}}}},
    {"accent-blue", ColorSource::Fixed, {{{0.207843F, 0.517647F, 0.894118F, 1.0F}, {0.207843F, 0.517647F, 0.894118F, 1.0F}, {0.207843F, 0.517647F, 0.894118F, 1.0F}, {0.207843F, 0.517647F, 0.894118F, 1.0F}}}},
    {"accent-color", ColorSource::AccentStandalone, {{{}, {}, {}, {}}}},
    {"accent-fg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"accent-green", ColorSource::Fixed, {{{0.227451F, 0.580392F, 0.290196F, 1.0F}, {0.227451F, 0.580392F, 0.290196F, 1.0F}, {0.227451F, 0.580392F, 0.290196F, 1.0F}, {0.227451F, 0.580392F, 0.290196F, 1.0F}}}},
    {"accent-orange", ColorSource::Fixed, {{{0.929412F, 0.356863F, 0.0F, 1.0F}, {0.929412F, 0.356863F, 0.0F, 1.0F}, {0.929412F, 0.356863F, 0.0F, 1.0F}, {0.929412F, 0.356863F, 0.0F, 1.0F}}}},
    {"accent-pink", ColorSource::Fixed, {{{0.835294F, 0.380392F, 0.6F, 1.0F}, {0.835294F, 0.380392F, 0.6F, 1.0F}, {0.835294F, 0.380392F, 0.6F, 1.0F}, {0.835294F, 0.380392F, 0.6F, 1.0F}}}},
    {"accent-purple", ColorSource::Fixed, {{{0.568627F, 0.254902F, 0.67451F, 1.0F}, {0.568627F, 0.254902F, 0.67451F, 1.0F}, {0.568627F, 0.254902F, 0.67451F, 1.0F}, {0.568627F, 0.254902F, 0.67451F, 1.0F}}}},
    {"accent-red", ColorSource::Fixed, {{{0.901961F, 0.176471F, 0.258824F, 1.0F}, {0.901961F, 0.176471F, 0.258824F, 1.0F}, {0.901961F, 0.176471F, 0.258824F, 1.0F}, {0.901961F, 0.176471F, 0.258824F, 1.0F}}}},
    {"accent-slate", ColorSource::Fixed, {{{0.435294F, 0.513725F, 0.588235F, 1.0F}, {0.435294F, 0.513725F, 0.588235F, 1.0F}, {0.435294F, 0.513725F, 0.588235F, 1.0F}, {0.435294F, 0.513725F, 0.588235F, 1.0F}}}},
    {"accent-teal", ColorSource::Fixed, {{{0.129412F, 0.564706F, 0.643137F, 1.0F}, {0.129412F, 0.564706F, 0.643137F, 1.0F}, {0.129412F, 0.564706F, 0.643137F, 1.0F}, {0.129412F, 0.564706F, 0.643137F, 1.0F}}}},
    {"accent-yellow", ColorSource::Fixed, {{{0.784314F, 0.533333F, 0.0F, 1.0F}, {0.784314F, 0.533333F, 0.0F, 1.0F}, {0.784314F, 0.533333F, 0.0F, 1.0F}, {0.784314F, 0.533333F, 0.0F, 1.0F}}}},
    {"active-toggle-bg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 0.2F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 0.2F}}}},
    {"active-toggle-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"blue-1", ColorSource::Fixed, {{{0.6F, 0.756863F, 0.945098F, 1.0F}, {0.6F, 0.756863F, 0.945098F, 1.0F}, {0.6F, 0.756863F, 0.945098F, 1.0F}, {0.6F, 0.756863F, 0.945098F, 1.0F}}}},
    {"blue-2", ColorSource::Fixed, {{{0.384314F, 0.627451F, 0.917647F, 1.0F}, {0.384314F, 0.627451F, 0.917647F, 1.0F}, {0.384314F, 0.627451F, 0.917647F, 1.0F}, {0.384314F, 0.627451F, 0.917647F, 1.0F}}}},
    {"blue-3", ColorSource::Fixed, {{{0.207843F, 0.517647F, 0.894118F, 1.0F}, {0.207843F, 0.517647F, 0.894118F, 1.0F}, {0.207843F, 0.517647F, 0.894118F, 1.0F}, {0.207843F, 0.517647F, 0.894118F, 1.0F}}}},
    {"blue-4", ColorSource::Fixed, {{{0.109804F, 0.443137F, 0.847059F, 1.0F}, {0.109804F, 0.443137F, 0.847059F, 1.0F}, {0.109804F, 0.443137F, 0.847059F, 1.0F}, {0.109804F, 0.443137F, 0.847059F, 1.0F}}}},
    {"blue-5", ColorSource::Fixed, {{{0.101961F, 0.372549F, 0.705882F, 1.0F}, {0.101961F, 0.372549F, 0.705882F, 1.0F}, {0.101961F, 0.372549F, 0.705882F, 1.0F}, {0.101961F, 0.372549F, 0.705882F, 1.0F}}}},
    {"brown-1", ColorSource::Fixed, {{{0.803922F, 0.670588F, 0.560784F, 1.0F}, {0.803922F, 0.670588F, 0.560784F, 1.0F}, {0.803922F, 0.670588F, 0.560784F, 1.0F}, {0.803922F, 0.670588F, 0.560784F, 1.0F}}}},
    {"brown-2", ColorSource::Fixed, {{{0.709804F, 0.513725F, 0.352941F, 1.0F}, {0.709804F, 0.513725F, 0.352941F, 1.0F}, {0.709804F, 0.513725F, 0.352941F, 1.0F}, {0.709804F, 0.513725F, 0.352941F, 1.0F}}}},
    {"brown-3", ColorSource::Fixed, {{{0.596078F, 0.415686F, 0.266667F, 1.0F}, {0.596078F, 0.415686F, 0.266667F, 1.0F}, {0.596078F, 0.415686F, 0.266667F, 1.0F}, {0.596078F, 0.415686F, 0.266667F, 1.0F}}}},
    {"brown-4", ColorSource::Fixed, {{{0.52549F, 0.368627F, 0.235294F, 1.0F}, {0.52549F, 0.368627F, 0.235294F, 1.0F}, {0.52549F, 0.368627F, 0.235294F, 1.0F}, {0.52549F, 0.368627F, 0.235294F, 1.0F}}}},
    {"brown-5", ColorSource::Fixed, {{{0.388235F, 0.270588F, 0.172549F, 1.0F}, {0.388235F, 0.270588F, 0.172549F, 1.0F}, {0.388235F, 0.270588F, 0.172549F, 1.0F}, {0.388235F, 0.270588F, 0.172549F, 1.0F}}}},
    {"card-bg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 0.08F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 0.08F}}}},
    {"card-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"card-shade-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.36F}, {0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.36F}}}},
    {"dark-1", ColorSource::Fixed, {{{0.466667F, 0.462745F, 0.482353F, 1.0F}, {0.466667F, 0.462745F, 0.482353F, 1.0F}, {0.466667F, 0.462745F, 0.482353F, 1.0F}, {0.466667F, 0.462745F, 0.482353F, 1.0F}}}},
    {"dark-2", ColorSource::Fixed, {{{0.368627F, 0.360784F, 0.392157F, 1.0F}, {0.368627F, 0.360784F, 0.392157F, 1.0F}, {0.368627F, 0.360784F, 0.392157F, 1.0F}, {0.368627F, 0.360784F, 0.392157F, 1.0F}}}},
    {"dark-3", ColorSource::Fixed, {{{0.239216F, 0.219608F, 0.27451F, 1.0F}, {0.239216F, 0.219608F, 0.27451F, 1.0F}, {0.239216F, 0.219608F, 0.27451F, 1.0F}, {0.239216F, 0.219608F, 0.27451F, 1.0F}}}},
    {"dark-4", ColorSource::Fixed, {{{0.141176F, 0.121569F, 0.192157F, 1.0F}, {0.141176F, 0.121569F, 0.192157F, 1.0F}, {0.141176F, 0.121569F, 0.192157F, 1.0F}, {0.141176F, 0.121569F, 0.192157F, 1.0F}}}},
    {"dark-5", ColorSource::Fixed, {{{0.0F, 0.0F, 0.0F, 1.0F}, {0.0F, 0.0F, 0.0F, 1.0F}, {0.0F, 0.0F, 0.0F, 1.0F}, {0.0F, 0.0F, 0.0F, 1.0F}}}},
    {"destructive-bg-color", ColorSource::Fixed, {{{0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}, {0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}}}},
    {"destructive-color", ColorSource::Standalone, {{{0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}, {0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}}}},
    {"destructive-fg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"dialog-bg-color", ColorSource::Fixed, {{{0.980392F, 0.980392F, 0.984314F, 1.0F}, {0.211765F, 0.211765F, 0.227451F, 1.0F}, {0.980392F, 0.980392F, 0.984314F, 1.0F}, {0.211765F, 0.211765F, 0.227451F, 1.0F}}}},
    {"dialog-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"error-bg-color", ColorSource::Fixed, {{{0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}, {0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}}}},
    {"error-color", ColorSource::Standalone, {{{0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}, {0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}}}},
    {"error-fg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"green-1", ColorSource::Fixed, {{{0.560784F, 0.941176F, 0.643137F, 1.0F}, {0.560784F, 0.941176F, 0.643137F, 1.0F}, {0.560784F, 0.941176F, 0.643137F, 1.0F}, {0.560784F, 0.941176F, 0.643137F, 1.0F}}}},
    {"green-2", ColorSource::Fixed, {{{0.341176F, 0.890196F, 0.537255F, 1.0F}, {0.341176F, 0.890196F, 0.537255F, 1.0F}, {0.341176F, 0.890196F, 0.537255F, 1.0F}, {0.341176F, 0.890196F, 0.537255F, 1.0F}}}},
    {"green-3", ColorSource::Fixed, {{{0.2F, 0.819608F, 0.478431F, 1.0F}, {0.2F, 0.819608F, 0.478431F, 1.0F}, {0.2F, 0.819608F, 0.478431F, 1.0F}, {0.2F, 0.819608F, 0.478431F, 1.0F}}}},
    {"green-4", ColorSource::Fixed, {{{0.180392F, 0.760784F, 0.494118F, 1.0F}, {0.180392F, 0.760784F, 0.494118F, 1.0F}, {0.180392F, 0.760784F, 0.494118F, 1.0F}, {0.180392F, 0.760784F, 0.494118F, 1.0F}}}},
    {"green-5", ColorSource::Fixed, {{{0.14902F, 0.635294F, 0.411765F, 1.0F}, {0.14902F, 0.635294F, 0.411765F, 1.0F}, {0.14902F, 0.635294F, 0.411765F, 1.0F}, {0.14902F, 0.635294F, 0.411765F, 1.0F}}}},
    {"headerbar-backdrop-color", ColorSource::Fixed, {{{0.980392F, 0.980392F, 0.984314F, 1.0F}, {0.133333F, 0.133333F, 0.14902F, 1.0F}, {0.980392F, 0.980392F, 0.984314F, 1.0F}, {0.133333F, 0.133333F, 0.14902F, 1.0F}}}},
    {"headerbar-bg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {0.180392F, 0.180392F, 0.196078F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.180392F, 0.180392F, 0.196078F, 1.0F}}}},
    {"headerbar-border-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"headerbar-darker-shade-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.12F}, {0.0F, 0.0F, 0.047059F, 0.9F}, {0.0F, 0.0F, 0.023529F, 0.12F}, {0.0F, 0.0F, 0.047059F, 0.9F}}}},
    {"headerbar-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"headerbar-shade-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.12F}, {0.0F, 0.0F, 0.023529F, 0.36F}, {0.0F, 0.0F, 0.023529F, 0.12F}, {0.0F, 0.0F, 0.023529F, 0.36F}}}},
    {"light-1", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"light-2", ColorSource::Fixed, {{{0.964706F, 0.960784F, 0.956863F, 1.0F}, {0.964706F, 0.960784F, 0.956863F, 1.0F}, {0.964706F, 0.960784F, 0.956863F, 1.0F}, {0.964706F, 0.960784F, 0.956863F, 1.0F}}}},
    {"light-3", ColorSource::Fixed, {{{0.870588F, 0.866667F, 0.854902F, 1.0F}, {0.870588F, 0.866667F, 0.854902F, 1.0F}, {0.870588F, 0.866667F, 0.854902F, 1.0F}, {0.870588F, 0.866667F, 0.854902F, 1.0F}}}},
    {"light-4", ColorSource::Fixed, {{{0.752941F, 0.74902F, 0.737255F, 1.0F}, {0.752941F, 0.74902F, 0.737255F, 1.0F}, {0.752941F, 0.74902F, 0.737255F, 1.0F}, {0.752941F, 0.74902F, 0.737255F, 1.0F}}}},
    {"light-5", ColorSource::Fixed, {{{0.603922F, 0.6F, 0.588235F, 1.0F}, {0.603922F, 0.6F, 0.588235F, 1.0F}, {0.603922F, 0.6F, 0.588235F, 1.0F}, {0.603922F, 0.6F, 0.588235F, 1.0F}}}},
    {"orange-1", ColorSource::Fixed, {{{1.0F, 0.745098F, 0.435294F, 1.0F}, {1.0F, 0.745098F, 0.435294F, 1.0F}, {1.0F, 0.745098F, 0.435294F, 1.0F}, {1.0F, 0.745098F, 0.435294F, 1.0F}}}},
    {"orange-2", ColorSource::Fixed, {{{1.0F, 0.639216F, 0.282353F, 1.0F}, {1.0F, 0.639216F, 0.282353F, 1.0F}, {1.0F, 0.639216F, 0.282353F, 1.0F}, {1.0F, 0.639216F, 0.282353F, 1.0F}}}},
    {"orange-3", ColorSource::Fixed, {{{1.0F, 0.470588F, 0.0F, 1.0F}, {1.0F, 0.470588F, 0.0F, 1.0F}, {1.0F, 0.470588F, 0.0F, 1.0F}, {1.0F, 0.470588F, 0.0F, 1.0F}}}},
    {"orange-4", ColorSource::Fixed, {{{0.901961F, 0.380392F, 0.0F, 1.0F}, {0.901961F, 0.380392F, 0.0F, 1.0F}, {0.901961F, 0.380392F, 0.0F, 1.0F}, {0.901961F, 0.380392F, 0.0F, 1.0F}}}},
    {"orange-5", ColorSource::Fixed, {{{0.776471F, 0.27451F, 0.0F, 1.0F}, {0.776471F, 0.27451F, 0.0F, 1.0F}, {0.776471F, 0.27451F, 0.0F, 1.0F}, {0.776471F, 0.27451F, 0.0F, 1.0F}}}},
    {"overview-bg-color", ColorSource::Fixed, {{{0.952941F, 0.952941F, 0.960784F, 1.0F}, {0.156863F, 0.156863F, 0.172549F, 1.0F}, {0.952941F, 0.952941F, 0.960784F, 1.0F}, {0.156863F, 0.156863F, 0.172549F, 1.0F}}}},
    {"overview-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"popover-bg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {0.211765F, 0.211765F, 0.227451F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.211765F, 0.211765F, 0.227451F, 1.0F}}}},
    {"popover-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"popover-shade-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.25F}, {0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.25F}}}},
    {"purple-1", ColorSource::Fixed, {{{0.862745F, 0.541176F, 0.866667F, 1.0F}, {0.862745F, 0.541176F, 0.866667F, 1.0F}, {0.862745F, 0.541176F, 0.866667F, 1.0F}, {0.862745F, 0.541176F, 0.866667F, 1.0F}}}},
    {"purple-2", ColorSource::Fixed, {{{0.752941F, 0.380392F, 0.796078F, 1.0F}, {0.752941F, 0.380392F, 0.796078F, 1.0F}, {0.752941F, 0.380392F, 0.796078F, 1.0F}, {0.752941F, 0.380392F, 0.796078F, 1.0F}}}},
    {"purple-3", ColorSource::Fixed, {{{0.568627F, 0.254902F, 0.67451F, 1.0F}, {0.568627F, 0.254902F, 0.67451F, 1.0F}, {0.568627F, 0.254902F, 0.67451F, 1.0F}, {0.568627F, 0.254902F, 0.67451F, 1.0F}}}},
    {"purple-4", ColorSource::Fixed, {{{0.505882F, 0.239216F, 0.611765F, 1.0F}, {0.505882F, 0.239216F, 0.611765F, 1.0F}, {0.505882F, 0.239216F, 0.611765F, 1.0F}, {0.505882F, 0.239216F, 0.611765F, 1.0F}}}},
    {"purple-5", ColorSource::Fixed, {{{0.380392F, 0.207843F, 0.513725F, 1.0F}, {0.380392F, 0.207843F, 0.513725F, 1.0F}, {0.380392F, 0.207843F, 0.513725F, 1.0F}, {0.380392F, 0.207843F, 0.513725F, 1.0F}}}},
    {"red-1", ColorSource::Fixed, {{{0.964706F, 0.380392F, 0.317647F, 1.0F}, {0.964706F, 0.380392F, 0.317647F, 1.0F}, {0.964706F, 0.380392F, 0.317647F, 1.0F}, {0.964706F, 0.380392F, 0.317647F, 1.0F}}}},
    {"red-2", ColorSource::Fixed, {{{0.929412F, 0.2F, 0.231373F, 1.0F}, {0.929412F, 0.2F, 0.231373F, 1.0F}, {0.929412F, 0.2F, 0.231373F, 1.0F}, {0.929412F, 0.2F, 0.231373F, 1.0F}}}},
    {"red-3", ColorSource::Fixed, {{{0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.878431F, 0.105882F, 0.141176F, 1.0F}, {0.878431F, 0.105882F, 0.141176F, 1.0F}}}},
    {"red-4", ColorSource::Fixed, {{{0.752941F, 0.109804F, 0.156863F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}, {0.752941F, 0.109804F, 0.156863F, 1.0F}}}},
    {"red-5", ColorSource::Fixed, {{{0.647059F, 0.113725F, 0.176471F, 1.0F}, {0.647059F, 0.113725F, 0.176471F, 1.0F}, {0.647059F, 0.113725F, 0.176471F, 1.0F}, {0.647059F, 0.113725F, 0.176471F, 1.0F}}}},
    {"scrollbar-outline-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.047059F, 0.95F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.047059F, 0.95F}}}},
    {"secondary-sidebar-backdrop-color", ColorSource::Fixed, {{{0.964706F, 0.964706F, 0.980392F, 1.0F}, {0.145098F, 0.145098F, 0.160784F, 1.0F}, {0.964706F, 0.964706F, 0.980392F, 1.0F}, {0.145098F, 0.145098F, 0.160784F, 1.0F}}}},
    {"secondary-sidebar-bg-color", ColorSource::Fixed, {{{0.952941F, 0.952941F, 0.960784F, 1.0F}, {0.156863F, 0.156863F, 0.172549F, 1.0F}, {0.952941F, 0.952941F, 0.960784F, 1.0F}, {0.156863F, 0.156863F, 0.172549F, 1.0F}}}},
    {"secondary-sidebar-border-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.36F}, {0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.36F}}}},
    {"secondary-sidebar-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"secondary-sidebar-shade-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.25F}, {0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.25F}}}},
    {"shade-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.25F}, {0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.25F}}}},
    {"sidebar-backdrop-color", ColorSource::Fixed, {{{0.94902F, 0.94902F, 0.956863F, 1.0F}, {0.156863F, 0.156863F, 0.172549F, 1.0F}, {0.94902F, 0.94902F, 0.956863F, 1.0F}, {0.156863F, 0.156863F, 0.172549F, 1.0F}}}},
    {"sidebar-bg-color", ColorSource::Fixed, {{{0.921569F, 0.921569F, 0.929412F, 1.0F}, {0.180392F, 0.180392F, 0.196078F, 1.0F}, {0.921569F, 0.921569F, 0.929412F, 1.0F}, {0.180392F, 0.180392F, 0.196078F, 1.0F}}}},
    {"sidebar-border-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.36F}, {0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.36F}}}},
    {"sidebar-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"sidebar-shade-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.25F}, {0.0F, 0.0F, 0.023529F, 0.07F}, {0.0F, 0.0F, 0.023529F, 0.25F}}}},
    {"success-bg-color", ColorSource::Fixed, {{{0.180392F, 0.760784F, 0.494118F, 1.0F}, {0.14902F, 0.635294F, 0.411765F, 1.0F}, {0.180392F, 0.760784F, 0.494118F, 1.0F}, {0.14902F, 0.635294F, 0.411765F, 1.0F}}}},
    {"success-color", ColorSource::Standalone, {{{0.180392F, 0.760784F, 0.494118F, 1.0F}, {0.14902F, 0.635294F, 0.411765F, 1.0F}, {0.180392F, 0.760784F, 0.494118F, 1.0F}, {0.14902F, 0.635294F, 0.411765F, 1.0F}}}},
    {"success-fg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"thumbnail-bg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {0.223529F, 0.223529F, 0.239216F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.223529F, 0.223529F, 0.239216F, 1.0F}}}},
    {"thumbnail-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"view-bg-color", ColorSource::Fixed, {{{1.0F, 1.0F, 1.0F, 1.0F}, {0.113725F, 0.113725F, 0.12549F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.113725F, 0.113725F, 0.12549F, 1.0F}}}},
    {"view-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"warning-bg-color", ColorSource::Fixed, {{{0.898039F, 0.647059F, 0.039216F, 1.0F}, {0.803922F, 0.576471F, 0.035294F, 1.0F}, {0.898039F, 0.647059F, 0.039216F, 1.0F}, {0.803922F, 0.576471F, 0.035294F, 1.0F}}}},
    {"warning-color", ColorSource::Standalone, {{{0.898039F, 0.647059F, 0.039216F, 1.0F}, {0.803922F, 0.576471F, 0.035294F, 1.0F}, {0.898039F, 0.647059F, 0.039216F, 1.0F}, {0.803922F, 0.576471F, 0.035294F, 1.0F}}}},
    {"warning-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.0F, 0.8F}, {0.0F, 0.0F, 0.0F, 0.8F}, {0.0F, 0.0F, 0.0F, 0.8F}, {0.0F, 0.0F, 0.0F, 0.8F}}}},
    {"window-bg-color", ColorSource::Fixed, {{{0.980392F, 0.980392F, 0.984314F, 1.0F}, {0.133333F, 0.133333F, 0.14902F, 1.0F}, {0.980392F, 0.980392F, 0.984314F, 1.0F}, {0.133333F, 0.133333F, 0.14902F, 1.0F}}}},
    {"window-fg-color", ColorSource::Fixed, {{{0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.023529F, 0.8F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"yellow-1", ColorSource::Fixed, {{{0.976471F, 0.941176F, 0.419608F, 1.0F}, {0.976471F, 0.941176F, 0.419608F, 1.0F}, {0.976471F, 0.941176F, 0.419608F, 1.0F}, {0.976471F, 0.941176F, 0.419608F, 1.0F}}}},
    {"yellow-2", ColorSource::Fixed, {{{0.972549F, 0.894118F, 0.360784F, 1.0F}, {0.972549F, 0.894118F, 0.360784F, 1.0F}, {0.972549F, 0.894118F, 0.360784F, 1.0F}, {0.972549F, 0.894118F, 0.360784F, 1.0F}}}},
    {"yellow-3", ColorSource::Fixed, {{{0.964706F, 0.827451F, 0.176471F, 1.0F}, {0.964706F, 0.827451F, 0.176471F, 1.0F}, {0.964706F, 0.827451F, 0.176471F, 1.0F}, {0.964706F, 0.827451F, 0.176471F, 1.0F}}}},
    {"yellow-4", ColorSource::Fixed, {{{0.960784F, 0.760784F, 0.066667F, 1.0F}, {0.960784F, 0.760784F, 0.066667F, 1.0F}, {0.960784F, 0.760784F, 0.066667F, 1.0F}, {0.960784F, 0.760784F, 0.066667F, 1.0F}}}},
    {"yellow-5", ColorSource::Fixed, {{{0.898039F, 0.647059F, 0.039216F, 1.0F}, {0.898039F, 0.647059F, 0.039216F, 1.0F}, {0.898039F, 0.647059F, 0.039216F, 1.0F}, {0.898039F, 0.647059F, 0.039216F, 1.0F}}}},
}};

// entry > text > placeholder's opacity, in each variant.
inline constexpr std::array<float, 4> kAdwaitaPlaceholderOpacity{
    0.55F, 0.55F, 0.9F, 0.9F};

// link:focus:focus-visible's outline, around the link's text, in each variant.
inline constexpr std::array<AdwaitaThemeOutline, 4> kAdwaitaFocusedLinkOutline{{
    {"accent-color", 0.5F, 2.0F, -2.0F},
    {"accent-color", 0.5F, 2.0F, -2.0F},
    {"accent-color", 0.8F, 2.0F, -2.0F},
    {"accent-color", 0.8F, 2.0F, -2.0F}}};

// .normal-icons' -gtk-icon-size, the same in each variant.
inline constexpr float kAdwaitaNormalIconSize = 16.0F;

} // namespace rngtk::adwaita::generated

// clang-format on
