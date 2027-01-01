// setValueByPath.ts

const UNSAFE_PARTS = ['__proto__', 'constructor', 'prototype'];

const pathParts = (path: string) => path.replace(/^\$\.?/, '').split(/\.|\[|\]/).filter(Boolean);

/** True if `setValueByPath` refuses `path`. */
export const isUnsafePath = (path: string): boolean => pathParts(path).some((part) => UNSAFE_PARTS.includes(part));

const hasOwn = (obj: unknown, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);

export function setValueByPath(obj: any, path: string, value: any): void {
  const parts = pathParts(path);
  let current = obj;
  
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    const nextPart = parts[i + 1];
    const isNextPartArrayIndex = /^\d+$/.test(nextPart);

    if (part === '__proto__' || part === 'constructor' || part === 'prototype') {
      throw new Error('Invalid path part: ' + part);
    }

    // Own properties only: an inherited one belongs to every object.
    if (!hasOwn(current, part)) {
      current[part] = isNextPartArrayIndex ? [] : {};
    }

    if (isNextPartArrayIndex) {
      const index = parseInt(nextPart, 10);
      if (!Array.isArray(current[part])) {
        current[part] = [];
      }
      if (current[part].length <= index) {
        current[part][index] = i === parts.length - 2 ? value : {};
      }
      current = current[part][index];
      i++; // Skip the next part as we've already handled it
    } else {
      current = current[part];
    }
  }

  const lastPart = parts[parts.length - 1];
  if (lastPart === '__proto__' || lastPart === 'constructor' || lastPart === 'prototype') {
    throw new Error('Invalid path part: ' + lastPart);
  }
  if (/^\d+$/.test(lastPart)) {
    const index = parseInt(lastPart, 10);
    if (!Array.isArray(current)) {
      current = [];
    }
    current[index] = value;
  } else {
    current[lastPart] = value;
  }
}
