/** Deeply writable copy of a readonly type, used only inside a transition. */
export type Draft<T> = T extends ReadonlyArray<infer A>
  ? Array<Draft<A>>
  : T extends object
    ? { -readonly [K in keyof T]: Draft<T[K]> }
    : T

/** Deep copy through JSON: game state is plain JSON data by design (it is saved after every action). */
export const draftOf = <T>(value: T): Draft<T> => JSON.parse(JSON.stringify(value)) as Draft<T>
