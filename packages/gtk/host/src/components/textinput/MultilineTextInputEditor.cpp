#include "components/textinput/MultilineTextInputEditor.h"

#include <algorithm>
#include <optional>
#include <utility>

namespace rngtk {

using namespace facebook::react;

namespace {

GdkRGBA toGdkRGBA(const PangoColor& color, guint16 alpha) {
  return GdkRGBA{
      .red = color.red / 65535.0F,
      .green = color.green / 65535.0F,
      .blue = color.blue / 65535.0F,
      .alpha = alpha / 65535.0F};
}

// Text attributes in Pango become properties of a tag. What they leave out is
// set to its default, so a fragment's tag shows none of the base tag's, below
// it, that the fragment does not have, except the color, which the widget
// gives text of the base text attributes' color.
void setTagFromAttributes(GtkTextTag* tag, PangoAttrList* attributes) {
  g_object_set(
      tag,
      "underline",
      PANGO_UNDERLINE_NONE,
      "strikethrough",
      FALSE,
      "letter-spacing",
      0,
      "foreground-set",
      FALSE,
      "background-set",
      FALSE,
      "underline-rgba-set",
      FALSE,
      "strikethrough-rgba-set",
      FALSE,
      "font-features-set",
      FALSE,
      nullptr);
  std::optional<PangoColor> foreground;
  guint16 foregroundAlpha = 65535;
  std::optional<PangoColor> background;
  guint16 backgroundAlpha = 65535;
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
      case PANGO_ATTR_BACKGROUND:
        background = reinterpret_cast<PangoAttrColor*>(attribute)->color;
        break;
      case PANGO_ATTR_BACKGROUND_ALPHA:
        backgroundAlpha = static_cast<guint16>(
            reinterpret_cast<PangoAttrInt*>(attribute)->value);
        break;
      case PANGO_ATTR_LETTER_SPACING:
        g_object_set(
            tag,
            "letter-spacing",
            reinterpret_cast<PangoAttrInt*>(attribute)->value,
            nullptr);
        break;
      case PANGO_ATTR_FONT_FEATURES:
        g_object_set(
            tag,
            "font-features",
            reinterpret_cast<PangoAttrFontFeatures*>(attribute)->features,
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
      case PANGO_ATTR_UNDERLINE_COLOR:
      case PANGO_ATTR_STRIKETHROUGH_COLOR: {
        const GdkRGBA color = toGdkRGBA(
            reinterpret_cast<PangoAttrColor*>(attribute)->color, 65535);
        g_object_set(
            tag,
            attribute->klass->type == PANGO_ATTR_UNDERLINE_COLOR
                ? "underline-rgba"
                : "strikethrough-rgba",
            &color,
            nullptr);
        break;
      }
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
  if (background) {
    const GdkRGBA color = toGdkRGBA(*background, backgroundAlpha);
    g_object_set(tag, "background-rgba", &color, nullptr);
  }
}

// A scrolled window that scrolls a new GtkTextView, which wraps its lines.
// The keyboard focus goes only to the text view.
GtkWidget* newScrolledTextView() {
  GtkWidget* scrolledWindow = gtk_scrolled_window_new();
  gtk_widget_set_focusable(scrolledWindow, FALSE);
  gtk_scrolled_window_set_policy(
      GTK_SCROLLED_WINDOW(scrolledWindow),
      GTK_POLICY_NEVER,
      GTK_POLICY_AUTOMATIC);
  GtkWidget* textView = gtk_text_view_new();
  gtk_text_view_set_wrap_mode(GTK_TEXT_VIEW(textView), GTK_WRAP_WORD_CHAR);
  gtk_widget_add_css_class(textView, "rngtk-text-input");
  gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(scrolledWindow), textView);
  return scrolledWindow;
}

} // namespace

MultilineTextInputEditor::MultilineTextInputEditor(
    Delegate& delegate,
    std::shared_ptr<const TextLayoutManager> textLayoutManager)
    : TextInputEditor(
          newScrolledTextView(),
          delegate,
          std::move(textLayoutManager)),
      textView_(GTK_TEXT_VIEW(
          gtk_scrolled_window_get_child(GTK_SCROLLED_WINDOW(widget())))),
      textTag_(gtk_text_buffer_create_tag(buffer(), nullptr, nullptr)) {
  connect(buffer(), "insert-text", G_CALLBACK(onInsertText));
  connect(buffer(), "apply-tag", G_CALLBACK(onApplyTag));
  connect(buffer(), "changed", G_CALLBACK(onChanged));
  connect(buffer(), "notify::cursor-position", G_CALLBACK(onSelectionNotify));
  connect(buffer(), "mark-set", G_CALLBACK(onMarkSet));
}

std::string MultilineTextInputEditor::text() const {
  GtkTextIter start;
  GtkTextIter end;
  gtk_text_buffer_get_bounds(buffer(), &start, &end);
  g_autofree gchar* text =
      gtk_text_buffer_get_text(buffer(), &start, &end, FALSE);
  return text;
}

void MultilineTextInputEditor::setAttributedString(
    const AttributedString& attributedString) {
  // Restyling the text keeps it, and its cursor, as it is.
  const auto string = attributedString.getString();
  if (string != text()) {
    gtk_text_buffer_set_text(
        buffer(), string.c_str(), static_cast<int>(string.size()));
  }
  std::vector<GtkTextTag*> usedTags;
  GtkTextIter start;
  gtk_text_buffer_get_start_iter(buffer(), &start);
  for (const auto& fragment : attributedString.getFragments()) {
    GtkTextIter end = start;
    gtk_text_iter_forward_chars(
        &end, static_cast<int>(g_utf8_strlen(fragment.string.c_str(), -1)));
    GtkTextTag* tag = fragmentTag(fragment.textAttributes);
    setFragmentTag(start, end, tag);
    usedTags.push_back(tag);
    start = end;
  }
  // Those of styles the text no longer has.
  GtkTextTagTable* table = gtk_text_buffer_get_tag_table(buffer());
  std::erase_if(fragmentTags_, [&](const FragmentTag& fragmentTag) {
    if (std::ranges::find(usedTags, fragmentTag.tag) != usedTags.end()) {
      return false;
    }
    gtk_text_tag_table_remove(table, fragmentTag.tag);
    return true;
  });
}

AttributedString MultilineTextInputEditor::attributedString() const {
  AttributedString attributedString;
  attributedString.setBaseTextAttributes(textAttributes_);
  GtkTextIter start;
  GtkTextIter end;
  gtk_text_buffer_get_bounds(buffer(), &start, &end);
  while (!gtk_text_iter_equal(&start, &end)) {
    GtkTextIter next = start;
    gtk_text_iter_forward_to_tag_toggle(&next, nullptr);
    const auto* fragmentTag = fragmentTagAt(start);
    const auto& textAttributes =
        fragmentTag != nullptr ? fragmentTag->textAttributes : textAttributes_;
    g_autofree gchar* text =
        gtk_text_buffer_get_text(buffer(), &start, &next, FALSE);
    auto& fragments = attributedString.getFragments();
    if (!fragments.empty() &&
        fragments.back().textAttributes == textAttributes) {
      fragments.back().string += text;
    } else {
      attributedString.appendFragment(
          AttributedString::Fragment{
              .string = text,
              .textAttributes = textAttributes,
              .parentShadowView = {}});
    }
    start = next;
  }
  return attributedString;
}

std::pair<int, int> MultilineTextInputEditor::selection() const {
  GtkTextIter start;
  GtkTextIter end;
  gtk_text_buffer_get_selection_bounds(buffer(), &start, &end);
  return {gtk_text_iter_get_offset(&start), gtk_text_iter_get_offset(&end)};
}

void MultilineTextInputEditor::setSelection(int start, int end) {
  GtkTextIter startIter;
  GtkTextIter endIter;
  gtk_text_buffer_get_iter_at_offset(buffer(), &startIter, start);
  gtk_text_buffer_get_iter_at_offset(buffer(), &endIter, end);
  // The cursor goes to the end.
  gtk_text_buffer_select_range(buffer(), &endIter, &startIter);
}

void MultilineTextInputEditor::setInputPurpose(
    GtkInputPurpose purpose,
    GtkInputHints hints) {
  gtk_text_view_set_input_purpose(textView_, purpose);
  gtk_text_view_set_input_hints(textView_, hints);
}

void MultilineTextInputEditor::setEditable(bool editable) {
  gtk_text_view_set_editable(textView_, editable);
  gtk_text_view_set_cursor_visible(textView_, editable);
}

void MultilineTextInputEditor::setTextAttributes(
    const TextAttributes& textAttributes,
    PangoAttrList* attributes) {
  textAttributes_ = textAttributes;
  setTagFromAttributes(textTag_, attributes);
  applyTextTag();
  // Their colors are the widget's where they are the base's.
  for (const auto& fragmentTag : fragmentTags_) {
    styleFragmentTag(fragmentTag);
  }
  const auto alignment =
      textAttributes.alignment.value_or(TextAlignment::Natural);
  // GTK aligns each paragraph by its own text's direction, where left is its
  // start, as Android's EditText does by default.
  gtk_text_view_set_justification(
      textView_,
      alignment == TextAlignment::Center ? GTK_JUSTIFY_CENTER
          : alignment == TextAlignment::Right || alignment == TextAlignment::End
          ? GTK_JUSTIFY_RIGHT
          : alignment == TextAlignment::Justified ? GTK_JUSTIFY_FILL
                                                  : GTK_JUSTIFY_LEFT);
}

void MultilineTextInputEditor::focus() {
  gtk_widget_grab_focus(GTK_WIDGET(textView_));
}

// Return starts a new line unless it submits; Shift Return always does.
bool MultilineTextInputEditor::handleReturn(GdkModifierType state) {
  return (state & GDK_SHIFT_MASK) == 0 && delegate_.textInputShouldReturn();
}

void MultilineTextInputEditor::applyTextTag() {
  GtkTextIter start;
  GtkTextIter end;
  gtk_text_buffer_get_bounds(buffer(), &start, &end);
  gtk_text_buffer_apply_tag(buffer(), textTag_, &start, &end);
}

GtkTextTag* MultilineTextInputEditor::fragmentTag(
    const TextAttributes& textAttributes) {
  const auto found = std::ranges::find(
      fragmentTags_, textAttributes, &FragmentTag::textAttributes);
  if (found != fragmentTags_.end()) {
    return found->tag;
  }
  // Made after the base tag, so above it.
  const auto& fragmentTag = fragmentTags_.emplace_back(
      FragmentTag{
          .textAttributes = textAttributes,
          .tag = gtk_text_buffer_create_tag(buffer(), nullptr, nullptr)});
  styleFragmentTag(fragmentTag);
  return fragmentTag.tag;
}

void MultilineTextInputEditor::styleFragmentTag(
    const FragmentTag& fragmentTag) {
  g_autoptr(PangoAttrList) attributes =
      createFragmentAttributes(fragmentTag.textAttributes, textAttributes_);
  setTagFromAttributes(fragmentTag.tag, attributes);
}

const MultilineTextInputEditor::FragmentTag*
MultilineTextInputEditor::fragmentTagAt(const GtkTextIter& iter) const {
  for (const auto& fragmentTag : fragmentTags_) {
    if (gtk_text_iter_has_tag(&iter, fragmentTag.tag)) {
      return &fragmentTag;
    }
  }
  return nullptr;
}

void MultilineTextInputEditor::setFragmentTag(
    const GtkTextIter& start,
    const GtkTextIter& end,
    GtkTextTag* tag) {
  for (const auto& fragmentTag : fragmentTags_) {
    if (fragmentTag.tag != tag) {
      gtk_text_buffer_remove_tag(buffer(), fragmentTag.tag, &start, &end);
    }
  }
  if (tag != nullptr) {
    applyingFragmentTag_ = true;
    gtk_text_buffer_apply_tag(buffer(), tag, &start, &end);
    applyingFragmentTag_ = false;
  }
}

// Before the text goes in: it takes the style of the text before it, or at
// the start, after it, as on Android and iOS (_updateTypingAttributes).
void MultilineTextInputEditor::onInsertText(
    GtkTextBuffer* /*buffer*/,
    GtkTextIter* location,
    const char* text,
    int length,
    gpointer editor) {
  auto* self = static_cast<MultilineTextInputEditor*>(editor);
  GtkTextIter neighbor = *location;
  const FragmentTag* fragmentTag = nullptr;
  if (gtk_text_iter_backward_char(&neighbor)) {
    fragmentTag = self->fragmentTagAt(neighbor);
  } else if (!gtk_text_iter_is_end(location)) {
    fragmentTag = self->fragmentTagAt(*location);
  }
  self->insertion_ = Insertion{
      .offset = gtk_text_iter_get_offset(location),
      .length = static_cast<int>(g_utf8_strlen(text, length)),
      .tag = fragmentTag != nullptr ? fragmentTag->tag : nullptr};
}

// Only the editor styles text with a fragment's tag. Text pasted from the same
// buffer would take the tags it was copied with: it is pasted as plain text,
// in the style of the text next to it, as on Android, which pastes as plain
// text, and iOS, which pastes in its typing attributes.
void MultilineTextInputEditor::onApplyTag(
    GtkTextBuffer* buffer,
    GtkTextTag* tag,
    const GtkTextIter* /*start*/,
    const GtkTextIter* /*end*/,
    gpointer editor) {
  auto* self = static_cast<MultilineTextInputEditor*>(editor);
  if (!self->applyingFragmentTag_ &&
      std::ranges::find(self->fragmentTags_, tag, &FragmentTag::tag) !=
          self->fragmentTags_.end()) {
    g_signal_stop_emission_by_name(buffer, "apply-tag");
  }
}

// Once inserted text is in, it takes its style, before the text input reports
// the change.
void MultilineTextInputEditor::onChanged(
    GtkTextBuffer* /*buffer*/,
    gpointer editor) {
  auto* self = static_cast<MultilineTextInputEditor*>(editor);
  if (const auto insertion = std::exchange(self->insertion_, std::nullopt)) {
    GtkTextIter start;
    GtkTextIter end;
    gtk_text_buffer_get_iter_at_offset(
        self->buffer(), &start, insertion->offset);
    gtk_text_buffer_get_iter_at_offset(
        self->buffer(), &end, insertion->offset + insertion->length);
    self->setFragmentTag(start, end, insertion->tag);
  }
  self->applyTextTag();
  self->delegate_.textInputDidChange();
  // GtkTextView moves its cursor without notifying while typing, and
  // JavaScript expects the selection after the change.
  self->delegate_.textInputDidChangeSelection();
}

void MultilineTextInputEditor::onSelectionNotify(
    GObject* /*object*/,
    GParamSpec* /*property*/,
    gpointer editor) {
  static_cast<MultilineTextInputEditor*>(editor)
      ->delegate_.textInputDidChangeSelection();
}

void MultilineTextInputEditor::onMarkSet(
    GtkTextBuffer* buffer,
    GtkTextIter* /*location*/,
    GtkTextMark* mark,
    gpointer editor) {
  if (mark == gtk_text_buffer_get_selection_bound(buffer)) {
    static_cast<MultilineTextInputEditor*>(editor)
        ->delegate_.textInputDidChangeSelection();
  }
}

} // namespace rngtk
