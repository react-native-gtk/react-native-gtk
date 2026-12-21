# The widgets package, which apps link: rngtk::widgets, built with the host
# it links, rngtk::host, and its codegen library,
# react_codegen_RNGtkWidgetsSpec, which generate-gtk generates.

find_package(PkgConfig REQUIRED)
pkg_check_modules(ADWAITA REQUIRED IMPORTED_TARGET libadwaita-1>=1.10)

add_library(rngtk_widgets STATIC
  ActionRowComponentView.cpp
  AvatarComponentView.cpp
  BannerComponentView.cpp
  ButtonComponentView.cpp
  ButtonLook.cpp
  CardComponentView.cpp
  ComboRowComponentView.cpp
  ContextMenuComponentView.cpp
  DialogComponentView.cpp
  DropDownComponentView.cpp
  FontsModule.cpp
  HeaderBarComponentView.cpp
  IconsModule.cpp
  ListBoxComponentView.cpp
  ListBoxRowComponentView.cpp
  MenuButtonComponentView.cpp
  NavigationPageComponentView.cpp
  NavigationSplitViewComponentView.cpp
  NavigationViewComponentView.cpp
  PopoverComponentView.cpp
  PopoverSlot.cpp
  PreferencesGroupComponentView.cpp
  PreferencesPageComponentView.cpp
  ProgressBarComponentView.cpp
  SearchBarComponentView.cpp
  RowSides.cpp
  StatusPageComponentView.cpp
  SvgComponentView.cpp
  SwitchRowComponentView.cpp
  ToastOverlayComponentView.cpp
  ToggleButtonComponentView.cpp
  ToggleGroupComponentView.cpp
  ToolbarViewComponentView.cpp
  ViewStackComponentView.cpp
  ViewStackPageComponentView.cpp
  ViewSwitcherBarComponentView.cpp
  ViewSwitcherComponentView.cpp
  ViewSwitcherSidebarComponentView.cpp
  WidgetsPackage.cpp)
add_library(rngtk::widgets ALIAS rngtk_widgets)
target_include_directories(rngtk_widgets PUBLIC include)
target_link_libraries(rngtk_widgets
  PUBLIC rngtk::host
  PRIVATE PkgConfig::ADWAITA react_codegen_RNGtkWidgetsSpec)
# As the host's: the libraries' APIs, libadwaita's included, up to the versions
# it requires, and none they deprecate.
target_compile_definitions(rngtk_widgets PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_widgets PRIVATE -Wall -Werror)
