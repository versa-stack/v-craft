import { createStoreNotifier } from "./notify";

export type IndicatorState = {
  barSize: number;
  visible: boolean;
  coordinates: {
    top: number;
    left: number;
  };
  dimensions: {
    width: number;
    height: number;
  };
  forbidden: boolean;
};

const initialState = (): IndicatorState => ({
  barSize: 2,
  visible: false,
  coordinates: {
    top: 0,
    left: 0,
  },
  dimensions: {
    width: 0,
    height: 0,
  },
  forbidden: false,
});

/** The drop indicator's position state as a plain factory, framework-free. */
export function createIndicatorStore() {
  const { batch, notify, subscribe } = createStoreNotifier();

  const store = {
    ...initialState(),

    $reset() {
      Object.assign(this, initialState());
      notify();
    },

    hide() {
      this.visible = false;
      this.forbidden = false;
      notify();
    },
    show() {
      this.visible = true;
      notify();
    },
    setIsForbidden(isForbidden: boolean) {
      this.forbidden = isForbidden;
      notify();
    },
    pointBefore(element: HTMLElement) {
      this.show();

      const { top, left, height } = element.getBoundingClientRect();

      this.coordinates.top = top;
      this.coordinates.left = left;

      this.dimensions.width = this.barSize;
      this.dimensions.height = height;
      notify();
    },
    pointAfter(element: HTMLElement) {
      this.show();

      const { top, left, width, height } = element.getBoundingClientRect();

      this.coordinates.top = top;
      this.coordinates.left = left + width;

      this.dimensions.width = this.barSize;
      this.dimensions.height = height;
      notify();
    },
    pointInside(element: HTMLElement) {
      this.show();

      const padding = getPadding(element);
      const { top, left, width, height } = element.getBoundingClientRect();

      const paddingLeft = Number.parseInt(padding.paddingLeft);
      const paddingBottom = Number.parseInt(padding.paddingTop);
      const paddingRight = Number.parseInt(padding.paddingRight);

      this.coordinates.top = top + height - paddingBottom;
      this.coordinates.left = left + paddingLeft;

      this.dimensions.width = width - paddingLeft - paddingRight;
      this.dimensions.height = this.barSize;
      notify();
    },
    pointInsideTop(element: HTMLElement) {
      this.show();

      const padding = getPadding(element);
      const { top, left, width } = element.getBoundingClientRect();
      const paddingLeft = Number.parseInt(padding.paddingLeft);
      const paddingTop = Number.parseInt(padding.paddingTop);
      const paddingRight = Number.parseInt(padding.paddingRight);

      this.coordinates.top = top + paddingTop;
      this.coordinates.left = left + paddingLeft;

      this.dimensions.width = width - paddingLeft - paddingRight;
      this.dimensions.height = this.barSize;
      notify();
    },

    get isShown(): boolean {
      return this.visible;
    },
    get isForbidden(): boolean {
      return this.forbidden;
    },
    get position(): { top: number; left: number } {
      return this.coordinates;
    },
    get size(): { width: number; height: number } {
      return this.dimensions;
    },

    /** Fires after any action changed the store. */
    subscribe,
  };

  // Wrap every action so its listeners run once, when the outermost action
  // ends — a point* action calls show() and must not fire it twice.
  for (const key of Object.keys(store)) {
    const desc = Object.getOwnPropertyDescriptor(store, key);
    if (desc && typeof desc.value === "function" && key !== "subscribe") {
      const action = desc.value;
      (store as Record<string, unknown>)[key] = function (
        this: unknown,
        ...args: unknown[]
      ) {
        // A destructured action carries no `this`; fall back to the store so
        // `store.foo = fn` replacements still run through the same object.
        return batch(() => action.apply(this ?? store, args));
      };
    }
  }

  return store;
}

export type IndicatorStore = ReturnType<typeof createIndicatorStore>;

function getPadding(e: HTMLElement) {
  if (!(e instanceof HTMLElement)) {
    return {
      paddingTop: "0",
      paddingLeft: "0",
      paddingRight: "0",
      paddingBottom: "0",
    };
  }
  const { paddingTop, paddingLeft, paddingRight, paddingBottom } =
    getComputedStyle(e);
  const padding = {
    paddingTop,
    paddingLeft,
    paddingRight,
    paddingBottom,
  };

  Object.keys(padding).forEach((key) => {
    padding[key] = parseInt(padding[key].slice(0, -2), 10);
  });

  return padding;
}
