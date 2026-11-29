// Generated from GTK 4.24.1's stylesheets, in GNOME 51's SDK, by
// packages/gtk/scripts/generate-theme.mts: don't edit it, run that.

#pragma once

// clang-format off

#include <gdk/gdk.h>

#include <array>
#include <string_view>

namespace rngtk::generated {

// An outline: its color, its width, and how far out from the box it starts,
// inside it for less than zero.
struct GtkThemeOutline {
  GdkRGBA color;
  float width;
  float offset;
};

// A color GTK's own theme has, by PlatformColor's name, in each variant, in
// ThemeVariant::index's order.
struct GtkThemeColor {
  std::string_view name;
  std::array<GdkRGBA, 4> variants;
};

// By name.
inline constexpr std::array<GtkThemeColor, 10> kGtkThemeColors{{
    {"accent-bg-color", {{{0.207843F, 0.517647F, 0.894118F, 1.0F}, {0.082353F, 0.32549F, 0.619608F, 1.0F}, {0.105882F, 0.415686F, 0.796078F, 1.0F}, {0.058824F, 0.231373F, 0.443137F, 1.0F}}}},
    {"accent-color", {{{0.207843F, 0.517647F, 0.894118F, 1.0F}, {0.082353F, 0.32549F, 0.619608F, 1.0F}, {0.105882F, 0.415686F, 0.796078F, 1.0F}, {0.058824F, 0.231373F, 0.443137F, 1.0F}}}},
    {"accent-fg-color", {{{1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"error-color", {{{0.8F, 0.0F, 0.0F, 1.0F}, {0.8F, 0.0F, 0.0F, 1.0F}, {0.8F, 0.0F, 0.0F, 1.0F}, {0.8F, 0.0F, 0.0F, 1.0F}}}},
    {"success-color", {{{0.2F, 0.819608F, 0.478431F, 1.0F}, {0.14902F, 0.670588F, 0.384314F, 1.0F}, {0.2F, 0.819608F, 0.478431F, 1.0F}, {0.14902F, 0.670588F, 0.384314F, 1.0F}}}},
    {"view-bg-color", {{{1.0F, 1.0F, 1.0F, 1.0F}, {0.176471F, 0.176471F, 0.176471F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.176471F, 0.176471F, 0.176471F, 1.0F}}}},
    {"view-fg-color", {{{0.0F, 0.0F, 0.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}, {0.0F, 0.0F, 0.0F, 1.0F}, {1.0F, 1.0F, 1.0F, 1.0F}}}},
    {"warning-color", {{{0.960784F, 0.47451F, 0.0F, 1.0F}, {0.960784F, 0.47451F, 0.0F, 1.0F}, {0.960784F, 0.47451F, 0.0F, 1.0F}, {0.960784F, 0.47451F, 0.0F, 1.0F}}}},
    {"window-bg-color", {{{0.964706F, 0.960784F, 0.956863F, 1.0F}, {0.207843F, 0.207843F, 0.207843F, 1.0F}, {0.992157F, 0.992157F, 0.988235F, 1.0F}, {0.188235F, 0.188235F, 0.188235F, 1.0F}}}},
    {"window-fg-color", {{{0.180392F, 0.203922F, 0.211765F, 1.0F}, {0.933333F, 0.933333F, 0.92549F, 1.0F}, {0.152941F, 0.172549F, 0.180392F, 1.0F}, {0.952941F, 0.952941F, 0.945098F, 1.0F}}}},
}};

// entry > text > placeholder's opacity, in each variant.
inline constexpr std::array<float, 4> kGtkPlaceholderOpacity{
    0.55F, 0.55F, 0.9F, 0.9F};

// link:focus:focus-visible's outline, around the link's text, in each variant.
inline constexpr std::array<GtkThemeOutline, 4> kGtkFocusedLinkOutline{{
    {{0.207843F, 0.517647F, 0.894118F, 0.5F}, 2.0F, -2.0F},
    {{0.082353F, 0.32549F, 0.619608F, 0.7F}, 2.0F, -2.0F},
    {{0.105882F, 0.415686F, 0.796078F, 0.8F}, 2.0F, -2.0F},
    {{1.0F, 1.0F, 1.0F, 0.6F}, 2.0F, -2.0F}}};

// .normal-icons' -gtk-icon-size, the same in each variant.
inline constexpr float kGtkNormalIconSize = 16.0F;

} // namespace rngtk::generated

// clang-format on
