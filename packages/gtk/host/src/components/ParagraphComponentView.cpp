#include "components/ParagraphComponentView.h"

#include "mounting/ViewPropsConversions.h"

#include <react/renderer/graphics/PlatformColorParser.h>
#include <rngtk/ThemeColors.h>
#include <rngtk/WidgetStyle.h>

#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <memory>

namespace rngtk {

using namespace facebook::react;

namespace {

// GTK's translations of the menu's items, as a GtkLabel's.
constexpr char kGtkTranslations[] = "gtk40";

// A region GDK gives, which cairo has no g_autoptr for.
using CairoRegion =
    std::unique_ptr<cairo_region_t, decltype(&cairo_region_destroy)>;

} // namespace

} // namespace rngtk

G_BEGIN_DECLS

// Takes the theme's style for selected text, as a GtkLabel's selection node
// does. Only ever drawn clipped to the selected text.
#define RNGTK_TYPE_TEXT_SELECTION (rngtk_text_selection_get_type())
G_DECLARE_FINAL_TYPE(
    RngtkTextSelection,
    rngtk_text_selection,
    RNGTK,
    TEXT_SELECTION,
    GtkWidget)

struct _RngtkTextSelection {
  GtkWidget parent_instance;
};

G_DEFINE_FINAL_TYPE(RngtkTextSelection, rngtk_text_selection, GTK_TYPE_WIDGET)

static void rngtk_text_selection_class_init(RngtkTextSelectionClass* klass) {
  auto* widgetClass = GTK_WIDGET_CLASS(klass);
  gtk_widget_class_set_css_name(widgetClass, "selection");
  gtk_widget_class_set_accessible_role(
      widgetClass, GTK_ACCESSIBLE_ROLE_PRESENTATION);
}

static void rngtk_text_selection_init(RngtkTextSelection* selection) {
  gtk_widget_set_can_target(GTK_WIDGET(selection), FALSE);
}

G_END_DECLS

namespace rngtk {

namespace {

void onPressed(
    GtkGestureClick* gesture,
    int pressCount,
    double x,
    double y,
    gpointer paragraph) {
  static_cast<ParagraphComponentView*>(paragraph)->pressed(
      gesture, pressCount, x, y);
}

void onDragBegin(GtkGestureDrag* gesture, double x, double y, gpointer data) {
  static_cast<ParagraphComponentView*>(data)->dragBegan(gesture, x, y);
}

void onDragUpdate(
    GtkGestureDrag* gesture,
    double offsetX,
    double offsetY,
    gpointer data) {
  static_cast<ParagraphComponentView*>(data)->dragMoved(
      gesture, offsetX, offsetY);
}

void onPointerMotion(
    GtkEventControllerMotion* /*controller*/,
    double x,
    double y,
    gpointer paragraph) {
  static_cast<ParagraphComponentView*>(paragraph)->pointerMoved(x, y);
}

void onPointerLeave(GtkEventControllerMotion* /*controller*/, gpointer data) {
  static_cast<ParagraphComponentView*>(data)->pointerLeft();
}

bool hasLinkRole(const TextAttributes& attributes) {
  return attributes.accessibilityRole == AccessibilityRole::Link ||
      attributes.role == Role::Link;
}

} // namespace

ParagraphComponentView::ParagraphComponentView(
    RngtkView* view,
    const std::shared_ptr<const DesktopSettings>& desktopSettings)
    : ComponentView(view),
      fontsRevision_(desktopSettings->textFonts()->revision),
      focusWatch_(
          std::make_unique<KeyboardFocusWatch>(
              GTK_WIDGET(view_),
              /*withinWidget=*/false,
              [this](bool focused) {
                if (!focused) {
                  setFocusedLink(std::nullopt);
                }
              })) {}

ParagraphComponentView::~ParagraphComponentView() {
  focusWatch_.reset();
  updateSelectable(false);
  clearLinks();
  updateLinkTracking();
}

void ParagraphComponentView::desktopSettingsChanged(
    const DesktopSettings& settings) {
  const auto revision = settings.textFonts()->revision;
  if (revision == fontsRevision_) {
    return;
  }
  fontsRevision_ = revision;
  finalizeUpdates(kUpdateMaskState);
}

void ParagraphComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  state_ =
      std::static_pointer_cast<const ParagraphShadowNode::ConcreteState>(state);
}

