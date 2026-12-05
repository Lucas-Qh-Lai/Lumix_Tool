import { useEffect, useState } from 'react';
import { PauseOutlined, PlayCircleOutlined } from '@ant-design/icons';
import cameraBack from '../assets/camera/dc-s5-back.webp';
import { useI18n } from '../i18n';

const instructions = ['f0', 'f1', 'f2'];
const switches = [
  { key: 'guide.keyPlay', left: '11.94%', top: '35.86%' },
  { key: 'guide.keyAfon', left: '77.04%', top: '31.82%' },
];

export default function CameraButtonGuide({ active, children }) {
  const { t } = useI18n();
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!active || !playing) return;
    const timer = window.setTimeout(() => {
      if (stage === instructions.length - 1) setPlaying(false);
      else setStage(stage + 1);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [active, playing, stage]);

  function togglePlayback() {
    if (!playing && stage === instructions.length - 1) setStage(0);
    setPlaying(current => !current);
  }

  return <section className="camera-instructions" aria-labelledby="camera-gesture-heading">
    <div className="camera-instructions__copy">
      <h3 id="camera-gesture-heading">{t('desktop.connect.start')}</h3>
      <ol className="camera-instructions__list">
        {instructions.map((key, index) => <li key={key} aria-current={stage === index ? 'step' : undefined}>
          <strong>{t('guide.' + key + '.t')}</strong>
          {index === 0 && <p>{t('guide.f0.d')}</p>}
        </li>)}
      </ol>
      {children}
    </div>
    <figure className="camera-instructions__figure" data-stage={stage} data-playing={playing && active}>
      <div className="camera-instructions__surface">
        <div className="camera-instructions__photo">
          <img src={cameraBack} alt={t('desktop.connect.buttonAlt')} width="1080" height="792" />
          {switches.map(button => <span className="camera-instructions__ring" key={button.key}
            style={{ left: button.left, top: button.top }} aria-hidden="true"><span>{t(button.key)}</span></span>)}
        </div>
      </div>
      <figcaption>
        <span>{stage === 2 ? 'ON' : 'OFF'}</span>
        <button className="camera-instructions__play" type="button" onClick={togglePlayback}>
          {playing ? <PauseOutlined /> : <PlayCircleOutlined />}
          {t(playing ? 'desktop.connect.pause' : stage === 1 ? 'desktop.connect.resume' : 'desktop.connect.demo')}
        </button>
      </figcaption>
    </figure>
  </section>;
}
