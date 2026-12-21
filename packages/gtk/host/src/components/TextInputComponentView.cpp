#include "components/TextInputComponentView.h"

#include "components/ThemeColors.h"
#include "mounting/ViewPropsConversions.h"

#include <glog/logging.h>
#include <rngtk/WidgetStyle.h>

#include <algorithm>
#include <cmath>
#include <limits>
#include <optional>

namespace rngtk {

using namespace facebook::react;

namespace {

// Removes the layout's text colors, so it takes the color it is drawn with.
void removeTextColors(PangoLayout* layout) {
  g_autoptr(PangoAttrList) attributes =
      pango_attr_list_copy(pango_layout_get_attributes(layout));
  g_autoptr(PangoAttrList) removed = pango_attr_list_filter(
      attributes,
      [](PangoAttribute* attribute, gpointer /*data*/) -> gboolean {
        return attribute->klass->type == PANGO_ATTR_FOREGROUND ||
            attribute->klass->type == PANGO_ATTR_FOREGROUND_ALPHA;
      },
      nullptr);
  pango_layout_set_attributes(layout, attributes);
}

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

// Whether two texts have the same characters in the same styles, however
// their fragments split them.
bool haveSameStyledText(
    const AttributedString& first,
    const AttributedString& second) {
  const auto runs = [](const AttributedString& attributedString) {
    std::vector<std::pair<std::string, TextAttributes>> runs;
    for (const auto& fragment : attributedString.getFragments()) {
      if (fragment.string.empty()) {
        continue;
      }
      if (!runs.empty() && runs.back().second == fragment.textAttributes) {
        runs.back().first += fragment.string;
      } else {
        runs.emplace_back(fragment.string, fragment.textAttributes);
      }
    }
    return runs;
  };
  return runs(first) == runs(second);
}

} // namespace

namespace {

GtkInputPurpose inputPurpose(const TextInputTraits& traits) {
  if (traits.secureTextEntry) {
    return GTK_INPUT_PURPOSE_PASSWORD;
  }
  switch (traits.keyboardType) {
    case KeyboardType::EmailAddress:
      return GTK_INPUT_PURPOSE_EMAIL;
    case KeyboardType::Numeric:
    case KeyboardType::DecimalPad:
    case KeyboardType::NumbersAndPunctuation:
      return GTK_INPUT_PURPOSE_NUMBER;
    case KeyboardType::NumberPad:
    case KeyboardType::ASCIICapableNumberPad:
      return GTK_INPUT_PURPOSE_DIGITS;
    case KeyboardType::PhonePad:
    case KeyboardType::NamePhonePad:
      return GTK_INPUT_PURPOSE_PHONE;
    case KeyboardType::URL:
    case KeyboardType::WebSearch:
      return GTK_INPUT_PURPOSE_URL;
    case KeyboardType::Default:
    case KeyboardType::ASCIICapable:
    case KeyboardType::Twitter:
    case KeyboardType::VisiblePassword:
      return GTK_INPUT_PURPOSE_FREE_FORM;
  }
  return GTK_INPUT_PURPOSE_FREE_FORM;
}

GtkInputHints inputHints(const TextInputTraits& traits) {
  int hints = GTK_INPUT_HINT_NONE;
  switch (traits.autocapitalizationType) {
    case AutocapitalizationType::None:
      break;
    case AutocapitalizationType::Words:
      hints |= GTK_INPUT_HINT_UPPERCASE_WORDS;
      break;
    case AutocapitalizationType::Sentences:
      hints |= GTK_INPUT_HINT_UPPERCASE_SENTENCES;
      break;
    case AutocapitalizationType::Characters:
      hints |= GTK_INPUT_HINT_UPPERCASE_CHARS;
      break;
  }
  if (traits.spellCheck) {
    hints |= *traits.spellCheck ? GTK_INPUT_HINT_SPELLCHECK
                                : GTK_INPUT_HINT_NO_SPELLCHECK;
  }
  return static_cast<GtkInputHints>(hints);
}

// The scale of the window `widget` is in, as React Native lays its text out
// with: its surface's, which may be fractional.
float windowScale(GtkWidget* widget) {
  GtkNative* native = gtk_widget_get_native(widget);
  GdkSurface* surface =
      native != nullptr ? gtk_native_get_surface(native) : nullptr;
  return static_cast<float>(
      surface != nullptr ? gdk_surface_get_scale(surface)
                         : gtk_widget_get_scale_factor(widget));
}

} // namespace

TextInputComponentView::TextInputComponentView(
    RngtkView* view,
    std::shared_ptr<const TextLayoutManager> textLayoutManager,
    std::shared_ptr<const DesktopSettings> desktopSettings,
    std::optional<EntryType> entryType)
    : ComponentView(view),
      textLayoutManager_(std::move(textLayoutManager)),
      desktopSettings_(std::move(desktopSettings)),
      entryType_(std::move(entryType)),
      fontsRevision_(desktopSettings_->textFonts()->revision) {
  if (entryType_) {
    sizedByGtk_.emplace(view_);
  }
}

template <typename Visitor>
auto TextInputComponentView::visitState(Visitor&& visitor) const {
  if (entryType_) {
    return visitor(static_cast<const ConcreteState<EntryState>&>(*state_));
  }
  return visitor(
      static_cast<const TextInputShadowNode::ConcreteState&>(*state_));
}

TextInputComponentView::~TextInputComponentView() {
  setEditor(nullptr);
}

void TextInputComponentView::setEditor(
    std::unique_ptr<TextInputEditor> editor) {
  if (!entryType_ || !entryType_->heldByContainer) {
    setViewNativeChild(view_, editor ? editor->widget() : nullptr);
  } else {
    // GTK places the entry, in the view's place.
    sizedByGtk_->setContainerChild(editor ? editor->widget() : nullptr);
  }
  editor_ = std::move(editor);
}

GtkAccessible* TextInputComponentView::accessibilityElement() const {
  return editor_ ? editor_->accessibleTextBox()
                 : ComponentView::accessibilityElement();
}

void TextInputComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& oldProps) {
  const auto& newProps = static_cast<const TextInputProps&>(*props);
  const auto* previousProps =
      static_cast<const TextInputProps*>(oldProps.get());
  const bool multiline = !entryType_ && newProps.multiline;
  if (!editor_ || multiline != editor_->isMultiline()) {
    setEditor(
        TextInputEditor::create(
            multiline,
            entryType_ ? &*entryType_ : nullptr,
            *this,
            textLayoutManager_));
    // A new editor needs its text and style applied again.
    appliedState_.reset();
    appliedTextAttributes_.reset();
    previousProps = nullptr;
  }
  // The placeholder is drawn by the view, or an entry, so a bare editor does
  // not know it. An entry that shows it otherwise describes it itself.
  const bool describesPlaceholder =
      entryType_ && entryType_->setPlaceholder != nullptr;
  if (!describesPlaceholder &&
      (previousProps == nullptr ||
       newProps.placeholder != previousProps->placeholder)) {
    if (newProps.placeholder.empty()) {
      gtk_accessible_reset_property(
          editor_->accessibleTextBox(), GTK_ACCESSIBLE_PROPERTY_PLACEHOLDER);
    } else {
      gtk_accessible_update_property(
          editor_->accessibleTextBox(),
          GTK_ACCESSIBLE_PROPERTY_PLACEHOLDER,
          newProps.placeholder.c_str(),
          -1);
    }
  }
  // The editor takes the keyboard focus, rather than the view.
  gtk_widget_set_focusable(editor_->focusWidget(), newProps.focusable);
  editor_->setEditable(newProps.traits.editable && !newProps.readOnly);
  editor_->setUndoEnabled(newProps.undoEnabled);
  editor_->setSecureTextEntry(newProps.traits.secureTextEntry);
  editor_->setInputPurpose(
      inputPurpose(newProps.traits), inputHints(newProps.traits));
  // A caret and selection of their own, or the theme's.
  caretAndSelectionStyle_.clear();
  if (newProps.cursorColor) {
    caretAndSelectionStyle_ += std::string(kWidgetStyleSelector) +
        " { caret-color: " + cssColor(newProps.cursorColor) + "; }";
  }
  if (newProps.selectionColor) {
    const GdkRGBA selectionColor =
        toGdkRGBA(newProps.selectionColor, GdkRGBA{});
    // GTK draws the selection over the text, so an opaque one draws the text
    // again, which the themes make transparent, or it would hide it.
    caretAndSelectionStyle_ += std::string(kWidgetStyleSelector) +
        " selection { background-color: " + cssColor(selectionColor) + ";" +
        (selectionColor.alpha >= 1 ? " color: inherit;" : "") + " }";
  }
  setWidgetStyle(
      editor_->textWidget(), caretAndSelectionStyle_ + textColorStyle_);
  editor_->setMaxLength(
      newProps.maxLength == std::numeric_limits<int>::max()
          ? 0
          : newProps.maxLength);
}

void TextInputComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  state_ = state;
  if (sizedByGtk_) {
    sizedByGtk_->updateState(state);
  }
}

void TextInputComponentView::finalizeUpdates(UpdateMask updateMask) {
  if (!editor_) {
    return;
  }
  // GtkText centers its line with its own font's metrics, not those of the
  // input's text attributes, so the line's baseline is given to it.
  setViewNativeChildLayout(
      view_,
      layoutMetrics_.contentInsets,
      editor_->isMultiline() || editor_->isEntry()
          ? -1
          : static_cast<int>(std::lround(singleLineBaseline())));

  if (state_ && state_ != appliedState_) {
    applyState(/*isFirstState=*/!appliedState_);
    appliedState_ = state_;
  }
  // Also when only the font scale changes.
  if (auto textAttributes = baseTextAttributes();
      textAttributes != appliedTextAttributes_) {
    applyTextAttributes(textAttributes);
    appliedTextAttributes_ = std::move(textAttributes);
  }
  updatePlaceholder();

  if ((updateMask & kUpdateMaskLayoutMetrics) != 0) {
    if (const auto size = contentSize(); size != previousContentSize_) {
      previousContentSize_ = size;
      if (const auto* emitter = eventEmitterAs<TextInputEventEmitter>()) {
        emitter->onContentSizeChange(metrics());
      }
    }
  }
}

