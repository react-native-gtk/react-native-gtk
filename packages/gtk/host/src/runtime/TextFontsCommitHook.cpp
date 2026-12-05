#include "runtime/TextFontsCommitHook.h"

#include <react/renderer/components/view/YogaLayoutableShadowNode.h>
#include <react/renderer/mounting/ShadowTree.h>

#include <functional>
#include <unordered_set>

namespace rngtk {

using namespace facebook::react;

TextFontsCommitHook::TextFontsCommitHook(
    std::shared_ptr<const TextFontsSource> fontsSource)
    : fontsSource_(std::move(fontsSource)) {}

void TextFontsCommitHook::commitHookWasRegistered(
    const UIManager& /*uiManager*/) noexcept {}

void TextFontsCommitHook::commitHookWasUnregistered(
    const UIManager& /*uiManager*/) noexcept {
  std::scoped_lock lock(mutex_);
  trees_.clear();
}

RootShadowNode::Unshared TextFontsCommitHook::shadowTreeWillCommit(
    const ShadowTree& shadowTree,
    const RootShadowNode::Shared& /*oldRootShadowNode*/,
    const RootShadowNode::Unshared& newRootShadowNode,
    const ShadowTreeCommitOptions& commitOptions) noexcept {
  const auto revision = fontsSource_->textFonts()->revision;
  std::scoped_lock lock(mutex_);
  // A tree's first commit lays out new nodes, with the fonts there are.
  auto& tree = trees_.try_emplace(shadowTree.getSurfaceId(), Tree{revision, {}})
                   .first->second;
  const bool changed = tree.revision != revision;
  tree.revision = revision;
  auto& staleFamilies = tree.staleFamilies;
  // Each node is stale with other fonts, however it was laid out before.
  if (changed) {
    staleFamilies.clear();
  }
  std::erase_if(staleFamilies, [](const auto& entry) {
    return entry.second.family.expired();
  });
  if (!changed && staleFamilies.empty()) {
    return newRootShadowNode;
  }

  // React's own nodes, which it holds: once it commits one laid out with
  // these fonts, its family is no longer stale.
  const bool fromReact =
      commitOptions.source == ShadowTreeCommitSource::React ||
      commitOptions.source == ShadowTreeCommitSource::ReactRevisionMerge;
  std::unordered_set<std::shared_ptr<const ShadowNodeFamily>> toDirty;
  const std::function<void(const std::shared_ptr<const ShadowNode>&)> visit =
      [&](const std::shared_ptr<const ShadowNode>& shadowNode) {
        if (shadowNode->getTraits().check(
                ShadowNodeTraits::Trait::MeasurableYogaNode)) {
          auto stale = staleFamilies.find(&shadowNode->getFamily());
          if (changed && stale == staleFamilies.end()) {
            stale = staleFamilies
                        .emplace(
                            &shadowNode->getFamily(),
                            StaleFamily{shadowNode->getFamilyShared(), {}})
                        .first;
          }
          if (stale != staleFamilies.end()) {
            if (stale->second.laidOut.lock() == shadowNode) {
              if (fromReact) {
                staleFamilies.erase(stale);
              }
            } else if (!static_cast<const YogaLayoutableShadowNode&>(
                            *shadowNode)
                            .getIsLayoutClean()) {
              // Measured again in this commit's layout.
              stale->second.laidOut = shadowNode;
            } else {
              toDirty.insert(shadowNode->getFamilyShared());
            }
          }
        }
        for (const auto& child : shadowNode->getChildren()) {
          visit(child);
        }
      };
  visit(newRootShadowNode);
  if (toDirty.empty()) {
    return newRootShadowNode;
  }

  // Their ancestors, cloned with them, lay out again as their children do.
  auto root = newRootShadowNode->cloneMultiple(
      toDirty,
      [&](const ShadowNode& oldShadowNode, const ShadowNodeFragment& fragment) {
        auto shadowNode = oldShadowNode.clone(fragment);
        if (toDirty.contains(oldShadowNode.getFamilyShared())) {
          static_cast<YogaLayoutableShadowNode&>(*shadowNode).dirtyLayout();
          staleFamilies.at(&oldShadowNode.getFamily()).laidOut = shadowNode;
        }
        return shadowNode;
      });
  return root != nullptr ? std::static_pointer_cast<RootShadowNode>(root)
                         : newRootShadowNode;
}

} // namespace rngtk
