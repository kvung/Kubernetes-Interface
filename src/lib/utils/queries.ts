import { untrack } from "svelte";

export function startQueries<T extends object>(queries: T): T {
  untrack(() => {
    for (const query of Object.values(queries) as Array<{ current?: unknown }>) {
      void query?.current;
    }
  });

  return queries;
}
