# The automation tool, rngtk-automation, built with Cargo into the build's cargo/ directory:
# cargo/debug/rngtk-automation in a Debug build, cargo/release/rngtk-automation
# otherwise. Cargo decides what to rebuild, so it runs with every build, in
# the crate's directory, where rustup finds the Rust its rust-toolchain.toml
# pins.
find_program(CARGO cargo HINTS "$ENV{HOME}/.cargo/bin" REQUIRED)

if(CMAKE_BUILD_TYPE STREQUAL "Debug")
  set(CARGO_PROFILE_ARGS "")
else()
  set(CARGO_PROFILE_ARGS "--release")
endif()

add_custom_target(
  rngtk-automation ALL
  COMMAND
    ${CARGO} build --locked ${CARGO_PROFILE_ARGS} --manifest-path
    "${CMAKE_CURRENT_SOURCE_DIR}/Cargo.toml" --target-dir
    "${CMAKE_BINARY_DIR}/cargo"
  WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}"
  USES_TERMINAL
  VERBATIM)
