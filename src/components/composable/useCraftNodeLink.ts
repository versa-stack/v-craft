import {
  computed,
  inject,
  provide,
  ref,
  watchEffect,
  type ComputedRef,
  type Ref,
} from "vue";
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
  const ownLinkKey = computed(() =>
    craftNode.value.link ? JSON.stringify(craftNode.value.link) : undefined,
  );
  const linkIsCircular = computed(
    () => !!ownLinkKey.value && !!ancestorLinks?.value.has(ownLinkKey.value),
  );
  provide(
    "vCraftLinkChain",
    computed(() => {
      const chain = new Set(ancestorLinks?.value ?? []);
      if (ownLinkKey.value) chain.add(ownLinkKey.value);
      return chain;
    }),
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
    if (linkIsCircular.value) {
      linkedResolved.value = null;
      return;
    }
    const resolved = await fn(link).catch(() => null);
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
