import type { Plugin } from 'vite';
import { fileURLToPath } from 'node:url';

/** Resolve the optional exporter before Rollup discovers its dynamic dependencies. */
export function visionFeatureAliases(full: boolean) {
  return full
    ? []
    : [
        {
          find: /^@\/template\/data\/xlsx-export-profile$/,
          replacement: fileURLToPath(
            new URL(
              './src/template/data/xlsx-export-disabled.ts',
              import.meta.url,
            ),
          ),
        },
      ];
}

/** Check every emitted JS chunk, including lazy chunks, not just the initial page graph. */
export function excludedVisionModule(id: string): boolean {
  const path = id.replaceAll('\\', '/').split('?')[0] ?? '';
  return (
    /(?:^|\/)(?:exceljs|react-easy-crop)\//i.test(path) ||
    /\/src\/template\/data\/(?:read-import|xml-import|ImportSourceDialog|workbook-io|Workbook|Spreadsheet|xlsx-export-profile)\.[cm]?[jt]sx?$/i.test(
      path,
    ) ||
    /\/src\/template\/forms\/ImageEditor\.[cm]?[jt]sx?$/i.test(path)
  );
}
export function visionLeanBuildPlugin(): Plugin {
  let full = false;
  return {
    name: 'visionlab-lean-build',
    apply: 'build',
    configResolved(config) {
      full = config.env.VITE_TEMPLATE_FULL_FEATURES === '1';
    },
    generateBundle(_options, bundle) {
      if (full) return;
      const unexpected: string[] = [];
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const [id, info] of Object.entries(chunk.modules)) {
          if (info.renderedLength > 0 && excludedVisionModule(id))
            unexpected.push(`${chunk.fileName}: ${id}`);
        }
        if (
          /(?:^|\/)(?:exceljs(?:\.min)?|xml-import|ImageEditor|ImportSourceDialog|Workbook|Spreadsheet)-[^/]+\.js$/i.test(
            chunk.fileName,
          )
        )
          unexpected.push(chunk.fileName);
      }
      if (unexpected.length)
        this.error(
          `Unused template feature leaked into VisionLab build:\n${unexpected.join('\n')}`,
        );
    },
  };
}
