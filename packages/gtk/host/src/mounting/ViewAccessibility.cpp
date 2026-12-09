#include "mounting/ViewAccessibility.h"

#include "mounting/ViewWidget.h"

#include <glog/logging.h>
#include <rngtk/ComponentView.h>

#include <algorithm>
#include <optional>
#include <string_view>
#include <unordered_map>

G_BEGIN_DECLS

// A view whose value is a range: GTK presents a widget's value, through
// AT-SPI's Value interface, only for a type that implements
// GtkAccessibleRange, as its own sliders and progress bars do.
#define RNGTK_TYPE_RANGE_VIEW (rngtk_range_view_get_type())
G_DECLARE_FINAL_TYPE(
    RngtkRangeView,
    rngtk_range_view,
    RNGTK,
    RANGE_VIEW,
    RngtkView)

G_END_DECLS

struct _RngtkRangeView {
  RngtkView parent_instance;
};

// With GtkAccessibleRange's own set_current_value, which changes nothing, as
// GtkProgressBar has it: React Native's views change their value only through
// their actions.
G_DEFINE_FINAL_TYPE_WITH_CODE(
    RngtkRangeView,
    rngtk_range_view,
    RNGTK_TYPE_VIEW,
    G_IMPLEMENT_INTERFACE(GTK_TYPE_ACCESSIBLE_RANGE, nullptr))

static void rngtk_range_view_class_init(RngtkRangeViewClass* /*klass*/) {}

static void rngtk_range_view_init(RngtkRangeView* /*view*/) {}

