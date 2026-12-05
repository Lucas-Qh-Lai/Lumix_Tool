import { useState } from 'react';
import { Alert, Button, Checkbox, Collapse, Space, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { driverState, needsDriverSetup } from './driverState.mjs';
import { useI18n } from '../i18n';

const { Paragraph, Text } = Typography;

export function DriverStatus({ driver }) {
  const { t } = useI18n();
  const status = driverState(driver);
  const detail = driver?.error || (status.description && t(status.description, { code: driver?.problemCode ?? '—' }));
  return <Alert id="driverStatus" role="status" aria-live="polite" showIcon type={status.type} title={t(status.title)}
    description={(detail || driver?.driver || driver?.warning) && <Space orientation="vertical">
      {detail && <span>{detail}</span>}
      {driver?.driver && <Text type="secondary">{driver.driver}{driver.provider ? ` · ${driver.provider}` : ''}</Text>}
      {driver?.warning && <Text className="break-text">{driver.warning}</Text>}
    </Space>} />;
}

export default function DriverSetup({ device, maintenanceOnly = false }) {
  const { t } = useI18n();
  const [removeCertificate, setRemoveCertificate] = useState(false);
  const [linkError, setLinkError] = useState('');
  const { driver, locked, driverChecking, busy } = device;
  const working = busy?.tool === 'driver';
  async function openZadig() {
    try {
      const result = await device.api.openZadig();
      setLinkError(result.ok ? '' : result.error);
    } catch (error) { setLinkError(error.message || String(error)); }
  }
  return <Space orientation="vertical" size="middle" className="full-width">
    {!maintenanceOnly && <>
      <Paragraph>{t('desktop.driver.permission')}</Paragraph>
      <Space wrap>
        <Button id="installDriver" type="primary" disabled={locked || !needsDriverSetup(driver)} loading={working && busy.label === '正在安装驱动'} onClick={() => device.runDriver('install')}>{t('desktop.driver.install')}</Button>
        <Button id="recheckDriver" icon={<ReloadOutlined />} loading={driverChecking} disabled={locked || !driver?.supported} onClick={device.refreshDevice}>{t('wiz.s1.recheck')}</Button>
      </Space>
    </>}
    {working && <Alert showIcon type="info" title={t('desktop.driver.pending')} description={t('desktop.driver.uac')} />}
    <Collapse items={[{ key: 'advanced', label: t('desktop.driver.advanced'), children: <Space orientation="vertical" size="middle" className="full-width">
      <Text>{t('desktop.driver.uninstallHint')}</Text>
      <Checkbox checked={removeCertificate} disabled={locked || !driver?.supported} onChange={event => setRemoveCertificate(event.target.checked)}>{t('desktop.driver.removeCert')}</Checkbox>
      <Button id="uninstallDriver" danger disabled={locked || !driver?.supported} loading={working && busy.label === '正在卸载驱动'} onClick={() => device.runDriver('uninstall', { removeCertificate })}>{t('desktop.driver.uninstall')}</Button>
      <Paragraph>{t('desktop.driver.manual')} <Text code>{'{CDE53111-593A-43C9-AB10-EA9DACF2C573}'}</Text></Paragraph>
      <Button onClick={openZadig}>Zadig</Button>
      {linkError && <Alert type="error" title={linkError} />}
    </Space> }]} />
  </Space>;
}

export function DriverResult({ device }) {
  const { t } = useI18n();
  const result = device.driverResult;
  if (!result) return null;
  const title = result.cancelled ? 'desktop.driver.cancelled' : !result.ok ? 'desktop.driver.failed'
    : result.action === 'uninstall' ? 'desktop.driver.removed' : device.driver?.ok ? 'desktop.driver.ok' : 'desktop.driver.installed';
  return <Alert showIcon type={result.ok ? 'success' : result.cancelled ? 'info' : 'error'} title={t(title)}
    description={<Space orientation="vertical" className="full-width">
      <Text className="break-text">{result.message || result.error}</Text>
      {!result.ok && !result.cancelled && <Text>{t('desktop.driver.retryManual')}</Text>}
      {result.ok && result.action === 'install' && !device.driver?.ok && <Text>{t('desktop.driver.reconnect')}</Text>}
      {(result.output || result.step || result.pnputilExit != null) && <Collapse className="full-width" items={[{ key: 'output', label: t('desktop.driver.output'), children: <>
        <Text type="secondary">{t('desktop.driver.step')} · {result.step || '—'} · pnputil {result.pnputilExit ?? '—'}</Text>
        {result.output && <pre className="break-text driver-output">{result.output}</pre>}
      </> }]} />}
    </Space>} />;
}
