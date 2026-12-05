import cameraBack from './assets/camera/dc-s5-back.webp';
import { useI18n } from './i18n';

export default function MobileButtonGuide() {
  const { t } = useI18n();
  const keys = [
    { label: t('guide.keyPlay'), x: '11.94%', y: '35.86%' },
    { label: t('guide.keyAfon'), x: '77.04%', y: '31.82%' },
  ];
  const steps = ['guide.f0.t', 'mobile.camera.holdPower', 'mobile.camera.releaseCable'];

  return <div className="white-card button-demo">
    <div className="guide-stage">
      <div className="guide-photo">
        <img src={cameraBack} width="1080" height="792" alt="LUMIX DC-S5" />
        {keys.map(key => <span key={key.label} className="guide-ring" aria-hidden="true"
          style={{ left: key.x, top: key.y }}><span className="guide-label">{key.label}</span></span>)}
      </div>
    </div>
    <ol className="camera-steps">
      {steps.map(step => <li key={step}>{t(step)}</li>)}
    </ol>
  </div>;
}
