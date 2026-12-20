# The notifications package, which apps link: rngtk::notifications, built
# with the host it links, rngtk::host, its codegen library,
# react_codegen_RNGtkNotificationsSpec, which generate-gtk generates, and
# libportal, which GNOME's runtime has.

# 0.6 has xdp_portal_initable_new.
find_package(PkgConfig REQUIRED)
pkg_check_modules(LIBPORTAL_GTK4 REQUIRED IMPORTED_TARGET libportal-gtk4>=0.6)

add_library(rngtk_notifications STATIC
  NotificationModule.cpp
  NotificationResponses.cpp
  Portal.cpp
  NotificationsPackage.cpp)
add_library(rngtk::notifications ALIAS rngtk_notifications)
target_include_directories(rngtk_notifications PUBLIC include)
target_link_libraries(rngtk_notifications
  PUBLIC rngtk::host
  PRIVATE react_codegen_RNGtkNotificationsSpec PkgConfig::LIBPORTAL_GTK4)
target_compile_definitions(rngtk_notifications
  PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_notifications PRIVATE -Wall -Werror)
