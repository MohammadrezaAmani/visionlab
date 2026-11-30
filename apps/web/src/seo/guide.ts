import type { Locale, Tool, DetectorTool } from './content.ts';
import { rows } from '../i18n/base-translations.ts';
import { baseLocales } from '../i18n/pack.ts';
import { photoGuide } from './photo-content.ts';
// Real task guidance, shared by the build-time HTML and interactive tool.
export type Guide = {
  heading: string;
  questions: readonly (readonly [string, string])[];
};
const baseGuide: Record<
  (typeof baseLocales)[number],
  Record<DetectorTool, Guide>
> = {
  en: {
    'object-detection': {
      heading: 'Online Object Detection',
      questions: [
        [
          'What can the object detector recognize?',
          'The available general-purpose models recognize supported COCO categories, including people, cars, bicycles, dogs, cats and household objects. They do not identify arbitrary custom categories.',
        ],
        [
          'Can I detect objects in a video or live camera?',
          'Yes. Choose a video or allow access to your camera. Analysis samples frames, and tracking associates detections across consecutive frames. It may assign a new ID after an object disappears.',
        ],
        [
          'How can I improve detection accuracy?',
          'Use a sharp image with sufficient lighting. For small objects, try the detailed image scan. Lower confidence can reveal missed objects but may increase false detections. Review the boxes before using the exported data.',
        ],
        [
          'Does this upload my photos?',
          'The models and application files are downloaded, but the selected images and video frames are analyzed locally in your browser. Saved detection history stays in browser storage.',
        ],
      ],
    },
    'object-counter': {
      heading: 'Online Object Counter',
      questions: [
        [
          'How do I count objects in a picture?',
          'Choose a photo, analyze it and inspect the numbered boxes and category totals. You can filter the results to a supported category such as sheep, cars or sports balls.',
        ],
        [
          'Can I count small or crowded objects?',
          'Try the detailed scan for small objects. Overlapping image regions can improve recall, but partially visible objects and duplicate detections can still affect the count. Verify the result before using it for inventory or measurements.',
        ],
        [
          'Does video counting count the same object twice?',
          'The current-frame count describes that frame only. The tracking history associates detections over time; an object that leaves and returns may receive a different ID. Neither number is a guaranteed count of unique physical objects.',
        ],
        [
          'Can I download the object count?',
          'Yes. Export the detections and counts as JSON or CSV, or download an annotated PNG of the analyzed frame. No account is required to run the tool.',
        ],
      ],
    },
  },
  fa: {
    'object-detection': {
      heading: 'تشخیص آنلاین اشیا',
      questions: [
        [
          'چه اشیایی قابل تشخیص هستند؟',
          'مدل‌های عمومی کلاس‌های پشتیبانی‌شده COCO مانند انسان، خودرو، دوچرخه، سگ، گربه و وسایل خانه را تشخیص می‌دهند؛ کلاس‌های دلخواه را نه.',
        ],
        [
          'آیا ویدئو و دوربین پشتیبانی می‌شوند؟',
          'بله. ویدئو یا دوربین را انتخاب کنید. تحلیل روی فریم‌های نمونه انجام می‌شود و ردیابی تشخیص‌ها را میان فریم‌ها مرتبط می‌کند. پس از ناپدید شدن ممکن است شناسه تغییر کند.',
        ],
        [
          'چطور دقت را بهتر کنم؟',
          'از عکس واضح و نور کافی استفاده کنید. برای اشیای کوچک تحلیل دقیق‌تر را امتحان کنید. کاهش آستانه می‌تواند هم تشخیص‌های جاافتاده و هم خطاها را افزایش دهد. کادرها را بررسی کنید.',
        ],
        [
          'آیا عکس من آپلود می‌شود؟',
          'مدل‌ها و فایل‌های برنامه دانلود می‌شوند اما عکس و فریم‌ها در مرورگر پردازش می‌شوند. تاریخچه ذخیره‌شده محلی است.',
        ],
      ],
    },
    'object-counter': {
      heading: 'شمارش آنلاین اشیا',
      questions: [
        [
          'چطور اشیای داخل عکس را بشمارم؟',
          'عکس را انتخاب و تحلیل کنید؛ کادرهای شماره‌دار و تعداد هر کلاس را ببینید. می‌توانید کلاس پشتیبانی‌شده مانند گوسفند، خودرو یا توپ ورزشی را انتخاب کنید.',
        ],
        [
          'آیا اشیای کوچک و پرتعداد شمرده می‌شوند؟',
          'تحلیل دقیق‌تر را امتحان کنید. هم‌پوشانی نواحی می‌تواند به یافتن اشیای کوچک کمک کند، اما اشیای ناقص یا تکراری بر تعداد اثر می‌گذارند. نتیجه را پیش از استفاده بررسی کنید.',
        ],
        [
          'آیا شمارش ویدئو اشیای یکتا را نشان می‌دهد؟',
          'شمارش فریم فقط همان فریم را توصیف می‌کند. تاریخچه ردیابی مشاهدات را مرتبط می‌کند، اما شیء بازگشته ممکن است شناسه تازه بگیرد.',
        ],
        [
          'آیا خروجی قابل دانلود است؟',
          'بله؛ داده‌ها را در JSON یا CSV و تصویر نشانه‌گذاری‌شده را در PNG دریافت کنید. اجرای ابزار به حساب کاربری نیاز ندارد.',
        ],
      ],
    },
  },
  ar: {
    'object-detection': {
      heading: 'كشف الأجسام عبر الإنترنت',
      questions: [
        [
          'ما الأجسام التي يمكن كشفها؟',
          'تتعرف النماذج العامة على فئات COCO المدعومة مثل الأشخاص والسيارات والدراجات والقطط والكلاب والأدوات المنزلية، وليس الفئات المخصصة العشوائية.',
        ],
        [
          'هل يدعم الفيديو والكاميرا؟',
          'نعم. اختر فيديو أو اسمح بالكاميرا. يحلل التطبيق إطارات مختارة ويربط الكشف بينها؛ قد يتغير المعرّف بعد اختفاء الجسم.',
        ],
        [
          'كيف أحسّن الدقة؟',
          'استخدم صورة واضحة وإضاءة جيدة وجرّب المسح التفصيلي للأجسام الصغيرة. خفض الثقة قد يزيد الكشف الخاطئ؛ راجع المربعات.',
        ],
        [
          'هل تُرفع صوري؟',
          'تُنزّل النماذج وملفات التطبيق، لكن الصور والإطارات تُحلّل محلياً في المتصفح ويُحفظ السجل محلياً.',
        ],
      ],
    },
    'object-counter': {
      heading: 'عدّ الأجسام عبر الإنترنت',
      questions: [
        [
          'كيف أعدّ الأجسام في صورة؟',
          'اختر صورة وحلّلها وراجع المربعات المرقمة والأعداد حسب الفئة. يمكنك تحديد فئة مدعومة مثل الأغنام أو السيارات أو الكرات الرياضية.',
        ],
        [
          'هل يمكن عدّ الأجسام الصغيرة؟',
          'جرّب المسح التفصيلي. تساعد المناطق المتداخلة في العثور على الأجسام الصغيرة، لكن قد تظهر أجسام مكررة أو ناقصة. تحقق من النتيجة.',
        ],
        [
          'هل عدد الفيديو يمثل أجساماً فريدة؟',
          'عدد الإطار يخص ذلك الإطار فقط. يربط التتبع المشاهدات معاً، لكن الجسم الذي يعود قد يحصل على معرّف جديد.',
        ],
        [
          'هل يمكن تنزيل النتائج؟',
          'نعم، صدّر JSON أو CSV أو صورة PNG مشروحة. لا يلزم إنشاء حساب لتشغيل الأداة.',
        ],
      ],
    },
  },
  tr: {
    'object-detection': {
      heading: 'Çevrimiçi nesne algılama',
      questions: [
        [
          'Hangi nesneler algılanabilir?',
          'Genel modeller insan, araba, bisiklet, kedi, köpek ve ev eşyaları gibi desteklenen COCO sınıflarını tanır; rastgele özel sınıfları tanımaz.',
        ],
        [
          'Video ve kamera destekleniyor mu?',
          'Evet. Video veya kamera seçin. Uygulama örnek kareleri analiz eder ve algılamaları takip eder; nesne kaybolduktan sonra kimliği değişebilir.',
        ],
        [
          'Doğruluğu nasıl artırabilirim?',
          'Net ve iyi aydınlatılmış bir görüntü kullanın. Küçük nesneler için ayrıntılı taramayı deneyin. Düşük güven eşiği hatalı algılamaları artırabilir.',
        ],
        [
          'Fotoğraflarım yükleniyor mu?',
          'Model ve uygulama dosyaları indirilir ancak görüntüler tarayıcıda yerel olarak işlenir. Kayıtlı geçmiş yerel depolamada kalır.',
        ],
      ],
    },
    'object-counter': {
      heading: 'Çevrimiçi nesne sayacı',
      questions: [
        [
          'Fotoğraftaki nesneleri nasıl sayabilirim?',
          'Fotoğrafı seçin, analiz edin ve numaralı kutularla sınıf toplamlarını kontrol edin. Koyun, araba veya spor topu gibi desteklenen bir sınıfı filtreleyebilirsiniz.',
        ],
        [
          'Küçük ve kalabalık nesneler sayılabilir mi?',
          'Ayrıntılı taramayı deneyin. Örtüşen bölgeler küçük nesneleri bulmaya yardımcı olabilir; eksik veya tekrarlanan algılamalar sayıyı etkileyebilir. Sonucu kontrol edin.',
        ],
        [
          'Video sayımı benzersiz nesneleri mi gösterir?',
          'Kare sayısı yalnızca o kareyi gösterir. Takip gözlemleri ilişkilendirir ancak geri dönen bir nesne yeni kimlik alabilir.',
        ],
        [
          'Sonuçları indirebilir miyim?',
          'Evet. JSON, CSV veya işaretlenmiş PNG olarak dışa aktarabilirsiniz. Hesap gerekmez.',
        ],
      ],
    },
  },
  ru: {
    'object-detection': {
      heading: 'Обнаружение объектов онлайн',
      questions: [
        [
          'Какие объекты распознаются?',
          'Модели распознают поддерживаемые классы COCO, включая людей, автомобили, велосипеды, кошек, собак и бытовые предметы, но не произвольные пользовательские классы.',
        ],
        [
          'Поддерживаются ли видео и камера?',
          'Да. Выберите видео или разрешите доступ к камере. Анализируются отдельные кадры, а трекер связывает обнаружения; после исчезновения объекта его идентификатор может измениться.',
        ],
        [
          'Как повысить точность?',
          'Используйте чёткое изображение с хорошим освещением. Для мелких объектов попробуйте подробное сканирование. Снижение порога может увеличить ложные срабатывания.',
        ],
        [
          'Отправляются ли мои фотографии?',
          'Модели и файлы приложения загружаются по сети, но изображения анализируются локально в браузере. Сохранённая история остаётся на устройстве.',
        ],
      ],
    },
    'object-counter': {
      heading: 'Подсчёт объектов онлайн',
      questions: [
        [
          'Как посчитать объекты на фото?',
          'Выберите фотографию, запустите анализ и проверьте пронумерованные рамки и итоги по классам. Можно выбрать поддерживаемый класс, например овец, автомобили или спортивные мячи.',
        ],
        [
          'Можно ли посчитать мелкие объекты?',
          'Попробуйте подробное сканирование. Перекрывающиеся области помогают находить мелкие объекты, но пропуски и повторные обнаружения могут влиять на итог. Проверьте результат.',
        ],
        [
          'Показывает ли видео число уникальных объектов?',
          'Число в кадре относится только к этому кадру. Трекинг связывает наблюдения, но вернувшийся объект может получить новый идентификатор.',
        ],
        [
          'Можно ли скачать результаты?',
          'Да. Доступен экспорт JSON, CSV и PNG с разметкой. Для запуска инструмента аккаунт не требуется.',
        ],
      ],
    },
  },
};
export const guide: Partial<Record<Locale, Record<Tool, Guide>>> =
  Object.fromEntries(
    baseLocales.map((locale, i) => [
      locale,
      {
        ...baseGuide[locale],
        'photo-organizer': photoGuide(
          locale,
          Object.fromEntries(
            Object.entries(rows).map(([key, values]) => [key, values[i]!]),
          ),
        ),
      },
    ]),
  );
export const questionsHeading: Partial<Record<Locale, string>> = {
  en: 'Frequently asked questions',
  fa: 'سؤالات متداول',
  ar: 'الأسئلة الشائعة',
  tr: 'Sık sorulan sorular',
  ru: 'Частые вопросы',
};

export function toolGuide(locale: Locale) {
  const value = guide[locale];
  if (!value) throw new Error(`Locale not loaded: ${locale}`);
  return value;
}
export function faqHeading(locale: Locale) {
  const value = questionsHeading[locale];
  if (!value) throw new Error(`Locale not loaded: ${locale}`);
  return value;
}
