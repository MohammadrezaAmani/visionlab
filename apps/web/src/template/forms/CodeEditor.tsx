import { useCallback, useMemo, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { ChangeSet } from '@codemirror/state';
import { json, jsonParseLinter } from '@codemirror/lang-json';
import { javascript } from '@codemirror/lang-javascript';
import { sql } from '@codemirror/lang-sql';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { xml } from '@codemirror/lang-xml';
import { yaml } from '@codemirror/lang-yaml';
import { python } from '@codemirror/lang-python';
import { markdown } from '@codemirror/lang-markdown';
import { StreamLanguage } from '@codemirror/language';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import {
  SearchQuery,
  setSearchQuery,
  findNext,
  findPrevious,
  replaceAll,
  replaceNext,
} from '@codemirror/search';
import {
  linter,
  lintGutter,
  forEachDiagnostic,
  type Diagnostic,
} from '@codemirror/lint';
import {
  unifiedMergeView,
  getOriginalDoc,
  originalDocChangeEffect,
  getChunks,
  goToNextChunk,
  goToPreviousChunk,
} from '@codemirror/merge';
import { Textarea } from '../ui/Textarea';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Checkbox } from '../ui/checkbox';
import { SelectField } from '../ui/SelectField';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/template/shadcn/dialog';
import './rich-editor.css';
export const codeLanguages = [
  'text',
  'json',
  'javascript',
  'typescript',
  'sql',
  'html',
  'css',
  'xml',
  'yaml',
  'python',
  'markdown',
  'shell',
] as const;
export type CodeLanguage = (typeof codeLanguages)[number];
const theme = EditorView.theme({
  '&': { backgroundColor: 'var(--surface-2)', color: 'var(--text)' },
  '.cm-content': { fontFamily: 'monospace', caretColor: 'var(--text)' },
  '.cm-gutters': {
    backgroundColor: 'var(--surface)',
    color: 'var(--muted)',
    borderRight: '1px solid var(--border)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-activeLine': {
    backgroundColor: 'color-mix(in srgb,var(--accent) 8%,transparent)',
  },
  '.cm-activeLineGutter': { backgroundColor: 'var(--surface-2)' },
  '.cm-selectionBackground': {
    backgroundColor:
      'color-mix(in srgb,var(--accent) 25%,transparent) !important',
  },
});
export default function CodeEditor({
  value,
  onChange,
  locale = 'en',
  language,
  disabled,
  id,
  sqlSchema,
}: {
  value: string;
  onChange: (v: string) => void;
  locale?: string;
  language?: CodeLanguage;
  disabled?: boolean;
  id?: string;
  sqlSchema?: Record<string, string[]>;
}) {
  const [selected, setSelected] = useState<CodeLanguage>('text'),
    mode = language ?? selected,
    [error, setError] = useState(''),
    t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [wrap, setWrap] = useState(true),
    [lines, setLines] = useState(true),
    [fontSize, setFontSize] = useState('14');
  const [searchOpen, setSearchOpen] = useState(false),
    [find, setFind] = useState(''),
    [replacement, setReplacement] = useState(''),
    [caseSensitive, setCaseSensitive] = useState(false),
    [matchStatus, setMatchStatus] = useState('');
  const [regex, setRegex] = useState(false),
    [wholeWord, setWholeWord] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false),
    [diagnostics, setDiagnostics] = useState<
      (Diagnostic & { from: number; to: number })[]
    >([]);
  const [compareOpen, setCompareOpen] = useState(false),
    [baselineDraft, setBaselineDraft] = useState(''),
    [baseline, setBaseline] = useState<string | null>(null);
  const view = useRef<EditorView | null>(null);
  const initialValue = useRef(value);
  const collectDiagnostics = useCallback((editor: EditorView) => {
    const next: (Diagnostic & { from: number; to: number })[] = [];
    forEachDiagnostic(editor.state, (diagnostic, from, to) =>
      next.push({ ...diagnostic, from, to }),
    );
    setDiagnostics((old) =>
      old.length === next.length &&
      old.every((d, i) => {
        const n = next[i]!;
        return (
          d.from === n.from &&
          d.to === n.to &&
          d.message === n.message &&
          d.severity === n.severity
        );
      })
        ? old
        : next,
    );
  }, []);
  function syncBaseline(editor: EditorView, next: string) {
    if (!getChunks(editor.state)) return;
    const original = getOriginalDoc(editor.state);
    if (original.toString() === next) return;
    const changes = ChangeSet.of(
      { from: 0, to: original.length, insert: next },
      original.length,
    );
    editor.dispatch({
      effects: originalDocChangeEffect(editor.state, changes),
    });
  }
  function applyComparison() {
    const editor = view.current;
    if (editor && baseline !== null) syncBaseline(editor, baselineDraft);
    setBaseline(baselineDraft);
    setCompareOpen(false);
  }
  function jumpToDiagnostic(d: Diagnostic) {
    const editor = view.current;
    if (!editor) return;
    const from = Math.max(0, Math.min(d.from, editor.state.doc.length)),
      to = Math.max(from, Math.min(d.to, editor.state.doc.length));
    editor.dispatch({
      selection: { anchor: from, head: to },
      effects: EditorView.scrollIntoView(from, { y: 'center' }),
    });
    editor.focus();
  }

  const comparisonActive = baseline !== null;
  const comparisonExtension = useMemo(
    () =>
      comparisonActive
        ? [
            unifiedMergeView({
              original: baseline ?? '',
              mergeControls: false,
              highlightChanges: true,
              gutter: true,
            }),
          ]
        : [],
    [comparisonActive],
  );
  const extensions = useMemo(() => {
    const languageExtensions =
      mode === 'json'
        ? [json(), linter(jsonParseLinter()), lintGutter()]
        : mode === 'javascript' || mode === 'typescript'
          ? [javascript({ typescript: mode === 'typescript', jsx: true })]
          : mode === 'sql'
            ? [sql({ schema: sqlSchema })]
            : mode === 'html'
              ? [html()]
              : mode === 'css'
                ? [css()]
                : mode === 'xml'
                  ? [xml()]
                  : mode === 'yaml'
                    ? [yaml()]
                    : mode === 'python'
                      ? [python()]
                      : mode === 'markdown'
                        ? [markdown()]
                        : mode === 'shell'
                          ? [StreamLanguage.define(shell)]
                          : [];
    return [
      theme,
      EditorView.theme({ '&': { fontSize: `${fontSize}px` } }),
      ...(wrap ? [EditorView.lineWrapping] : []),
      EditorView.contentAttributes.of({
        'aria-label': locale.startsWith('fa') ? 'ویرایشگر کد' : 'Code editor',
        ...(id ? { id } : {}),
      }),
      keymap.of([
        {
          key: 'Mod-f',
          run: () => {
            setSearchOpen(true);
            return true;
          },
        },
      ]),
      ...languageExtensions,
      EditorView.updateListener.of((update) => collectDiagnostics(update.view)),
      ...comparisonExtension,
    ];
  }, [
    mode,
    locale,
    id,
    sqlSchema,
    wrap,
    fontSize,
    comparisonExtension,
    collectDiagnostics,
  ]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  function format() {
    try {
      onChange(JSON.stringify(JSON.parse(value), null, 2));
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  function search(action: 'next' | 'previous' | 'replace' | 'all') {
    const editor = view.current;
    if (
      !editor ||
      !find ||
      (disabled && (action === 'replace' || action === 'all'))
    )
      return;
    const query = new SearchQuery({
      search: find,
      replace: replacement,
      caseSensitive,
      literal: !regex,
      regexp: regex,
      wholeWord,
    });
    if (!query.valid) {
      setMatchStatus(t('عبارت جستجو معتبر نیست', 'Invalid search'));
      return;
    }
    editor.dispatch({ effects: setSearchQuery.of(query) });
    const command =
      action === 'next'
        ? findNext
        : action === 'previous'
          ? findPrevious
          : action === 'replace'
            ? replaceNext
            : replaceAll;
    setMatchStatus(
      command(editor)
        ? t('انجام شد', 'Done')
        : t('تطابقی یافت نشد', 'No match'),
    );
  }
  return (
    <div className="tpl-code-editor">
      <div className="tpl-row">
        {!language && (
          <SelectField
            label={t('زبان', 'Language')}
            value={mode}
            options={codeLanguages.map((v) => ({ value: v, label: v }))}
            onChange={(v) => setSelected(v as CodeLanguage)}
          />
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!value}
          onClick={() => void copy()}
        >
          {t('کپی', 'Copy')}
        </Button>
        {mode === 'json' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || !value}
            onClick={format}
          >
            {t('قالب‌بندی', 'Format')}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={searchOpen}
          onClick={() => setSearchOpen((v) => !v)}
        >
          {t('جستجو و جایگزینی', 'Find & replace')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={diagnosticsOpen}
          onClick={() => setDiagnosticsOpen((v) => !v)}
        >
          {t('خطاها', 'Diagnostics')} ({diagnostics.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setBaselineDraft(baseline ?? initialValue.current);
            setCompareOpen(true);
          }}
        >
          {t('مقایسه نسخه‌ها', 'Compare versions')}
        </Button>
        {baseline !== null && (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (view.current) goToPreviousChunk(view.current);
              }}
            >
              {t('تغییر قبلی', 'Previous change')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (view.current) goToNextChunk(view.current);
              }}
            >
              {t('تغییر بعدی', 'Next change')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setBaseline(null)}
            >
              {t('پایان مقایسه', 'Exit comparison')}
            </Button>
          </>
        )}
        <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
          <DialogContent className="tpl-select-dialog">
            <DialogTitle>{t('نسخه مبنا', 'Comparison baseline')}</DialogTitle>
            <DialogDescription>
              {t(
                'متن مبنا را وارد کنید. تغییرات روی نسخه فعلی نمایش داده می‌شوند و خودکار اعمال نمی‌شوند.',
                'Enter the baseline. Differences appear in the current document without applying changes automatically.',
              )}
            </DialogDescription>
            <Textarea
              dir="ltr"
              rows={10}
              value={baselineDraft}
              aria-label={t('نسخه مبنا', 'Comparison baseline')}
              onChange={(e) => setBaselineDraft(e.target.value)}
            />
            <div className="tpl-row">
              <Button
                type="button"
                variant="outline"
                onClick={() => setBaselineDraft(initialValue.current)}
              >
                {t('نسخه اولیه', 'Initial version')}
              </Button>
              <Button type="button" onClick={applyComparison}>
                {t('مقایسه', 'Compare')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        <Dialog>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" size="sm">
              {t('تنظیمات ویرایشگر', 'Editor settings')}
            </Button>
          </DialogTrigger>
          <DialogContent className="tpl-select-dialog">
            <DialogTitle>
              {t('تنظیمات ویرایشگر', 'Editor settings')}
            </DialogTitle>
            <DialogDescription>
              {t('نمایش کد را تنظیم کنید', 'Adjust code display')}
            </DialogDescription>
            <label className="tpl-row">
              <Checkbox
                checked={wrap}
                onCheckedChange={(v) => setWrap(v === true)}
              />
              {t('شکستن خط', 'Wrap lines')}
            </label>
            <label className="tpl-row">
              <Checkbox
                checked={lines}
                onCheckedChange={(v) => setLines(v === true)}
              />
              {t('شماره خطوط', 'Line numbers')}
            </label>
            <SelectField
              label={t('اندازه متن', 'Font size')}
              value={fontSize}
              onChange={setFontSize}
              options={['12', '14', '16', '18', '20'].map((value) => ({
                value,
                label: `${value}px`,
              }))}
            />
          </DialogContent>
        </Dialog>
        <small>
          {new Intl.NumberFormat(locale).format(value.split('\n').length)}{' '}
          {t('خط', 'lines')}
        </small>
      </div>
      {searchOpen && (
        <section className="ds-code-search">
          <div className="tpl-two">
            <Input
              autoFocus
              value={find}
              onChange={(e) => setFind(e.target.value)}
              aria-label={t('جستجو', 'Find')}
              placeholder={t('جستجو', 'Find')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  search(e.shiftKey ? 'previous' : 'next');
                }
              }}
            />
            {!disabled && (
              <Input
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                aria-label={t('جایگزین', 'Replace with')}
                placeholder={t('جایگزین', 'Replace with')}
              />
            )}
          </div>
          <div className="tpl-row">
            <label className="tpl-row">
              <Checkbox
                checked={caseSensitive}
                onCheckedChange={(v) => setCaseSensitive(v === true)}
              />
              {t('حساس به حروف', 'Match case')}
            </label>
            <label className="tpl-row">
              <Checkbox
                checked={wholeWord}
                onCheckedChange={(v) => setWholeWord(v === true)}
              />
              {t('کلمه کامل', 'Whole word')}
            </label>
            <label className="tpl-row">
              <Checkbox
                checked={regex}
                onCheckedChange={(v) => {
                  setRegex(v === true);
                  setMatchStatus('');
                }}
              />
              {t('عبارت منظم', 'Regular expression')}
            </label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!find}
              onClick={() => search('previous')}
            >
              {t('قبلی', 'Previous')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!find}
              onClick={() => search('next')}
            >
              {t('بعدی', 'Next')}
            </Button>
            {!disabled && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!find}
                  onClick={() => search('replace')}
                >
                  {t('جایگزینی', 'Replace')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!find}
                  onClick={() => search('all')}
                >
                  {t('جایگزینی همه', 'Replace all')}
                </Button>
              </>
            )}
            <small role="status">{matchStatus}</small>
          </div>
        </section>
      )}
      <div dir="ltr" className="tpl-code-surface">
        <CodeMirror
          value={value}
          onChange={onChange}
          onCreateEditor={(editor) => {
            view.current = editor;
            if (baseline !== null) syncBaseline(editor, baseline);
            collectDiagnostics(editor);
          }}
          minHeight="180px"
          maxHeight="480px"
          editable={!disabled}
          readOnly={!!disabled}
          extensions={extensions}
          basicSetup={{
            lineNumbers: lines,
            foldGutter: true,
            highlightActiveLine: true,
            autocompletion: true,
            bracketMatching: true,
            closeBrackets: true,
            searchKeymap: false,
          }}
          theme="none"
        />
      </div>
      {diagnosticsOpen && (
        <section
          className="ds-code-diagnostics"
          aria-label={t('خطاها', 'Diagnostics')}
        >
          <div className="tpl-row">
            <strong>{t('خطاها و هشدارها', 'Errors and warnings')}</strong>
            <small>
              {mode === 'json'
                ? t('اعتبارسنجی نحو JSON', 'JSON syntax validation')
                : t(
                    'این زبان اعتبارسنج اختصاصی ندارد.',
                    'No dedicated linter for this language.',
                  )}
            </small>
          </div>
          {diagnostics.length ? (
            diagnostics.map((d, i) => (
              <Button
                type="button"
                variant="ghost"
                key={`${d.from}:${d.to}:${i}`}
                onClick={() => jumpToDiagnostic(d)}
              >
                <span
                  className="ds-diagnostic-severity"
                  data-severity={d.severity}
                >
                  {d.severity}
                </span>
                <span>{d.message}</span>
                <small dir="ltr">{d.from}</small>
              </Button>
            ))
          ) : (
            <p role="status">
              {t('خطایی گزارش نشده است.', 'No diagnostics reported.')}
            </p>
          )}
        </section>
      )}
      {error && (
        <small role="alert" className="tpl-error">
          {error}
        </small>
      )}
    </div>
  );
}
