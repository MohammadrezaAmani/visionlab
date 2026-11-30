export const placements = ['top', 'results', 'footer'] as const;
export type Placement = (typeof placements)[number];
export type Sponsor = { title: string; description: string; url: string };
export function readSponsors(
  raw: string | undefined,
): Partial<Record<Placement, Sponsor>> {
  if (!raw) return {};
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new Error('VITE_SPONSORS must be a JSON object');
  const out: Partial<Record<Placement, Sponsor>> = {};
  for (const [key, value] of Object.entries(data)) {
    if (
      !placements.includes(key as Placement) ||
      !value ||
      typeof value !== 'object'
    )
      throw new Error('Invalid sponsorship placement');
    const { title, description, url } = value as Partial<Sponsor>;
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      typeof description !== 'string' ||
      !description.trim() ||
      typeof url !== 'string'
    )
      throw new Error('Sponsor requires title, description and URL');
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.username || u.password)
      throw new Error('Sponsor URL must use HTTPS');
    out[key as Placement] = { title, description, url: u.href };
  }
  return out;
}
