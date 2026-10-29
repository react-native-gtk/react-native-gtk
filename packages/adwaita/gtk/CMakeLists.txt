# The Adwaita package, which apps link, and rngtk-adwaita-host in this
# repository: rngtk::adwaita, built with the host it links, rngtk::host, and
# its codegen library, react_codegen_RNGtkAdwaitaSpec, which autolink-gtk
# generates.

pkg_check_modules(ADWAITA REQUIRED IMPORTED_TARGET libadwaita-1>=1.10)

add_library(rngtk_adwaita STATIC
  AdwaitaPackage.cpp
  HeaderBarComponentView.cpp
  HeaderBarShadowNode.cpp
  HeaderBarSideComponentView.cpp
  NavigationPageComponentView.cpp
  NavigationPageShadowNode.cpp
  NavigationSplitViewComponentView.cpp
  NavigationViewComponentView.cpp
  ToolbarViewComponentView.cpp
  ToolbarViewContentComponentView.cpp
  ToolbarViewContentShadowNode.cpp
  ToolbarViewShadowNode.cpp
  ViewStackComponentView.cpp
  ViewStackPageComponentView.cpp
  ViewStackPageShadowNode.cpp
  ViewSwitcherBarComponentView.cpp
  ViewSwitcherComponentView.cpp
  ViewSwitcherShadowNode.cpp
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
