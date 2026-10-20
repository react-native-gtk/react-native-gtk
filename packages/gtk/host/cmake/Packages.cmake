# What apps' builds call for their native packages, which
# `react-native autolink-gtk` writes into autolinking.cmake.

# Builds a package's codegen output, generated as on Android, as
# react_codegen_<library>: the C++ of its components, and the C++ specs of its
# modules. `dir` is the output's jni directory, without Android's own
# CMakeLists.txt, which links Android's libraries. Defined as the host builds
# React Native's core specs (Dependencies.cmake).
function(rngtk_add_codegen_library library dir)
  set(target react_codegen_${library})
  file(GLOB sources CONFIGURE_DEPENDS
    "${dir}/react/renderer/components/${library}/*.cpp")
  set(include_dirs
    "${dir}"
    "${dir}/react/renderer/components/${library}"
    "${dir}/react/renderer/components")
  # Modules alone generate headers only.
  if(NOT sources)
    add_library(${target} INTERFACE)
    target_include_directories(${target} INTERFACE ${include_dirs})
    target_link_libraries(${target} INTERFACE jsi react_nativemodule_core)
    return()
  endif()
  add_library(${target} OBJECT ${sources})
  target_include_directories(${target} PUBLIC ${include_dirs})
  target_link_libraries(${target} jsi react_nativemodule_core rrc_view)
  target_compile_options(${target}
    PRIVATE
      -DLOG_TAG=\"ReactNative\"
      -fexceptions
      -frtti
      -Wall)
endfunction()
