import { readMatches } from "./readPath";
import { isUnsafePath, setValueByPath } from "./setValueByPath";
import { CraftDataWrapperPropMap, CraftDataPatch } from "./model";
import { CraftNodeDatasource } from "./craftNode";

/** Every match of `path`; undefined where there is no data to read. */
const read = (path: string, data: unknown): any => (data == null ? undefined : readMatches(path, data));

export const mapData = <
  M extends CraftDataWrapperPropMap = CraftDataWrapperPropMap<any, any>,
  D extends CraftNodeDatasource = CraftNodeDatasource,
  P extends CraftDataPatch = CraftDataPatch<any, any>
>(
  data: any,
  mapConfig: M,
  childRef: any
) => {
  const output = {
    type: mapConfig.type,
    item: mapConfig.type === "single" ? {} : undefined,
    list: mapConfig.type === "list" ? [] : undefined,
  } as D;

  const applyPatch = (source: any, patch: P) => {
    let patchSource = source;
    if (patch.patchSource === "value") {
      return patch.value ?? patch.defaultValue ?? null;
    }

    if (patch.patchSource === "child") {
      patchSource = childRef;
    }

    const value = read(patch.fromPath, patchSource);
    return value ?? patch.defaultValue ?? null;
  };

  // A wrong path costs its own value only.
  const attempt = <T>(read: () => T, fallback: T): T => {
    try {
      return read();
    } catch (e) {
      console.error("Data mapping failed:", e);
      return fallback;
    }
  };

  const rootData = attempt(() => read(mapConfig.fromPath, data), [] as any);

  const mapInto = (target: Record<string, unknown>, source: unknown) =>
    (Array.isArray(mapConfig.patches) ? mapConfig.patches : []).forEach((patch) =>
      // Everything that reads the patch is inside: a broken one costs itself only.
      attempt(() => {
        if (isUnsafePath(patch.toPath)) return;
        //@ts-expect-error - patches is narrowed per union member, not through the generic P
        setValueByPath(target, patch.toPath, applyPatch(source, patch));
      }, undefined),
    );

  if (mapConfig.type === "single") {
    mapInto(output.item!, rootData);
  } else if (mapConfig.type === "list") {
    output.list = (Array.isArray(rootData) ? rootData : []).map((item: unknown) => {
      const mappedItem: Record<string, unknown> = {};
      mapInto(mappedItem, item);
      return mappedItem;
    });
  }

  return output;
};
