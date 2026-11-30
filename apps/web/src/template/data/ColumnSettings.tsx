import { useId, useState } from 'react';
import { Dialog as Sheet } from 'radix-ui';
import {
  ArrowDown,
  ArrowUp,
  Columns3,
  GripVertical,
  Layers3,
  Search,
  X,
} from 'lucide-react';
import type { Column } from '@tanstack/react-table';
import { Button } from '@/template/ui/Button';
import { Checkbox } from '@/template/ui/checkbox';
import { Input } from '@/template/ui/Input';
import { DirectionProvider } from '@/template/shadcn/direction';
import { SelectField } from '../ui/SelectField';

export function ColumnSettings<T>({
  columns,
  label,
  locale,
  dir,
  allowGrouping,
  onMove,
  onReorder,
  onReset,
}: {
  columns: Column<T, unknown>[];
  label: (id: string) => string;
  locale: string;
  dir: 'rtl' | 'ltr';
  allowGrouping: boolean;
  onMove: (id: string, delta: number) => void;
  onReorder: (source: string, target: string) => void;
  onReset: () => void;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const id = useId();
  const [drag, setDrag] = useState<string | null>(null),
    [over, setOver] = useState<string | null>(null);
  const visibleCount = columns.filter((c) => c.getIsVisible()).length;
  const number = new Intl.NumberFormat(locale);
  const shown = columns.filter((c) =>
    label(c.id)
      .toLocaleLowerCase(locale)
      .includes(search.trim().toLocaleLowerCase(locale)),
  );
  return (
    <DirectionProvider dir={dir}>
      <Sheet.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setSearch('');
        }}
      >
        <Sheet.Trigger asChild>
          <Button
            type="button"
            variant="outline"
            className="tpl-column-trigger"
          >
            <Columns3 size={16} />
            {t('ستون‌ها', 'Columns')}
          </Button>
        </Sheet.Trigger>
        <Sheet.Portal>
          <Sheet.Overlay className="tpl-filter-overlay" />
          <Sheet.Content
            dir={dir}
            className="tpl-filter-drawer tpl-column-drawer"
          >
            <header className="tpl-filter-header">
              <div>
                <Sheet.Title>
                  {t('مدیریت ستون‌ها', 'Manage columns')}
                </Sheet.Title>
                <Sheet.Description>
                  {t(
                    'نمایش، ترتیب و ثابت‌سازی ستون‌ها؛ تغییرات بلافاصله اعمال می‌شوند.',
                    'Visibility, order and pinning; changes apply immediately.',
                  )}
                </Sheet.Description>
              </div>
              <Sheet.Close asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t('بستن', 'Close')}
                >
                  <X size={18} />
                </Button>
              </Sheet.Close>
            </header>
            <div className="tpl-filter-body tpl-column-body">
              <div className="tpl-search tpl-column-search">
                <Search size={16} />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('جست‌وجوی ستون…', 'Find a column…')}
                  aria-label={t('جست‌وجوی ستون', 'Search columns')}
                />
              </div>
              <div className="tpl-column-head" aria-hidden="true">
                <span>{t('نمایش ستون', 'Visible column')}</span>
                <span>{t('ترتیب', 'Order')}</span>
                <span>{t('ثابت‌سازی', 'Pin')}</span>
                {allowGrouping && <span>{t('گروه', 'Group')}</span>}
              </div>
              <div className="tpl-column-list" data-grouping={allowGrouping}>
                {shown.map((column) => {
                  const name = label(column.id),
                    index = columns.findIndex((c) => c.id === column.id);
                  const checkboxId = `${id}-${index}`;
                  const cannotHide =
                    !column.getCanHide() ||
                    (column.getIsVisible() && visibleCount === 1);
                  const grouped = column.getIsGrouped();
                  return (
                    <div
                      className="tpl-column-item"
                      key={column.id}
                      data-visible={column.getIsVisible()}
                      data-drop={over === column.id && drag !== column.id}
                      onDragOver={(e) => {
                        if (drag && drag !== column.id) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          setOver(column.id);
                        }
                      }}
                      onDrop={(e) => {
                        if (!drag) return;
                        e.preventDefault();
                        onReorder(drag, column.id);
                        setDrag(null);
                        setOver(null);
                      }}
                    >
                      <label htmlFor={checkboxId} className="tpl-column-name">
                        <span
                          className="tpl-column-grip"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', column.id);
                            e.dataTransfer.effectAllowed = 'move';
                            setDrag(column.id);
                          }}
                          onDragEnd={() => {
                            setDrag(null);
                            setOver(null);
                          }}
                          title={t('برای جابه‌جایی بکشید', 'Drag to reorder')}
                        >
                          <GripVertical size={15} />
                        </span>
                        <Checkbox
                          id={checkboxId}
                          checked={column.getIsVisible()}
                          disabled={cannotHide}
                          onCheckedChange={(next) =>
                            column.toggleVisibility(next === true)
                          }
                        />
                        <bdi>{name}</bdi>
                      </label>
                      <div className="tpl-column-order">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={index === 0}
                          onClick={() => onMove(column.id, -1)}
                          aria-label={`${t('انتقال به بالا', 'Move earlier')}: ${name}`}
                          title={t('بالا', 'Earlier')}
                        >
                          <ArrowUp size={15} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={index === columns.length - 1}
                          onClick={() => onMove(column.id, 1)}
                          aria-label={`${t('انتقال به پایین', 'Move later')}: ${name}`}
                          title={t('پایین', 'Later')}
                        >
                          <ArrowDown size={15} />
                        </Button>
                      </div>
                      <SelectField
                        className="tpl-column-pin"
                        label={`${t('ثابت‌سازی', 'Pin')}: ${name}`}
                        dir={dir}
                        disabled={!column.getCanPin()}
                        value={column.getIsPinned() || ''}
                        onChange={(value) =>
                          column.pin(
                            value === 'left'
                              ? 'left'
                              : value === 'right'
                                ? 'right'
                                : false,
                          )
                        }
                        options={[
                          { value: '', label: t('آزاد', 'None') },
                          { value: 'left', label: t('ابتدا', 'Start') },
                          { value: 'right', label: t('انتها', 'End') },
                        ]}
                      />
                      {allowGrouping && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="tpl-column-group"
                          disabled={!column.getCanGroup()}
                          aria-pressed={grouped}
                          aria-label={`${t('گروه‌بندی', 'Group')}: ${name}`}
                          title={
                            grouped
                              ? t('حذف گروه‌بندی', 'Ungroup')
                              : t('گروه‌بندی', 'Group')
                          }
                          onClick={() => column.toggleGrouping()}
                        >
                          <Layers3 size={17} />
                        </Button>
                      )}
                    </div>
                  );
                })}
                {!shown.length && (
                  <p className="tpl-filter-muted">
                    {t('ستونی یافت نشد.', 'No columns found.')}
                  </p>
                )}
              </div>
              <p className="tpl-column-hint">
                {t(
                  'ثابت‌سازی در نمای جدولی اثر دارد. ترتیب و نمایش ستون‌ها در نمای کارت نیز اعمال می‌شوند.',
                  'Pinning affects table view. Column order and visibility also apply to cards.',
                )}
              </p>
            </div>
            <footer className="tpl-filter-footer">
              <div className="tpl-filter-footer-info">
                <span>
                  {number.format(visibleCount)} /{' '}
                  {number.format(columns.length)}{' '}
                  {t('ستون قابل مشاهده', 'visible columns')}
                </span>
              </div>
              <div className="tpl-filter-actions">
                <Sheet.Close asChild>
                  <Button type="button">{t('انجام شد', 'Done')}</Button>
                </Sheet.Close>
                <Button type="button" variant="outline" onClick={onReset}>
                  {t('بازنشانی', 'Reset')}
                </Button>
              </div>
            </footer>
          </Sheet.Content>
        </Sheet.Portal>
      </Sheet.Root>
    </DirectionProvider>
  );
}
