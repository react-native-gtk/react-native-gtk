#include "TextInputComponentView.h"

#include <glog/logging.h>

#include <algorithm>
#include <cmath>
#include <limits>
#include <optional>

namespace rngtk {

namespace {

// The host lays surfaces out with LayoutContext's default font size
// multiplier.
constexpr Float kFontSizeMultiplier = 1;

// Placeholders without a color are drawn as GTK dims labels: the text color
// at about half opacity.
const SharedColor kDefaultPlaceholderColor =
    hostPlatformColorFromRGBA(0, 0, 0, 140);

// React Native counts text positions in UTF-16 code units, as JavaScript
// strings do; GTK counts characters.
int utf16Offset(const std::string& text, int characterOffset) {
  int offset = 0;
  const char* position = text.c_str();
  for (int i = 0; i < characterOffset && *position != '\0';
       ++i, position = g_utf8_next_char(position)) {
    offset += g_utf8_get_char(position) > 0xFFFF ? 2 : 1;
  }
  return offset;
}

int characterOffset(const std::string& text, int utf16Offset) {
  int characters = 0;
  int units = 0;
  for (const char* position = text.c_str();
       *position != '\0' && units < utf16Offset;
       position = g_utf8_next_char(position)) {
    units += g_utf8_get_char(position) > 0xFFFF ? 2 : 1;
    ++characters;
  }
  return characters;
}

void installStyleSheet() {
  static bool installed = false;
  if (installed) {
    return;
  }
  installed = true;
  GtkCssProvider* provider = gtk_css_provider_new();
  // React Native draws the background and sizes the editor.
  gtk_css_provider_load_from_string(
      provider,
      "text.rngtk-text-input {"
      "  min-width: 0; min-height: 0; padding: 0; background: none;"
      "}"
      "textview.rngtk-text-input, textview.rngtk-text-input > text {"
      "  background: none;"
      "}");
  gtk_style_context_add_provider_for_display(
      gdk_display_get_default(),
      GTK_STYLE_PROVIDER(provider),
      GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
  g_object_unref(provider);
}

TextInputComponentView* controllerFrom(gpointer data) {
  return static_cast<TextInputComponentView*>(data);
}

void onChanged(gpointer /*instance*/, gpointer controller) {
  controllerFrom(controller)->onTextChanged();
}

void onSelectionNotify(
    GObject* /*object*/,
    GParamSpec* /*property*/,
    gpointer controller) {
  controllerFrom(controller)->onSelectionChanged();
}

void onMarkSet(
    GtkTextBuffer* buffer,
    GtkTextIter* /*location*/,
    GtkTextMark* mark,
    gpointer controller) {
  if (mark == gtk_text_buffer_get_selection_bound(buffer)) {
    controllerFrom(controller)->onSelectionChanged();
  }
}

void onActivate(GtkText* /*text*/, gpointer controller) {
  controllerFrom(controller)->onActivate();
}

void onFocusEnter(GtkEventControllerFocus* /*focus*/, gpointer controller) {
  controllerFrom(controller)->onFocusEntered();
}

void onMap(GtkWidget* /*widget*/, gpointer controller) {
  controllerFrom(controller)->onMapped();
}

void onFocusLeave(GtkEventControllerFocus* /*focus*/, gpointer controller) {
  controllerFrom(controller)->onFocusLeft();
}

gboolean onKeyPressed(
    GtkEventControllerKey* /*key*/,
    guint keyval,
    guint /*keycode*/,
    GdkModifierType state,
    gpointer controller) {
  return controllerFrom(controller)->onKeyPressed(keyval, state);
}

GdkRGBA toGdkRGBA(const PangoColor& color, guint16 alpha) {
  return GdkRGBA{
      .red = color.red / 65535.0F,
      .green = color.green / 65535.0F,
      .blue = color.blue / 65535.0F,
      .alpha = alpha / 65535.0F};
}

// GtkTextView has no attribute list, so the attributes that apply to a whole
// text become properties of a tag.
void setTagFromAttributes(GtkTextTag* tag, PangoAttrList* attributes) {
  std::optional<PangoColor> foreground;
  guint16 foregroundAlpha = 65535;
  GSList* list = pango_attr_list_get_attributes(attributes);
  for (GSList* item = list; item != nullptr; item = item->next) {
    auto* attribute = static_cast<PangoAttribute*>(item->data);
    switch (attribute->klass->type) {
      case PANGO_ATTR_FONT_DESC:
        g_object_set(
            tag,
            "font-desc",
            reinterpret_cast<PangoAttrFontDesc*>(attribute)->desc,
            nullptr);
        break;
      case PANGO_ATTR_FOREGROUND:
        foreground = reinterpret_cast<PangoAttrColor*>(attribute)->color;
        break;
      case PANGO_ATTR_FOREGROUND_ALPHA:
        foregroundAlpha = static_cast<guint16>(
            reinterpret_cast<PangoAttrInt*>(attribute)->value);
        break;
      case PANGO_ATTR_LETTER_SPACING:
        g_object_set(
            tag,
            "letter-spacing",
            reinterpret_cast<PangoAttrInt*>(attribute)->value,
            nullptr);
        break;
      case PANGO_ATTR_UNDERLINE:
        g_object_set(
            tag,
            "underline",
            reinterpret_cast<PangoAttrInt*>(attribute)->value,
            nullptr);
        break;
      case PANGO_ATTR_STRIKETHROUGH:
        g_object_set(
            tag,
            "strikethrough",
            reinterpret_cast<PangoAttrInt*>(attribute)->value != 0,
            nullptr);
        break;
      default:
        break;
    }
  }
  g_slist_free_full(
      list, reinterpret_cast<GDestroyNotify>(pango_attribute_destroy));
  if (foreground) {
    const GdkRGBA color = toGdkRGBA(*foreground, foregroundAlpha);
    g_object_set(tag, "foreground-rgba", &color, nullptr);
  }
}

} // namespace

TextInputComponentView::TextInputComponentView(
    RngtkView* view,
    std::shared_ptr<const TextLayoutManager> textLayoutManager)
    : ComponentView(view), textLayoutManager_(std::move(textLayoutManager)) {}

TextInputComponentView::~TextInputComponentView() {
  destroyEditor();
}

void TextInputComponentView::connect(
    gpointer instance,
    const char* signal,
    GCallback callback) {
  g_signal_connect(instance, signal, callback, this);
  if (std::find(
          connectedInstances_.begin(), connectedInstances_.end(), instance) ==
      connectedInstances_.end()) {
    connectedInstances_.push_back(instance);
  }
}

void TextInputComponentView::createEditor(bool multiline) {
  destroyEditor();
  installStyleSheet();
  multiline_ = multiline;

  if (multiline) {
    editor_ = gtk_text_view_new();
    gtk_text_view_set_wrap_mode(GTK_TEXT_VIEW(editor_), GTK_WRAP_WORD_CHAR);
    GtkTextBuffer* buffer = gtk_text_view_get_buffer(GTK_TEXT_VIEW(editor_));
    textTag_ = gtk_text_buffer_create_tag(buffer, nullptr, nullptr);
    connect(buffer, "changed", G_CALLBACK(onChanged));
    connect(buffer, "notify::cursor-position", G_CALLBACK(onSelectionNotify));
    connect(buffer, "mark-set", G_CALLBACK(onMarkSet));
  } else {
    editor_ = gtk_text_new();
    // React Native sizes the editor, not a number of characters.
    gtk_editable_set_width_chars(GTK_EDITABLE(editor_), 0);
    // Takes the baseline it is allocated with, which centers its line.
    gtk_widget_set_valign(editor_, GTK_ALIGN_BASELINE_FILL);
    connect(editor_, "changed", G_CALLBACK(onChanged));
    connect(editor_, "notify::cursor-position", G_CALLBACK(onSelectionNotify));
    connect(editor_, "notify::selection-bound", G_CALLBACK(onSelectionNotify));
    connect(editor_, "activate", G_CALLBACK(rngtk::onActivate));
  }
  gtk_widget_add_css_class(editor_, "rngtk-text-input");
  connect(editor_, "map", G_CALLBACK(onMap));

  GtkEventController* focus = gtk_event_controller_focus_new();
  connect(focus, "enter", G_CALLBACK(onFocusEnter));
  connect(focus, "leave", G_CALLBACK(onFocusLeave));
  gtk_widget_add_controller(editor_, focus);

  // Sees keys before the editor handles them, as onKeyPress precedes the
  // change on other platforms.
  GtkEventController* key = gtk_event_controller_key_new();
  gtk_event_controller_set_propagation_phase(key, GTK_PHASE_CAPTURE);
  connect(key, "key-pressed", G_CALLBACK(rngtk::onKeyPressed));
  gtk_widget_add_controller(editor_, key);

  g_object_add_weak_pointer(
      G_OBJECT(editor_), reinterpret_cast<gpointer*>(&editor_));
  setViewNativeChild(view_, editor_);
}

void TextInputComponentView::destroyEditor() {
  if (editor_ != nullptr) {
    // The instances live as long as the editor.
    for (gpointer instance : connectedInstances_) {
      g_signal_handlers_disconnect_by_data(instance, this);
    }
    g_object_remove_weak_pointer(
        G_OBJECT(editor_), reinterpret_cast<gpointer*>(&editor_));
    setViewNativeChild(view_, nullptr);
    editor_ = nullptr;
  }
  connectedInstances_.clear();
  textTag_ = nullptr;
}

void TextInputComponentView::update(const ShadowView& shadowView) {
  tag_ = shadowView.tag;
  layoutMetrics_ = shadowView.layoutMetrics;
  eventEmitter_ = std::dynamic_pointer_cast<const TextInputEventEmitter>(
      shadowView.eventEmitter);
  auto props =
      std::dynamic_pointer_cast<const TextInputProps>(shadowView.props);
  if (!props) {
    return;
  }

  if (editor_ == nullptr || props->multiline != multiline_) {
    createEditor(props->multiline);
    // A new editor needs everything applied again.
    props_.reset();
    state_.reset();
  }
  const bool propsChanged = props != props_;
  if (propsChanged) {
    props_ = props;
    applyProps(*props);
  }
  // GtkText centers its line with its own font's metrics, not those of the
  // input's text attributes, so the line's baseline is given to it.
  setViewNativeChildLayout(
      view_,
      layoutMetrics_.contentInsets,
      multiline_ ? -1 : static_cast<int>(std::lround(singleLineBaseline())));

  auto state =
      std::dynamic_pointer_cast<const TextInputShadowNode::ConcreteState>(
          shadowView.state);
  const bool stateChanged = state && state != state_;
  if (stateChanged) {
    applyState(state, /*isFirstState=*/!state_);
  }
  if (propsChanged || stateChanged) {
    applyTextAttributes(baseTextAttributes());
  }
  updatePlaceholder();
}

void TextInputComponentView::applyProps(const TextInputProps& props) {
  const bool editable = props.traits.editable && !props.readOnly;
  if (multiline_) {
    gtk_text_view_set_editable(GTK_TEXT_VIEW(editor_), editable);
    gtk_text_view_set_cursor_visible(GTK_TEXT_VIEW(editor_), editable);
    return;
  }
  auto* text = GTK_TEXT(editor_);
  gtk_editable_set_editable(GTK_EDITABLE(text), editable);
  gtk_text_set_visibility(text, !props.traits.secureTextEntry);
  gtk_text_set_input_purpose(
      text,
      props.traits.secureTextEntry ? GTK_INPUT_PURPOSE_PASSWORD
                                   : GTK_INPUT_PURPOSE_FREE_FORM);
  // 0 is no limit.
  gtk_text_set_max_length(
      text,
      props.maxLength == std::numeric_limits<int>::max() ? 0 : props.maxLength);
}

void TextInputComponentView::applyState(
    const std::shared_ptr<const TextInputShadowNode::ConcreteState>& state,
    bool isFirstState) {
  state_ = state;
  const auto& data = state->getData();
  if (isFirstState) {
    mostRecentEventCount_ = data.mostRecentEventCount;
  }

  // Text from JavaScript applies once it has seen every native edit.
  if (mostRecentEventCount_ != data.mostRecentEventCount) {
    return;
  }
  const auto& box = data.attributedStringBox;
  const std::string newText = box.getMode() == AttributedStringBox::Mode::Value
      ? box.getValue().getString()
      : std::string{};
  if (newText != text()) {
    comingFromJS_ = true;
    setText(newText);
    comingFromJS_ = false;
  }
}

void TextInputComponentView::applyTextAttributes(
    const TextAttributes& textAttributes) {
  PangoAttrList* attributes =
      textLayoutManager_->createTextAttributes(textAttributes);
  const auto alignment =
      textAttributes.alignment.value_or(TextAlignment::Natural);
  if (multiline_) {
    setTagFromAttributes(textTag_, attributes);
    GtkTextBuffer* buffer = gtk_text_view_get_buffer(GTK_TEXT_VIEW(editor_));
    GtkTextIter start;
    GtkTextIter end;
    gtk_text_buffer_get_bounds(buffer, &start, &end);
    gtk_text_buffer_apply_tag(buffer, textTag_, &start, &end);
    gtk_text_view_set_justification(
        GTK_TEXT_VIEW(editor_),
        alignment == TextAlignment::Center          ? GTK_JUSTIFY_CENTER
            : alignment == TextAlignment::Right     ? GTK_JUSTIFY_RIGHT
            : alignment == TextAlignment::Justified ? GTK_JUSTIFY_FILL
                                                    : GTK_JUSTIFY_LEFT);
  } else {
    gtk_text_set_attributes(GTK_TEXT(editor_), attributes);
    gtk_editable_set_alignment(
        GTK_EDITABLE(editor_),
        alignment == TextAlignment::Center      ? 0.5F
            : alignment == TextAlignment::Right ? 1.0F
                                                : 0.0F);
  }
  pango_attr_list_unref(attributes);
}

void TextInputComponentView::updatePlaceholder() {
  if (!props_ || props_->placeholder.empty() || !text().empty()) {
    setViewText(view_, nullptr, {}, std::nullopt);
    return;
  }

  auto attributes = baseTextAttributes();
  attributes.foregroundColor = props_->placeholderTextColor
      ? props_->placeholderTextColor
      : kDefaultPlaceholderColor;
  AttributedString placeholder;
  placeholder.setBaseTextAttributes(attributes);
  placeholder.appendFragment(
      AttributedString::Fragment{
          .string = props_->placeholder,
          .textAttributes = attributes,
          .parentShadowView = {}});

  const auto& insets = layoutMetrics_.contentInsets;
  const auto& size = layoutMetrics_.frame.size;
  const Float width = size.width - insets.left - insets.right;
  auto layout = textLayoutManager_->createLayout(
      placeholder, props_->paragraphAttributes, width);

  // On the editor's baseline, for a single line.
  Float y = insets.top;
  if (!multiline_) {
    y += std::round(singleLineBaseline()) -
        static_cast<Float>(pango_layout_get_baseline(layout.get())) /
            PANGO_SCALE;
  }
  setViewText(
      view_,
      layout.release(),
      graphene_point_t{static_cast<float>(insets.left), static_cast<float>(y)},
      std::nullopt);
}

Float TextInputComponentView::singleLineBaseline() const {
  // A single line is centered vertically, as on iOS and Android.
  AttributedString emptyLine;
  emptyLine.setBaseTextAttributes(baseTextAttributes());
  auto layout = textLayoutManager_->createLayout(
      emptyLine, props_->paragraphAttributes, /*width=*/0);
  PangoRectangle logical;
  pango_layout_get_extents(layout.get(), nullptr, &logical);
  const auto& insets = layoutMetrics_.contentInsets;
  const Float height =
      layoutMetrics_.frame.size.height - insets.top - insets.bottom;
  return (height - static_cast<Float>(logical.height) / PANGO_SCALE) / 2 +
      static_cast<Float>(pango_layout_get_baseline(layout.get())) / PANGO_SCALE;
}

void TextInputComponentView::updateState() {
  if (!state_) {
    return;
  }
  auto data = state_->getData();
  const auto textAttributes = baseTextAttributes();
  // Lets the shadow node measure the new text: it ignores state whose React
  // tree text has no attributes, which an empty input's has.
  if (std::isnan(data.reactTreeAttributedString.getBaseTextAttributes()
                     .fontSizeMultiplier)) {
    data.reactTreeAttributedString.setBaseTextAttributes(textAttributes);
  }
  AttributedString attributedString;
  attributedString.setBaseTextAttributes(textAttributes);
  if (auto currentText = text(); !currentText.empty()) {
    attributedString.appendFragment(
        AttributedString::Fragment{
            .string = std::move(currentText),
            .textAttributes = textAttributes,
            .parentShadowView = {}});
  }
  data.attributedStringBox = AttributedStringBox{attributedString};
  mostRecentEventCount_ += comingFromJS_ ? 0 : 1;
  data.mostRecentEventCount = mostRecentEventCount_;
  state_->updateState(std::move(data));
}

void TextInputComponentView::onTextChanged() {
  if (multiline_ && textTag_ != nullptr) {
    GtkTextBuffer* buffer = gtk_text_view_get_buffer(GTK_TEXT_VIEW(editor_));
    GtkTextIter start;
    GtkTextIter end;
    gtk_text_buffer_get_bounds(buffer, &start, &end);
    gtk_text_buffer_apply_tag(buffer, textTag_, &start, &end);
  }
  updatePlaceholder();
  if (comingFromJS_) {
    return;
  }
  updateState();
  if (eventEmitter_) {
    eventEmitter_->onChange(metrics());
  }
  // GtkTextView moves its cursor without notifying while typing, and
  // JavaScript expects the selection after the change.
  if (multiline_) {
    onSelectionChanged();
  }
}

void TextInputComponentView::onSelectionChanged() {
  if (comingFromJS_) {
    return;
  }
  const auto currentSelection = selection();
  if (currentSelection == lastReportedSelection_) {
    return;
  }
  lastReportedSelection_ = currentSelection;
  if (eventEmitter_) {
    eventEmitter_->onSelectionChange(metrics());
  }
}

void TextInputComponentView::onFocusEntered() {
  if (props_ && props_->traits.clearTextOnFocus) {
    setText("");
  }
  if (props_ && props_->traits.selectTextOnFocus) {
    setSelection(0, -1);
  }
  if (eventEmitter_) {
    eventEmitter_->onFocus(metrics());
  }
}

void TextInputComponentView::onMapped() {
  // As on iOS, which focuses the input when it first enters a window.
  if (!didAutoFocus_ && props_ && props_->autoFocus) {
    didAutoFocus_ = true;
    focus();
  }
}

void TextInputComponentView::onFocusLeft() {
  if (eventEmitter_) {
    eventEmitter_->onEndEditing(metrics());
    eventEmitter_->onBlur(metrics());
  }
}

void TextInputComponentView::onActivate() {
  submit();
}

bool TextInputComponentView::onKeyPressed(guint keyval, GdkModifierType state) {
  const bool isReturn = keyval == GDK_KEY_Return ||
      keyval == GDK_KEY_KP_Enter || keyval == GDK_KEY_ISO_Enter;
  // The text the emitter turns into React Native's key names.
  std::optional<std::string> text;
  if (keyval == GDK_KEY_BackSpace) {
    text = "";
  } else if (isReturn) {
    text = "\n";
  } else if (keyval == GDK_KEY_Tab) {
    text = "\t";
  } else if (keyval == GDK_KEY_Escape) {
    text = "\x1B";
  } else if (
      (state & (GDK_CONTROL_MASK | GDK_ALT_MASK | GDK_SUPER_MASK)) == 0) {
    const gunichar character = gdk_keyval_to_unicode(keyval);
    if (character != 0 && g_unichar_isprint(character)) {
      gchar buffer[6];
      text = std::string(buffer, g_unichar_to_utf8(character, buffer));
    }
  }
  if (text && eventEmitter_) {
    eventEmitter_->onKeyPress(
        {.text = *text, .eventCount = static_cast<int>(mostRecentEventCount_)});
  }

  // Return starts a new line in a multiline editor unless it submits; Shift
  // Return always does.
  if (multiline_ && isReturn && (state & GDK_SHIFT_MASK) == 0) {
    return submit();
  }
  return false;
}

bool TextInputComponentView::submit() {
  if (!props_) {
    return false;
  }
  const auto behavior = props_->getNonDefaultSubmitBehavior();
  const bool submits = behavior == SubmitBehavior::Submit ||
      behavior == SubmitBehavior::BlurAndSubmit;
  if (submits && eventEmitter_) {
    eventEmitter_->onSubmitEditing(metrics());
  }
  if (behavior == SubmitBehavior::BlurAndSubmit) {
    blur();
  }
  return submits;
}

void TextInputComponentView::focus() {
  if (editor_ == nullptr) {
    return;
  }
  if (multiline_) {
    gtk_widget_grab_focus(editor_);
  } else {
    // Unlike gtk_widget_grab_focus, keeps the selection.
    gtk_text_grab_focus_without_selecting(GTK_TEXT(editor_));
  }
}

void TextInputComponentView::blur() {
  if (editor_ != nullptr && gtk_widget_has_focus(editor_)) {
    gtk_root_set_focus(gtk_widget_get_root(editor_), nullptr);
  }
}

void TextInputComponentView::runCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "focus") {
    focus();
  } else if (commandName == "blur") {
    blur();
  } else if (commandName == "setTextAndSelection") {
    // Ignored when JavaScript has not seen every native edit yet.
    if (args[0].asInt() != mostRecentEventCount_) {
      return;
    }
    comingFromJS_ = true;
    if (args[1].isString() && args[1].getString() != text()) {
      setText(args[1].getString());
      updateState();
    }
    const auto start = static_cast<int>(args[2].asInt());
    const auto end = static_cast<int>(args[3].asInt());
    if (start >= 0 && end >= 0) {
      const auto currentText = text();
      setSelection(
          characterOffset(currentText, start),
          characterOffset(currentText, end));
    }
    comingFromJS_ = false;
    updatePlaceholder();
  } else {
    LOG(WARNING) << "Unsupported TextInput command " << commandName;
  }
}

