import { defineComponent, onErrorCaptured } from "vue";

/** A component that fails costs its own node only: the error stops at the node that renders it. */
export const useNodeBoundary = () => {
  onErrorCaptured((error) => {
    console.error("A node failed to render:", error);
    return false;
  });
};

/** The same for a render function, which has no node component of its own. */
export const NodeBoundary = defineComponent({
  name: "CraftNodeBoundary",
  setup(_, { slots }) {
    useNodeBoundary();
    return () => slots.default?.();
  },
});