void ParagraphComponentView::finalizeUpdates(UpdateMask updateMask) {
  if ((updateMask & kUpdateMaskProps) != 0) {
    const auto& props = propsAs<ParagraphProps>();
    updateSelectable(props.isSelectable);
    updateCursor();
  }
  if ((updateMask & (kUpdateMaskState | kUpdateMaskLayoutMetrics)) == 0 ||
      !state_) {
    return;
  }
  const auto& data = state_->getData();
  auto textLayoutManager = data.layoutManager.lock();
  if (!textLayoutManager) {
    return;
  }

  // Text goes inside the paragraph's padding and border.
  const auto& layout = layoutMetrics_;
  const auto& insets = layout.contentInsets;
  graphene_rect_t contentBox;
  graphene_rect_init(
      &contentBox,
      static_cast<float>(insets.left),
      static_cast<float>(insets.top),
      static_cast<float>(layout.frame.size.width - insets.left - insets.right),
      static_cast<float>(
          layout.frame.size.height - insets.top - insets.bottom));

  const auto& paragraphAttributes = data.paragraphAttributes;
  // numberOfLines without an ellipsis cuts the text at the paragraph's
  // bottom, which Pango cannot do by itself.
  clip_.reset();
  if (paragraphAttributes.maximumNumberOfLines > 0 &&
      paragraphAttributes.ellipsizeMode == EllipsizeMode::Clip) {
    clip_ = contentBox;
  }
  origin_ = contentBox.origin;
  shadow_.reset();
  for (const auto& fragment : data.attributedString.getFragments()) {
    const auto& attributes = fragment.textAttributes;
    if (!attributes.textShadowColor || !attributes.textShadowOffset) {
      continue;
    }
    shadow_ = GskShadow{
        .color = toGdkRGBA(attributes.textShadowColor, GdkRGBA{}),
        .dx = static_cast<float>(attributes.textShadowOffset->width),
        .dy = static_cast<float>(attributes.textShadowOffset->height),
        .radius = std::isnan(attributes.textShadowRadius)
            ? 0
            : static_cast<float>(attributes.textShadowRadius)};
    break;
  }
  const std::string previousText = text() != nullptr ? text() : "";
  layout_ = textLayoutManager->createLayout(
      data.attributedString, paragraphAttributes, contentBox.size.width);
  // A new layout of the same text keeps what is selected, as when it wraps
  // anew at another width.
  if (previousText != text()) {
    selectionAnchor_ = 0;
    selectionEnd_ = 0;
    gtk_accessible_text_update_caret_position(GTK_ACCESSIBLE_TEXT(view_));
    gtk_accessible_text_update_selection_bound(GTK_ACCESSIBLE_TEXT(view_));
  }
  updateLinks();
  updateLinkTracking();
  updateCursor();
  gtk_widget_queue_draw(GTK_WIDGET(view_));
}

void ParagraphComponentView::updateLinkTracking() {
  auto* widget = GTK_WIDGET(view_);
  if (links_.empty() && linkMotion_ != nullptr) {
    gtk_widget_remove_controller(widget, linkMotion_);
    linkMotion_ = nullptr;
    isPointerOverLink_ = false;
  } else if (!links_.empty() && linkMotion_ == nullptr) {
    linkMotion_ = gtk_event_controller_motion_new();
    g_signal_connect(linkMotion_, "enter", G_CALLBACK(onPointerMotion), this);
    g_signal_connect(linkMotion_, "motion", G_CALLBACK(onPointerMotion), this);
    g_signal_connect(linkMotion_, "leave", G_CALLBACK(onPointerLeave), this);
    gtk_widget_add_controller(widget, linkMotion_);
  }
}

void ParagraphComponentView::updateCursor() {
  if (!props_ || propsAs<ParagraphProps>().cursor != Cursor::Auto) {
    return;
  }
  const char* name = nullptr;
  if (isLinkItself_ || isPointerOverLink_) {
    name = "pointer";
  } else if (selectable_) {
    name = "text";
  }
  gtk_widget_set_cursor_from_name(GTK_WIDGET(view_), name);
}

void ParagraphComponentView::pointerMoved(double x, double y) {
  bool overLink = false;
  int index = 0;
  int trailing = 0;
  // Only over the text itself: nearest text is not under the pointer.
  if (layout_ &&
      pango_layout_xy_to_index(
          layout_.get(),
          static_cast<int>(std::lround((x - origin_.x) * PANGO_SCALE)),
          static_cast<int>(std::lround((y - origin_.y) * PANGO_SCALE)),
          &index,
          &trailing)) {
    overLink = std::ranges::any_of(links_, [index](const Link& link) {
      return index >= link.start && index < link.end;
    });
  }
  if (overLink != isPointerOverLink_) {
    isPointerOverLink_ = overLink;
    updateCursor();
  }
}

void ParagraphComponentView::pointerLeft() {
  if (isPointerOverLink_) {
    isPointerOverLink_ = false;
    updateCursor();
  }
}

SharedTouchEventEmitter ParagraphComponentView::touchEventEmitterAtPoint(
    Point point) const {
  const auto ownEventEmitter = ComponentView::touchEventEmitterAtPoint(point);
  if (!layout_ || !state_) {
    return ownEventEmitter;
  }
  // Text cut off by numberOfLines is not there.
  if (clip_) {
    const graphene_point_t clipPoint{
        static_cast<float>(point.x), static_cast<float>(point.y)};
    if (!graphene_rect_contains_point(&*clip_, &clipPoint)) {
      return ownEventEmitter;
    }
  }
  const auto& data = state_->getData();
  auto textLayoutManager = data.layoutManager.lock();
  if (!textLayoutManager) {
    return ownEventEmitter;
  }
  auto eventEmitter = std::dynamic_pointer_cast<const TouchEventEmitter>(
      textLayoutManager->getEventEmitterAtPoint(
          layout_.get(),
          data.attributedString,
          {.x = point.x - origin_.x, .y = point.y - origin_.y}));
  return eventEmitter ? eventEmitter : ownEventEmitter;
}

