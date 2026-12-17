#include "mounting/ViewPropsConversions.h"

#include <React/Graphics.h>

#include <algorithm>
#include <cmath>
#include <numbers>
#include <optional>
#include <type_traits>
#include <utility>

namespace rngtk {

using namespace facebook::react;

namespace {

float toDegrees(Float radians) {
  return static_cast<float>(radians * 180 / std::numbers::pi_v<Float>);
}

// The point a transform applies about, in the view's coordinates: its
// center unless transformOrigin says otherwise.
graphene_point3d_t transformOrigin(const ViewProps& props, const Size& size) {
  const auto resolve = [](const ValueUnit& value, Float length) {
    switch (value.unit) {
      case UnitType::Point:
        return value.value;
      case UnitType::Percent:
        return length * value.value / 100;
      default:
        return length / 2;
    }
  };
  const auto& origin = props.transformOrigin;
  return graphene_point3d_t{
      .x = static_cast<float>(resolve(origin.xy[0], size.width)),
      .y = static_cast<float>(resolve(origin.xy[1], size.height)),
      .z = origin.z};
}

} // namespace

GdkRGBA toGdkRGBA(const SharedColor& color, GdkRGBA undefinedColor) {
  if (!color) {
    return undefinedColor;
  }
  const auto components = colorComponentsFromColor(color);
  return GdkRGBA{
      .red = components.red,
      .green = components.green,
      .blue = components.blue,
      .alpha = components.alpha};
}

const char* cursorName(Cursor cursor) {
  switch (cursor) {
    case Cursor::Auto:
    // A custom cursor from an image, which React Native does not give.
    case Cursor::Url:
      return nullptr;
    case Cursor::Alias:
      return "alias";
    case Cursor::AllScroll:
      return "all-scroll";
    case Cursor::Cell:
      return "cell";
    case Cursor::ColResize:
      return "col-resize";
    case Cursor::ContextMenu:
      return "context-menu";
    case Cursor::Copy:
      return "copy";
    case Cursor::Crosshair:
      return "crosshair";
    case Cursor::Default:
      return "default";
    case Cursor::EResize:
      return "e-resize";
    case Cursor::EWResize:
      return "ew-resize";
    case Cursor::Grab:
      return "grab";
    case Cursor::Grabbing:
      return "grabbing";
    case Cursor::Help:
      return "help";
    case Cursor::Move:
      return "move";
    case Cursor::NEResize:
      return "ne-resize";
    case Cursor::NESWResize:
      return "nesw-resize";
    case Cursor::NResize:
      return "n-resize";
    case Cursor::NSResize:
      return "ns-resize";
    case Cursor::NWResize:
      return "nw-resize";
    case Cursor::NWSEResize:
      return "nwse-resize";
    case Cursor::NoDrop:
      return "no-drop";
    case Cursor::None:
      return "none";
    case Cursor::NotAllowed:
      return "not-allowed";
    case Cursor::Pointer:
      return "pointer";
    case Cursor::Progress:
      return "progress";
    case Cursor::RowResize:
      return "row-resize";
    case Cursor::SResize:
      return "s-resize";
    case Cursor::SEResize:
      return "se-resize";
    case Cursor::SWResize:
      return "sw-resize";
    case Cursor::Text:
      return "text";
    case Cursor::WResize:
      return "w-resize";
    case Cursor::Wait:
      return "wait";
    case Cursor::ZoomIn:
      return "zoom-in";
    case Cursor::ZoomOut:
      return "zoom-out";
  }
  return nullptr;
}

namespace {

template <typename Style>
LineStyle toLineStyle(Style style) {
  switch (style) {
    case Style::Dotted:
      return LineStyle::Dotted;
    case Style::Dashed:
      return LineStyle::Dashed;
    case Style::Solid:
      return LineStyle::Solid;
  }
  return LineStyle::Solid;
}

// The stops as GSK takes them, with offsets along a line `length` long: those
// without a position spaced evenly between their neighbours, and none before
// the one in front of it, as CSS has it. Stops without a color, CSS's
// transition hints, are left out.
std::vector<GskColorStop> resolveStops(
    const std::vector<ColorStop>& stops,
    Float length) {
  std::vector<GskColorStop> result;
  std::vector<std::optional<float>> offsets;
  for (const auto& stop : stops) {
    if (!stop.color) {
      continue;
    }
    result.push_back(GskColorStop{.color = toGdkRGBA(stop.color, GdkRGBA{})});
    offsets.push_back(
        stop.position && length > 0
            ? std::optional<float>(
                  stop.position.resolve(static_cast<float>(length)) /
                  static_cast<float>(length))
            : std::nullopt);
  }
  if (result.empty()) {
    return result;
  }
  if (!offsets.front()) {
    offsets.front() = 0;
  }
  if (!offsets.back()) {
    offsets.back() = 1;
  }
  float last = 0;
  for (size_t index = 0; index < offsets.size(); ++index) {
    if (!offsets[index]) {
      size_t next = index;
      while (!offsets[next]) {
        ++next;
      }
      const float end = std::max(last, *offsets[next]);
      for (size_t fill = index; fill < next; ++fill) {
        offsets[fill] = last +
            (end - last) * static_cast<float>(fill - index + 1) /
                static_cast<float>(next - index + 1);
      }
    }
    last = std::max(last, *offsets[index]);
    offsets[index] = last;
  }
  for (size_t index = 0; index < result.size(); ++index) {
    result[index].offset = std::clamp(*offsets[index], 0.0F, 1.0F);
  }
  // GSK needs two stops: one color is that color all over.
  if (result.size() == 1) {
    result.push_back(GskColorStop{.offset = 1, .color = result.front().color});
    result.front().offset = 0;
  }
  return result;
}

ViewGradient resolveGradient(const LinearGradient& gradient, const Size& size) {
  const auto width = static_cast<float>(size.width);
  const auto height = static_cast<float>(size.height);
  // Clockwise from the top. A corner's keyword points the gradient so that its
  // middle line meets the two other corners.
  float angle = 0;
  if (const auto* degrees = std::get_if<Float>(&gradient.direction)) {
    angle = static_cast<float>(*degrees) * std::numbers::pi_v<float> / 180;
  } else {
    const float corner = std::atan2(height, width);
    switch (std::get<GradientKeyword>(gradient.direction)) {
      case GradientKeyword::ToTopRight:
        angle = corner;
        break;
      case GradientKeyword::ToBottomRight:
        angle = std::numbers::pi_v<float> - corner;
        break;
      case GradientKeyword::ToBottomLeft:
        angle = std::numbers::pi_v<float> + corner;
        break;
      case GradientKeyword::ToTopLeft:
        angle = -corner;
        break;
    }
  }
  const float sine = std::sin(angle);
  const float cosine = std::cos(angle);
  const float length = std::abs(width * sine) + std::abs(height * cosine);
  const float dx = sine * length / 2;
  const float dy = -cosine * length / 2;
  return ViewGradient{
      .from = {width / 2 - dx, height / 2 - dy},
      .to = {width / 2 + dx, height / 2 + dy},
      .stops = resolveStops(gradient.colorStops, length)};
}

ViewGradient resolveGradient(const RadialGradient& gradient, const Size& size) {
  const auto width = static_cast<float>(size.width);
  const auto height = static_cast<float>(size.height);
  const auto& position = gradient.position;
  float x = width / 2;
  if (position.left) {
    x = position.left->resolve(width);
  } else if (position.right) {
    x = width - position.right->resolve(width);
  }
  float y = height / 2;
  if (position.top) {
    y = position.top->resolve(height);
  } else if (position.bottom) {
    y = height - position.bottom->resolve(height);
  }
  const bool circle = gradient.shape == RadialGradientShape::Circle;
  const float nearX = std::min(std::abs(x), std::abs(width - x));
  const float nearY = std::min(std::abs(y), std::abs(height - y));
  const float farX = std::max(std::abs(x), std::abs(width - x));
  const float farY = std::max(std::abs(y), std::abs(height - y));
  graphene_size_t radii{};
  if (const auto* keyword =
          std::get_if<RadialGradientSize::SizeKeyword>(&gradient.size.value)) {
    using SizeKeyword = RadialGradientSize::SizeKeyword;
    const bool closest = *keyword == SizeKeyword::ClosestSide ||
        *keyword == SizeKeyword::ClosestCorner;
    const bool corner = *keyword == SizeKeyword::ClosestCorner ||
        *keyword == SizeKeyword::FarthestCorner;
    const float sideX = closest ? nearX : farX;
    const float sideY = closest ? nearY : farY;
    if (circle) {
      const float radius = corner
          ? std::hypot(sideX, sideY)
          : (closest ? std::min(sideX, sideY) : std::max(sideX, sideY));
      radii = {radius, radius};
    } else {
      // An ellipse through a corner has the proportions of the one to the
      // sides.
      const float scale = corner ? std::numbers::sqrt2_v<float> : 1;
      radii = {sideX * scale, sideY * scale};
    }
  } else {
    const auto& dimensions =
        std::get<RadialGradientSize::Dimensions>(gradient.size.value);
    radii = {dimensions.x.resolve(width), dimensions.y.resolve(height)};
  }
  // GSK needs radii above zero.
  radii.width = std::max(radii.width, 0.01F);
  radii.height = std::max(radii.height, 0.01F);
  return ViewGradient{
      .radial = true,
      .from = {x, y},
      .radii = radii,
      .stops = resolveStops(gradient.colorStops, radii.width)};
}

// A filter of colors by the matrix `rows`, as CSS's filter specification gives
// them, moved by `offset`, with alpha scaled by `alpha`.
ViewFilter colorFilter(
    const std::array<std::array<float, 3>, 3>& rows,
    float alpha = 1,
    float offset = 0) {
  ViewFilter filter{.kind = ViewFilter::Kind::ColorMatrix};
  // graphene's rows are the columns of the matrix GSK multiplies colors by.
  const std::array<float, 16> values{
      rows[0][0],
      rows[1][0],
      rows[2][0],
      0,
      rows[0][1],
      rows[1][1],
      rows[2][1],
      0,
      rows[0][2],
      rows[1][2],
      rows[2][2],
      0,
      0,
      0,
      0,
      alpha};
  graphene_matrix_init_from_float(&filter.colorMatrix, values.data());
  graphene_vec4_init(&filter.colorOffset, offset, offset, offset, 0);
  return filter;
}

ViewFilter resolveFilter(const FilterFunction& function) {
  if (const auto* shadow =
          std::get_if<DropShadowParams>(&function.parameters)) {
    ViewFilter filter{.kind = ViewFilter::Kind::DropShadow};
    filter.shadow = GskShadow{
        .color = toGdkRGBA(shadow->color, GdkRGBA{0, 0, 0, 1}),
        .dx = static_cast<float>(shadow->offsetX),
        .dy = static_cast<float>(shadow->offsetY),
        .radius = static_cast<float>(2 * shadow->standardDeviation)};
    return filter;
  }
  const auto amount = static_cast<float>(std::get<Float>(function.parameters));
  // What the amount leaves of the color, for those a matrix between the
  // original's and the effect's gives.
  const float rest = 1 - std::min(amount, 1.0F);
  switch (function.type) {
    case FilterType::Blur:
      // CSS gives the standard deviation, and GSK twice that.
      return ViewFilter{
          .kind = ViewFilter::Kind::Blur, .blurRadius = 2 * amount};
    case FilterType::Brightness:
      return colorFilter({{{amount, 0, 0}, {0, amount, 0}, {0, 0, amount}}});
    case FilterType::Contrast:
      return colorFilter(
          {{{amount, 0, 0}, {0, amount, 0}, {0, 0, amount}}},
          1,
          (1 - amount) / 2);
    case FilterType::Grayscale:
      return colorFilter(
          {{{0.2126F + 0.7874F * rest,
             0.7152F - 0.7152F * rest,
             0.0722F - 0.0722F * rest},
            {0.2126F - 0.2126F * rest,
             0.7152F + 0.2848F * rest,
             0.0722F - 0.0722F * rest},
            {0.2126F - 0.2126F * rest,
             0.7152F - 0.7152F * rest,
             0.0722F + 0.9278F * rest}}});
    case FilterType::HueRotate: {
      const float radians = amount * std::numbers::pi_v<float> / 180;
      const float c = std::cos(radians);
      const float s = std::sin(radians);
      return colorFilter(
          {{{0.213F + c * 0.787F - s * 0.213F,
             0.715F - c * 0.715F - s * 0.715F,
             0.072F - c * 0.072F + s * 0.928F},
            {0.213F - c * 0.213F + s * 0.143F,
             0.715F + c * 0.285F + s * 0.140F,
             0.072F - c * 0.072F - s * 0.283F},
            {0.213F - c * 0.213F - s * 0.787F,
             0.715F - c * 0.715F + s * 0.715F,
             0.072F + c * 0.928F + s * 0.072F}}});
    }
    case FilterType::Invert: {
      const float scale = 1 - 2 * std::min(amount, 1.0F);
      return colorFilter(
          {{{scale, 0, 0}, {0, scale, 0}, {0, 0, scale}}},
          1,
          std::min(amount, 1.0F));
    }
    case FilterType::Opacity:
      return colorFilter(
          {{{1, 0, 0}, {0, 1, 0}, {0, 0, 1}}}, std::min(amount, 1.0F));
    case FilterType::Saturate:
      return colorFilter(
          {{{0.213F + 0.787F * amount,
             0.715F - 0.715F * amount,
             0.072F - 0.072F * amount},
            {0.213F - 0.213F * amount,
             0.715F + 0.285F * amount,
             0.072F - 0.072F * amount},
            {0.213F - 0.213F * amount,
             0.715F - 0.715F * amount,
             0.072F + 0.928F * amount}}});
    case FilterType::Sepia:
      return colorFilter(
          {{{0.393F + 0.607F * rest,
             0.769F - 0.769F * rest,
             0.189F - 0.189F * rest},
            {0.349F - 0.349F * rest,
             0.686F + 0.314F * rest,
             0.168F - 0.168F * rest},
            {0.272F - 0.272F * rest,
             0.534F - 0.534F * rest,
             0.131F + 0.869F * rest}}});
    case FilterType::DropShadow:
      break;
  }
  return colorFilter({{{1, 0, 0}, {0, 1, 0}, {0, 0, 1}}});
}

// The widths the layout gives the borders, on its sides. Where it swaps left
// and right, React Native swaps the colors, styles and radii in the props,
// but not the widths, which resolveBorderMetrics takes as the app wrote them.
BorderWidths resolveBorderWidths(
    const ViewProps& props,
    const LayoutMetrics& layout) {
  auto widths = props.getBorderWidths();
  if (layout.wasLeftAndRightSwapped) {
    if (widths.left) {
      widths.start = std::exchange(widths.left, std::nullopt);
    }
    if (widths.right) {
      widths.end = std::exchange(widths.right, std::nullopt);
    }
  }
  return widths.resolve(
      layout.layoutDirection == LayoutDirection::RightToLeft, 0);
}

} // namespace

ViewStyle resolveViewStyle(
    const ViewProps& props,
    const LayoutMetrics& layout) {
  constexpr GdkRGBA kTransparent{};
  // React Native's default border and shadow color.
  constexpr GdkRGBA kBlack{.red = 0, .green = 0, .blue = 0, .alpha = 1};

  const auto border = props.resolveBorderMetrics(layout);
  const auto radius = [](const CornerRadii& radii) {
    return graphene_size_t{.width = radii.horizontal, .height = radii.vertical};
  };
  const auto widths = resolveBorderWidths(props, layout);
  const auto& colors = border.borderColors;
  const auto& radii = border.borderRadii;

  std::vector<ViewShadow> shadows;
  shadows.reserve(props.boxShadow.size());
  for (const auto& shadow : props.boxShadow) {
    shadows.push_back(
        ViewShadow{
            .color = toGdkRGBA(shadow.color, kBlack),
            .offset = {shadow.offsetX, shadow.offsetY},
            .blurRadius = shadow.blurRadius,
            .spreadDistance = shadow.spreadDistance,
            .inset = shadow.inset});
  }

  std::vector<ViewGradient> gradients;
  gradients.reserve(props.backgroundImage.size());
  for (const auto& image : props.backgroundImage) {
    gradients.push_back(
        std::visit(
            [&layout](const auto& gradient) {
              return resolveGradient(gradient, layout.frame.size);
            },
            image));
  }

  std::vector<ViewFilter> filters;
  filters.reserve(props.filter.size());
  for (const auto& function : props.filter) {
    filters.push_back(resolveFilter(function));
  }

  return ViewStyle{
      .backgroundColor = toGdkRGBA(props.backgroundColor, kTransparent),
      .gradients = std::move(gradients),
      .cornerRadii =
          {radius(radii.topLeft),
           radius(radii.topRight),
           radius(radii.bottomRight),
           radius(radii.bottomLeft)},
      .borderWidths =
          {static_cast<float>(widths.top),
           static_cast<float>(widths.right),
           static_cast<float>(widths.bottom),
           static_cast<float>(widths.left)},
      .borderColors =
          {toGdkRGBA(colors.top, kBlack),
           toGdkRGBA(colors.right, kBlack),
           toGdkRGBA(colors.bottom, kBlack),
           toGdkRGBA(colors.left, kBlack)},
      .borderStyles =
          {toLineStyle(border.borderStyles.top),
           toLineStyle(border.borderStyles.right),
           toLineStyle(border.borderStyles.bottom),
           toLineStyle(border.borderStyles.left)},
      .outline =
          {.width = static_cast<float>(props.outlineWidth),
           .offset = static_cast<float>(props.outlineOffset),
           .color = toGdkRGBA(props.outlineColor, kBlack),
           .style = toLineStyle(props.outlineStyle)},
      .shadows = std::move(shadows),
      .clipsChildren = props.getClipsContentToBounds(),
      .backfaceVisible = props.backfaceVisibility != BackfaceVisibility::Hidden,
      .filters = std::move(filters),
  };
}

// Built from the operations, which are CSS's transform functions as GSK's
// are, rather than from React Native's matrix: GSK then knows a 2D transform
// for one, and draws it faster and more exactly, and with every renderer.
GskTransform* resolveViewTransform(
    const ViewProps& props,
    const LayoutMetrics& layout) {
  const auto& transform = props.transform;
  if (transform.operations.empty()) {
    return nullptr;
  }
  const auto& size = layout.frame.size;
  const auto origin = transformOrigin(props, size);
  const graphene_point3d_t back{-origin.x, -origin.y, -origin.z};

  GskTransform* result = gsk_transform_translate_3d(nullptr, &origin);
  for (const auto& operation : transform.operations) {
    const auto x = static_cast<float>(operation.x.resolve(size.width));
    const auto y = static_cast<float>(operation.y.resolve(size.height));
    const auto z = static_cast<float>(operation.z.resolve(0));
    switch (operation.type) {
      case TransformOperationType::Translate: {
        const graphene_point3d_t offset{x, y, z};
        result = gsk_transform_translate_3d(result, &offset);
        break;
      }
      case TransformOperationType::Scale:
        // `scale` also scales z, as Core Animation does on iOS, but views
        // are flat: Android and CSS scale x and y alone.
        result = gsk_transform_scale(result, x, y);
        break;
      case TransformOperationType::Rotate:
        // Angles in radians, about each axis in turn, as Transform::Rotate.
        if (x != 0) {
          result = gsk_transform_rotate_3d(
              result, toDegrees(x), graphene_vec3_x_axis());
        }
        if (y != 0) {
          result = gsk_transform_rotate_3d(
              result, toDegrees(y), graphene_vec3_y_axis());
        }
        if (z != 0) {
          result = gsk_transform_rotate(result, toDegrees(z));
        }
        break;
      case TransformOperationType::Skew:
        result = gsk_transform_skew(result, toDegrees(x), toDegrees(y));
        break;
      case TransformOperationType::Perspective:
        // CSS treats depths below 1 as 1.
        result = gsk_transform_perspective(result, std::max(x, 1.0F));
        break;
      case TransformOperationType::Arbitrary: {
        // A matrix laid out like graphene's: row vectors, the translation
        // last.
        static_assert(std::is_same_v<Float, float>);
        graphene_matrix_t matrix;
        graphene_matrix_init_from_float(&matrix, transform.matrix.data());
        result = gsk_transform_matrix(result, &matrix);
        break;
      }
      case TransformOperationType::Identity:
        break;
    }
  }
  return gsk_transform_translate_3d(result, &back);
}

} // namespace rngtk
