#include "mounting/ViewPropsConversions.h"

#include <algorithm>
#include <numbers>
#include <type_traits>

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
  const auto& widths = border.borderWidths;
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

  return ViewStyle{
      .backgroundColor = toGdkRGBA(props.backgroundColor, kTransparent),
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
      .shadows = std::move(shadows),
      .clipsChildren = props.getClipsContentToBounds(),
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
