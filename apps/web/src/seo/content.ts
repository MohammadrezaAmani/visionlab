import { rows } from '../i18n/base-translations.ts';
import { baseLocales } from '../i18n/pack.ts';
import { photoContent } from './photo-content.ts';
import { locales, rtl, type Locale } from '../i18n/registry.ts';
export { locales, rtl, type Locale };
export const detectorTools = ['object-detection', 'object-counter'] as const;
export type DetectorTool = (typeof detectorTools)[number];
export const tools = [...detectorTools, 'photo-organizer'] as const;
export type Tool = (typeof tools)[number];
export type Page = Tool | 'settings' | 'privacy' | '404';
export const route = (l: Locale, p: Page) =>
  `/${l === 'en' ? '' : l + '/'}${p}/`;
export function parseRoute(path: string): { locale: Locale; page: Page } {
  const parts = path.split('/').filter(Boolean);
  if (parts.at(-1) === 'index.html') parts.pop();
  let locale: Locale = 'en';
  if (parts[0] !== 'en' && locales.includes(parts[0] as Locale))
    locale = parts.shift() as Locale;
  const p = parts[0];
  return {
    locale,
    page:
      parts.length === 0 && locale === 'en'
        ? 'object-detection'
        : parts.length === 1 &&
            [...tools, 'settings', 'privacy'].includes(p ?? '')
          ? (p as Page)
          : '404',
  };
}
export function scopedPath(base: string, path: string) {
  return base.replace(/\/$/, '') + path;
}
export function publicUrl(
  raw: string | undefined,
  base: string,
): URL | undefined {
  if (!raw) return undefined;
  const u = new URL(raw);
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== base ||
    !base.endsWith('/')
  )
    throw new Error(
      'VITE_SITE_URL must be the HTTPS Pages URL, including the exact Vite base and trailing slash',
    );
  return u;
}
export type Copy = {
  title: string;
  description: string;
  heading: string;
  body: string;
  steps: string[];
};
const baseContent = {
  en: {
    'object-detection': {
      title: 'Free Online Object Detection – Detect Objects in Images & Video',
      description:
        'Detect objects in photos, videos or a webcam with AI. See bounding boxes and confidence scores, filter categories and export results. No file upload required.',
      heading: 'Detect objects in images and videos',
      body: 'Find supported objects such as people, animals and vehicles in an image, video or live camera. Review bounding boxes, confidence scores and categories, and export results as JSON, CSV or an annotated PNG. Results are estimates and may miss or misclassify objects.',
      steps: [
        'Choose an image, video or camera.',
        'Analyze the source and adjust confidence or category filters.',
        'Review and export the detections.',
      ],
    },
    'object-counter': {
      title: 'Free Online Object Counter – Count Objects in Photos & Videos',
      description:
        'Count objects in images and video frames with AI. Review totals by category, track objects in video and export results without uploading your files.',
      heading: 'Count objects in a photo or video',
      body: 'Count detected objects by category, inspect numbered boxes and review tracking history for video or camera sources. Small or overlapping objects may be missed or counted twice. Counts are estimates, not guaranteed inventory totals.',
      steps: [
        'Choose an image, video or camera.',
        'Analyze and select the category or confidence level.',
        'Check the count and export the results.',
      ],
    },
  },
  fa: {
    'object-detection': {
      title: 'تشخیص آنلاین اشیا با هوش مصنوعی – رایگان',
      description:
        'تشخیص اشیا در عکس، ویدئو و دوربین با هوش مصنوعی، مشاهده کادرها و اطمینان و دریافت خروجی بدون آپلود فایل.',
      heading: 'تشخیص اشیا در عکس و ویدئو',
      body: 'اشیای پشتیبانی‌شده مانند انسان، حیوان و خودرو را در عکس، ویدئو یا دوربین پیدا کنید. کادر و اطمینان تشخیص را ببینید و خروجی JSON، CSV یا PNG بگیرید. ممکن است بعضی اشیا جا بیفتند یا اشتباه طبقه‌بندی شوند.',
      steps: [
        'عکس، ویدئو یا دوربین را انتخاب کنید.',
        'تحلیل را اجرا و کلاس یا اطمینان را تنظیم کنید.',
        'نتایج را بررسی و دریافت کنید.',
      ],
    },
    'object-counter': {
      title: 'شمارش آنلاین اشیا در عکس و ویدئو – رایگان',
      description:
        'شمارش اشیا در تصویر و فریم‌های ویدئو با هوش مصنوعی، تفکیک کلاس‌ها و مشاهده تاریخچه ردیابی بدون آپلود فایل.',
      heading: 'شمارش اشیا در عکس یا ویدئو',
      body: 'تعداد تشخیص‌ها را بر اساس کلاس ببینید و کادرهای شماره‌دار و تاریخچه ردیابی ویدئو یا دوربین را بررسی کنید. اشیای کوچک یا هم‌پوشان ممکن است جا بیفتند یا تکراری شمرده شوند. تعدادها تخمینی هستند.',
      steps: [
        'عکس، ویدئو یا دوربین را انتخاب کنید.',
        'تحلیل را اجرا و کلاس یا اطمینان را تنظیم کنید.',
        'تعداد را بررسی و خروجی بگیرید.',
      ],
    },
  },
  ar: {
    'object-detection': {
      title: 'كشف الأجسام بالذكاء الاصطناعي عبر الإنترنت مجاناً',
      description:
        'اكتشف الأجسام في الصور والفيديو والكاميرا مع عرض مربعات الكشف ودرجات الثقة وتصدير النتائج دون رفع الملفات.',
      heading: 'كشف الأجسام في الصور والفيديو',
      body: 'اكتشف الأجسام المدعومة مثل الأشخاص والحيوانات والمركبات. راجع مربعات الكشف والثقة وصدّر النتائج بصيغة JSON أو CSV أو PNG. قد يفوت النموذج بعض الأجسام أو يخطئ في تصنيفها.',
      steps: [
        'اختر صورة أو فيديو أو كاميرا.',
        'حلّل المصدر واضبط الفئة أو الثقة.',
        'راجع النتائج وصدّرها.',
      ],
    },
    'object-counter': {
      title: 'عدّ الأجسام في الصور والفيديو عبر الإنترنت مجاناً',
      description:
        'عدّ الأجسام بالذكاء الاصطناعي حسب الفئة وراجع سجل التتبع وصدّر النتائج دون رفع ملفاتك.',
      heading: 'عدّ الأجسام في صورة أو فيديو',
      body: 'راجع العدد حسب الفئة والمربعات المرقمة وسجل التتبع في الفيديو والكاميرا. قد تُفقد الأجسام الصغيرة أو المتداخلة أو تُعدّ مرتين. الأعداد تقديرية.',
      steps: [
        'اختر صورة أو فيديو أو كاميرا.',
        'حلّل المصدر وحدد الفئة أو الثقة.',
        'راجع العدد وصدّر النتائج.',
      ],
    },
  },
  tr: {
    'object-detection': {
      title: 'Ücretsiz Çevrimiçi Nesne Algılama – Fotoğraf ve Video',
      description:
        'Fotoğraf, video veya kamerada yapay zekâ ile nesneleri algılayın. Dosya yüklemeden kutuları, güven puanlarını ve sonuçları inceleyin.',
      heading: 'Fotoğraf ve videoda nesne algılama',
      body: 'İnsan, hayvan ve araç gibi desteklenen nesneleri bulun. Sınırlayıcı kutuları ve güven puanlarını inceleyip JSON, CSV veya PNG olarak dışa aktarın. Model nesneleri kaçırabilir veya yanlış sınıflandırabilir.',
      steps: [
        'Fotoğraf, video veya kamera seçin.',
        'Analiz edin ve kategori ya da güven eşiğini ayarlayın.',
        'Sonuçları inceleyip dışa aktarın.',
      ],
    },
    'object-counter': {
      title: 'Ücretsiz Çevrimiçi Nesne Sayacı – Fotoğraf ve Video',
      description:
        'Yapay zekâ ile görüntü ve video karelerinde nesne sayın, kategori ve takip geçmişini inceleyin. Dosyalarınızı sunucuya yüklemeyin.',
      heading: 'Fotoğraf veya videodaki nesneleri sayın',
      body: 'Kategoriye göre sayıları, numaralı kutuları ve video ya da kamera takip geçmişini inceleyin. Küçük veya üst üste binen nesneler atlanabilir ya da iki kez sayılabilir. Sayılar tahminidir.',
      steps: [
        'Fotoğraf, video veya kamera seçin.',
        'Analiz edin ve kategori ya da güven eşiğini ayarlayın.',
        'Sayıyı kontrol edip sonuçları dışa aktarın.',
      ],
    },
  },
  ru: {
    'object-detection': {
      title: 'Бесплатное онлайн-распознавание объектов на фото и видео',
      description:
        'Находите объекты на фото, видео и с камеры с помощью ИИ. Просматривайте рамки и уверенность, экспортируйте результаты без загрузки файлов на сервер.',
      heading: 'Распознавание объектов на фото и видео',
      body: 'Находите поддерживаемые объекты, например людей, животных и транспорт. Проверяйте рамки и уверенность, сохраняйте JSON, CSV или PNG. Модель может пропускать объекты или ошибаться в классах.',
      steps: [
        'Выберите фото, видео или камеру.',
        'Запустите анализ и настройте класс или порог уверенности.',
        'Проверьте и экспортируйте результаты.',
      ],
    },
    'object-counter': {
      title: 'Бесплатный онлайн-счётчик объектов на фото и видео',
      description:
        'Подсчитывайте объекты на изображениях и кадрах видео с помощью ИИ, просматривайте классы и историю отслеживания без отправки файлов.',
      heading: 'Подсчёт объектов на фото или видео',
      body: 'Просматривайте количество по классам, пронумерованные рамки и историю отслеживания видео или камеры. Мелкие и перекрывающиеся объекты могут быть пропущены или учтены дважды. Количество приблизительное.',
      steps: [
        'Выберите фото, видео или камеру.',
        'Запустите анализ и настройте класс или уверенность.',
        'Проверьте количество и экспортируйте результаты.',
      ],
    },
  },
};
export type PageLabels = {
  how: string;
  related: string;
  language: string;
  ad: string;
  privacy: string;
  privacyBody: string;
  settings: string;
  notFound: string;
};
const baseLabels = {
  en: {
    how: 'How to use',
    related: 'Related tools',
    language: 'Language',
    ad: 'Advertisement',
    privacy: 'Privacy',
    privacyBody:
      'VisionLab processes selected images, videos and camera frames on your device. Camera access requires permission. Detection history and preferences are stored locally in your browser. Models and application assets are downloaded over the network. The hosting provider receives ordinary web requests. External sponsor links open another website; its own privacy policy applies. Clear saved history or browser site data to remove local records.',
    settings: 'Settings',
    notFound: 'Page not found',
  },
  fa: {
    how: 'روش استفاده',
    related: 'ابزارهای مرتبط',
    language: 'زبان',
    ad: 'تبلیغات',
    privacy: 'حریم خصوصی',
    privacyBody:
      'عکس‌ها، ویدئوها و فریم‌های دوربین روی دستگاه شما پردازش می‌شوند. دسترسی دوربین نیازمند اجازه شماست. تاریخچه تشخیص و تنظیمات در مرورگر ذخیره می‌شوند. مدل‌ها و فایل‌های برنامه از شبکه دریافت می‌شوند. میزبان درخواست‌های عادی وب را دریافت می‌کند. لینک حامی مالی به سایت دیگری می‌رود و سیاست حریم خصوصی آن اعمال می‌شود. برای حذف اطلاعات محلی تاریخچه یا داده‌های سایت را پاک کنید.',
    settings: 'تنظیمات',
    notFound: 'صفحه یافت نشد',
  },
  ar: {
    how: 'طريقة الاستخدام',
    related: 'أدوات ذات صلة',
    language: 'اللغة',
    ad: 'إعلان',
    privacy: 'الخصوصية',
    privacyBody:
      'تتم معالجة الصور والفيديو والكاميرا على جهازك. تتطلب الكاميرا إذناً. يُحفظ سجل الكشف والإعدادات محلياً في المتصفح. تُنزّل النماذج وملفات التطبيق عبر الشبكة. يستقبل المضيف طلبات الويب العادية. تفتح روابط الرعاة مواقع أخرى تنطبق عليها سياسات الخصوصية الخاصة بها. امسح السجل أو بيانات الموقع لحذف السجلات المحلية.',
    settings: 'الإعدادات',
    notFound: 'الصفحة غير موجودة',
  },
  tr: {
    how: 'Nasıl kullanılır',
    related: 'İlgili araçlar',
    language: 'Dil',
    ad: 'Reklam',
    privacy: 'Gizlilik',
    privacyBody:
      'Fotoğraf, video ve kamera kareleri cihazınızda işlenir. Kamera izni gerekir. Algılama geçmişi ve tercihler tarayıcıda saklanır. Modeller ve uygulama dosyaları ağdan indirilir. Barındırma hizmeti normal web isteklerini alır. Sponsor bağlantıları başka siteleri açar ve onların gizlilik politikaları geçerlidir. Yerel kayıtları silmek için geçmişi veya site verilerini temizleyin.',
    settings: 'Ayarlar',
    notFound: 'Sayfa bulunamadı',
  },
  ru: {
    how: 'Как пользоваться',
    related: 'Другие инструменты',
    language: 'Язык',
    ad: 'Реклама',
    privacy: 'Конфиденциальность',
    privacyBody:
      'Фото, видео и кадры камеры обрабатываются на вашем устройстве. Для камеры требуется разрешение. История и настройки хранятся в браузере. Модели и файлы приложения загружаются по сети. Хостинг получает обычные веб-запросы. Ссылки спонсоров ведут на другие сайты с их политиками конфиденциальности. Для удаления локальных записей очистите историю или данные сайта.',
    settings: 'Настройки',
    notFound: 'Страница не найдена',
  },
};
// Loaded synchronously by the SEO build, and one locale at a time in the browser.
export const content: Partial<Record<Locale, Record<Tool, Copy>>> =
  Object.fromEntries(
    baseLocales.map((locale, i) => [
      locale,
      {
        ...baseContent[locale],
        'photo-organizer': photoContent(
          locale,
          Object.fromEntries(
            Object.entries(rows).map(([key, values]) => [key, values[i]!]),
          ),
        ),
      },
    ]),
  );
export const labels: Partial<Record<Locale, PageLabels>> = baseLabels;
export function toolContent(locale: Locale) {
  const value = content[locale];
  if (!value) throw new Error(`Locale not loaded: ${locale}`);
  return value;
}
export function pageLabels(locale: Locale) {
  const value = labels[locale];
  if (!value) throw new Error(`Locale not loaded: ${locale}`);
  return value;
}
export function pageCopy(locale: Locale, page: Page) {
  if (page === 'settings' || page === 'privacy' || page === '404') {
    const l = pageLabels(locale);
    const title =
      page === 'settings'
        ? l.settings
        : page === 'privacy'
          ? l.privacy
          : l.notFound;
    return {
      title,
      description: page === 'privacy' ? l.privacyBody : title,
      heading: title,
      body: page === 'privacy' ? l.privacyBody : '',
      steps: [],
    };
  }
  return toolContent(locale)[page];
}
