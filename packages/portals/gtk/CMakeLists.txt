# The portals package, which apps link: rngtk::portals, built with the host it
# links, rngtk::host, its codegen library, react_codegen_RNGtkPortalsSpec,
# which autolink-gtk generates, and libportal, which GNOME's runtime has.

# 0.6 has xdp_portal_initable_new.
find_package(PkgConfig REQUIRED)
pkg_check_modules(LIBPORTAL_GTK4 REQUIRED IMPORTED_TARGET libportal-gtk4>=0.6)

add_library(rngtk_portals STATIC
  NotificationModule.cpp
  NotificationResponses.cpp
  Portal.cpp
  PortalsPackage.cpp)
add_library(rngtk::portals ALIAS rngtk_portals)
target_include_directories(rngtk_portals PUBLIC include)
target_link_libraries(rngtk_portals
  PUBLIC rngtk::host
  PRIVATE react_codegen_RNGtkPortalsSpec PkgConfig::LIBPORTAL_GTK4)
target_compile_definitions(rngtk_portals
  PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_portals PRIVATE -Wall -Werror)
