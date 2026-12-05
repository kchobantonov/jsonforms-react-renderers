import cloneDeep from 'lodash/cloneDeep';
import mergeWith from 'lodash/mergeWith';

/** Local arrays and native editor option bags replace global values as units. */
export function mergeRendererOptions<
  T extends Record<string, unknown> = Record<string, any>,
>(...sources: unknown[]): T {
  return mergeWith(
    {},
    ...sources.map((source) => cloneDeep(source)),
    (_previous: unknown, next: unknown, key: string) => {
      if (Array.isArray(next) || key === 'monaco' || key === 'agGridOptions')
        return cloneDeep(next);
      return undefined;
    },
  ) as T;
}
