import { toolContent, route, scopedPath, tools, publicUrl } from './content.ts';

export function robotsText(base: string, site?: string) {
  const url = publicUrl(site, base);
  return `User-agent: *\nAllow: /\n${url ? `Sitemap: ${new URL('sitemap.xml', url).href}\n` : ''}`;
}

/** Human-readable resource index. No invented API, agent or MCP endpoint. */
export function llmsText(base: string, site?: string) {
  const url = publicUrl(site, base);
  const href = (path: string) =>
    url ? new URL(path.slice(1), url).href : scopedPath(base, path);
  return `# VisionLab\n\n> Free browser-based object detection, counting and photo organization. Selected media is processed on the device. Results are estimates, not guaranteed counts.\n\n## Tools\n\n${tools.map((p) => `- [${toolContent('en')[p].title}](${href(route('en', p))}): ${toolContent('en')[p].description}`).join('\n')}\n\n## Privacy\n\n- [Privacy policy](${href(route('en', 'privacy'))}): Local processing, history storage and network requests.\n`;
}

type DiscoveryResponse = { status: number; type: string; body: string };
const plain = 'text/plain; charset=utf-8';
const missing: DiscoveryResponse = {
  status: 404,
  type: plain,
  body: 'Not found\n',
};
/** Intercept discovery requests before the SPA history fallback returns HTML. */
export function discoveryResponse(
  path: string,
  base: string,
  site: string | undefined,
  development: boolean,
): DiscoveryResponse | undefined {
  const scoped = path.startsWith(base) ? '/' + path.slice(base.length) : path;
  if (
    ['/.well-known/ai-catalog.json', '/.well-known/ard.json'].includes(scoped)
  )
    return missing;
  if (path === '/robots.txt' || scoped === '/robots.txt') {
    // A project Pages site cannot publish an origin-wide robots policy. Local dev can.
    if (!development && base !== '/') return missing;
    return { status: 200, type: plain, body: robotsText(base, site) };
  }
  if (path === '/llms.txt' || scoped === '/llms.txt') {
    if (!development && base !== '/' && path === '/llms.txt') return missing;
    return { status: 200, type: plain, body: llmsText(base, site) };
  }
  return undefined;
}
