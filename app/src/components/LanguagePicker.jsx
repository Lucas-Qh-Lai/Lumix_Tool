import { useEffect, useRef } from 'react';
import { RightOutlined } from '@ant-design/icons';
import { LANGUAGES, useI18n } from '../i18n';
import './LanguagePicker.css';

export default function LanguagePicker() {
  const { needsLanguageChoice, setLang } = useI18n();
  const dialog = useRef(null);

  useEffect(() => {
    if (needsLanguageChoice && !dialog.current.open) dialog.current.showModal();
  }, [needsLanguageChoice]);

  if (!needsLanguageChoice) return null;
  return <dialog ref={dialog} className="language-picker" aria-labelledby="langPickerTitle" closedby="none"
    onCancel={event => event.preventDefault()}>
    <h2 id="langPickerTitle">选择语言 / Language / 言語</h2>
    <div className="language-options">
      {LANGUAGES.map(item => <button key={item.code} type="button" lang={item.code}
        data-lang={item.code} onClick={() => setLang(item.code)}>
        {item.label}<RightOutlined aria-hidden="true" />
      </button>)}
    </div>
  </dialog>;
}