namespace rngtk {

using namespace facebook::react;

namespace {

// The group of a view's actions. Assistive technologies list them by their
// names in it, such as view.activate.
constexpr const char* kActionGroupName = "view";

GtkAccessibleRole toGtkRole(Role role) {
  switch (role) {
    case Role::Alert:
      return GTK_ACCESSIBLE_ROLE_ALERT;
    case Role::Alertdialog:
      return GTK_ACCESSIBLE_ROLE_ALERT_DIALOG;
    case Role::Application:
      return GTK_ACCESSIBLE_ROLE_APPLICATION;
    case Role::Article:
      return GTK_ACCESSIBLE_ROLE_ARTICLE;
    case Role::Banner:
      return GTK_ACCESSIBLE_ROLE_BANNER;
    case Role::Button:
      return GTK_ACCESSIBLE_ROLE_BUTTON;
    case Role::Cell:
      return GTK_ACCESSIBLE_ROLE_CELL;
    case Role::Checkbox:
      return GTK_ACCESSIBLE_ROLE_CHECKBOX;
    case Role::Columnheader:
      return GTK_ACCESSIBLE_ROLE_COLUMN_HEADER;
    case Role::Combobox:
      return GTK_ACCESSIBLE_ROLE_COMBO_BOX;
    case Role::Dialog:
      return GTK_ACCESSIBLE_ROLE_DIALOG;
    case Role::Directory:
    case Role::List:
      return GTK_ACCESSIBLE_ROLE_LIST;
    case Role::Document:
      return GTK_ACCESSIBLE_ROLE_DOCUMENT;
    case Role::Feed:
      return GTK_ACCESSIBLE_ROLE_FEED;
    case Role::Figure:
    case Role::Group:
      return GTK_ACCESSIBLE_ROLE_GROUP;
    case Role::Form:
      return GTK_ACCESSIBLE_ROLE_FORM;
    case Role::Grid:
      return GTK_ACCESSIBLE_ROLE_GRID;
    case Role::Heading:
      return GTK_ACCESSIBLE_ROLE_HEADING;
    case Role::Img:
      return GTK_ACCESSIBLE_ROLE_IMG;
    case Role::Link:
      return GTK_ACCESSIBLE_ROLE_LINK;
    case Role::Listitem:
      return GTK_ACCESSIBLE_ROLE_LIST_ITEM;
    case Role::Log:
      return GTK_ACCESSIBLE_ROLE_LOG;
    case Role::Main:
      return GTK_ACCESSIBLE_ROLE_MAIN;
    case Role::Marquee:
      return GTK_ACCESSIBLE_ROLE_MARQUEE;
    case Role::Math:
      return GTK_ACCESSIBLE_ROLE_MATH;
    case Role::Menu:
      return GTK_ACCESSIBLE_ROLE_MENU;
    case Role::Menubar:
      return GTK_ACCESSIBLE_ROLE_MENU_BAR;
    case Role::Menuitem:
      return GTK_ACCESSIBLE_ROLE_MENU_ITEM;
    case Role::Meter:
      return GTK_ACCESSIBLE_ROLE_METER;
    case Role::Navigation:
      return GTK_ACCESSIBLE_ROLE_NAVIGATION;
    case Role::Note:
      return GTK_ACCESSIBLE_ROLE_NOTE;
    case Role::Option:
      return GTK_ACCESSIBLE_ROLE_OPTION;
    case Role::Progressbar:
      return GTK_ACCESSIBLE_ROLE_PROGRESS_BAR;
    case Role::Radio:
      return GTK_ACCESSIBLE_ROLE_RADIO;
    case Role::Radiogroup:
      return GTK_ACCESSIBLE_ROLE_RADIO_GROUP;
    case Role::Region:
      return GTK_ACCESSIBLE_ROLE_REGION;
    case Role::Row:
      return GTK_ACCESSIBLE_ROLE_ROW;
    case Role::Rowgroup:
      return GTK_ACCESSIBLE_ROLE_ROW_GROUP;
    case Role::Rowheader:
      return GTK_ACCESSIBLE_ROLE_ROW_HEADER;
    case Role::Scrollbar:
      return GTK_ACCESSIBLE_ROLE_SCROLLBAR;
    case Role::Searchbox:
      return GTK_ACCESSIBLE_ROLE_SEARCH_BOX;
    case Role::Separator:
      return GTK_ACCESSIBLE_ROLE_SEPARATOR;
    case Role::Slider:
      return GTK_ACCESSIBLE_ROLE_SLIDER;
    case Role::Spinbutton:
      return GTK_ACCESSIBLE_ROLE_SPIN_BUTTON;
    case Role::Status:
      return GTK_ACCESSIBLE_ROLE_STATUS;
    case Role::Switch:
      return GTK_ACCESSIBLE_ROLE_SWITCH;
    case Role::Tab:
      return GTK_ACCESSIBLE_ROLE_TAB;
    case Role::Table:
      return GTK_ACCESSIBLE_ROLE_TABLE;
    case Role::Tablist:
      return GTK_ACCESSIBLE_ROLE_TAB_LIST;
    case Role::Tabpanel:
      return GTK_ACCESSIBLE_ROLE_TAB_PANEL;
    case Role::Timer:
      return GTK_ACCESSIBLE_ROLE_TIMER;
    case Role::Toolbar:
      return GTK_ACCESSIBLE_ROLE_TOOLBAR;
    case Role::Tooltip:
      return GTK_ACCESSIBLE_ROLE_TOOLTIP;
    case Role::Tree:
      return GTK_ACCESSIBLE_ROLE_TREE;
    case Role::Treegrid:
      return GTK_ACCESSIBLE_ROLE_TREE_GRID;
    case Role::Treeitem:
      return GTK_ACCESSIBLE_ROLE_TREE_ITEM;
    // GTK has none of these: a plain container, as ARIA's generic.
    case Role::Complementary:
    case Role::Contentinfo:
    case Role::Definition:
    case Role::None:
    case Role::Presentation:
    case Role::Summary:
    case Role::Term:
      return GTK_ACCESSIBLE_ROLE_GENERIC;
  }
  return GTK_ACCESSIBLE_ROLE_GENERIC;
}

// accessibilityRole, as Android's ReactAccessibilityDelegate maps it to its
// own roles. Null for none, and for the roles that only lay views out on
// Android, such as viewgroup.
std::optional<GtkAccessibleRole> toGtkRole(std::string_view role) {
  static const std::unordered_map<std::string_view, GtkAccessibleRole> roles{
      {"adjustable", GTK_ACCESSIBLE_ROLE_SLIDER},
      {"alert", GTK_ACCESSIBLE_ROLE_ALERT},
      {"button", GTK_ACCESSIBLE_ROLE_BUTTON},
      {"checkbox", GTK_ACCESSIBLE_ROLE_CHECKBOX},
      {"combobox", GTK_ACCESSIBLE_ROLE_COMBO_BOX},
      {"dropdownlist", GTK_ACCESSIBLE_ROLE_COMBO_BOX},
      {"grid", GTK_ACCESSIBLE_ROLE_GRID},
      {"header", GTK_ACCESSIBLE_ROLE_HEADING},
      {"image", GTK_ACCESSIBLE_ROLE_IMG},
      {"imagebutton", GTK_ACCESSIBLE_ROLE_BUTTON},
      {"keyboardkey", GTK_ACCESSIBLE_ROLE_BUTTON},
      {"link", GTK_ACCESSIBLE_ROLE_LINK},
      {"list", GTK_ACCESSIBLE_ROLE_LIST},
      {"menu", GTK_ACCESSIBLE_ROLE_MENU},
      {"menubar", GTK_ACCESSIBLE_ROLE_MENU_BAR},
      {"menuitem", GTK_ACCESSIBLE_ROLE_MENU_ITEM},
      {"progressbar", GTK_ACCESSIBLE_ROLE_PROGRESS_BAR},
      {"radio", GTK_ACCESSIBLE_ROLE_RADIO},
      {"radiogroup", GTK_ACCESSIBLE_ROLE_RADIO_GROUP},
      {"scrollbar", GTK_ACCESSIBLE_ROLE_SCROLLBAR},
      {"search", GTK_ACCESSIBLE_ROLE_SEARCH_BOX},
      {"spinbutton", GTK_ACCESSIBLE_ROLE_SPIN_BUTTON},
      {"switch", GTK_ACCESSIBLE_ROLE_SWITCH},
      {"tab", GTK_ACCESSIBLE_ROLE_TAB},
      {"tabbar", GTK_ACCESSIBLE_ROLE_TAB_LIST},
      {"tablist", GTK_ACCESSIBLE_ROLE_TAB_LIST},
      {"text", GTK_ACCESSIBLE_ROLE_LABEL},
      {"timer", GTK_ACCESSIBLE_ROLE_TIMER},
      {"togglebutton", GTK_ACCESSIBLE_ROLE_TOGGLE_BUTTON},
      {"toolbar", GTK_ACCESSIBLE_ROLE_TOOLBAR},
  };
  auto found = roles.find(role);
  if (found == roles.end()) {
    return std::nullopt;
  }
  return found->second;
}

// role wins over accessibilityRole, as on Android and iOS. Without either,
// the component's own role, or, for an accessible or labeled view, a group,
// which assistive technologies name, unlike a plain container.
GtkAccessibleRole resolveRole(
    const ViewProps& props,
    GtkAccessibleRole componentRole) {
  if (props.importantForAccessibility == ImportantForAccessibility::No) {
    return GTK_ACCESSIBLE_ROLE_GENERIC;
  }
  if (props.role && *props.role != Role::None) {
    return toGtkRole(*props.role);
  }
  if (auto role = toGtkRole(props.accessibilityRole)) {
    return *role;
  }
  if (componentRole != GTK_ACCESSIBLE_ROLE_GENERIC) {
    return componentRole;
  }
  if (props.accessible || !props.accessibilityLabel.empty()) {
    return GTK_ACCESSIBLE_ROLE_GROUP;
  }
  return GTK_ACCESSIBLE_ROLE_GENERIC;
}

void updateStringProperty(
    GtkAccessible* accessible,
    GtkAccessibleProperty property,
    const std::string& value) {
  if (value.empty()) {
    gtk_accessible_reset_property(accessible, property);
  } else {
    gtk_accessible_update_property(accessible, property, value.c_str(), -1);
  }
}

void updateNumberProperty(
    GtkAccessible* accessible,
    GtkAccessibleProperty property,
    const std::optional<int>& value) {
  if (value) {
    gtk_accessible_update_property(
        accessible, property, static_cast<double>(*value), -1);
  } else {
    gtk_accessible_reset_property(accessible, property);
  }
}

void updateBooleanState(
    GtkAccessible* accessible,
    GtkAccessibleState state,
    const std::optional<bool>& value) {
  if (value) {
    gtk_accessible_update_state(accessible, state, *value ? TRUE : FALSE, -1);
  } else {
    gtk_accessible_reset_state(accessible, state);
  }
}

// accessibilityState. Checked is pressed for a toggle button, as in ARIA.
void updateStates(
    GtkAccessible* accessible,
    const std::optional<AccessibilityState>& state,
    GtkAccessibleRole role) {
  const auto get = [&state](auto member) -> std::optional<bool> {
    if (!state) {
      return std::nullopt;
    }
    return (*state).*member;
  };
  updateBooleanState(
      accessible,
      GTK_ACCESSIBLE_STATE_DISABLED,
      get(&AccessibilityState::disabled));
  updateBooleanState(
      accessible,
      GTK_ACCESSIBLE_STATE_SELECTED,
      get(&AccessibilityState::selected));
  updateBooleanState(
      accessible, GTK_ACCESSIBLE_STATE_BUSY, get(&AccessibilityState::busy));
  updateBooleanState(
      accessible,
      GTK_ACCESSIBLE_STATE_EXPANDED,
      get(&AccessibilityState::expanded));

  const auto checkedState = role == GTK_ACCESSIBLE_ROLE_TOGGLE_BUTTON
      ? GTK_ACCESSIBLE_STATE_PRESSED
      : GTK_ACCESSIBLE_STATE_CHECKED;
  gtk_accessible_reset_state(
      accessible,
      checkedState == GTK_ACCESSIBLE_STATE_PRESSED
          ? GTK_ACCESSIBLE_STATE_CHECKED
          : GTK_ACCESSIBLE_STATE_PRESSED);
  const auto checked =
      state ? state->checked : AccessibilityState::CheckedState::None;
  switch (checked) {
    case AccessibilityState::Unchecked:
      gtk_accessible_update_state(
          accessible, checkedState, GTK_ACCESSIBLE_TRISTATE_FALSE, -1);
      break;
    case AccessibilityState::Checked:
      gtk_accessible_update_state(
          accessible, checkedState, GTK_ACCESSIBLE_TRISTATE_TRUE, -1);
      break;
    case AccessibilityState::Mixed:
      gtk_accessible_update_state(
          accessible, checkedState, GTK_ACCESSIBLE_TRISTATE_MIXED, -1);
      break;
    case AccessibilityState::None:
      gtk_accessible_reset_state(accessible, checkedState);
      break;
  }
}

void updateValue(GtkAccessible* accessible, const AccessibilityValue& value) {
  updateNumberProperty(
      accessible, GTK_ACCESSIBLE_PROPERTY_VALUE_MIN, value.min);
  updateNumberProperty(
      accessible, GTK_ACCESSIBLE_PROPERTY_VALUE_MAX, value.max);
  updateNumberProperty(
      accessible, GTK_ACCESSIBLE_PROPERTY_VALUE_NOW, value.now);
  updateStringProperty(
      accessible, GTK_ACCESSIBLE_PROPERTY_VALUE_TEXT, value.text.value_or(""));
}

// What an assistive technology performing one of a view's actions runs.
struct ActionData {
  ViewAccessibility::ActionHandler onAction;
  Tag tag;
};

void onActionActivated(
    GSimpleAction* action,
    GVariant* /*parameter*/,
    gpointer data) {
  const auto* actionData = static_cast<const ActionData*>(data);
  actionData->onAction(actionData->tag, g_action_get_name(G_ACTION(action)));
}

// The roles whose widgets GTK expects to implement GtkAccessibleRange.
bool isRangeRole(GtkAccessibleRole role) {
  switch (role) {
    case GTK_ACCESSIBLE_ROLE_METER:
    case GTK_ACCESSIBLE_ROLE_PROGRESS_BAR:
    case GTK_ACCESSIBLE_ROLE_SCROLLBAR:
    case GTK_ACCESSIBLE_ROLE_SLIDER:
    case GTK_ACCESSIBLE_ROLE_SPIN_BUTTON:
      return true;
    default:
      return false;
  }
}

} // namespace

GType accessibleViewType(GType type, const ViewProps& props) {
  const auto& value = props.accessibilityValue;
  if (type == RNGTK_TYPE_VIEW &&
      isRangeRole(resolveRole(props, GTK_ACCESSIBLE_ROLE_GENERIC)) &&
      value.min && value.max && value.now) {
    return RNGTK_TYPE_RANGE_VIEW;
  }
  return type;
}

struct ViewAccessibility::Element {
  RngtkView* view{nullptr};
  // What describes the view: the view, or a GTK widget its component shows.
  GtkAccessible* accessible{nullptr};
  // The view's own name: its label, or its component's text.
  std::string ownName;
  // Whether it is accessible without a name of its own, so its content's
  // names it.
  bool namesFromContent{false};
  bool hidden{false};
  // The name given to the accessible, once one was.
  std::optional<std::string> name;
  AccessibilityLiveRegion liveRegion{AccessibilityLiveRegion::None};
  // What a live region showed, once it was named.
  std::optional<std::string> liveContent;
  std::string nativeId;
  std::vector<std::string> labelledBy;
  // The names of its actions, in a group in the view.
  std::vector<std::string> actionNames;
  GSimpleActionGroup* actions{nullptr};
};

ViewAccessibility::ViewAccessibility(ActionHandler onAction)
    : onAction_(std::move(onAction)) {}

ViewAccessibility::~ViewAccessibility() {
  clear();
}

void ViewAccessibility::clear() {
  for (auto& [tag, element] : elements_) {
    removeActions(element);
  }
  elements_.clear();
  staleContent_.clear();
}

void ViewAccessibility::removeActions(Element& element) {
  if (element.actions != nullptr) {
    gtk_widget_insert_action_group(
        GTK_WIDGET(element.view), kActionGroupName, nullptr);
    g_clear_object(&element.actions);
  }
  element.actionNames.clear();
}

void ViewAccessibility::updateView(
    RngtkView* view,
    const ViewProps& props,
    const ViewProps* oldProps) {
  const Tag tag = viewTag(view);
  Element& element = elements_[tag];
  element.view = view;
  ComponentView* componentView = componentViewOf(view);
  GtkAccessible* accessible = componentView != nullptr
      ? componentView->accessibilityElement()
      : GTK_ACCESSIBLE(view);
  if (accessible != element.accessible) {
    // A new element, as when a TextInput's editor is replaced: all of it.
    element.accessible = accessible;
    element.name.reset();
    oldProps = nullptr;
  }
  const auto changed = [&props, oldProps](auto member) {
    return oldProps == nullptr || props.*member != oldProps->*member;
  };
  // Otherwise a GTK widget describes its own role, state, value and actions.
  const bool describesItself = accessible == GTK_ACCESSIBLE(view);

  // Hiding it, or a new name, changes the names of the views around it.
  bool contentChanged = false;
  // As Android's no-hide-descendants and iOS's accessibilityElementsHidden
  // hide it. aria-hidden sets both on a View, and only the latter on a
  // TextInput, which takes its iOS path on gtk.
  const bool hidden = props.importantForAccessibility ==
          ImportantForAccessibility::NoHideDescendants ||
      props.accessibilityElementsHidden;
  if (hidden != element.hidden || oldProps == nullptr) {
    contentChanged = hidden != element.hidden;
    element.hidden = hidden;
    setViewAccessibilityHidden(view, hidden);
  }

  GtkAccessibleRole role = gtk_accessible_get_accessible_role(accessible);
  if (describesItself) {
    role = resolveRole(
        props,
        componentView != nullptr ? componentView->accessibleRole()
                                 : GTK_ACCESSIBLE_ROLE_GENERIC);
    setViewAccessibleRole(view, role);
  }

  std::string ownName = props.accessibilityLabel;
  if (ownName.empty() && componentView != nullptr) {
    ownName = componentView->accessibilityText();
  }
  if (ownName != element.ownName) {
    element.ownName = ownName;
    contentChanged = true;
  }
  element.namesFromContent = ownName.empty() && props.accessible;
  if (element.namesFromContent) {
    staleContent_.insert(tag);
  } else {
    setName(element, ownName);
  }
  if (changed(&ViewProps::accessibilityHint)) {
    updateStringProperty(
        accessible,
        GTK_ACCESSIBLE_PROPERTY_DESCRIPTION,
        props.accessibilityHint);
  }

  if (describesItself) {
    if (changed(&ViewProps::accessibilityState) ||
        changed(&ViewProps::accessibilityRole) || changed(&ViewProps::role)) {
      updateStates(accessible, props.accessibilityState, role);
    }
    if (changed(&ViewProps::accessibilityValue)) {
      updateValue(accessible, props.accessibilityValue);
    }
    updateActions(element, props, role);
  }

  element.liveRegion = props.accessibilityLiveRegion;
  if (element.liveRegion == AccessibilityLiveRegion::None) {
    element.liveContent.reset();
  } else {
    staleContent_.insert(tag);
  }

  if (props.nativeId != element.nativeId ||
      props.accessibilityLabelledBy.value != element.labelledBy ||
      oldProps == nullptr) {
    const bool wasLabelledBy = !element.labelledBy.empty();
    element.nativeId = props.nativeId;
    element.labelledBy = props.accessibilityLabelledBy.value;
    labelsChanged_ = true;
    // Only what it set: a GTK widget may say what labels it, as a GtkButton
    // says its label does.
    if (element.labelledBy.empty() && wasLabelledBy) {
      gtk_accessible_reset_relation(
          accessible, GTK_ACCESSIBLE_RELATION_LABELLED_BY);
    }
  }

  if (contentChanged) {
    this->contentChanged(GTK_WIDGET(view));
  }
}

void ViewAccessibility::updateActions(
    Element& element,
    const ViewProps& props,
    GtkAccessibleRole role) {
  std::vector<std::string> names;
  for (const auto& action : props.accessibilityActions) {
    if (!g_action_name_is_valid(action.name.c_str())) {
      LOG(WARNING) << "Assistive technologies cannot perform the action \""
                   << action.name << "\" of view " << viewTag(element.view)
                   << ": GTK takes letters, digits, '-' and '.' in names";
      continue;
    }
    names.push_back(action.name);
  }
  GtkWidget* widget = GTK_WIDGET(element.view);
  // A focusable view activates as Enter activates it, unless JavaScript
  // handles activate itself, as on Android. So does a link that takes the
  // keyboard, as a Text that is one does.
  const bool activates = props.focusable ||
      (role == GTK_ACCESSIBLE_ROLE_LINK && gtk_widget_get_focusable(widget));
  if (activates && std::ranges::find(names, "activate") == names.end()) {
    names.emplace_back("activate");
  }

  if (names != element.actionNames) {
    element.actionNames = names;
    g_clear_object(&element.actions);
    if (!names.empty()) {
      element.actions = g_simple_action_group_new();
      for (const auto& name : names) {
        g_autoptr(GSimpleAction) action =
            g_simple_action_new(name.c_str(), nullptr);
        g_signal_connect_data(
            action,
            "activate",
            G_CALLBACK(onActionActivated),
            new ActionData{.onAction = onAction_, .tag = viewTag(element.view)},
            [](gpointer data, GClosure* /*closure*/) {
              delete static_cast<ActionData*>(data);
            },
            GConnectFlags{});
        g_action_map_add_action(
            G_ACTION_MAP(element.actions), G_ACTION(action));
      }
    }
    gtk_widget_insert_action_group(
        widget,
        kActionGroupName,
        element.actions != nullptr ? G_ACTION_GROUP(element.actions) : nullptr);
  }
  if (element.actions != nullptr) {
    // Assistive technologies list only the enabled ones.
    const bool enabled =
        !(props.accessibilityState && props.accessibilityState->disabled);
    for (const auto& name : names) {
      g_simple_action_set_enabled(
          G_SIMPLE_ACTION(g_action_map_lookup_action(
              G_ACTION_MAP(element.actions), name.c_str())),
          enabled);
    }
  }
}

void ViewAccessibility::contentChanged(GtkWidget* widget) {
  for (; widget != nullptr; widget = gtk_widget_get_parent(widget)) {
    if (!RNGTK_IS_VIEW(widget)) {
      continue;
    }
    const Tag tag = viewTag(RNGTK_VIEW(widget));
    auto element = elements_.find(tag);
    if (element != elements_.end() &&
        (element->second.namesFromContent ||
         element->second.liveRegion != AccessibilityLiveRegion::None)) {
      staleContent_.insert(tag);
    }
  }
}

void ViewAccessibility::removeView(Tag tag) {
  auto element = elements_.find(tag);
  if (element == elements_.end()) {
    return;
  }
  if (!element->second.nativeId.empty()) {
    labelsChanged_ = true;
  }
  removeActions(element->second);
  elements_.erase(element);
  staleContent_.erase(tag);
}

std::string ViewAccessibility::contentName(GtkWidget* widget) const {
  std::string name;
  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    std::string childName;
    if (RNGTK_IS_VIEW(child)) {
      auto element = elements_.find(viewTag(RNGTK_VIEW(child)));
      if (element != elements_.end()) {
        if (element->second.hidden) {
          continue;
        }
        childName = element->second.ownName;
      }
    }
    if (childName.empty()) {
      childName = contentName(child);
    }
    if (!childName.empty()) {
      if (!name.empty()) {
        name += ", ";
      }
      name += childName;
    }
  }
  return name;
}