EventEmitter::Shared ParagraphComponentView::activationEventEmitter() const {
  return focusedLink_ ? links_[*focusedLink_].eventEmitter
                      : ComponentView::activationEventEmitter();
}

bool ParagraphComponentView::takesKeyboardFocus() const {
  return selectable_ || isLinkItself_ || !links_.empty();
}

GtkAccessibleRole ParagraphComponentView::accessibleRole() const {
  return GTK_ACCESSIBLE_ROLE_LABEL;
}

std::string ParagraphComponentView::accessibilityText() const {
  return state_ ? state_->getData().attributedString.getString() : "";
}

const char* ParagraphComponentView::text() const {
  return layout_ ? pango_layout_get_text(layout_.get()) : nullptr;
}

int ParagraphComponentView::textLength() const {
  return layout_ ? static_cast<int>(std::strlen(text())) : 0;
}

int ParagraphComponentView::indexOfOffset(unsigned offset) const {
  if (!layout_) {
    return 0;
  }
  const auto length = g_utf8_strlen(text(), -1);
  return static_cast<int>(
      g_utf8_offset_to_pointer(
          text(), std::min(static_cast<glong>(offset), length)) -
      text());
}

unsigned ParagraphComponentView::offsetOfIndex(int index) const {
  return layout_
      ? static_cast<unsigned>(g_utf8_pointer_to_offset(text(), text() + index))
      : 0;
}

int ParagraphComponentView::indexAtPoint(double x, double y) const {
  if (!layout_) {
    return 0;
  }
  int index = 0;
  int trailing = 0;
  pango_layout_xy_to_index(
      layout_.get(),
      static_cast<int>(std::lround((x - origin_.x) * PANGO_SCALE)),
      static_cast<int>(std::lround((y - origin_.y) * PANGO_SCALE)),
      &index,
      &trailing);
  const char* position = text() + index;
  for (; trailing > 0 && *position != '\0'; --trailing) {
    position = g_utf8_next_char(position);
  }
  return static_cast<int>(position - text());
}

std::string ParagraphComponentView::textBetween(unsigned start, unsigned end)
    const {
  if (!layout_) {
    return "";
  }
  const int from = indexOfOffset(start);
  const int to = indexOfOffset(end);
  return to > from ? std::string(text() + from, to - from) : "";
}

std::string ParagraphComponentView::textAt(
    unsigned offset,
    GtkAccessibleTextGranularity granularity,
    unsigned* start,
    unsigned* end) const {
  if (!layout_) {
    return "";
  }
  int attributeCount = 0;
  const PangoLogAttr* attributes =
      pango_layout_get_log_attrs_readonly(layout_.get(), &attributeCount);
  // One for each character, and one for the end of the text.
  const int last = attributeCount - 1;
  const int at = std::min(static_cast<int>(offset), last);

  // From the boundary at or before `at` to the next after it.
  const auto between = [&](auto isBoundary) {
    int from = at;
    while (from > 0 && !isBoundary(attributes[from])) {
      --from;
    }
    int to = at + 1;
    while (to < last && !isBoundary(attributes[to])) {
      ++to;
    }
    *start = static_cast<unsigned>(from);
    *end = static_cast<unsigned>(std::min(to, last));
  };

  switch (granularity) {
    case GTK_ACCESSIBLE_TEXT_GRANULARITY_CHARACTER:
      between([](const PangoLogAttr& attr) { return attr.is_cursor_position; });
      break;
    case GTK_ACCESSIBLE_TEXT_GRANULARITY_WORD:
      between([](const PangoLogAttr& attr) { return attr.is_word_start; });
      break;
    case GTK_ACCESSIBLE_TEXT_GRANULARITY_SENTENCE:
      between([](const PangoLogAttr& attr) { return attr.is_sentence_start; });
      break;
    case GTK_ACCESSIBLE_TEXT_GRANULARITY_LINE: {
      int line = 0;
      pango_layout_index_to_line_x(
          layout_.get(), indexOfOffset(at), FALSE, &line, nullptr);
      const auto* layoutLine =
          pango_layout_get_line_readonly(layout_.get(), line);
      *start = offsetOfIndex(layoutLine->start_index);
      *end = offsetOfIndex(layoutLine->start_index + layoutLine->length);
      break;
    }
    case GTK_ACCESSIBLE_TEXT_GRANULARITY_PARAGRAPH:
      between([](const PangoLogAttr& attr) { return attr.is_mandatory_break; });
      break;
  }
  return textBetween(*start, *end);
}

unsigned ParagraphComponentView::caretPosition() const {
  return offsetOfIndex(selectionEnd_);
}

bool ParagraphComponentView::selection(GtkAccessibleTextRange* range) const {
  if (selectionAnchor_ == selectionEnd_) {
    return false;
  }
  const auto start = offsetOfIndex(std::min(selectionAnchor_, selectionEnd_));
  const auto end = offsetOfIndex(std::max(selectionAnchor_, selectionEnd_));
  range->start = start;
  range->length = end - start;
  return true;
}

bool ParagraphComponentView::setSelection(unsigned start, unsigned end) {
  if (!selectable_) {
    return false;
  }
  select(indexOfOffset(start), indexOfOffset(end));
  return true;
}

