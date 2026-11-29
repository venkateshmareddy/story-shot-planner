"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type InvalidField = { id: string; name: string };
type InvalidFieldRegistry = { add: (field: InvalidField) => void; remove: (id: string) => void };

export const InvalidFieldsContext = createContext<InvalidFieldRegistry | null>(null);

/** Edits that can't be saved yet (e.g. an empty shot length); exporting waits until they are fixed. */
export function useInvalidFields(): { fields: readonly InvalidField[]; registry: InvalidFieldRegistry } {
  const [fields, setFields] = useState<readonly InvalidField[]>([]);
  const registry = useMemo<InvalidFieldRegistry>(
    () => ({
      add: (field) => setFields((current) => [...current.filter((item) => item.id !== field.id), field]),
      remove: (id) => setFields((current) => (current.some((item) => item.id === id) ? current.filter((item) => item.id !== id) : current)),
    }),
    [],
  );
  return { fields, registry };
}

export function useReportInvalidField(id: string, name: string, invalid: boolean): void {
  const registry = useContext(InvalidFieldsContext);
  useEffect(() => {
    if (!invalid || !registry) return;
    registry.add({ id, name });
    return () => registry.remove(id);
  }, [registry, id, name, invalid]);
}

export function exportBlock(fields: readonly InvalidField[]): { fieldId: string; message: string } | null {
  const first = fields[0];
  return first ? { fieldId: first.id, message: `Enter a length for ${first.name} (1 or more) before you download.` } : null;
}
