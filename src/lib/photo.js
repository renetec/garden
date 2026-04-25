// Resolve a species photo path: absolute URL passes through, otherwise prefix '/'
// for the static asset.
export function photoSrc(p) {
  if (!p) return '';
  if (/^https?:\/\//i.test(p)) return p;
  return '/' + p;
}