bool ParagraphComponentView::extents(
    unsigned start,
    unsigned end,
    graphene_rect_t* extents) const {
  if (!layout_) {
    return false;
  }
  const int range[2] = {indexOfOffset(start), indexOfOffset(end)};
  const CairoRegion region{
      gdk_pango_layout_get_clip_region(
          layout_.get(),
          static_cast<int>(origin_.x),
          static_cast<int>(origin_.y),
          range,
          1),
      cairo_region_destroy};
  cairo_rectangle_int_t rectangle;
  cairo_region_get_extents(region.get(), &rectangle);
  graphene_rect_init(
      extents,
      static_cast<float>(rectangle.x),
      static_cast<float>(rectangle.y),
      static_cast<float>(rectangle.width),
      static_cast<float>(rectangle.height));
  return true;
}

bool ParagraphComponentView::offsetAt(
    const graphene_point_t& point,
    unsigned* offset) const {
  if (!layout_) {
    return false;
  }
  *offset = offsetOfIndex(indexAtPoint(point.x, point.y));
  return true;
}

void ParagraphComponentView::clearLinks() {
  for (auto& link : links_) {
    g_clear_object(&link.accessible);
  }
  links_.clear();
  focusedLink_.reset();
}

void ParagraphComponentView::updateLinks() {
  auto textLayoutManager = state_->getData().layoutManager.lock();
  if (!textLayoutManager) {
    return;
  }
  const auto& attributedString = state_->getData().attributedString;
  const auto ends = textLayoutManager->fragmentEnds(attributedString);
  // A fragment's attributes take what the Texts around it set, so all of a
  // paragraph that is a link itself has the role, and has no links in it.
  isLinkItself_ = hasLinkRole(attributedString.getBaseTextAttributes());
  std::vector<Link> links;
  int start = 0;
  size_t index = 0;
  for (const auto& fragment : attributedString.getFragments()) {
    const int end = static_cast<int>(ends[index++]);
    if (!isLinkItself_ && !fragment.isAttachment() &&
        hasLinkRole(fragment.textAttributes)) {
      // Text nested in a link is part of it: its first text says what it does.
      if (!links.empty() && links.back().end == start) {
        links.back().end = end;
      } else {
        links.push_back(
            {.start = start,
             .end = end,
             .eventEmitter = fragment.parentShadowView.eventEmitter});
      }
    }
    start = end;
  }
  const bool sameRanges = std::ranges::equal(
      links, links_, [](const Link& first, const Link& second) {
        return first.start == second.start && first.end == second.end;
      });
  if (sameRanges) {
    // The same links, whose accessible objects stay, with new event emitters.
    for (size_t link = 0; link < links.size(); ++link) {
      links_[link].eventEmitter = links[link].eventEmitter;
    }
    return;
  }
  clearLinks();
  links_ = std::move(links);
}

unsigned ParagraphComponentView::linkCount() const {
  return static_cast<unsigned>(links_.size());
}

GtkAccessibleHyperlink* ParagraphComponentView::link(unsigned index) {
  if (index >= links_.size()) {
    return nullptr;
  }
  // Each knows the next as its sibling, so all exist from the last back.
  for (size_t i = links_.size(); i-- > 0;) {
    auto& link = links_[i];
    if (link.accessible != nullptr) {
      continue;
    }
    const auto start = offsetOfIndex(link.start);
    const auto end = offsetOfIndex(link.end);
    GtkAccessibleTextRange range{.start = start, .length = end - start};
    // Nested Texts have no address, only what pressing them does.
    link.accessible = gtk_accessible_hyperlink_new(
        GTK_ACCESSIBLE_HYPERTEXT(view_), static_cast<unsigned>(i), "", &range);
    gtk_accessible_set_accessible_parent(
        GTK_ACCESSIBLE(link.accessible),
        GTK_ACCESSIBLE(view_),
        i + 1 < links_.size() ? GTK_ACCESSIBLE(links_[i + 1].accessible)
                              : nullptr);
    gtk_accessible_update_property(
        GTK_ACCESSIBLE(link.accessible),
        GTK_ACCESSIBLE_PROPERTY_LABEL,
        textBetween(start, end).c_str(),
        -1);
    gtk_accessible_hyperlink_set_platform_state(
        link.accessible, GTK_ACCESSIBLE_PLATFORM_STATE_FOCUSABLE, TRUE);
    if (focusedLink_ == i) {
      gtk_accessible_hyperlink_set_platform_state(
          link.accessible, GTK_ACCESSIBLE_PLATFORM_STATE_FOCUSED, TRUE);
    }
  }
  return links_[index].accessible;
}

unsigned ParagraphComponentView::linkAt(unsigned offset) const {
  const int index = indexOfOffset(offset);
  for (size_t i = 0; i < links_.size(); ++i) {
    if (index >= links_[i].start && index < links_[i].end) {
      return static_cast<unsigned>(i);
    }
  }
  return G_MAXUINT;
}

