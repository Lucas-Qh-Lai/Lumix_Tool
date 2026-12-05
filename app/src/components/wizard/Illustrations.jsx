function CameraBack({ x = 0, y = 0, scale = 1 }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <rect x="4" y="10" width="250" height="168" rx="24" fill="var(--ui-gray-800)" stroke="var(--ui-gray-950)" strokeWidth="2" />
    <rect x="8" y="16" width="34" height="150" rx="12" fill="var(--ui-gray-900)" />
    <rect x="16" y="34" width="150" height="116" rx="8" fill="var(--ui-gray-950)" stroke="var(--ui-gray-700)" strokeWidth="2" />
    <rect x="180" y="34" width="58" height="20" rx="6" fill="var(--ui-gray-900)" />
    <circle cx="209" cy="112" r="34" fill="var(--ui-gray-900)" stroke="var(--ui-gray-600)" strokeWidth="2" />
    <circle cx="209" cy="112" r="18" fill="var(--ui-gray-950)" stroke="var(--ui-gray-500)" strokeWidth="2" />
    <text x="209" y="112" textAnchor="middle" fontSize="7" fontWeight="700" fill="var(--ui-gray-300)">MENU</text>
    <text x="209" y="121" textAnchor="middle" fontSize="6" fill="var(--ui-gray-400)">/SET</text>
    <circle cx="209" cy="66" r="11" fill="var(--ui-gray-900)" stroke="var(--ui-gray-600)" strokeWidth="1.5" />
    <text x="209" y="69" textAnchor="middle" fontSize="7" fontWeight="700" fill="var(--ui-gray-200)">Q</text>
    <rect x="188" y="150" width="24" height="16" rx="5" fill="var(--ui-gray-900)" stroke="var(--ui-gray-600)" strokeWidth="1.5" />
    <text x="200" y="161" textAnchor="middle" fontSize="6" fill="var(--ui-gray-300)">▶</text>
    <circle cx="230" cy="158" r="10" fill="var(--ui-gray-900)" stroke="var(--ui-gray-600)" strokeWidth="1.5" />
    <text x="230" y="161" textAnchor="middle" fontSize="5.5" fill="var(--ui-gray-300)">DISP</text>
    <rect x="60" y="10" width="64" height="34" rx="8" fill="var(--ui-gray-950)" stroke="var(--ui-gray-700)" strokeWidth="2" />
    <rect x="70" y="18" width="44" height="18" rx="4" fill="var(--ui-gray-950)" />
    <circle cx="160" cy="26" r="7" fill="var(--ui-gray-900)" stroke="var(--ui-gray-600)" strokeWidth="1.5" />
  </g>;
}

function UsbCable({ from, to }) {
  return <g>
    <path className="dash" d={`M ${from[0]} ${from[1]} C ${from[0] - 18} ${from[1] + 34}, ${to[0] - 26} ${to[1] + 26}, ${to[0]} ${to[1]}`}
      fill="none" stroke="var(--ui-gray-400)" strokeWidth="3.5" strokeLinecap="round" />
    <rect x={to[0] - 7} y={to[1] - 6} width="16" height="12" rx="4" fill="var(--ui-gray-400)" stroke="var(--ui-gray-500)" />
  </g>;
}

export function ArtConnect() {
  return <svg className="wiz-art" viewBox="0 0 360 220" role="img" aria-label="USB-C 连接相机">
    <defs>
      <linearGradient id="ac-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="var(--ui-surface)" /><stop offset="1" stopColor="var(--ui-fill)" />
      </linearGradient>
      <linearGradient id="ac-phone" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--ui-gray-500)" /><stop offset="1" stopColor="var(--ui-gray-700)" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="360" height="220" rx="20" fill="url(#ac-bg)" />
    <circle cx="292" cy="54" r="60" fill="var(--ui-selected)" opacity=".55" />
    <CameraBack x={96} y={18} scale={0.9} />
    <g transform="translate(20 54)">
      <rect x="0" y="0" width="86" height="128" rx="16" fill="var(--ui-gray-900)" stroke="var(--ui-gray-950)" strokeWidth="2" />
      <rect x="6" y="8" width="74" height="112" rx="11" fill="url(#ac-phone)" />
      <rect x="14" y="18" width="58" height="8" rx="4" fill="var(--ui-white)" opacity=".65" />
      <rect x="14" y="32" width="42" height="6" rx="3" fill="var(--ui-white)" opacity=".35" />
      <rect x="14" y="46" width="58" height="38" rx="8" fill="var(--ui-white)" opacity=".18" />
      <circle cx="43" cy="65" r="11" fill="var(--ui-white)" opacity=".75" />
      <path d="M39 58 l11 7 -11 7 z" fill="var(--ui-gray-500)" />
      <rect x="14" y="94" width="58" height="6" rx="3" fill="var(--ui-white)" opacity=".35" />
      <rect x="14" y="104" width="46" height="6" rx="3" fill="var(--ui-white)" opacity=".25" />
    </g>
    <UsbCable from={[106, 150]} to={[188, 160]} />
    <g transform="translate(150 176)">
      <rect x="0" y="0" width="120" height="24" rx="12" fill="var(--ui-surface)" stroke="var(--ui-line)" />
      <circle cx="14" cy="12" r="4" fill="var(--ui-accent)" />
      <text x="24" y="16" fontSize="10" fontWeight="700" fill="var(--ui-text)">USB-C OTG 数据线</text>
    </g>
  </svg>;
}
