import { useState } from 'react';
import { useI18n } from '../../i18n';
import CameraMenuScreen from './CameraMenuScreen';

const qualityPages = [
  { title: 'wiz.guide.format', caption: 'wiz.guide.formatHint' },
  { title: 'wiz.guide.quality', caption: 'wiz.guide.qualityHint' },
];

export default function MenuGuideArt({ pages = qualityPages, Screen = CameraMenuScreen }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const page = pages[index];

  return <section className="sd-guide" aria-label={t('wiz.guide.label')}>
    <div className="sd-guide__pages" role="group" aria-label={t('wiz.guide.label')}>
      {pages.map((item, i) => <button type="button" key={item.title} aria-pressed={i === index}
        onClick={() => setIndex(i)}>{i + 1} · {t(item.title)}</button>)}
    </div>
    <figure>
      <Screen key={page.title} index={index} />
      <figcaption aria-live="polite">{t(page.caption)}</figcaption>
    </figure>
  </section>;
}