void ParagraphComponentView::updateSelectable(bool selectable) {
  if (selectable == selectable_) {
    return;
  }
  selectable_ = selectable;
  auto* widget = GTK_WIDGET(view_);
  if (selectable) {
    selectionWidget_ =
        GTK_WIDGET(g_object_new(RNGTK_TYPE_TEXT_SELECTION, nullptr));
    setViewNativeChild(view_, selectionWidget_);
    setViewNativeChildDrawnByComponent(view_, true);

    // Any button: the menu takes the secondary. A press stays React Native's
    // too, unless it selects: then the gesture claims it, as a native view
    // intercepting a touch does, which cancels the touch.
    clickGesture_ = gtk_gesture_click_new();
    gtk_gesture_single_set_button(GTK_GESTURE_SINGLE(clickGesture_), 0);
    g_signal_connect(clickGesture_, "pressed", G_CALLBACK(onPressed), this);
    gtk_widget_add_controller(widget, GTK_EVENT_CONTROLLER(clickGesture_));

    dragGesture_ = gtk_gesture_drag_new();
    g_signal_connect(dragGesture_, "drag-begin", G_CALLBACK(onDragBegin), this);
    g_signal_connect(
        dragGesture_, "drag-update", G_CALLBACK(onDragUpdate), this);
    gtk_widget_add_controller(widget, GTK_EVENT_CONTROLLER(dragGesture_));
  } else {
    if (clickGesture_ != nullptr) {
      gtk_widget_remove_controller(widget, GTK_EVENT_CONTROLLER(clickGesture_));
      clickGesture_ = nullptr;
    }
    if (dragGesture_ != nullptr) {
      gtk_widget_remove_controller(widget, GTK_EVENT_CONTROLLER(dragGesture_));
      dragGesture_ = nullptr;
    }
    if (menu_ != nullptr) {
      gtk_widget_unparent(menu_);
      menu_ = nullptr;
    }
    if (selectionWidget_ != nullptr) {
      setViewNativeChildDrawnByComponent(view_, false);
      setViewNativeChild(view_, nullptr);
      selectionWidget_ = nullptr;
    }
    selectionAnchor_ = 0;
    selectionEnd_ = 0;
  }
  gtk_widget_action_set_enabled(widget, "selection.select-all", selectable);
  gtk_widget_action_set_enabled(widget, "menu.popup", selectable);
  gtk_widget_action_set_enabled(widget, "clipboard.copy", FALSE);
}

void ParagraphComponentView::select(int anchor, int end) {
  if (!layout_) {
    return;
  }
  const int length = textLength();
  anchor = std::clamp(anchor, 0, length);
  end = std::clamp(end, 0, length);
  if (anchor == selectionAnchor_ && end == selectionEnd_) {
    return;
  }
  const bool caretMoved = end != selectionEnd_;
  selectionAnchor_ = anchor;
  selectionEnd_ = end;
  auto* widget = GTK_WIDGET(view_);
  gtk_widget_action_set_enabled(widget, "clipboard.copy", anchor != end);
  // What the desktop pastes with the middle button.
  if (anchor != end) {
    const auto start = std::min(anchor, end);
    const std::string selected(text() + start, std::max(anchor, end) - start);
    gdk_clipboard_set_text(
        gtk_widget_get_primary_clipboard(widget), selected.c_str());
  }
  if (caretMoved) {
    gtk_accessible_text_update_caret_position(GTK_ACCESSIBLE_TEXT(view_));
  }
  gtk_accessible_text_update_selection_bound(GTK_ACCESSIBLE_TEXT(view_));
  gtk_widget_queue_draw(widget);
}

std::pair<int, int> ParagraphComponentView::wordAround(int index) const {
  return {moveByWord(index, -1), moveByWord(index, 1)};
}

int ParagraphComponentView::moveByWord(int index, int count) const {
  int attributeCount = 0;
  const PangoLogAttr* attributes =
      pango_layout_get_log_attrs_readonly(layout_.get(), &attributeCount);
  int offset = static_cast<int>(offsetOfIndex(index));
  const int last = attributeCount - 1;
  if (count < 0) {
    while (offset > 0 && !attributes[--offset].is_word_start) {
    }
  } else {
    while (offset < last && !attributes[++offset].is_word_end) {
    }
  }
  return indexOfOffset(static_cast<unsigned>(offset));
}

void ParagraphComponentView::selectWord() {
  const auto [start, end] = wordAround(selectionEnd_);
  select(
      std::min({selectionAnchor_, selectionEnd_, start}),
      std::max({selectionAnchor_, selectionEnd_, end}));
}

bool ParagraphComponentView::moveCursor(
    CursorStep step,
    int count,
    bool extend) {
  if (!selectable_ || !layout_) {
    return false;
  }
  const int minimum = std::min(selectionAnchor_, selectionEnd_);
  const int maximum = std::max(selectionAnchor_, selectionEnd_);
  int target = selectionEnd_;
  // An arrow leaves a selection at its end on that side.
  if (step == CursorStep::Character && !extend && minimum != maximum) {
    target = count < 0 ? minimum : maximum;
  } else {
    switch (step) {
      case CursorStep::Character: {
        int newIndex = 0;
        int trailing = 0;
        pango_layout_move_cursor_visually(
            layout_.get(), TRUE, selectionEnd_, 0, count, &newIndex, &trailing);
        if (newIndex < 0) {
          target = 0;
        } else if (newIndex == G_MAXINT) {
          target = textLength();
        } else {
          const char* position = text() + newIndex;
          for (; trailing > 0; --trailing) {
            position = g_utf8_next_char(position);
          }
          target = static_cast<int>(position - text());
        }
        break;
      }
      case CursorStep::Word:
        target = moveByWord(selectionEnd_, count);
        break;
      case CursorStep::LineEnd: {
        int line = 0;
        pango_layout_index_to_line_x(
            layout_.get(), selectionEnd_, FALSE, &line, nullptr);
        const auto* layoutLine =
            pango_layout_get_line_readonly(layout_.get(), line);
        target = count < 0 ? layoutLine->start_index
                           : layoutLine->start_index + layoutLine->length;
        break;
      }
      case CursorStep::TextEnd:
        target = count < 0 ? 0 : textLength();
        break;
    }
  }
  focusedLink_.reset();
  select(extend ? selectionAnchor_ : target, target);
  return true;
}

