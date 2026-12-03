import { useEffect, useRef, useState } from 'react';
import {
  CheckCircleFilled, CloudDownloadOutlined, FolderOpenOutlined, LoadingOutlined,
  SafetyCertificateOutlined, UndoOutlined, UsbOutlined, WarningOutlined,
} from '@ant-design/icons';
import Wizard, { Modal, ResultBar } from '../../components/wizard/Wizard';
import MenuGuideArt from '../../components/wizard/MenuGuideArt';
import { ArtConnect, ArtFinish, ArtFlash, ArtSdCard, ArtUninstall } from '../../components/wizard/Illustrations';
import { useI18n } from '../../i18n';

export default function SdExtensionWizard({
  device,
  checking,
  busy,
  onClose,
  onOpenConnect,
  onRefresh,
  onSetRam,
  onStage,
  onVerify,
  onCancel,
  onCopySd,
  initialStep = 1,
  initialMode = 'install',
  preview = false,
}) {
  const { t } = useI18n();
  const [step, setStep] = useState(initialStep);
  const [mode, setMode] = useState(initialMode);
  const [ack, setAck] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [stageResult, setStageResult] = useState(null);
  const [stageError, setStageError] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const [sdFiles, setSdFiles] = useState(null);
  const [sdState, setSdState] = useState('idle'); // idle | loading | copying | copied | error
  const [sdError, setSdError] = useState('');
  const [reinsertOpen, setReinsertOpen] = useState(false);
  const autoJumped = useRef(false);

  const unlock = device?.unlock || {};
  const connected = !!device?.connected && device?.mode !== 'ptp';
  const supported = !!(unlock.luminolSupported ?? unlock.supported);
  const flashInstalled = !!unlock.permanentLuminol || unlock.pb2State === 'installed_luminol';
  const ramState = unlock.ramLuminolState || (unlock.ramLuminol ? 'staged' : 'stock');
  const ramLoaded = ramState === 'active';
  const ramStaged = ramState === 'staged';
  const activated = flashInstalled || ramLoaded || ramStaged;
  const total = mode === 'uninstall' ? 4 : 5;
  const stageOk = !!stageResult?.ok && (stageResult?.staged || stageResult?.ok === true);
  const staged = !!stageResult?.staged;
  const verified = !!verifyResult?.verified || !!verifyResult?.ok;

  useEffect(() => {
    if (preview || step !== 1 || autoJumped.current) return undefined;
    if (!connected || !supported || activated) return undefined;
    const timer = setTimeout(() => {
      autoJumped.current = true;
      setStep(2);
    }, 1400);
    return () => clearTimeout(timer);
  }, [preview, step, connected, supported, activated]);

  useEffect(() => {
    if (mode === 'uninstall' && step > 4) setStep(4);
  }, [mode, step]);

  async function connect() {
    await onRefresh?.(true);
  }

  async function stage() {
    setStageError('');
    setStageResult(null);
    try {
      const res = await onStage?.({ action: mode });
      if (res && res.ok !== false) setStageResult(res);
      else setStageError(res?.error || t('wiz.failed'));
    } catch (error) {
      setStageError(error?.message || String(error));
    }
  }

  async function verify() {
    setVerifyError('');
    setVerifyResult(null);
    try {
      const res = await onVerify?.({ action: mode });
      setVerifyResult(res || { ok: false, error: t('wiz.failed') });
    } catch (error) {
      setVerifyError(error?.message || String(error));
    }
  }

  async function cancelStaged() {
    try { await onCancel?.(); } catch { /* best effort */ }
    setStageResult(null);
    setStep(1);
  }

  async function copySd() {
    setSdError('');
    setSdState('loading');
    try {
      const files = await loadSdPackage();
      setSdFiles(files);
      setSdState('copying');
      const res = await onCopySd?.(files);
      if (res?.canceled) { setSdState('idle'); return; }
      if (res?.ok) { setSdState('copied'); setReinsertOpen(true); }
      else { setSdState('error'); setSdError(res?.error || t('wiz.s5.copyFailed')); }
    } catch (error) {
      setSdState('error');
      setSdError(error?.message || String(error));
    }
  }

  function back() {
    if (step === 1) { onClose?.(); return; }
    setStep(current => Math.max(1, current - 1));
  }

  function renderStep() {
    if (step === 1) {
      if (!connected && device?.mode === 'ptp') {
        return <StepFrame
          art={<ArtConnect />}
          title={t('wiz.s1.ptpTitle')}
          desc={t('wiz.s1.ptpDesc')}
        >
          <div className="wiz-card">
            <ul className="wiz-list">
              <li><i>1</i>{t('wiz.s1.ptpHint1')}</li>
              <li><i>2</i>{t('wiz.s1.ptpHint2')}</li>
            </ul>
          </div>
          <div className="wiz-foot">
            <button type="button" className="wiz-primary" onClick={onOpenConnect}><UsbOutlined />{t('wiz.s1.openConnect')}</button>
            <button type="button" className="wiz-secondary" onClick={() => onRefresh?.(false)}> {t('wiz.s1.recheck')}</button>
          </div>
        </StepFrame>;
      }
      if (!connected) {
        return <StepFrame
          art={<ArtConnect />}
          title={t('wiz.s1.title')}
          desc={t('wiz.s1.desc')}
        >
          <div className="wiz-card">
            <ul className="wiz-list">
              <li><i>1</i>{t('wiz.s1.hint1')}</li>
              <li><i>2</i>{t('wiz.s1.hint2')}</li>
              <li><i>3</i>{t('wiz.s1.hint3')}</li>
            </ul>
          </div>
          <div className="wiz-foot">
            <button type="button" className="wiz-primary" disabled={checking} onClick={connect}>
              {checking ? <LoadingOutlined spin /> : <UsbOutlined />}{checking ? t('wiz.s1.checking') : t('wiz.s1.connect')}
            </button>
            <button type="button" className="wiz-secondary" onClick={onOpenConnect}>{t('wiz.s1.openConnect')}</button>
          </div>
        </StepFrame>;
      }
      if (!supported) {
        return <StepFrame art={<ArtConnect />} title={t('wiz.s1.unsupportedTitle')} desc={t('wiz.s1.unsupportedDesc')}>
          <ResultBar tone="error" title={t('wiz.s1.unsupportedShort')} icon={<WarningOutlined />}>{unlock.pb2Error || t('wiz.s1.unsupportedBody')}</ResultBar>
          <div className="wiz-foot">
            <button type="button" className="wiz-secondary" onClick={onClose}>{t('wiz.close')}</button>
          </div>
        </StepFrame>;
      }
      if (flashInstalled) {
        return <StepFrame art={<ArtUninstall />} title={t('wiz.s1.flashTitle')} desc={t('wiz.s1.flashDesc')}>
          <div className="wiz-card">
            <div className="wiz-card__head"><strong>{t('wiz.s1.stateTitle')}</strong><span className="wiz-chip is-ok">{t('wiz.s1.stateFlash')}</span></div>
            <div className="wiz-kv">
              <div><span>{t('wiz.s1.entryLabel')}</span><strong>{t('wiz.s1.entryValue')}</strong></div>
              <div><span>{t('wiz.s1.footprintLabel')}</span><strong>2 KiB</strong></div>
            </div>
          </div>
          <p className="wiz-step-desc">{t('wiz.s1.flashUninstallHint')}</p>
          <div className="wiz-foot">
            <button type="button" className="wiz-primary is-danger" onClick={() => { setMode('uninstall'); setStep(2); }}>
              <UndoOutlined />{t('wiz.s1.uninstall')}
            </button>
            <button type="button" className="wiz-secondary" onClick={() => { setMode('install'); setStep(2); }}>
              {t('wiz.s1.reinstall')}
            </button>
          </div>
        </StepFrame>;
      }
      if (ramLoaded || ramStaged) {
        return <StepFrame art={<ArtFlash />} title={t('wiz.s1.ramTitle')} desc={t('wiz.s1.ramDesc')}>
          <div className="wiz-card">
            <div className="wiz-card__head"><strong>{t('wiz.s1.stateTitle')}</strong><span className="wiz-chip is-warn">{ramLoaded ? t('wiz.s1.stateRamActive') : t('wiz.s1.stateRamStaged')}</span></div>
            <p className="wiz-step-desc" style={{ marginTop: 8 }}>{t('wiz.s1.ramHint')}</p>
          </div>
          <div className="wiz-foot">
            <button type="button" className="wiz-primary" onClick={() => { setMode('install'); setStep(2); }}>{t('wiz.s1.upgradeToFlash')}</button>
            <button type="button" className="wiz-secondary" onClick={() => onSetRam?.(false)}>{t('wiz.s1.restoreRam')}</button>
          </div>
        </StepFrame>;
      }
      return <StepFrame art={<ArtConnect />} title={t('wiz.s1.readyTitle')} desc={t('wiz.s1.readyDesc')}>
        <div className="wiz-card">
          <div className="wiz-card__head"><strong>{t('wiz.s1.stateTitle')}</strong><span className="wiz-chip">{t('wiz.s1.stateStock')}</span></div>
          <div className="wiz-chip-row">
            <span className="wiz-chip is-ok"><CheckCircleFilled /> {device?.model || 'DC-S5'}</span>
            <span className="wiz-chip is-ok">{t('wiz.s1.fwOk', { v: device?.body_version || '2.9' })}</span>
            <span className="wiz-chip">{t('wiz.s1.autoNext')}</span>
          </div>
        </div>
        <div className="wiz-foot">
          <button type="button" className="wiz-primary" onClick={() => setStep(2)}>{t('wiz.next')}</button>
        </div>
      </StepFrame>;
    }

    if (step === 2) {
      const uninstall = mode === 'uninstall';
      return <StepFrame
        art={uninstall ? <ArtUninstall /> : <ArtFlash />}
        title={uninstall ? t('wiz.s2.uninstallTitle') : t('wiz.s2.title')}
        desc={uninstall ? t('wiz.s2.uninstallDesc') : t('wiz.s2.desc')}
      >
        <div className="wiz-card">
          <div className="wiz-card__head"><strong>{t('wiz.s2.summary')}</strong><span className={'wiz-chip ' + (uninstall ? 'is-warn' : 'is-ok')}>{uninstall ? t('wiz.s2.chipUninstall') : t('wiz.s2.chipInstall')}</span></div>
          <ul className="wiz-list">
            <li><i>{uninstall ? 'A' : '1'}</i>{uninstall ? t('wiz.s2.uninstallPoint1') : t('wiz.s2.point1')}</li>
            <li><i>{uninstall ? 'B' : '2'}</i>{uninstall ? t('wiz.s2.uninstallPoint2') : t('wiz.s2.point2')}</li>
            <li><i>{uninstall ? 'C' : '3'}</i>{uninstall ? t('wiz.s2.uninstallPoint3') : t('wiz.s2.point3')}</li>
          </ul>
        </div>
        {!staged && <label className="wiz-ack">
          <input type="checkbox" checked={ack} onChange={event => setAck(event.target.checked)} />
          <span>{uninstall ? t('wiz.s2.ackUninstall') : t('wiz.s2.ackInstall')}</span>
        </label>}
        {stageError && <ResultBar tone="error" title={t('wiz.failed')} icon={<WarningOutlined />}>{stageError}</ResultBar>}
        {staged && <ResultBar tone="ok" title={t('wiz.s2.stagedTitle')} icon={<CheckCircleFilled />}>{t('wiz.s2.stagedDesc')}</ResultBar>}
        <div className="wiz-foot">
          {!staged
            ? <button type="button" className="wiz-primary" disabled={!ack || busy} onClick={stage}>
                {busy ? <LoadingOutlined spin /> : <SafetyCertificateOutlined />}
                {busy ? t('wiz.working') : uninstall ? t('wiz.s2.confirmUninstall') : t('wiz.s2.confirm')}
              </button>
            : <button type="button" className="wiz-primary" onClick={() => setStep(3)}>{t('wiz.s2.goTrigger')}</button>}
          {!staged && <button type="button" className="wiz-secondary" onClick={() => setStep(1)}>{t('wiz.prev')}</button>}
        </div>
      </StepFrame>;
    }

    if (step === 3) {
      return <StepFrame
        art={<MenuGuideArt />}
        title={mode === 'uninstall' ? t('wiz.s3.uninstallTitle') : t('wiz.s3.title')}
        desc={t('wiz.s3.desc')}
      >
        <div className="wiz-card">
          <ul className="wiz-list">
            <li><i>1</i>{t('wiz.s3.step1')}</li>
            <li><i>2</i>{t('wiz.s3.step2')}</li>
            <li><i>3</i>{t('wiz.s3.step3')}</li>
          </ul>
          <div className="wiz-tip"><WarningOutlined />{t('wiz.s3.keepUsb')}</div>
        </div>
        {verifyError && <ResultBar tone="error" title={t('wiz.failed')} icon={<WarningOutlined />}>{verifyError}</ResultBar>}
        {verifyResult && (verified
          ? <ResultBar tone="ok" title={t('wiz.s3.verifiedTitle')} icon={<CheckCircleFilled />}>{t('wiz.s3.verifiedDesc')}</ResultBar>
          : <ResultBar tone={verifyResult.notTriggered ? 'warn' : 'error'} title={verifyResult.notTriggered ? t('wiz.s3.notYetTitle') : t('wiz.failed')} icon={<WarningOutlined />}>
              {verifyResult.notTriggered ? t('wiz.s3.notYetDesc') : (verifyResult.error || t('wiz.s3.failedDesc'))}
            </ResultBar>)}
        <div className="wiz-foot">
          {!verified
            ? <button type="button" className="wiz-primary" disabled={busy} onClick={verify}>
                {busy ? <LoadingOutlined spin /> : <CheckCircleFilled />}{busy ? t('wiz.working') : t('wiz.s3.verify')}
              </button>
            : <button type="button" className="wiz-primary" onClick={() => setStep(4)}>{t('wiz.next')}</button>}
          {!verified && <button type="button" className="wiz-secondary" disabled={busy} onClick={cancelStaged}>{t('wiz.s3.cancel')}</button>}
        </div>
      </StepFrame>;
    }

    if (step === 4) {
      return <StepFrame
        art={<ArtFinish />}
        title={t('wiz.s4.title')}
        desc={mode === 'uninstall' ? t('wiz.s4.uninstallDesc') : t('wiz.s4.desc')}
      >
        <div className="wiz-card">
          <ul className="wiz-list">
            <li><i>1</i>{t('wiz.s4.step1')}</li>
            <li><i>2</i>{t('wiz.s4.step2')}</li>
            {mode === 'uninstall'
              ? <li><i>3</i>{t('wiz.s4.uninstallStep3')}</li>
              : <><li><i>3</i>{t('wiz.s4.step3')}</li><li><i>4</i>{t('wiz.s4.step4')}</li></>}
          </ul>
        </div>
        <div className="wiz-foot">
          <button type="button" className="wiz-primary" onClick={() => (mode === 'uninstall' ? onClose?.() : setStep(5))}>{t('wiz.done')}</button>
        </div>
      </StepFrame>;
    }

    return <StepFrame
      art={<ArtSdCard />}
      title={t('wiz.s5.title')}
      desc={t('wiz.s5.desc')}
    >
      <div className="wiz-card">
        <div className="wiz-card__head"><strong>{t('wiz.s5.files')}</strong><span className="wiz-chip is-ok">{t('wiz.s5.optional')}</span></div>
        <div className="wiz-kv">
          <div><span>S5_DK.BIN</span><strong>{t('wiz.s5.fileCore')}</strong></div>
          <div><span>MODS/</span><strong>{t('wiz.s5.fileMods')}</strong></div>
        </div>
        <ul className="wiz-list">
          <li><i>1</i>{t('wiz.s5.step1')}</li>
          <li><i>2</i>{t('wiz.s5.step2')}</li>
          <li><i>3</i>{t('wiz.s5.step3')}</li>
        </ul>
      </div>
      {sdError && <ResultBar tone="error" title={t('wiz.failed')} icon={<WarningOutlined />}>{sdError}</ResultBar>}
      {sdState === 'copied' && <ResultBar tone="ok" title={t('wiz.s5.copiedTitle')} icon={<CheckCircleFilled />}>{t('wiz.s5.copiedDesc')}</ResultBar>}
      <div className="wiz-foot">
        {sdState !== 'copied' && <button type="button" className="wiz-primary" disabled={busy || sdState === 'loading' || sdState === 'copying'} onClick={copySd}>
          {(sdState === 'loading' || sdState === 'copying') ? <LoadingOutlined spin /> : <FolderOpenOutlined />}
          {(sdState === 'loading' || sdState === 'copying') ? t('wiz.s5.copying') : t('wiz.s5.copy')}
        </button>}
        {sdState === 'copied' && <button type="button" className="wiz-primary" onClick={onClose}><CheckCircleFilled />{t('wiz.finish')}</button>}
        <button type="button" className="wiz-secondary" onClick={onClose}>{t('wiz.s5.skip')}</button>
      </div>
      {reinsertOpen && <Modal
        title={t('wiz.s5.reinsertTitle')}
        primary={t('wiz.finish')}
        secondary={t('wiz.s5.reinsertLater')}
        onPrimary={() => { setReinsertOpen(false); onClose?.(); }}
        onSecondary={() => setReinsertOpen(false)}
      >
        <p>{t('wiz.s5.reinsertDesc')}</p>
      </Modal>}
    </StepFrame>;
  }

  return <>
    <Wizard
      title={t('wiz.sdext.title')}
      subtitle={t('wiz.sdext.subtitle')}
      step={Math.min(step, total)}
      total={total}
      onClose={back}
      onHelp={() => setHelpOpen(true)}
      helpLabel={t('wiz.sdext.helpTitle')}
      footer={<>
        {busy && <div className="wiz-tip" role="status"><LoadingOutlined spin />{t('wiz.keepUsb')}</div>}
      </>}
    >
      {renderStep()}
    </Wizard>
    {helpOpen && <Modal
      title={t('wiz.sdext.helpTitle')}
      primary={t('wiz.gotIt')}
      onPrimary={() => setHelpOpen(false)}
      onSecondary={() => setHelpOpen(false)}
    >
      <p>{t('wiz.sdext.helpIntro')}</p>
      <ul className="wiz-list">
        <li><i>1</i>{t('wiz.sdext.help1')}</li>
        <li><i>2</i>{t('wiz.sdext.help2')}</li>
        <li><i>3</i>{t('wiz.sdext.help3')}</li>
      </ul>
    </Modal>}
  </>;
}

