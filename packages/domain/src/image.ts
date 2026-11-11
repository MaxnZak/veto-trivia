/*
 * Card images (SPEC ADM-20). A card's `image` is a path such as
 * "data/images/cardio-0004.png" or "images/cardio-0210-k3.png"; the file is
 * stored and served under its last segment, always as a PNG.
 */

/** A stored image's name: lowercase letters, digits and dashes, ".png". */
export const IMAGE_NAME = /^[a-z0-9][a-z0-9-]{0,80}\.png$/

/** Largest image accepted, in bytes. */
export const IMAGE_MAX_BYTES = 3_000_000

/** The stored name of a card's image path, or null when the path names no usable image. */
export const imageName = (path: string | null | undefined): string | null => {
  const name = path?.split("/").pop()?.toLowerCase() ?? ""
  return IMAGE_NAME.test(name) ? name : null
}

/** Whether these bytes start with the PNG signature. */
export const isPng = (bytes: Uint8Array): boolean => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)