void ParagraphComponentView::copySelection() {
  if (!layout_ || selectionAnchor_ == selectionEnd_) {
    return;
  }
  const int start = std::min(selectionAnchor_, selectionEnd_);
  const std::string selected(
      text() + start, std::max(selectionAnchor_, selectionEnd_) - start);
  gdk_clipboard_set_text(
      gtk_widget_get_clipboard(GTK_WIDGET(view_)), selected.c_str());
}

void ParagraphComponentView::selectAll() {
  select(0, textLength());
}

void ParagraphComponentView::showMenu(std::optional<graphene_point_t> point) {
  if (!selectable_) {
    return;
  }
  if (menu_ == nullptr) {
    g_autoptr(GMenu) model = g_menu_new();
    g_menu_append(
        model, g_dgettext(kGtkTranslations, "_Copy"), "clipboard.copy");
    g_menu_append(
        model,
        g_dgettext(kGtkTranslations, "Select _All"),
        "selection.select-all");
    menu_ = gtk_popover_menu_new_from_model(G_MENU_MODEL(model));
    gtk_widget_set_parent(menu_, GTK_WIDGET(view_));
    gtk_popover_set_position(GTK_POPOVER(menu_), GTK_POS_BOTTOM);
    gtk_popover_set_has_arrow(GTK_POPOVER(menu_), FALSE);
    gtk_widget_set_halign(menu_, GTK_ALIGN_START);
  }
  if (point) {
    const GdkRectangle rectangle{
        .x = static_cast<int>(point->x),
        .y = static_cast<int>(point->y),
        .width = 1,
        .height = 1};
    gtk_popover_set_pointing_to(GTK_POPOVER(menu_), &rectangle);
  } else {
    gtk_popover_set_pointing_to(GTK_POPOVER(menu_), nullptr);
  }
  gtk_popover_popup(GTK_POPOVER(menu_));
}

void ParagraphComponentView::focusGrabbed() {
  if (!selectable_ || isPressFocusing_) {
    return;
  }
  gboolean selectOnFocus = FALSE;
  g_object_get(
      gtk_widget_get_settings(GTK_WIDGET(view_)),
      "gtk-label-select-on-focus",
      &selectOnFocus,
      nullptr);
  if (selectOnFocus != FALSE) {
    selectAll();
  }
}

void ParagraphComponentView::focusEntered(GtkDirectionType direction) {
  if (links_.empty()) {
    return;
  }
  if (direction == GTK_DIR_TAB_BACKWARD) {
    setFocusedLink(links_.size() - 1);
  } else if (!selectable_) {
    setFocusedLink(0);
  }
}

bool ParagraphComponentView::moveFocus(GtkDirectionType direction) {
  if (links_.empty()) {
    return false;
  }
  if (direction == GTK_DIR_TAB_FORWARD) {
    const size_t next = focusedLink_ ? *focusedLink_ + 1 : 0;
    if (next < links_.size()) {
      setFocusedLink(next);
      return true;
    }
  } else if (
      direction == GTK_DIR_TAB_BACKWARD && focusedLink_ && *focusedLink_ > 0) {
    setFocusedLink(*focusedLink_ - 1);
    return true;
  } else if (direction == GTK_DIR_TAB_BACKWARD && focusedLink_ && selectable_) {
    // Back to the text itself, the view's first stop.
    setFocusedLink(std::nullopt);
    return true;
  }
  setFocusedLink(std::nullopt);
  return false;
}

void ParagraphComponentView::setFocusedLink(std::optional<size_t> link) {
  if (focusedLink_ == link) {
    return;
  }
  const auto setFocused = [this](size_t index, bool focused) {
    if (links_[index].accessible != nullptr) {
      gtk_accessible_hyperlink_set_platform_state(
          links_[index].accessible,
          GTK_ACCESSIBLE_PLATFORM_STATE_FOCUSED,
          focused);
    }
  };
  if (focusedLink_) {
    setFocused(*focusedLink_, false);
  }
  focusedLink_ = link;
  // One ring at a time: the link's, in place of the theme's around the text.
  setWidgetStyle(
      GTK_WIDGET(view_),
      link ? std::string(kWidgetStyleSelector) +
              " { outline-color: transparent; }"
           : "");
  if (link) {
    setFocused(*link, true);
    // The caret goes with it, as in a GtkLabel, which leaves no selection.
    if (selectable_) {
      select(links_[*link].start, links_[*link].start);
    }
  }
  gtk_widget_queue_draw(GTK_WIDGET(view_));
}

