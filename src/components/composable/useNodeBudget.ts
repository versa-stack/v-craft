import { computed, inject, onScopeDispose, provide, type InjectionKey } from "vue";
import {
  computeSlotChildren,
  MAX_PAGE_NODES,
  type ComputedDataNode,
  type CraftNode,
  type CraftNodeBudget,
  type CraftNodeDatasource,
} from "@versa-stack/craft-core";

type LiveBudget = CraftNodeBudget & { give: (count: number) => void };

/**
 * Counts the nodes a page holds now: Vue mounts and drops parts of a page
 * without rendering it again, so a node gives its place back when it goes.
 */
const createLiveBudget = (): LiveBudget => {
  let left = MAX_PAGE_NODES;
  let told = false;
  return {
    take: (count = 1) => {
      const granted = Math.min(count, left);
      left -= granted;
      if (granted < count && !told) {
        told = true;
        console.error(`The page has more than ${MAX_PAGE_NODES} nodes; the rest was left out.`);
      }
      return granted;
    },
    give: (count) => {
      left += count;
    },
  };
};

const key: InjectionKey<LiveBudget> = Symbol("vCraftNodeBudget");

/** One budget for one page. */
export const provideNodeBudget = () => provide(key, createLiveBudget());

/**
 * Takes a node from the page's budget; a data row was taken by its slot already.
 * `rows` gives the data rows of each slot and must be called from setup.
 */
export const useNodeBudget = (row: boolean) => {
  const budget = inject(key, undefined) ?? createLiveBudget();
  provide(key, budget);

  const taken = row ? 0 : budget.take();
  let held = 0;
  onScopeDispose(() => budget.give(taken + held));

  const rows = (
    data: () => CraftNodeDatasource | null | undefined,
    slots: () => Record<string, CraftNode[]>,
  ) =>
    computed(() => {
      const source = data();
      budget.give(held);
      held = 0;
      const counted: CraftNodeBudget = {
        take: (count) => {
          const granted = budget.take(count);
          held += granted;
          return granted;
        },
      };
      return Object.fromEntries(
        Object.entries(slots()).map(([name, children]) => [
          name,
          computeSlotChildren(source, children, name, counted),
        ]),
      ) as Record<string, ComputedDataNode[]>;
    });

  return { granted: row || taken === 1, rows };
};