void TextInputComponentView::themeColorsChanged() {
  updateProps(props_, props_);
  reapplyTextAttributes();
}

void TextInputComponentView::desktopSettingsChanged(
    const DesktopSettings& settings) {
  const auto revision = settings.textFonts()->revision;
  if (revision == fontsRevision_) {
    return;
  }
  fontsRevision_ = revision;
  reapplyTextAttributes();
}

void TextInputComponentView::reapplyTextAttributes() {
  auto textAttributes = baseTextAttributes();
  applyTextAttributes(textAttributes);
  appliedTextAttributes_ = std::move(textAttributes);
  updatePlaceholder();
}

void TextInputComponentView::applyState(bool isFirstState) {
  const auto [mostRecentEventCount, box] = visitState([](const auto& state) {
    const auto& data = state.getData();
    return std::pair{data.mostRecentEventCount, data.attributedStringBox};
  });
  if (isFirstState) {
    mostRecentEventCount_ = mostRecentEventCount;
  }

  // Text from JavaScript applies once it has seen every native edit.
  if (mostRecentEventCount_ != mostRecentEventCount) {
    return;
  }
  // Also when only its style changes, as on iOS.
  const auto attributedString =
      box.getMode() == AttributedStringBox::Mode::Value ? box.getValue()
                                                        : AttributedString{};
  comingFromJS_ = true;
  setAttributedString(attributedString);
  comingFromJS_ = false;
}

void TextInputComponentView::applyTextAttributes(
    const TextAttributes& textAttributes) {
  g_autoptr(PangoAttrList) attributes =
      textLayoutManager_->createTextAttributes(textAttributes);
  // The text's color is the widget's rather than the layout's: a color in the
  // layout also colors the selected text GTK draws again over the selection,
  // which the themes make transparent, so it would look heavier.
  g_autoptr(PangoAttrList) colors = pango_attr_list_filter(
      attributes,
      [](PangoAttribute* attribute, gpointer /*data*/) -> gboolean {
        return attribute->klass->type == PANGO_ATTR_FOREGROUND ||
            attribute->klass->type == PANGO_ATTR_FOREGROUND_ALPHA;
      },
      nullptr);
  textColorStyle_.clear();
  if (editor_->takesTextColor()) {
    // Black without one, as for measured text.
    const std::string color = cssColor(
        toGdkRGBA(textAttributes.foregroundColor, GdkRGBA{0, 0, 0, 1}));
    const std::string selector = kWidgetStyleSelector;
    textColorStyle_ =
        selector + ", " + selector + " > text { color: " + color + "; }";
  }
  setWidgetStyle(
      editor_->textWidget(), caretAndSelectionStyle_ + textColorStyle_);
  editor_->setTextAttributes(textAttributes, attributes);
}