void ParagraphComponentView::focusChanged() {
  auto* widget = GTK_WIDGET(view_);
  const bool focused =
      (gtk_widget_get_state_flags(widget) & GTK_STATE_FLAG_FOCUSED) != 0;
  // The theme shows the selection of what has the focus in its accent color.
  if (selectionWidget_ != nullptr) {
    if (focused) {
      gtk_widget_set_state_flags(
          selectionWidget_, GTK_STATE_FLAG_FOCUS_WITHIN, FALSE);
    } else {
      gtk_widget_unset_state_flags(
          selectionWidget_, GTK_STATE_FLAG_FOCUS_WITHIN);
    }
  }
  gtk_widget_queue_draw(widget);
}

void ParagraphComponentView::pressed(
    GtkGestureClick* gesture,
    int pressCount,
    double x,
    double y) {
  auto* base = GTK_GESTURE(gesture);
  const auto pointerEvents = propsAs<ParagraphProps>().pointerEvents;
  if (pointerEvents == PointerEventsMode::None ||
      pointerEvents == PointerEventsMode::BoxNone) {
    gtk_gesture_set_state(base, GTK_EVENT_SEQUENCE_DENIED);
    return;
  }
  auto* sequence =
      gtk_gesture_single_get_current_sequence(GTK_GESTURE_SINGLE(gesture));
  if (gdk_event_triggers_context_menu(
          gtk_gesture_get_last_event(base, sequence))) {
    gtk_gesture_set_state(base, GTK_EVENT_SEQUENCE_CLAIMED);
    showMenu(graphene_point_t{static_cast<float>(x), static_cast<float>(y)});
    return;
  }
  if (gtk_gesture_single_get_current_button(GTK_GESTURE_SINGLE(gesture)) !=
      GDK_BUTTON_PRIMARY) {
    gtk_gesture_set_state(base, GTK_EVENT_SEQUENCE_DENIED);
    return;
  }
  auto* widget = GTK_WIDGET(view_);
  if (!gtk_widget_has_focus(widget)) {
    isPressFocusing_ = true;
    gtk_widget_grab_focus(widget);
    isPressFocusing_ = false;
  }
  focusedLink_.reset();
  pressSelected_ = pressCount >= 2;
  selectsWords_ = pressCount == 2;
  if (pressCount == 2) {
    gtk_gesture_set_state(base, GTK_EVENT_SEQUENCE_CLAIMED);
    selectWord();
  } else if (pressCount >= 3) {
    gtk_gesture_set_state(base, GTK_EVENT_SEQUENCE_CLAIMED);
    selectAll();
    gtk_event_controller_reset(GTK_EVENT_CONTROLLER(gesture));
  }
}

void ParagraphComponentView::dragBegan(
    GtkGestureDrag* gesture,
    double x,
    double y) {
  auto* base = GTK_GESTURE(gesture);
  // A finger scrolls what is around the text. A double tap selects.
  GdkDevice* device = gtk_gesture_get_device(base);
  if (device != nullptr &&
      gdk_device_get_source(device) == GDK_SOURCE_TOUCHSCREEN) {
    gtk_gesture_set_state(base, GTK_EVENT_SEQUENCE_DENIED);
    return;
  }
  const auto pointerEvents = propsAs<ParagraphProps>().pointerEvents;
  if (pointerEvents == PointerEventsMode::None ||
      pointerEvents == PointerEventsMode::BoxNone) {
    gtk_gesture_set_state(base, GTK_EVENT_SEQUENCE_DENIED);
    return;
  }
  if (pressSelected_) {
    return;
  }
  const int index = indexAtPoint(x, y);
  auto* sequence =
      gtk_gesture_single_get_current_sequence(GTK_GESTURE_SINGLE(gesture));
  const auto state =
      gdk_event_get_modifier_state(gtk_gesture_get_last_event(base, sequence));
  if ((state & GDK_SHIFT_MASK) != 0) {
    select(selectionAnchor_, index);
  } else {
    select(index, index);
  }
}

void ParagraphComponentView::dragMoved(
    GtkGestureDrag* gesture,
    double offsetX,
    double offsetY) {
  double startX = 0;
  double startY = 0;
  gtk_gesture_drag_get_start_point(gesture, &startX, &startY);
  const int index = indexAtPoint(startX + offsetX, startY + offsetY);
  // Only once it selects something: a press that shakes stays a press.
  if (index != selectionAnchor_) {
    gtk_gesture_set_state(GTK_GESTURE(gesture), GTK_EVENT_SEQUENCE_CLAIMED);
  }
  if (selectsWords_) {
    const auto [start, end] = wordAround(index);
    const int minimum = std::min(selectionAnchor_, selectionEnd_);
    const int maximum = std::max(selectionAnchor_, selectionEnd_);
    if (start < minimum) {
      select(maximum, start);
    } else if (end > maximum) {
      select(minimum, end);
    }
  } else {
    select(selectionAnchor_, index);
  }
}

