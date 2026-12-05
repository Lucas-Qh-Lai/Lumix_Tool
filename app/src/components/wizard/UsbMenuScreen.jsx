import { useI18n } from '../../i18n';
import { Glyph } from '../../tools/lut/LutMenuPreview';
import './camera-menu.css';

export const usbPages = [
  { title: 'wiz.usb.menu', caption: 'wiz.usb.menuHint' },
  { title: 'wiz.usb.mode', caption: 'wiz.usb.modeHint' },
  { title: 'wiz.usb.storage', caption: 'wiz.usb.storageHint' },
];

const blue = '#7096ff';
const yellow = '#ffdf2e';
const dark = '#18191e';
const categories = ['camera', 'movie', 'custom', 'wrench', 'user', 'play'];
const sections = ['frame', 'monitorPhoto', 'wireless', 'custom', 'wrench'];

function Rail({ icons, active, x, y, spacing }) {
  return icons.map((name, i) => <svg key={name} x={x} y={y + spacing * i}
    width="36" height="36" color={i === active ? blue : '#ebebee'}>
    <Glyph name={name} />
  </svg>);
}

function MenuRow({ x, y, width, height, selected, label, value, muted, icon }) {
  return <g transform={`translate(${x} ${y})`} fill={selected ? dark : muted ? '#a1a1aa' : '#f4f4f5'}>
    {selected && <rect className="sd-usb-selection" width={width} height={height} fill={yellow} />}
    {icon && <svg x="12" y="6" width="40" height={height - 12} viewBox="0 0 24 24"
      color={selected ? dark : '#f4f4f5'}>
      {icon === 'pc' ? <Laptop /> : <Glyph name={icon} />}
    </svg>}
    <text x={icon ? 66 : 14} y={height / 2} dy=".35em" fontSize="29">{label}</text>
    {value && <text x={width - 18} y={height / 2} dy=".35em" textAnchor="end" fontSize="25">{value}</text>}
  </g>;
}

function Laptop() {
  return <path d="M4 3h16v13H4z M4 18h16l3 3H1z" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" />;
}

export default function UsbMenuScreen({ index }) {
  const { t } = useI18n();
  const io = [
    [t('wiz.usb.beep')], [t('wiz.usb.volume'), 'LEVEL 3'], ['Wi-Fi'], [t('wiz.usb.bluetooth')],
    ['USB'], [t('wiz.usb.battery')], [t('wiz.usb.tv')], [t('wiz.usb.light'), 'ON'],
  ];
  return <svg className="sd-guide__screen" viewBox="0 0 800 480" aria-hidden="true"
    fill="#f4f4f5" fontFamily="system-ui, sans-serif">
    <rect width="800" height="480" fill={dark} />
    {index === 0 ? <>
      <path d="M79 16v256H7v56h72v134 M155 462V60h629" fill="none" stroke={blue} strokeWidth="3" />
      <Rail icons={categories} active={3} x={30} y={94} spacing={63} />
      <Rail icons={sections} active={2} x={99} y={68} spacing={61} />
      <text x="158" y="44" fontSize="32">IN/OUT</text>
      {io.map(([label, value], i) => <MenuRow key={label} label={label} value={value}
        x={161} y={65 + i * 49} width={620} height={48} selected={i === 4} muted={i === 5} />)}
    </> : <>
      <text x="31" y="56" fontSize="35" fill={blue}>{t(index === 1 ? 'wiz.usb.menu' : 'wiz.usb.mode')}</text>
      {index === 1 ? <>
        <MenuRow x={25} y={83} width={750} height={60} selected label={t('wiz.usb.mode')} />
        <svg x="668" y="93" width="48" height="40" viewBox="0 0 24 24" color={dark}><Laptop /></svg>
        <MenuRow x={25} y={145} width={710} height={60} label={t('wiz.usb.power')} value="OFF" />
      </> : [
        [t('wiz.usb.onConnect'), 'camera'], ['PC(Storage)', 'pc'], ['PC(Tether)', 'wireless'], ['PictBridge(PTP)', 'frame'],
      ].map(([label, icon], i) => <MenuRow key={label} x={218} y={106 + i * 61} width={405} height={58}
        selected={i === 1} label={label} icon={icon} />)}
      <g transform="translate(28 408)" fill="none" stroke="#ededf0" strokeWidth="2.5">
        <rect width="55" height="42" rx="5" />
        <path d="M13 15h21q11 0 11 8t-11 8H21m0-23-9 7 9 7" strokeWidth="3.5" />
      </g>
    </>}
  </svg>;
}