void TextInputComponentView::updatePlaceholder() {
  const auto* props = textInputProps();
  if (editor_->isEntry()) {
    editor_->setPlaceholder(props != nullptr ? props->placeholder : "");
    return;
  }
  if (props == nullptr || props->placeholder.empty() || !text().empty()) {
    if (placeholderLayout_) {
      placeholderLayout_.reset();
      gtk_widget_queue_draw(GTK_WIDGET(view_));
    }
    return;
  }

  auto attributes = baseTextAttributes();
  const bool themeColor = !props->placeholderTextColor;
  attributes.foregroundColor = props->placeholderTextColor;
  // Aligned as the editor's text, in the view's direction.
  attributes.layoutDirection = layoutMetrics_.layoutDirection;
  AttributedString placeholder;
  placeholder.setBaseTextAttributes(attributes);
  placeholder.appendFragment(
      AttributedString::Fragment{
          .string = props->placeholder,
          .textAttributes = attributes,
          .parentShadowView = {}});

  const auto& insets = layoutMetrics_.contentInsets;
  const auto& size = layoutMetrics_.frame.size;
  const Float width = size.width - insets.left - insets.right;
  auto layout = textLayoutManager_->createLayout(
      placeholder, props->paragraphAttributes, width);

  // On the editor's baseline, for a single line.
  Float y = insets.top;
  if (!editor_->isMultiline()) {
    y += std::round(singleLineBaseline()) -
        static_cast<Float>(pango_layout_get_baseline(layout.get())) /
            PANGO_SCALE;
  }
  if (themeColor) {
    removeTextColors(layout.get());
  }
  placeholderLayout_ = std::move(layout);
  placeholderOrigin_ = {static_cast<float>(insets.left), static_cast<float>(y)};
  placeholderTakesThemeColor_ = themeColor;
  gtk_widget_queue_draw(GTK_WIDGET(view_));
}

void TextInputComponentView::snapshotContent(
    GtkSnapshot* snapshot,
    const GskRoundedRect& /*paddingBox*/) {
  if (!placeholderLayout_) {
    return;
  }
  gtk_snapshot_save(snapshot);
  gtk_snapshot_translate(snapshot, &placeholderOrigin_);
  // A placeholder without a color takes the theme's text color, dimmed as the
  // theme dims an entry's, so it follows the color scheme and the contrast, as
  // iOS's placeholderTextColor does.
  GdkRGBA color;
  gtk_widget_get_color(GTK_WIDGET(view_), &color);
  if (placeholderTakesThemeColor_) {
    color.alpha *= placeholderOpacity(currentThemeVariant());
  }
  gtk_snapshot_append_layout(snapshot, placeholderLayout_.get(), &color);
  gtk_snapshot_restore(snapshot);
}

Float TextInputComponentView::singleLineBaseline() const {
  // A single line is centered vertically, as on iOS and Android.
  AttributedString emptyLine;
  emptyLine.setBaseTextAttributes(baseTextAttributes());
  auto layout = textLayoutManager_->createLayout(
      emptyLine, propsAs<TextInputProps>().paragraphAttributes, /*width=*/0);
  PangoRectangle logical;
  pango_layout_get_extents(layout.get(), nullptr, &logical);
  const auto& insets = layoutMetrics_.contentInsets;
  const Float height =
      layoutMetrics_.frame.size.height - insets.top - insets.bottom;
  return (height - static_cast<Float>(logical.height) / PANGO_SCALE) / 2 +
      static_cast<Float>(pango_layout_get_baseline(layout.get())) / PANGO_SCALE;
}

void TextInputComponentView::updateStateFromEditor() {
  if (!state_) {
    return;
  }
  const auto textAttributes = baseTextAttributes();
  // With each fragment's style, as iOS's, so the shadow node measures it.
  auto attributedString = editor_->attributedString();
  attributedString.setBaseTextAttributes(textAttributes);
  mostRecentEventCount_ += comingFromJS_ ? 0 : 1;
  // Into the newest data, which keeps what GTK says of an entry's size.
  visitState([&](const auto& state) {
    using Data = std::decay_t<decltype(state.getData())>;
    state.updateState(
        [textAttributes,
         box = AttributedStringBox{attributedString},
         mostRecentEventCount =
             mostRecentEventCount_](const Data& oldData) -> StateData::Shared {
          auto data = oldData;
          // Lets the shadow node measure the new text: it ignores state whose
          // React tree text has no attributes, which an empty input's has.
          if (std::isnan(data.reactTreeAttributedString.getBaseTextAttributes()
                             .fontSizeMultiplier)) {
            data.reactTreeAttributedString.setBaseTextAttributes(
                textAttributes);
          }
          data.attributedStringBox = box;
          data.mostRecentEventCount = mostRecentEventCount;
          return std::make_shared<const Data>(std::move(data));
        });
  });
}

