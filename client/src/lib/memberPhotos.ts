// Member photos are image files bundled with the app (src/images/members/). The database stores
// only the file name (Member.photo), e.g. "earth.jpg".

// Every image in src/images/members/, processed by Vite (hashed file names), keyed by file name.
const photos = import.meta.glob<string>('../images/members/*.{jpg,jpeg,png,webp}', { eager: true, import: 'default' });

/** URL of a member's photo, or null when it isn't set or the file isn't in src/images/members/. */
export function photoUrl(fileName: string | null): string | null {
  if (!fileName) return null;
  return photos[`../images/members/${fileName}`] ?? null;
}