std::string TextInputComponentView::text() const {
  if (editor_ == nullptr) {
    return {};
  }
  if (!multiline_) {
    return gtk_editable_get_text(GTK_EDITABLE(editor_));
  }
  GtkTextBuffer* buffer = gtk_text_view_get_buffer(GTK_TEXT_VIEW(editor_));
  GtkTextIter start;
  GtkTextIter end;
  gtk_text_buffer_get_bounds(buffer, &start, &end);
  gchar* text = gtk_text_buffer_get_text(buffer, &start, &end, FALSE);
  std::string result{text};
  g_free(text);
  return result;
}

void TextInputComponentView::setText(const std::string& text) {
  if (editor_ == nullptr) {
    return;
  }
  // Keeps the selection, as far as the new text allows.
  const auto [start, end] = selection();
  const int length = static_cast<int>(g_utf8_strlen(text.c_str(), -1));
  if (multiline_) {
    gtk_text_buffer_set_text(
        gtk_text_view_get_buffer(GTK_TEXT_VIEW(editor_)),
        text.c_str(),
        static_cast<int>(text.size()));
  } else {
    gtk_editable_set_text(GTK_EDITABLE(editor_), text.c_str());
  }
  setSelection(std::min(start, length), std::min(end, length));
}

std::pair<int, int> TextInputComponentView::selection() const {
  if (editor_ == nullptr) {
    return {0, 0};
  }
  if (multiline_) {
    GtkTextBuffer* buffer = gtk_text_view_get_buffer(GTK_TEXT_VIEW(editor_));
    GtkTextIter start;
    GtkTextIter end;
    gtk_text_buffer_get_selection_bounds(buffer, &start, &end);
    return {gtk_text_iter_get_offset(&start), gtk_text_iter_get_offset(&end)};
  }
  int start = 0;
  int end = 0;
  if (!gtk_editable_get_selection_bounds(GTK_EDITABLE(editor_), &start, &end)) {
    start = end = gtk_editable_get_position(GTK_EDITABLE(editor_));
  }
  return {start, end};
}