void TextInputComponentView::textInputDidChange() {
  updatePlaceholder();
  if (comingFromJS_) {
    return;
  }
  updateStateFromEditor();
  if (const auto* emitter = eventEmitterAs<TextInputEventEmitter>()) {
    emitter->onChange(metrics());
  }
}

void TextInputComponentView::textInputDidChangeSelection() {
  if (comingFromJS_) {
    return;
  }
  const auto currentSelection = selection();
  if (currentSelection == lastReportedSelection_) {
    return;
  }
  lastReportedSelection_ = currentSelection;
  if (const auto* emitter = eventEmitterAs<TextInputEventEmitter>()) {
    emitter->onSelectionChange(metrics());
  }
}

void TextInputComponentView::textInputDidBeginEditing() {
  const auto* props = textInputProps();
  if (props != nullptr && props->traits.clearTextOnFocus) {
    setText("");
  }
  if (props != nullptr && props->traits.selectTextOnFocus) {
    setSelection(0, -1);
  }
  if (const auto* emitter = eventEmitterAs<TextInputEventEmitter>()) {
    emitter->onFocus(metrics());
  }
}

void TextInputComponentView::textInputDidAppear() {
  // As on iOS, which focuses the input when it first enters a window.
  const auto* props = textInputProps();
  if (!didAutoFocus_ && props != nullptr && props->autoFocus) {
    didAutoFocus_ = true;
    focus();
  }
}

void TextInputComponentView::textInputDidEndEditing() {
  if (const auto* emitter = eventEmitterAs<TextInputEventEmitter>()) {
    emitter->onEndEditing(metrics());
    emitter->onBlur(metrics());
  }
}

bool TextInputComponentView::textInputShouldReturn() {
  return submit();
}

