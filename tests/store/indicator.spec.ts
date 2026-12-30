import { beforeEach, describe, expect, it } from "vitest";
import { createApp, defineComponent, nextTick, ref, watchEffect } from "vue";
import { freshStores } from "../helpers";
import { createVCraftIndicatorStore } from "../../src";
import { useIndicator } from "../../src/store/indicator";

describe("useIndicator", () => {
  let stores: ReturnType<typeof freshStores>;
  let indicator: ReturnType<typeof useIndicator>;

  beforeEach(() => {
    stores = freshStores();
    ({ indicator } = stores);
  });

  describe("initial state", () => {
    it("should have default state values", () => {
      expect(indicator.barSize).toBe(2);
      expect(indicator.visible).toBe(false);
      expect(indicator.coordinates).toEqual({ top: 0, left: 0 });
      expect(indicator.dimensions).toEqual({ width: 0, height: 0 });
      expect(indicator.forbidden).toBe(false);
    });
  });

  describe("actions", () => {
    describe("hide", () => {
      it("should hide indicator and reset forbidden state", () => {
        indicator.visible = true;
        indicator.forbidden = true;

        indicator.hide();

        expect(indicator.visible).toBe(false);
        expect(indicator.forbidden).toBe(false);
      });
    });

    describe("show", () => {
      it("should show indicator", () => {
        indicator.visible = false;

        indicator.show();

        expect(indicator.visible).toBe(true);
      });
    });

    describe("setIsForbidden", () => {
      it("should set forbidden state", () => {
        indicator.setIsForbidden(true);
        expect(indicator.forbidden).toBe(true);

        indicator.setIsForbidden(false);
        expect(indicator.forbidden).toBe(false);
      });
    });

    describe("pointBefore", () => {
      it("should set indicator before element", () => {
        const el = document.createElement("div");
        Object.defineProperty(el, "getBoundingClientRect", {
          value: () => ({ top: 100, left: 200, width: 300, height: 400 }),
        });

        indicator.pointBefore(el);

        expect(indicator.visible).toBe(true);
        expect(indicator.coordinates.top).toBe(100);
        expect(indicator.coordinates.left).toBe(200);
        expect(indicator.dimensions.width).toBe(2);
        expect(indicator.dimensions.height).toBe(400);
      });
    });

    describe("pointAfter", () => {
      it("should set indicator after element", () => {
        const el = document.createElement("div");
        Object.defineProperty(el, "getBoundingClientRect", {
          value: () => ({ top: 100, left: 200, width: 300, height: 400 }),
        });

        indicator.pointAfter(el);

        expect(indicator.visible).toBe(true);
        expect(indicator.coordinates.top).toBe(100);
        expect(indicator.coordinates.left).toBe(500);
        expect(indicator.dimensions.width).toBe(2);
        expect(indicator.dimensions.height).toBe(400);
      });
    });

    describe("pointInside", () => {
      it("should set indicator inside element with padding", () => {
        const el = document.createElement("div");
        Object.defineProperty(el, "getBoundingClientRect", {
          value: () => ({ top: 100, left: 200, width: 300, height: 400 }),
        });
        Object.defineProperty(el, "style", {
          value: {
            paddingTop: "10px",
            paddingLeft: "20px",
            paddingRight: "30px",
            paddingBottom: "40px",
          },
        });
        Object.defineProperty(window, "getComputedStyle", {
          value: () => ({
            paddingTop: "10px",
            paddingLeft: "20px",
            paddingRight: "30px",
            paddingBottom: "40px",
          }),
        });

        indicator.pointInside(el);

        expect(indicator.visible).toBe(true);
        expect(indicator.coordinates.top).toBe(490);
        expect(indicator.coordinates.left).toBe(220);
        expect(indicator.dimensions.width).toBe(250);
        expect(indicator.dimensions.height).toBe(2);
      });
    });

    describe("pointInsideTop", () => {
      it("should set indicator at top inside element with padding", () => {
        const el = document.createElement("div");
        Object.defineProperty(el, "getBoundingClientRect", {
          value: () => ({ top: 100, left: 200, width: 300, height: 400 }),
        });
        Object.defineProperty(el, "style", {
          value: {
            paddingTop: "10px",
            paddingLeft: "20px",
            paddingRight: "30px",
            paddingBottom: "40px",
          },
        });
        Object.defineProperty(window, "getComputedStyle", {
          value: () => ({
            paddingTop: "10px",
            paddingLeft: "20px",
            paddingRight: "30px",
            paddingBottom: "40px",
          }),
        });

        indicator.pointInsideTop(el);

        expect(indicator.visible).toBe(true);
        expect(indicator.coordinates.top).toBe(110);
        expect(indicator.coordinates.left).toBe(220);
        expect(indicator.dimensions.width).toBe(250);
        expect(indicator.dimensions.height).toBe(2);
      });
    });
  });

  describe("getters", () => {
    describe("isShown", () => {
      it("should return visible state", () => {
        indicator.visible = true;
        expect(indicator.isShown).toBe(true);

        indicator.visible = false;
        expect(indicator.isShown).toBe(false);
      });
    });

    describe("isForbidden", () => {
      it("should return forbidden state", () => {
        indicator.forbidden = true;
        expect(indicator.isForbidden).toBe(true);

        indicator.forbidden = false;
        expect(indicator.isForbidden).toBe(false);
      });
    });

    describe("position", () => {
      it("should return coordinates", () => {
        indicator.coordinates = { top: 100, left: 200 };
        expect(indicator.position).toEqual({ top: 100, left: 200 });
      });
    });

    describe("size", () => {
      it("should return dimensions", () => {
        indicator.dimensions = { width: 300, height: 400 };
        expect(indicator.size).toEqual({ width: 300, height: 400 });
      });
    });
  });
});

describe("app scoping", () => {
  const mountInApp = () => {
    let store: ReturnType<typeof useIndicator> | undefined;
    const Probe = defineComponent({
      setup: () => {
        store = useIndicator();
        return () => null;
      },
    });
    const app = createApp(Probe);
    app.mount(document.createElement("div"));
    return { app, store: store! };
  };

  it("exports a factory so a subtree can get its own store", () => {
    const own = createVCraftIndicatorStore();
    expect(own.isShown).toBe(false);
    expect(own).not.toBe(createVCraftIndicatorStore());
    expect(own).not.toBe(useIndicator());
  });

  it("never shares one store between two apps", () => {
    const a = mountInApp();
    const b = mountInApp();
    expect(a.store).not.toBe(b.store);
    expect(a.store).not.toBe(useIndicator());
    a.app.unmount();
    b.app.unmount();
  });

  it("finds the app's store inside app.runWithContext", () => {
    const { app, store } = mountInApp();
    expect(app.runWithContext(() => useIndicator())).toBe(store);
    app.unmount();
  });
});

describe("destructured actions", () => {
  it("run against the store and keep its writes reactive", async () => {
    const store = createVCraftIndicatorStore();
    const seen = ref<boolean>();
    watchEffect(() => (seen.value = store.isShown));
    const { show } = store;

    show();
    expect(store.isShown).toBe(true);
    await nextTick();
    expect(seen.value).toBe(true);
  });
});
