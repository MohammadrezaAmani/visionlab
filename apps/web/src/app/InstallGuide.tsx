import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from '@/template/shadcn/dialog';
import { Button } from '@/template/ui/Button';
import { rtl, type Locale } from '@/i18n/registry';
import { preferencesCopy } from './preferences-copy';
export function InstallGuide({
  open,
  onOpenChange,
  language,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  language: Locale;
}) {
  const { t } = useTranslation(),
    copy = preferencesCopy(language);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir={rtl(language) ? 'rtl' : 'ltr'}
        showCloseButton={false}
        className="vision-install-dialog"
      >
        <img
          src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
          width={72}
          height={72}
          alt=""
        />
        <DialogTitle>{t('install')}</DialogTitle>
        <DialogDescription>{copy.iosInstall}</DialogDescription>
        <DialogClose asChild>
          <Button>{t('close')}</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
