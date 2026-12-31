import {
  createContext,
  createElement,
  useContext,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  createEditorStore,
  createIndicatorStore,
  type EditorStore,
  type IndicatorStore,
} from "@versa-stack/craft-core";
import type { CraftReactComponent } from "./CraftNodeTree";

/** The craft-core editor store carrying React components in its resolver. */
export type ReactEditorStore = EditorStore<unknown, CraftReactComponent>;

/** The craft-core drop-indicator store, as handed out by {@link useIndicator}. */
export type ReactIndicatorStore = IndicatorStore;

export type CraftEditorProviderProps = {
  /** The editor UI; nothing else is wrapped. */
  children?: ReactNode;
};

const EditorStoreContext = createContext<ReactEditorStore | null>(null);
const IndicatorStoreContext = createContext<ReactIndicatorStore | null>(null);

/**
 * Holds one editor store and one drop-indicator store for the tree below it.
 * Two providers on a page never share state, and because the stores are made
 * per provider instance, two server requests never share one either.
 */
export function CraftEditorProvider({ children }: CraftEditorProviderProps) {
  const [stores] = useState(() => ({
    editor: createEditorStore<unknown, CraftReactComponent>(),
    indicator: createIndicatorStore(),
  }));
  return createElement(
    EditorStoreContext.Provider,
    { value: stores.editor },
    createElement(
      IndicatorStoreContext.Provider,
      { value: stores.indicator },
      children,
    ),
  );
}

type Subscribable = { subscribe: (listener: () => void) => () => void };

// The plain stores mutate in place, so a change counter — bumped by one
// subscription per store — is what tells a fresh notification apart from the
// extra getSnapshot calls React makes on its own.
const storeVersions = new WeakMap<Subscribable, { v: number }>();

const versionOf = (store: Subscribable): { v: number } => {
  const box = storeVersions.get(store);
  if (box) return box;
  const created = { v: 0 };
  storeVersions.set(store, created);
  store.subscribe(() => {
    created.v += 1;
  });
  return created;
};

/**
 * Reads `selector(store)` through `useSyncExternalStore`. The selection is
 * memoized per store change, so a component re-renders only when the selected
 * value changes — and a selector returning a fresh object per call, like
 * `s => s.nodeTree`, still yields a cached snapshot within one change.
 * Without a selector the snapshot is the change counter: the component
 * re-renders on every change and gets the store itself, for its actions.
 */
function useStoreSlice<S extends Subscribable, T>(
  store: S,
  selector: ((store: S) => T) | undefined,
): T | S {
  const box = versionOf(store);
  const instRef = useRef<{
    version: number;
    selector: (store: S) => T;
    value: T;
  } | null>(null);

  const getSnapshot = () => {
    if (selector === undefined) return box.v;
    const inst = instRef.current;
    if (inst !== null && inst.version === box.v && inst.selector === selector) {
      return inst.value;
    }
    const selected = selector(store);
    const value =
      inst !== null && Object.is(inst.value, selected) ? inst.value : selected;
    instRef.current = { version: box.v, selector, value };
    return value;
  };

  const snapshot = useSyncExternalStore(
    store.subscribe,
    getSnapshot,
    getSnapshot,
  );
  return selector === undefined ? store : (snapshot as T);
}

/**
 * The editor store of the nearest {@link CraftEditorProvider}. With a selector
 * the component re-renders only when the selection changes; without one it
 * re-renders on every change and returns the store itself. Actions keep the
 * names craft-core gives them and can be replaced on the store, as in the Vue
 * layer — internal calls reach the replacement.
 */
export function useEditor(): ReactEditorStore;
export function useEditor<T>(selector: (store: ReactEditorStore) => T): T;
export function useEditor<T>(
  selector?: (store: ReactEditorStore) => T,
): T | ReactEditorStore {
  const store = useContext(EditorStoreContext);
  if (store === null) {
    throw new Error("useEditor() needs a <CraftEditorProvider> above it.");
  }
  return useStoreSlice(store, selector);
}

/**
 * The drop-indicator store of the nearest {@link CraftEditorProvider}; the
 * selector and no-selector forms behave like {@link useEditor}'s.
 */
export function useIndicator(): ReactIndicatorStore;
export function useIndicator<T>(
  selector: (store: ReactIndicatorStore) => T,
): T;
export function useIndicator<T>(
  selector?: (store: ReactIndicatorStore) => T,
): T | ReactIndicatorStore {
  const store = useContext(IndicatorStoreContext);
  if (store === null) {
    throw new Error("useIndicator() needs a <CraftEditorProvider> above it.");
  }
  return useStoreSlice(store, selector);
}
