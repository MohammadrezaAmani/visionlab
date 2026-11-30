import { useState } from 'react';
import {
  CIDRInput,
  IPRangeInput,
  FormattedMACInput,
  MatrixInput,
  VectorInput,
  RationalInput,
  ValidatedTextInput,
  ClipboardInput,
  DimensionInput,
} from './EngineeringInputs';
import { TransferList } from './TransferList';
import type {
  NumberMatrix,
  NumberVector,
  Dimensions,
  Rational,
  IPRange,
} from './engineering-model';
import { Caption, Heading, Surface } from '../ui/Content';
import { Grid } from '../ui/foundation';
export function EngineeringGallery({
  locale,
  disabled,
  invalid,
}: {
  locale: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [cidr, setCIDR] = useState(''),
    [range, setRange] = useState<IPRange>({ start: '', end: '' }),
    [mac, setMac] = useState(''),
    [matrix, setMatrix] = useState<NumberMatrix>([]),
    [vector, setVector] = useState<NumberVector>([]),
    [fraction, setFraction] = useState<Rational>({
      numerator: '',
      denominator: '',
    }),
    [ratio, setRatio] = useState<Rational>({ numerator: '', denominator: '' }),
    [dimensions, setDimensions] = useState<Dimensions>({
      width: null,
      height: null,
      depth: null,
      unit: 'cm',
    }),
    [email, setEmail] = useState(''),
    [url, setURL] = useState(''),
    [clipboard, setClipboard] = useState(''),
    [selection, setSelection] = useState<string[]>([]);
  const shared = { locale, disabled, invalid };
  const options = ['en', 'fa', 'ar', 'tr', 'ru'].map((value) => ({
    value,
    label:
      new Intl.DisplayNames([locale], { type: 'language' }).of(value) ?? value,
  }));
  return (
    <div className="eng-input">
      <Grid minWidth={280}>
        <Surface>
          <Heading level={4}>CIDRInput</Heading>
          <Caption>
            {t(
              'محدوده شبکه و تعداد دقیق آدرس‌ها',
              'Network bounds and exact address count',
            )}
          </Caption>
          <CIDRInput {...shared} value={cidr} onChange={setCIDR} />
        </Surface>
        <Surface>
          <Heading level={4}>IPRangeInput</Heading>
          <IPRangeInput {...shared} value={range} onChange={setRange} />
        </Surface>
        <Surface>
          <Heading level={4}>FormattedMACInput</Heading>
          <FormattedMACInput {...shared} value={mac} onChange={setMac} />
        </Surface>
        <Surface>
          <Heading level={4}>DimensionInput</Heading>
          <DimensionInput
            {...shared}
            value={dimensions}
            onChange={setDimensions}
          />
        </Surface>
        <Surface>
          <Heading level={4}>FractionInput</Heading>
          <RationalInput {...shared} value={fraction} onChange={setFraction} />
        </Surface>
        <Surface>
          <Heading level={4}>RatioInput</Heading>
          <RationalInput {...shared} ratio value={ratio} onChange={setRatio} />
        </Surface>
        <Surface>
          <Heading level={4}>EmailInput</Heading>
          <ValidatedTextInput
            {...shared}
            kind="email"
            value={email}
            onChange={setEmail}
          />
        </Surface>
        <Surface>
          <Heading level={4}>URLInput</Heading>
          <ValidatedTextInput
            {...shared}
            kind="url"
            value={url}
            onChange={setURL}
          />
        </Surface>
        <Surface>
          <Heading level={4}>ClipboardInput</Heading>
          <ClipboardInput
            locale={locale}
            disabled={disabled}
            aria-invalid={invalid}
            aria-label={t('متن کلیپ‌بورد', 'Clipboard text')}
            value={clipboard}
            onChange={setClipboard}
          />
        </Surface>
      </Grid>
      <Surface>
        <Heading level={4}>MatrixInput</Heading>
        <MatrixInput {...shared} value={matrix} onChange={setMatrix} />
      </Surface>
      <Surface>
        <Heading level={4}>VectorInput</Heading>
        <VectorInput {...shared} value={vector} onChange={setVector} />
      </Surface>
      <Surface>
        <Heading level={4}>TransferList</Heading>
        <Caption>
          {t(
            'انتخاب حداکثر سه زبان رابط',
            'Select up to three interface languages',
          )}
        </Caption>
        <TransferList
          {...shared}
          options={options}
          maximum={3}
          value={selection}
          onChange={setSelection}
        />
      </Surface>
    </div>
  );
}
