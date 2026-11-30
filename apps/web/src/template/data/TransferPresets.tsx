import { useEffect, useState } from 'react';
import { Bookmark, Plus, Trash2 } from 'lucide-react';
import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import { Button } from '../ui/Button';
import { useConfirm } from '../ui/ConfirmProvider';

/** A shared preset manager. A failed read must not silently overwrite saved presets. */
export function TransferPresets<P extends { id: string; name: string }>({
  storageKey,
  decode,
  create,
  apply,
  disabled,
  locale,
  dir,
}: {
  storageKey: string;
  decode: (value: unknown) => P[];
  create: (id: string, name: string) => P;
  apply: (preset: P) => void;
  disabled?: boolean;
  locale: string;
  dir: 'rtl' | 'ltr';
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  const [presets, setPresets] = useState<P[]>([]),
    [selected, setSelected] = useState(''),
    [name, setName] = useState(''),
    [error, setError] = useState(''),
    [ready, setReady] = useState(false);
  const confirm = useConfirm();
  useEffect(() => {
    setReady(false);
    setSelected('');
    setError('');
    try {
      setPresets(decode(JSON.parse(localStorage.getItem(storageKey) ?? '[]')));
      setReady(true);
    } catch (e) {
      setError(String(e));
    }
  }, [storageKey, decode]);
  function store(update: (current: P[]) => P[]) {
    const current = decode(
      JSON.parse(localStorage.getItem(storageKey) ?? '[]'),
    );
    const next = decode(update(current));
    localStorage.setItem(storageKey, JSON.stringify(next));
    setPresets(next);
  }
  function save() {
    try {
      const id = crypto.randomUUID(),
        preset = create(id, name.trim());
      if (!preset.name.trim())
        throw new Error(t('نام قالب الزامی است', 'Template name is required'));
      store((current) => {
        if (current.some((p) => p.name === preset.name))
          throw new Error(
            t('نام قالب تکراری است', 'Template name already exists'),
          );
        return [...current, preset];
      });
      setSelected(id);
      setName('');
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  async function remove() {
    const preset = presets.find((p) => p.id === selected);
    if (
      !preset ||
      !(await confirm({
        title: t('حذف قالب', 'Delete template'),
        description: preset.name,
        destructive: true,
      }))
    )
      return;
    try {
      store((current) => current.filter((p) => p.id !== preset.id));
      setSelected('');
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <section className="tpl-transfer-presets">
      <strong className="tpl-row">
        <Bookmark size={15} />
        {t('قالب‌های ذخیره‌شده', 'Saved templates')}
      </strong>
      <div className="tpl-row">
        <SelectField
          label={t('قالب', 'Template')}
          dir={dir}
          value={selected}
          onChange={setSelected}
          options={presets.map((p) => ({ value: p.id, label: p.name }))}
          disabled={disabled || !ready}
        />
        <Button
          size="sm"
          variant="outline"
          type="button"
          disabled={disabled || !ready || !selected}
          onClick={() => {
            try {
              const preset = presets.find((p) => p.id === selected);
              if (!preset) throw new Error('Template unavailable');
              apply(preset);
              setError('');
            } catch (e) {
              setError(String(e));
            }
          }}
        >
          {t('اعمال', 'Apply')}
        </Button>
        <Button
          size="icon"
          variant="outline"
          type="button"
          aria-label={t('حذف قالب', 'Delete template')}
          disabled={disabled || !ready || !selected}
          onClick={() => void remove()}
        >
          <Trash2 size={15} />
        </Button>
      </div>
      <div className="tpl-row">
        <Input
          value={name}
          disabled={disabled || !ready}
          aria-label={t('نام قالب', 'Template name')}
          placeholder={t('نام قالب جدید', 'New template name')}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !ready || !name.trim()}
          onClick={save}
        >
          <Plus size={15} />
          {t('ذخیره', 'Save')}
        </Button>
      </div>
      {error && (
        <p className="tpl-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
