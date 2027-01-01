import {
  computed,
  inject,
  provide,
  ref,
  watchEffect,
  type ComputedRef,
  type Ref,
} from "vue";
import { buildCraftNodeTree, enterLink } from "@versa-stack/craft-core";
import { CraftLinkResolver, CraftNode } from "../../lib/craftNode";

/**
 * Resolves a linked instance (`craftNode.link`) through the host `resolveLink`
 * provided by CraftStaticRenderer. `linkedResolved` stays undefined while
 * pending or without a resolver and is null for a broken or circular link.
 */
export const useCraftNodeLink = (craftNode: Ref<CraftNode>) => {
  const resolveLink = inject<ComputedRef<CraftLinkResolver | undefined> | undefined>(
    "resolveLink",
    undefined,
  );

  const linkVisible = computed(
    () => !!craftNode.value.link && (craftNode.value.visible ?? true),
  );

  // A resolved subtree that links to an ancestor's own target would nest forever.
  const ancestorLinks = inject<ComputedRef<Set<string>> | undefined>(
    "vCraftLinkChain",
    undefined,
  );
  /** The links open above this node with its own added; null if it leads back to one. */
  const entered = computed(() =>
    craftNode.value.link ? enterLink(craftNode.value.link, ancestorLinks?.value) : undefined,
  );
  provide(
    "vCraftLinkChain",
    computed(() => entered.value ?? ancestorLinks?.value ?? new Set<string>()),
  );

  const linkedResolved = ref<CraftNode | null | undefined>(undefined);
  let linkGen = 0;
  watchEffect(async () => {
    const link = craftNode.value.link;
    const fn = resolveLink?.value;
    const gen = ++linkGen;
    if (!link || !fn) {
      linkedResolved.value = undefined;
      return;
    }
    if (entered.value === null) {
      linkedResolved.value = null;
      return;
    }
    const resolved = await fn(link).catch(() => null);
    if (resolved) buildCraftNodeTree(resolved);
    // A newer run wins; a slow earlier resolve must not overwrite it.
    if (gen === linkGen) linkedResolved.value = resolved;
  });

  const linkedNodeMap = computed(() => {
    const m = new Map<string, CraftNode>();
    const walk = (n: CraftNode) => {
      m.set(n.uuid, n);
      Object.values(n.slots || {}).forEach((children) => children.forEach(walk));
    };
    if (linkedResolved.value) walk(linkedResolved.value);
    return m;
  });

  return { linkVisible, linkedResolved, linkedNodeMap };
};
