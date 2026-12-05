import { ArrowLeftOutlined, ArrowRightOutlined, CloseOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './wizard.css';

/**
 * Full-screen step wizard scaffold used by 一键SD扩展 and 恢复原厂.
 * Rendered through a portal on document.body so no transformed mobile-shell
 * ancestor can trap the fixed full-screen sheet.
 */
export default function Wizard({
  title,
  subtitle,
  step,
  total,
  onClose,
  backDisabled = false,
  backLabel,
  navigation = 'back',
  onHelp,
  helpLabel,
  badge,
  children,
  footer,
}) {
  const body = useRef(null);
  const dialog = useDialog();
  useLayoutEffect(() => { body.current.scrollTop = 0; }, [step]);

  return createPortal(<dialog ref={dialog} className="wiz-screen" aria-label={title}
    onCancel={event => { event.preventDefault(); if (!backDisabled) onClose?.(); }}>
    <div className="wiz-sheet">
      <header className="wiz-top">
        <button type="button" className="wiz-icon-btn" onClick={onClose} disabled={backDisabled} aria-label={backLabel || title}>
          {navigation === 'close' ? <CloseOutlined /> : navigation === 'next' ? <ArrowRightOutlined /> : <ArrowLeftOutlined />}
        </button>
        <div className="wiz-top__title">
          <strong>{title}</strong>
          {subtitle && <small>{subtitle}</small>}
        </div>
        {onHelp
          ? <button type="button" className="wiz-icon-btn" onClick={onHelp} aria-label={helpLabel || title}>
              <QuestionCircleOutlined />
            </button>
          : <span className="wiz-icon-btn is-ghost" aria-hidden="true" />}
      </header>
      {total > 1 && <div className="wiz-progress" role="group" aria-label={step + '/' + total}>
        <div className="wiz-progress__track"><span style={{ width: Math.round((step / total) * 100) + '%' }} /></div>
        <span className="wiz-progress__label">{step}/{total}</span>
      </div>}
      <div className="wiz-body" ref={body}>
        {badge}
        {children}
      </div>
      {footer && <footer className="wiz-foot">{footer}</footer>}
    </div>
  </dialog>, document.body);
}

function useDialog() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const element = ref.current;
    element.showModal();
    return () => element.close();
  }, []);
  return ref;
}

export function ResultBar({ tone = 'ok', title, children, icon }) {
  const cls = tone === 'ok' ? 'is-ok' : tone === 'warn' ? 'is-warn' : tone === 'error' ? 'is-error' : '';
  return <div className={'wiz-result ' + cls} role="status">
    {icon}
    <div className="wiz-result__body">
      {title && <strong>{title}</strong>}
      {children != null && <span>{children}</span>}
    </div>
  </div>;
}

export function Modal({ title, children, primary, secondary, onPrimary, onSecondary }) {
  const dialog = useDialog();
  return createPortal(<dialog ref={dialog} className="wiz-modal-mask" aria-label={title}
    onCancel={event => { event.preventDefault(); onSecondary?.(); }}
    onClick={event => { if (event.target === event.currentTarget) onSecondary?.(); }}>
    <div className="wiz-modal">
      <h3>{title}</h3>
      {children}
      <div className="wiz-foot" style={{ padding: 0, background: 'none' }}>
        {primary && <button type="button" autoFocus={!secondary} className="wiz-primary" onClick={onPrimary}>{primary}</button>}
        {secondary && <button type="button" autoFocus className="wiz-secondary" onClick={onSecondary}>{secondary}</button>}
      </div>
    </div>
  </dialog>, document.body);
}