void ViewAccessibility::finishTransaction() {
  for (const Tag tag : staleContent_) {
    auto found = elements_.find(tag);
    if (found == elements_.end()) {
      continue;
    }
    Element& element = found->second;
    std::string content = element.ownName;
    if (content.empty()) {
      content = contentName(GTK_WIDGET(element.view));
    }
    if (element.namesFromContent) {
      setName(element, content);
    }
    if (element.liveRegion != AccessibilityLiveRegion::None) {
      // Not as it first shows, as on Android. Through the window, which
      // GTK describes to assistive technologies as soon as one connects,
      // unlike a view it has not described yet, whose announcements it
      // drops.
      GtkRoot* root = gtk_widget_get_root(GTK_WIDGET(element.view));
      if (root != nullptr && element.liveContent &&
          *element.liveContent != content && !content.empty()) {
        gtk_accessible_announce(
            GTK_ACCESSIBLE(root),
            content.c_str(),
            element.liveRegion == AccessibilityLiveRegion::Assertive
                ? GTK_ACCESSIBLE_ANNOUNCEMENT_PRIORITY_HIGH
                : GTK_ACCESSIBLE_ANNOUNCEMENT_PRIORITY_MEDIUM);
      }
      element.liveContent = content;
    }
  }
  staleContent_.clear();

  if (labelsChanged_) {
    labelsChanged_ = false;
    for (auto& [tag, element] : elements_) {
      if (!element.labelledBy.empty()) {
        resolveLabelledBy(element);
      }
    }
  }
}

