import { useEffect, useState } from 'react';
import {
  CheckCircleFilled, CopyOutlined, FolderOpenOutlined, LoadingOutlined,
  SafetyCertificateOutlined, WarningOutlined,
} from '@ant-design/icons';
import Wizard, { Modal, ResultBar } from '../../components/wizard/Wizard';
import { useI18n } from '../../i18n';

export default function FactoryRestoreWizard({
  onClose,
  onPickFirmware,
  onVerifyFirmware,
  onCopyFirmwareToSd,
  initialStep = 1,
  backHandlerRef,
}) {
  const { t, lang } = useI18n();
  const [step, setStep] = useState(initialStep);
  const [picked, setPicked] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const [copying, setCopying] = useState('');
  const [copiedBin, setCopiedBin] = useState(null);
  const [copiedUpd, setCopiedUpd] = useState(null);
  const [copyError, setCopyError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [method, setMethod] = useState('menu');

  const safe = !!verifyResult?.safe;
  const sha256 = verifyResult?.file?.sha256 || '';
  const canNext = !!(copiedBin?.ok || copiedUpd?.ok);

  async function pick() {
    if (!onPickFirmware || verifying) return;
    try {
      const result = await onPickFirmware();
      if (!result || result.canceled) return;
      if (!result.ok || !result.uri) { setVerifyError(result.error || t('wiz.failed')); return; }
      setCopiedBin(null);
      setCopiedUpd(null);
      setVerifyResult(null);
      setCopyError('');
      setPicked(result);
      await verify(result);
    } catch (error) {
      setVerifyError(error?.message || String(error));
    }
  }

  async function verify(file) {
    setVerifying(true);
    setVerifyError('');
    try {
      const result = await onVerifyFirmware?.({
        uri: file.uri,
        name: file.name || '',
        strict: false,
        requireGate: false,
        allowRestricted: false,
        lang,
      });
      if (!result?.ok) { setVerifyResult(null); setVerifyError(result?.error || t('wiz.failed')); }
      else setVerifyResult(result);
    } catch (error) {
      setVerifyResult(null);
      setVerifyError(error?.message || String(error));
    } finally {
      setVerifying(false);
    }
  }

  async function copy(kind) {
    if (!safe || !sha256 || copying) return;
    setCopyError('');
    setCopying(kind);
    try {
      const suggestedName = kind === 'upd' ? 'MC801.upd' : (verifyResult?.file?.name || picked?.name || 'S5___V30.bin');
      const res = await onCopyFirmwareToSd?.({
        sourceUri: picked?.uri || verifyResult?.file?.path,
        suggestedName,
        expectedSha256: sha256,
      });
      if (!res || res.canceled) return;
      if (res.ok) {
        if (kind === 'upd') setCopiedUpd(res); else setCopiedBin(res);
      } else {
        setCopyError(res.error || t('wiz.r1.copyFailed'));
      }
    } catch (error) {
      setCopyError(error?.message || String(error));
    } finally {
      setCopying('');
    }
  }

  function back() {
    if (helpOpen) { setHelpOpen(false); return; }
    if (verifying || copying) return;
    if (step === 2) setStep(1);
    else onClose?.();
  }
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = back;
    return () => { backHandlerRef.current = null; };
  });

  const help = helpOpen && <Modal title={t(step === 1 ? 'wiz.r1.helpTitle' : 'wiz.r2.helpTitle')}
    primary={t('wiz.gotIt')} onPrimary={() => setHelpOpen(false)} onSecondary={() => setHelpOpen(false)}>
    <p>{t('wiz.r2.helpIntro')}</p>
    <ul className="wiz-list">
      <li><i>1</i>{t('wiz.r2.help1')}</li><li><i>2</i>{t('wiz.r2.help2')}</li><li><i>3</i>{t('wiz.r2.help3')}</li>
    </ul>
  </Modal>;
  if (step === 2) {
    return <>
      <Wizard
        title={t('wiz.restore.title')}
        step={2}
        total={2}
        onClose={back} backLabel={t('wiz.prev')}
        onHelp={() => setHelpOpen(true)}
        helpLabel={t('wiz.r2.helpTitle')}
        footer={<button type="button" className="wiz-primary" onClick={onClose}><CheckCircleFilled />{t('wiz.finish')}</button>}
      >
        <h2 className="wiz-step-title">{t('wiz.r2.title')}</h2>
        <p className="wiz-step-desc">{t('wiz.r2.desc')}</p>
        <div className="card-method" role="group" aria-label={t('wiz.r2.title')}>
          <button type="button" aria-pressed={method === 'menu'} onClick={() => setMethod('menu')}>{t('wiz.r2.m1Tag')}</button>
          <button type="button" aria-pressed={method === 'recovery'} onClick={() => setMethod('recovery')}>{t('wiz.r2.m2Tag')}</button>
        </div>
        {method === 'menu' ? <div className="wiz-card">
          <strong>{t('wiz.r2.m1Title')}</strong>
          <ul className="wiz-list">
            <li><i>1</i>{t('wiz.r2.m1s1')}</li>
            <li><i>2</i>{t('wiz.r2.m1s2')}</li>
            <li><i>3</i>{t('wiz.r2.m1s3')}</li>
          </ul>
        </div> : <div className="wiz-card">
          <strong>{t('wiz.r2.m2Title')}</strong>
          <ul className="wiz-list">
            <li><i>1</i>{t('wiz.r2.m2s1')}</li>
            <li><i>2</i>{t('wiz.r2.m2s2')}</li>
            <li><i>3</i>{t('wiz.r2.m2s3')}</li>
            <li><i>4</i>{t('wiz.r2.m2s4')}</li>
          </ul>
        </div>}
        <div className="wiz-card">
          <div className="wiz-card__head"><strong>{t('wiz.r2.notesTitle')}</strong><WarningOutlined style={{ color: '#ea580c' }} /></div>
          <ul className="wiz-list">
            <li className="is-warn"><i>!</i>{t('wiz.r2.note1')}</li>
            <li className="is-warn"><i>!</i>{t('wiz.r2.note2')}</li>
            <li className="is-warn"><i>!</i>{t('wiz.r2.note3')}</li>
          </ul>
        </div>
      </Wizard>
      {help}
    </>;
  }

  return <><Wizard
    title={t('wiz.restore.title')}
    step={1}
    total={2}
    onClose={back} backLabel={t('wiz.close')} navigation="close" backDisabled={verifying || !!copying}
    onHelp={() => setHelpOpen(true)}
    helpLabel={t('wiz.r1.helpTitle')}
    footer={<>
      {!safe && <button type="button" className="wiz-primary" disabled={verifying} onClick={pick}>
        {verifying ? <LoadingOutlined spin /> : <FolderOpenOutlined />}{t(verifying ? 'wiz.r1.verifying' : picked ? 'wiz.r1.repick' : 'wiz.r1.pick')}
      </button>}
      {canNext && <button type="button" className="wiz-primary" disabled={!!copying}
        onClick={() => { setMethod(copiedBin?.ok ? 'menu' : 'recovery'); setStep(2); }}>{t('wiz.next')}</button>}
      {!picked && <button type="button" className="wiz-link" disabled={verifying || !!copying} onClick={() => setStep(2)}>{t('wiz.r1.manualReady')}</button>}
    </>}
  >
    <h2 className="wiz-step-title">{t('wiz.r1.title')}</h2>
    <p className="wiz-step-desc">{t('wiz.r1.desc')}</p>
    {!picked && <div className="wiz-card">
      <strong>{t('wiz.r1.copyTag')}</strong>
      <div className="wiz-kv">
        <div><span>{t('wiz.r2.m1Tag')}</span><strong>{t('wiz.r1.copyBinLabel')}</strong></div>
        <div><span>{t('wiz.r2.m2Tag')}</span><strong>MC801.upd</strong></div>
      </div>
      <p className="wiz-tip">{t('wiz.r1.sdHint')}</p>
    </div>}

    {(picked || verifyError) && <div className="wiz-card">
      <div className="wiz-card__head">
        <strong>{t('wiz.r1.pickTitle')}</strong>
        {safe && <span className="wiz-chip is-ok">{t('wiz.r1.verified')}</span>}
      </div>
      {picked && <div className="wiz-kv">
        <div><span>{t('wiz.r1.fileLabel')}</span><strong>{verifyResult?.file?.name || picked.name || '-'}</strong></div>
        <div><span>{t('wiz.r1.sizeLabel')}</span><strong>{fmtSize(verifyResult?.file?.size || picked.size)}</strong></div>
        <div><span>{t('wiz.r1.shaLabel')}</span><strong style={{ fontFamily: 'ui-monospace, monospace', fontSize: 11 }}>{sha256 ? sha256.slice(0, 16) + '…' : '-'}</strong></div>
      </div>}
      {verifying && <div className="wiz-tip"><LoadingOutlined spin />{t('wiz.r1.verifying')}</div>}
      {verifyError && <ResultBar tone="error" title={t('wiz.failed')} icon={<WarningOutlined />}>{verifyError}</ResultBar>}
      {verifyResult && !safe && <ResultBar tone="error" title={t('wiz.r1.unsafeTitle')} icon={<WarningOutlined />}>{t('wiz.r1.unsafeDesc')}</ResultBar>}
    </div>}

    {safe && <div className="wiz-card">
      <div className="wiz-card__head"><strong>{t('wiz.r1.copyTitle')}</strong><span className="wiz-chip">{t('wiz.r1.copyTag')}</span></div>
      <p className="wiz-step-desc" style={{ marginTop: 6 }}>{t('wiz.r1.copyDesc')}</p>
      <div className="wiz-kv">
        <div>
          <span>{t('wiz.r2.m1Title')}</span>
          {copiedBin?.ok
            ? <span className="wiz-chip is-ok"><CheckCircleFilled /> {t('wiz.r1.copied')}</span>
            : <button type="button" className="wiz-secondary wiz-copy-file" disabled={!!copying} onClick={() => copy('bin')}>
                {copying === 'bin' ? <LoadingOutlined spin /> : <CopyOutlined />}{t('wiz.r1.copyFile', { file: '.bin' })}
              </button>}
        </div>
        <div>
          <span>{t('wiz.r2.m2Title')}</span>
          {copiedUpd?.ok
            ? <span className="wiz-chip is-ok"><CheckCircleFilled /> {t('wiz.r1.copied')}</span>
            : <button type="button" className="wiz-secondary wiz-copy-file" disabled={!!copying} onClick={() => copy('upd')}>
                {copying === 'upd' ? <LoadingOutlined spin /> : <CopyOutlined />}{t('wiz.r1.copyFile', { file: 'MC801.upd' })}
              </button>}
        </div>
      </div>
      {copyError && <ResultBar tone="error" title={t('wiz.failed')} icon={<WarningOutlined />}>{copyError}</ResultBar>}
      <div className="wiz-tip"><SafetyCertificateOutlined />{t('wiz.r1.sdHint')}</div>
    </div>}
  </Wizard>{help}</>;
}

function fmtSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '-';
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return bytes + ' B';
}