function StepFrame({ art, title, desc, children }) {
  return <>
    <div className="wiz-hero">{art}</div>
    <h2 className="wiz-step-title">{title}</h2>
    <p className="wiz-step-desc">{desc}</p>
    {children}
  </>;
}

const SD_FILES = [
  { path: 'S5_DK.BIN', url: './luminol/S5_DK.BIN' },
  { path: 'MODS/LIST.TXT', url: './luminol/MODS/LIST.TXT' },
  { path: 'MODS/lut17.s5p', url: './luminol/MODS/lut17.s5p' },
  { path: 'MODS/v_patch.s5p', url: './luminol/MODS/v_patch.s5p' },
  { path: 'MODS/sfx.s5p', url: './luminol/MODS/sfx.s5p' },
  { path: 'MODS/menu_bg.s5p', url: './luminol/MODS/menu_bg.s5p' },
  { path: 'MODS/wfm.s5p', url: './luminol/MODS/wfm.s5p' },
  { path: 'MODS/cinhud.s5p', url: './luminol/MODS/cinhud.s5p' },
  { path: 'MODS/dualiso.s5p', url: './luminol/MODS/dualiso.s5p' },
  { path: 'MODS/flash.s5p', url: './luminol/MODS/flash.s5p' },
  { path: 'MODS/lidareye.s5p', url: './luminol/MODS/lidareye.s5p' },
  { path: 'MODS/neontst.s5p', url: './luminol/MODS/neontst.s5p' },
];

function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(offset, Math.min(offset + chunk, bytes.length)));
  }
  return btoa(binary);
}

async function loadSdPackage() {
  const files = [];
  for (const item of SD_FILES) {
    const response = await fetch(item.url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`${item.path}: HTTP ${response.status}`);
    const buffer = new Uint8Array(await response.arrayBuffer());
    files.push({ path: item.path, base64: toBase64(buffer) });
  }
  return files;
}
