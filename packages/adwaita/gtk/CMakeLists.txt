# The Adwaita package, which apps link: rngtk::adwaita, built with the host
# it links, rngtk::host, and its codegen library,
# react_codegen_RNGtkAdwaitaSpec, which generate-gtk generates.

find_package(PkgConfig REQUIRED)
pkg_check_modules(ADWAITA REQUIRED IMPORTED_TARGET libadwaita-1>=1.10)

add_library(rngtk_adwaita STATIC
  ActionRowComponentView.cpp
  AdwaitaAlert.cpp
  AdwaitaFontsModule.cpp
  AdwaitaPackage.cpp
  AdwaitaTheme.cpp
  AvatarComponentView.cpp
  BannerComponentView.cpp
  CardComponentView.cpp
  ComboRowComponentView.cpp
  DialogComponentView.cpp
  HeaderBarComponentView.cpp
  NavigationPageComponentView.cpp
  NavigationSplitViewComponentView.cpp
  NavigationViewComponentView.cpp
  PreferencesGroupComponentView.cpp
  PreferencesPageComponentView.cpp
  RowSides.cpp
  SpinnerComponentView.cpp
  StatusPageComponentView.cpp
  SwitchRowComponentView.cpp
  ToastOverlayComponentView.cpp
  ToggleGroupComponentView.cpp
  ToolbarViewComponentView.cpp
  ViewStackComponentView.cpp
  ViewStackPageComponentView.cpp
  ViewSwitcherBarComponentView.cpp
  ViewSwitcherComponentView.cpp
  ViewSwitcherSidebarComponentView.cpp)
add_library(rngtk::adwaita ALIAS rngtk_adwaita)
target_include_directories(rngtk_adwaita PUBLIC include)
target_link_libraries(rngtk_adwaita
  PUBLIC rngtk::host
  PRIVATE PkgConfig::ADWAITA react_codegen_RNGtkAdwaitaSpec)
# As the host's: libadwaita's API up to the version it requires, and none it
# deprecates.
target_compile_definitions(rngtk_adwaita
  PRIVATE
    ${RNGTK_LIBRARY_VERSION_DEFINITIONS}
    ADW_VERSION_MIN_REQUIRED=ADW_VERSION_1_10
    ADW_VERSION_MAX_ALLOWED=ADW_VERSION_1_10)
target_compile_options(rngtk_adwaita PRIVATE -Wall -Werror)