void ParagraphComponentView::snapshotSelection(GtkSnapshot* snapshot) {
  if (selectionWidget_ == nullptr || selectionAnchor_ == selectionEnd_) {
    return;
  }
  const int range[2] = {
      std::min(selectionAnchor_, selectionEnd_),
      std::max(selectionAnchor_, selectionEnd_)};
  const CairoRegion region{
      gdk_pango_layout_get_clip_region(
          layout_.get(),
          static_cast<int>(origin_.x),
          static_cast<int>(origin_.y),
          range,
          1),
      cairo_region_destroy};
  const int count = cairo_region_num_rectangles(region.get());
  for (int i = 0; i < count; ++i) {
    cairo_rectangle_int_t rectangle;
    cairo_region_get_rectangle(region.get(), i, &rectangle);
    graphene_rect_t bounds;
    graphene_rect_init(
        &bounds,
        static_cast<float>(rectangle.x),
        static_cast<float>(rectangle.y),
        static_cast<float>(rectangle.width),
        static_cast<float>(rectangle.height));
    gtk_snapshot_push_clip(snapshot, &bounds);
    gtk_widget_snapshot_child(GTK_WIDGET(view_), selectionWidget_, snapshot);
    gtk_snapshot_pop(snapshot);
  }
}

// In the layout's coordinates.
void ParagraphComponentView::snapshotCaret(
    GtkSnapshot* snapshot,
    const GdkRGBA& color) {
  // A focused link's ring says where the keyboard is.
  if (!selectable_ || selectionAnchor_ != selectionEnd_ || focusedLink_ ||
      !gtk_widget_has_focus(GTK_WIDGET(view_))) {
    return;
  }
  // As GTK draws a caret: as wide as the desktop's aspect ratio makes it for
  // the line's height, its odd pixel on the side the text runs to.
  PangoRectangle strong;
  pango_layout_get_caret_pos(layout_.get(), selectionEnd_, &strong, nullptr);
  pango_extents_to_pixels(&strong, nullptr);
  double aspectRatio = 0;
  g_object_get(
      gtk_widget_get_settings(GTK_WIDGET(view_)),
      "gtk-cursor-aspect-ratio",
      &aspectRatio,
      nullptr);
  const int width = static_cast<int>(strong.height * aspectRatio + 1);
  const int offset = pango_layout_get_direction(layout_.get(), selectionEnd_) ==
          PANGO_DIRECTION_RTL
      ? width - width / 2
      : width / 2;
  graphene_rect_t bounds;
  graphene_rect_init(
      &bounds,
      static_cast<float>(strong.x - offset),
      static_cast<float>(strong.y),
      static_cast<float>(width),
      static_cast<float>(strong.height));
  gtk_snapshot_append_color(snapshot, &color, &bounds);
}

// In the layout's coordinates, as a GtkLabel draws its focused link's: the
// theme's outline, around the extents of the link's text.
void ParagraphComponentView::snapshotFocusedLink(GtkSnapshot* snapshot) {
  if (!focusedLink_ || !gtk_widget_has_focus(GTK_WIDGET(view_))) {
    return;
  }
  const auto& link = links_[*focusedLink_];
  const int range[2] = {link.start, link.end};
  const CairoRegion region{
      gdk_pango_layout_get_clip_region(layout_.get(), 0, 0, range, 1),
      cairo_region_destroy};
  cairo_rectangle_int_t extents;
  cairo_region_get_extents(region.get(), &extents);
  const auto outline = currentTheme().focusedLinkOutline(currentThemeVariant());
  // From `offset` out from the text, `width` wide.
  const float outset = outline.offset + outline.width;
  graphene_rect_t bounds;
  graphene_rect_init(
      &bounds,
      static_cast<float>(extents.x) - outset,
      static_cast<float>(extents.y) - outset,
      static_cast<float>(extents.width) + 2 * outset,
      static_cast<float>(extents.height) + 2 * outset);
  GskRoundedRect box;
  gsk_rounded_rect_init_from_rect(&box, &bounds, 0);
  const std::array<float, 4> widths{
      outline.width, outline.width, outline.width, outline.width};
  const std::array<GdkRGBA, 4> colors{
      outline.color, outline.color, outline.color, outline.color};
  gtk_snapshot_append_border(snapshot, &box, widths.data(), colors.data());
}

void ParagraphComponentView::snapshotContent(
    GtkSnapshot* snapshot,
    const GskRoundedRect& /*paddingBox*/) {
  if (!layout_) {
    return;
  }
  if (clip_) {
    gtk_snapshot_push_clip(snapshot, &*clip_);
  }
  gtk_snapshot_save(snapshot);
  gtk_snapshot_translate(snapshot, &origin_);
  // Runs that set no color take the theme's text color.
  GdkRGBA themeColor;
  gtk_widget_get_color(GTK_WIDGET(view_), &themeColor);
  if (shadow_) {
    gtk_snapshot_push_shadow(snapshot, &*shadow_, 1);
  }
  gtk_snapshot_append_layout(snapshot, layout_.get(), &themeColor);
  if (shadow_) {
    gtk_snapshot_pop(snapshot);
  }
  snapshotCaret(snapshot, themeColor);
  snapshotFocusedLink(snapshot);
  gtk_snapshot_restore(snapshot);
  // Over the text, as the theme's is translucent.
  snapshotSelection(snapshot);
  if (clip_) {
    gtk_snapshot_pop(snapshot);
  }
}

} // namespace rngtk