void TextInputComponentView::setSelection(int start, int end) {
  if (editor_ == nullptr) {
    return;
  }
  if (!multiline_) {
    // -1 is the end of the text.
    gtk_editable_select_region(GTK_EDITABLE(editor_), start, end);
    return;
  }
  GtkTextBuffer* buffer = gtk_text_view_get_buffer(GTK_TEXT_VIEW(editor_));
  GtkTextIter startIter;
  GtkTextIter endIter;
  gtk_text_buffer_get_iter_at_offset(buffer, &startIter, start);
  gtk_text_buffer_get_iter_at_offset(buffer, &endIter, end);
  // The cursor goes to the end.
  gtk_text_buffer_select_range(buffer, &endIter, &startIter);
}

TextAttributes TextInputComponentView::baseTextAttributes() const {
  // An empty input's state lacks them: the shadow node only stores the React
  // tree's text when its content changes, and empty text never does.
  if (state_) {
    const auto& attributes =
        state_->getData().reactTreeAttributedString.getBaseTextAttributes();
    if (!std::isnan(attributes.fontSizeMultiplier)) {
      return attributes;
    }
  }
  return props_ ? props_->getEffectiveTextAttributes(kFontSizeMultiplier)
                : TextAttributes::defaultTextAttributes();
}

TextInputEventEmitter::Metrics TextInputComponentView::metrics() const {
  const auto currentText = text();
  const auto [start, end] = selection();
  const auto selectionStart = utf16Offset(currentText, start);
  const auto& insets = layoutMetrics_.contentInsets;
  const auto& frameSize = layoutMetrics_.frame.size;
  const Size size{
      .width = frameSize.width - insets.left - insets.right,
      .height = frameSize.height - insets.top - insets.bottom};
  return TextInputEventEmitter::Metrics{
      .text = currentText,
      .selectionRange =
          {.location = selectionStart,
           .length = utf16Offset(currentText, end) - selectionStart},
      .contentSize = size,
      .contentOffset = {},
      .contentInset = {},
      .containerSize = size,
      .eventCount = static_cast<int>(mostRecentEventCount_),
      .layoutMeasurement = size,
      .zoomScale = 1,
      .target = tag_};
}

} // namespace rngtk
