import { computed, Ref, ref } from "vue";
import { CraftNode } from "../../lib/craftNode";
import {
  buildNodeEventHandlers,
  type CraftNodeEventsRuntime,
  type CraftNodeEventsDispatch,
} from "@versa-stack/craft-core";

export type { CraftNodeEventsRuntime, CraftNodeEventsDispatch };

export const useCraftNodeEvents = (
  craftNode: Ref<CraftNode>,
  ctx: Record<string, unknown>,
  runtime: CraftNodeEventsRuntime = {},
) => {
  const busy = ref(false);

  const eventHandlers = computed(() =>
    buildNodeEventHandlers(craftNode.value, ctx, runtime, {
      isBusy: () => busy.value,
      setBusy: (v) => (busy.value = v),
    }),
  );

  const busyAttrs = computed(() => (busy.value ? { "aria-busy": "true" } : {}));

  return { eventHandlers, busy, busyAttrs };
};
