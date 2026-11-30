import type { Locale } from '../i18n/registry.ts';
import type { Copy } from './content.ts';
import type { Guide } from './guide.ts';

// Localized copy describes the existing photo workflow, not future features.
const descriptions: Record<Locale, string> = {
  en: 'Organize photos from a folder and its subfolders with local AI. Search suggested tags, find duplicates and export categorized copies.',
  fa: 'عکس‌های یک پوشه و زیرپوشه‌های آن را با هوش مصنوعی محلی دسته‌بندی کنید. تگ‌های پیشنهادی را جست‌وجو کنید، تصاویر تکراری را بیابید و نسخه‌های دسته‌بندی‌شده را خروجی بگیرید.',
  ar: 'نظّم صور المجلد ومجلداته الفرعية بالذكاء الاصطناعي المحلي. ابحث في الوسوم المقترحة واعثر على النسخ المكررة وصدّر نسخاً مصنفة.',
  tr: 'Klasör ve alt klasörlerdeki fotoğrafları yerel yapay zekâ ile düzenleyin. Önerilen etiketleri arayın, kopyaları bulun ve düzenlenmiş kopyaları dışa aktarın.',
  ru: 'Организуйте фотографии из папки и вложенных папок с помощью локального ИИ. Ищите по предложенным тегам, находите дубликаты и экспортируйте упорядоченные копии.',
  de: 'Organisieren Sie Fotos aus Ordnern und Unterordnern mit lokaler KI. Suchen Sie nach vorgeschlagenen Tags, finden Sie Duplikate und exportieren Sie sortierte Kopien.',
  fr: 'Organisez les photos d’un dossier et de ses sous-dossiers avec une IA locale. Recherchez les tags proposés, trouvez les doublons et exportez des copies classées.',
  es: 'Organiza fotos de una carpeta y sus subcarpetas con IA local. Busca etiquetas sugeridas, encuentra duplicados y exporta copias clasificadas.',
  pt: 'Organize fotos de uma pasta e suas subpastas com IA local. Pesquise etiquetas sugeridas, encontre duplicatas e exporte cópias organizadas.',
  it: 'Organizza le foto di una cartella e delle sue sottocartelle con IA locale. Cerca i tag suggeriti, trova i duplicati ed esporta copie ordinate.',
  nl: 'Orden foto’s uit een map en submappen met lokale AI. Zoek op voorgestelde tags, vind duplicaten en exporteer geordende kopieën.',
  sv: 'Organisera foton i en mapp och dess undermappar med lokal AI. Sök bland föreslagna taggar, hitta dubbletter och exportera sorterade kopior.',
  da: 'Organisér fotos i en mappe og dens undermapper med lokal AI. Søg i foreslåede tags, find dubletter og eksportér sorterede kopier.',
  nb: 'Organiser bilder i en mappe og undermapper med lokal KI. Søk etter foreslåtte emneknagger, finn duplikater og eksporter sorterte kopier.',
  fi: 'Järjestä kansion ja alikansioiden kuvat paikallisella tekoälyllä. Hae ehdotetuilla tunnisteilla, etsi kaksoiskappaleet ja vie järjestetyt kopiot.',
  pl: 'Uporządkuj zdjęcia z folderu i podfolderów za pomocą lokalnej AI. Wyszukuj sugerowane tagi, znajdź duplikaty i eksportuj uporządkowane kopie.',
  cs: 'Uspořádejte fotografie ze složky a podsložek pomocí místní AI. Vyhledávejte navržené štítky, najděte duplicity a exportujte seřazené kopie.',
  ro: 'Organizează fotografiile dintr-un dosar și subdosarele sale cu IA locală. Caută etichete sugerate, găsește duplicate și exportă copii organizate.',
  uk: 'Упорядковуйте фотографії з папки та вкладених папок за допомогою локального ШІ. Шукайте за запропонованими тегами, знаходьте дублікати й експортуйте впорядковані копії.',
  el: 'Οργανώστε φωτογραφίες από έναν φάκελο και τους υποφακέλους του με τοπική ΤΝ. Αναζητήστε προτεινόμενες ετικέτες, βρείτε διπλότυπα και εξαγάγετε ταξινομημένα αντίγραφα.',
  he: 'ארגנו תמונות מתיקייה ומתיקיות המשנה שלה באמצעות בינה מלאכותית מקומית. חפשו תגיות מוצעות, מצאו כפילויות וייצאו עותקים מסודרים.',
  ja: 'フォルダーとサブフォルダー内の写真を端末上のAIで整理します。候補タグを検索し、重複画像を見つけ、分類したコピーを出力できます。',
  ko: '폴더와 하위 폴더의 사진을 기기 내 AI로 정리하세요. 추천 태그를 검색하고 중복 사진을 찾아 분류된 복사본을 내보낼 수 있습니다.',
  'zh-Hans':
    '使用本地 AI 整理文件夹及子文件夹中的照片，搜索建议标签、查找重复照片并导出分类后的副本。',
  'zh-Hant':
    '使用本機 AI 整理資料夾及子資料夾中的照片，搜尋建議標籤、找出重複照片並匯出分類後的副本。',
  hi: 'स्थानीय AI से फ़ोल्डर और उसके उपफ़ोल्डर की तस्वीरें व्यवस्थित करें। सुझाए गए टैग खोजें, डुप्लिकेट पहचानें और वर्गीकृत प्रतियाँ निर्यात करें।',
  id: 'Atur foto dari folder dan subfolder dengan AI lokal. Cari tag yang disarankan, temukan duplikat, dan ekspor salinan yang telah dikelompokkan.',
  vi: 'Sắp xếp ảnh trong thư mục và thư mục con bằng AI cục bộ. Tìm theo thẻ gợi ý, phát hiện ảnh trùng lặp và xuất bản sao đã phân loại.',
  ckb: 'وێنەکانی بوخچە و بوخچە لاوەکییەکان بە زیرەکی دەستکردی ناوخۆیی ڕێک بخە. بە تاگە پێشنیارکراوەکان بگەڕێ، دووبارەکان بدۆزەوە و کۆپی پۆلێنکراوەکان هەناردە بکە.',
  ku: 'Wêneyên peldank û binpeldankan bi AI ya herêmî rêk bixe. Li etîketên pêşniyarkirî bigere, kopiyên dubare bibîne û kopiyên rêzkirî derxe.',
};
export function photoContent(locale: Locale, t: Record<string, string>): Copy {
  const description = descriptions[locale];
  return {
    title: t.photoOrganizer!,
    heading: t.photoOrganizer!,
    description,
    body: `${description} ${t.photoPrivacy!}`,
    steps: [
      t.chooseFolder!,
      t.photoNewScan!,
      t.photoSearch!,
      t.photoCopySorted!,
    ],
  };
}
export function photoGuide(locale: Locale, t: Record<string, string>): Guide {
  return {
    heading: t.photoOrganizer!,
    questions: [
      [t.photoLibrary!, descriptions[locale]],
      [t.photoGroups!, `${t.photoGroupConsent!}. ${t.photoPrivacy!}`],
    ],
  };
}