void TextInputComponentView::textInputDidPressKey(
    guint keyval,
    GdkModifierType state) {
  // The text the emitter turns into React Native's key names.
  std::optional<std::string> text;
  if (keyval == GDK_KEY_BackSpace) {
    text = "";
  } else if (isReturnKey(keyval)) {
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
  if (const auto* emitter = eventEmitterAs<TextInputEventEmitter>();
      text && emitter != nullptr) {
    emitter->onKeyPress(
        {.text = *text, .eventCount = static_cast<int>(mostRecentEventCount_)});
  }
}

bool TextInputComponentView::submit() {
  const auto* props = textInputProps();
  if (props == nullptr) {
    return false;
  }
  const auto behavior = props->getNonDefaultSubmitBehavior();
  const bool submits = behavior == SubmitBehavior::Submit ||
      behavior == SubmitBehavior::BlurAndSubmit;
  if (const auto* emitter = eventEmitterAs<TextInputEventEmitter>();
      submits && emitter != nullptr) {
    emitter->onSubmitEditing(metrics());
  }
  if (behavior == SubmitBehavior::BlurAndSubmit) {
    blur();
  }
  return submits;
}

void TextInputComponentView::focus() {
  if (editor_) {
    editor_->focus();
  }
}

void TextInputComponentView::blur() {
  if (editor_ && gtk_widget_has_focus(editor_->focusWidget())) {
    gtk_root_set_focus(gtk_widget_get_root(editor_->focusWidget()), nullptr);
  }
}

void TextInputComponentView::handleCommand(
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
      updateStateFromEditor();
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
  return editor_ ? editor_->text() : std::string{};
}

void TextInputComponentView::setText(const std::string& text) {
  const auto textAttributes = baseTextAttributes();
  AttributedString attributedString;
  attributedString.setBaseTextAttributes(textAttributes);
  if (!text.empty()) {
    attributedString.appendFragment(
        AttributedString::Fragment{
            .string = text,
            .textAttributes = textAttributes,
            .parentShadowView = {}});
  }
  setAttributedString(attributedString);
}

void TextInputComponentView::setAttributedString(
    const AttributedString& attributedString) {
  // Text it has, in the styles it has, keeps its undo history and selection.
  if (!editor_ ||
      haveSameStyledText(attributedString, editor_->attributedString())) {
    return;
  }
  const auto [start, end] = editor_->selection();
  const int length =
      static_cast<int>(g_utf8_strlen(attributedString.getString().c_str(), -1));
  editor_->setAttributedString(attributedString);
  editor_->setSelection(std::min(start, length), std::min(end, length));
}

std::pair<int, int> TextInputComponentView::selection() const {
  return editor_ ? editor_->selection() : std::pair{0, 0};
}

void TextInputComponentView::setSelection(int start, int end) {
  if (editor_) {
    editor_->setSelection(start, end);
  }
}

TextAttributes TextInputComponentView::baseTextAttributes() const {
  // An empty input's state lacks them: the shadow node only stores the React
  // tree's text when its content changes, and empty text never does.
  if (state_) {
    const auto attributes = visitState([](const auto& state) {
      return state.getData().reactTreeAttributedString.getBaseTextAttributes();
    });
    if (!std::isnan(attributes.fontSizeMultiplier)) {
      return attributes;
    }
  }
  // Scaled as the shadow node scales the text it lays out, as iOS does with
  // RCTFontSizeMultiplier.
  const auto* props = textInputProps();
  return props != nullptr
      ? props->getEffectiveTextAttributes(desktopSettings_->fontScale())
      : TextAttributes::defaultTextAttributes();
}

const TextInputProps* TextInputComponentView::textInputProps() const {
  return props_ ? &propsAs<TextInputProps>() : nullptr;
}

Size TextInputComponentView::contentSize() const {
  const auto* props = textInputProps();
  if (props == nullptr) {
    return {};
  }
  const auto textAttributes = baseTextAttributes();
  auto shown = editor_ ? editor_->attributedString() : AttributedString{};
  shown.setBaseTextAttributes(textAttributes);
  if (shown.isEmpty() && !props->placeholder.empty()) {
    shown.appendFragment(
        AttributedString::Fragment{
            .string = props->placeholder,
            .textAttributes = textAttributes,
            .parentShadowView = {}});
  }
  const auto& insets = layoutMetrics_.contentInsets;
  const auto& frame = layoutMetrics_.frame.size;
  const bool multiline = editor_ && editor_->isMultiline();
  const Float width =
      std::max<Float>(0, frame.width - insets.left - insets.right);
  // As BaseTextInputShadowNode measures it: a single line as if it could grow
  // without end.
  const auto measured =
      textLayoutManager_
          ->measure(
              AttributedStringBox{shown},
              props->paragraphAttributes,
              TextLayoutContext{
                  .pointScaleFactor = windowScale(GTK_WIDGET(view_))},
              LayoutConstraints{
                  .minimumSize = {},
                  .maximumSize =
                      {.width = multiline
                           ? width
                           : std::numeric_limits<Float>::infinity(),
                       .height = std::numeric_limits<Float>::infinity()}})
          .size;
  return Size{
      .width =
          (multiline ? width : measured.width) + insets.left + insets.right,
      .height = measured.height + insets.top + insets.bottom};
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
      .contentSize = contentSize(),
      .contentOffset = {},
      .contentInset = {},
      .containerSize = size,
      .eventCount = static_cast<int>(mostRecentEventCount_),
      .layoutMeasurement = size,
      .zoomScale = 1,
      .target = viewTag(view_)};
}

ComponentRegistry::CreateView createEntryView(
    const ComponentRegistry& registry,
    const EntryType& type) {
  const auto& contextContainer = registry.contextContainer();
  auto textLayoutManager =
      std::make_shared<const TextLayoutManager>(contextContainer);
  auto desktopSettings =
      contextContainer->at<std::shared_ptr<const DesktopSettings>>(
          DesktopSettings::kContextContainerKey);
  return [textLayoutManager = std::move(textLayoutManager),
          desktopSettings = std::move(desktopSettings),
          type](RngtkView* view) {
    auto componentView = std::make_shared<TextInputComponentView>(
        view, textLayoutManager, desktopSettings, type);
    desktopSettings->addObserver(componentView);
    return componentView;
  };
}

} // namespace rngtk
