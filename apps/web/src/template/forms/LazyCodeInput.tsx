import { lazy, Suspense, type ComponentProps } from 'react';
import type Editor from './CodeEditor';
const CodeEditor = lazy(() => import('./CodeEditor'));
export function CodeInput(props: ComponentProps<typeof Editor>) {
  return (
    <Suspense
      fallback={
        <div className="tpl-empty" role="status">
          {props.locale?.startsWith('fa')
            ? 'در حال بارگذاری ویرایشگر…'
            : 'Loading editor…'}
        </div>
      }
    >
      <CodeEditor {...props} />
    </Suspense>
  );
}
