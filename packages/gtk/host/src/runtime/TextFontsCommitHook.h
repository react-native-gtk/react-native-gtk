#pragma once

#include <react/renderer/core/ShadowNodeFamily.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <react/renderer/uimanager/UIManagerCommitHook.h>

#include <cstdint>
#include <memory>
#include <mutex>
#include <unordered_map>

namespace rngtk {

// Lays text out again with the desktop's fonts once they change. Yoga keeps
// what each node measured, and nothing React Native lays out with says the
// fonts changed, as Android and iOS never change them while an app runs. So
// from a change on, each node that measures itself is stale until it has
// been laid out with the new fonts: each commit marks the stale nodes it
// holds dirty, in clones, as upstream does nodes laid out with another
// fontSizeMultiplier (YogaLayoutableShadowNode::configureYogaTree). React
// holds its own nodes, which its commits bring back, until it replaces them.
// Any thread, as commits are.
class TextFontsCommitHook : public facebook::react::UIManagerCommitHook {
 public:
  explicit TextFontsCommitHook(
      std::shared_ptr<const facebook::react::TextFontsSource> fontsSource);

  void commitHookWasRegistered(
      const facebook::react::UIManager& uiManager) noexcept override;
  void commitHookWasUnregistered(
      const facebook::react::UIManager& uiManager) noexcept override;

  facebook::react::RootShadowNode::Unshared shadowTreeWillCommit(
      const facebook::react::ShadowTree& shadowTree,
      const facebook::react::RootShadowNode::Shared& oldRootShadowNode,
      const facebook::react::RootShadowNode::Unshared& newRootShadowNode,
      const facebook::react::ShadowTreeCommitOptions& commitOptions) noexcept
      override;

 private:
  // A family whose nodes may have been laid out with other fonts, and the
  // node of it laid out with these, once one is.
  struct StaleFamily {
    std::weak_ptr<const facebook::react::ShadowNodeFamily> family;
    std::weak_ptr<const facebook::react::ShadowNode> laidOut;
  };
  // A surface's tree: the fonts' revision its last commit was laid out with,
  // and its stale families.
  struct Tree {
    uint64_t revision;
    std::unordered_map<const facebook::react::ShadowNodeFamily*, StaleFamily>
        staleFamilies;
  };

  const std::shared_ptr<const facebook::react::TextFontsSource> fontsSource_;
  std::mutex mutex_;
  std::unordered_map<facebook::react::SurfaceId, Tree> trees_;
};

} // namespace rngtk