void ViewAccessibility::setName(Element& element, const std::string& name) {
  if (element.name == name) {
    return;
  }
  const bool hadName = element.name && !element.name->empty();
  element.name = name;
  if (!name.empty()) {
    updateStringProperty(
        element.accessible, GTK_ACCESSIBLE_PROPERTY_LABEL, name);
    if (element.labelledBy.empty()) {
      gtk_accessible_reset_relation(
          element.accessible, GTK_ACCESSIBLE_RELATION_LABELLED_BY);
    }
  } else if (hadName) {
    // Only a name it gave: a GTK widget may name itself, as an AdwAvatar
    // does after its text.
    gtk_accessible_reset_property(
        element.accessible, GTK_ACCESSIBLE_PROPERTY_LABEL);
  }
}

void ViewAccessibility::resolveLabelledBy(Element& element) {
  g_autoptr(GList) labels = nullptr;
  for (const auto& nativeId : element.labelledBy) {
    for (const auto& [tag, other] : elements_) {
      if (other.nativeId == nativeId) {
        labels = g_list_prepend(labels, other.accessible);
        break;
      }
    }
  }
  if (labels == nullptr) {
    gtk_accessible_reset_relation(
        element.accessible, GTK_ACCESSIBLE_RELATION_LABELLED_BY);
    return;
  }
  labels = g_list_reverse(labels);
  // From a list: GTK 4.24's gtk_accessible_list_new_from_array takes only
  // empty arrays.
  GValue value = G_VALUE_INIT;
  g_value_init(&value, gtk_accessible_list_get_type());
  g_value_take_boxed(&value, gtk_accessible_list_new_from_list(labels));
  GtkAccessibleRelation relation = GTK_ACCESSIBLE_RELATION_LABELLED_BY;
  gtk_accessible_update_relation_value(
      element.accessible, 1, &relation, &value);
  g_value_unset(&value);
}

} // namespace rngtk
