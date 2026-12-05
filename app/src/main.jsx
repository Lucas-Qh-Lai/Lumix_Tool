import React, { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { App as AntApp, ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import 'antd/dist/reset.css';
import App from '@platform-app';
import { antTheme } from './theme.mjs';

const preference = import.meta.env.MODE === 'android' ? null : matchMedia('(prefers-color-scheme: dark)');
const getMode = () => preference?.matches ? 'dark' : 'light';
const subscribe = listener => {
  preference?.addEventListener('change', listener);
  return () => preference?.removeEventListener('change', listener);
};
const themes = {
  light: antTheme('light', theme.defaultAlgorithm),
  dark: antTheme('dark', theme.darkAlgorithm),
};

function Root() {
  const mode = useSyncExternalStore(subscribe, getMode);

  return (
    <ConfigProvider locale={zhCN} theme={themes[mode]}>
      <AntApp><App /></AntApp>
    </ConfigProvider>
  );
}

createRoot(document.getElementById('root')).render(<Root />);
