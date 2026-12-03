/* Lightweight, dependency-free SVG illustrations for the mobile step wizards. */
const G = {
  blue: '#2563eb', blueSoft: '#dbeafe', ink: '#0f172a', slate: '#334155',
  dark: '#1f2937', dark2: '#111827', line: '#cbd5e1', white: '#ffffff',
  green: '#16a34a', amber: '#f59e0b', red: '#dc2626',
};

function CameraBack({ x = 0, y = 0, scale = 1, highlightMenu = false, children }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <rect x="4" y="10" width="250" height="168" rx="24" fill={G.dark} stroke="#0b1220" strokeWidth="2" />
    <rect x="8" y="16" width="34" height="150" rx="12" fill={G.dark2} />
    <rect x="16" y="34" width="150" height="116" rx="8" fill="#020617" stroke="#334155" strokeWidth="2" />
    <rect x="180" y="34" width="58" height="20" rx="6" fill={G.dark2} />
    <circle cx="209" cy="112" r="34" fill={G.dark2} stroke="#475569" strokeWidth="2" />
    <circle cx="209" cy="112" r="18" fill="#020617" stroke="#64748b" strokeWidth="2" />
    <text x="209" y="112" textAnchor="middle" fontSize="7" fontWeight="700" fill="#cbd5e1">MENU</text>
    <text x="209" y="121" textAnchor="middle" fontSize="6" fill="#94a3b8">/SET</text>
    <circle cx="209" cy="66" r="11" fill={G.dark2} stroke="#475569" strokeWidth="1.5" />
    <text x="209" y="69" textAnchor="middle" fontSize="7" fontWeight="700" fill="#e2e8f0">Q</text>
    <rect x="188" y="150" width="24" height="16" rx="5" fill={G.dark2} stroke="#475569" strokeWidth="1.5" />
    <text x="200" y="161" textAnchor="middle" fontSize="6" fill="#cbd5e1">▶</text>
    <circle cx="230" cy="158" r="10" fill={G.dark2} stroke="#475569" strokeWidth="1.5" />
    <text x="230" y="161" textAnchor="middle" fontSize="5.5" fill="#cbd5e1">DISP</text>
    <rect x="60" y="10" width="64" height="34" rx="8" fill="#020617" stroke="#334155" strokeWidth="2" />
    <rect x="70" y="18" width="44" height="18" rx="4" fill="#0b1220" />
    <circle cx="160" cy="26" r="7" fill={G.dark2} stroke="#475569" strokeWidth="1.5" />
    {highlightMenu && <>
      <circle className="pulse" cx="209" cy="112" r="44" fill="none" stroke={G.blue} strokeWidth="3" />
      <circle cx="209" cy="112" r="44" fill="none" stroke={G.blue} strokeOpacity=".25" strokeWidth="8" />
    </>}
    {children}
  </g>;
}

function UsbCable({ from, to }) {
  return <g>
    <path className="dash" d={`M ${from[0]} ${from[1]} C ${from[0] - 18} ${from[1] + 34}, ${to[0] - 26} ${to[1] + 26}, ${to[0]} ${to[1]}`}
      fill="none" stroke={G.blue} strokeWidth="3.5" strokeLinecap="round" />
    <rect x={to[0] - 7} y={to[1] - 6} width="16" height="12" rx="4" fill="#94a3b8" stroke="#64748b" />
  </g>;
}

export function ArtConnect() {
  return <svg className="wiz-art" viewBox="0 0 360 220" role="img" aria-label="USB-C 连接相机">
    <defs>
      <linearGradient id="ac-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#e8f0ff" />
      </linearGradient>
      <linearGradient id="ac-phone" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#2563eb" /><stop offset="1" stopColor="#1d4ed8" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="360" height="220" rx="20" fill="url(#ac-bg)" />
    <circle cx="292" cy="54" r="60" fill="#dbeafe" opacity=".55" />
    <CameraBack x={96} y={18} scale={0.9} />
    <g transform="translate(20 54)">
      <rect x="0" y="0" width="86" height="128" rx="16" fill={G.dark2} stroke="#0b1220" strokeWidth="2" />
      <rect x="6" y="8" width="74" height="112" rx="11" fill="url(#ac-phone)" />
      <rect x="14" y="18" width="58" height="8" rx="4" fill="#ffffff" opacity=".65" />
      <rect x="14" y="32" width="42" height="6" rx="3" fill="#ffffff" opacity=".35" />
      <rect x="14" y="46" width="58" height="38" rx="8" fill="#ffffff" opacity=".18" />
      <circle cx="43" cy="65" r="11" fill="#ffffff" opacity=".75" />
      <path d="M39 58 l11 7 -11 7 z" fill="#2563eb" />
      <rect x="14" y="94" width="58" height="6" rx="3" fill="#ffffff" opacity=".35" />
      <rect x="14" y="104" width="46" height="6" rx="3" fill="#ffffff" opacity=".25" />
    </g>
    <UsbCable from={[106, 150]} to={[188, 160]} />
    <g transform="translate(150 176)">
      <rect x="0" y="0" width="120" height="24" rx="12" fill="#ffffff" stroke="#dbe6f7" />
      <circle cx="14" cy="12" r="4" fill={G.blue} />
      <text x="24" y="16" fontSize="10" fontWeight="700" fill="#1e40af">USB-C OTG 数据线</text>
    </g>
  </svg>;
}

export function ArtFlash() {
  return <svg className="wiz-art" viewBox="0 0 360 220" role="img" aria-label="写入 2 KiB 引导器">
    <defs>
      <linearGradient id="af-sd" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#60a5fa" /><stop offset="1" stopColor="#2563eb" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="360" height="220" rx="20" fill="#f8fbff" />
    <circle cx="62" cy="174" r="66" fill="#e0edff" opacity=".7" />
    <g transform="translate(30 56) rotate(-8 56 40)">
      <rect x="0" y="0" width="104" height="82" rx="10" fill="url(#af-sd)" stroke="#1d4ed8" strokeWidth="2" />
      <rect x="10" y="10" width="54" height="10" rx="3" fill="#dbeafe" opacity=".85" />
      <rect x="10" y="26" width="84" height="42" rx="5" fill="#1e3a8a" opacity=".5" />
      <text x="52" y="46" textAnchor="middle" fontSize="10" fontWeight="800" fill="#ffffff">S5_DK</text>
      <text x="52" y="59" textAnchor="middle" fontSize="8" fill="#dbeafe">引导器 · 2 KiB</text>
      <path d="M78 14 h16 v10 h-6 l-4 5 -4 -5 h-2 z" fill="#fbbf24" />
    </g>
    <path className="swipe" d="M150 118 l42 0" stroke={G.blue} strokeWidth="4" strokeLinecap="round" />
    <path d="M188 111 l10 7 -10 7" fill="none" stroke={G.blue} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <CameraBack x={180} y={30} scale={0.66} />
    <g transform="translate(196 164)">
      <rect x="0" y="0" width="142" height="26" rx="13" fill="#ffffff" stroke="#dbe6f7" />
      <path d="M16 13 l5 5 9 -10" fill="none" stroke={G.green} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <text x="36" y="17" fontSize="10.5" fontWeight="700" fill="#166534">仅写 postboot2 · 2 KiB</text>
    </g>
    <g transform="translate(18 168)">
      <rect x="0" y="0" width="112" height="26" rx="13" fill="#eff6ff" />
      <text x="12" y="17" fontSize="10.5" fontWeight="700" fill="#1e40af">0 字节其它分区</text>
    </g>
    <g transform="translate(292 28)">
      <path d="M20 0 l18 7 v13 c0 12 -8 19 -18 24 -10 -5 -18 -12 -18 -24 v-13 z" fill="#dcfce7" stroke="#16a34a" strokeWidth="2" />
      <path d="M12 20 l6 6 12 -13" fill="none" stroke={G.green} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>;
}

export function ArtMenu() {
  return <svg className="wiz-art" viewBox="0 0 360 240" role="img" aria-label="MENU → 视频 → 录制质量">
    <defs>
      <linearGradient id="am-screen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#334155" /><stop offset="1" stopColor="#1e293b" />
      </linearGradient>
      <filter id="am-shadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#1e3a8a" floodOpacity=".18" />
      </filter>
    </defs>
    <rect x="0" y="0" width="360" height="240" rx="20" fill="#f8fbff" />
    <CameraBack x={-14} y={32} scale={0.72} highlightMenu />
    <g transform="translate(168 18)" filter="url(#am-shadow)">
      <rect x="0" y="0" width="178" height="204" rx="12" fill="url(#am-screen)" stroke="#0f172a" strokeWidth="2" />
      <rect x="0" y="0" width="178" height="30" rx="12" fill="#0b1220" />
      <g fontSize="8.5" fontWeight="700" fill="#94a3b8">
        <text x="14" y="19">照片</text>
        <text x="48" y="19">视频</text>
        <text x="82" y="19">自定义</text>
      </g>
      <rect x="44" y="24" width="26" height="3" rx="1.5" fill={G.blue} />
      <rect x="46" y="7" width="22" height="14" rx="3" fill={G.blue} opacity=".22" />
      <g transform="translate(10 42)">
        <rect x="0" y="0" width="158" height="34" rx="7" fill="#0f172a" stroke={G.blue} strokeWidth="2" />
        <rect x="8" y="7" width="20" height="20" rx="4" fill="#1d4ed8" opacity=".35" />
        <rect x="12" y="11" width="12" height="12" rx="2" fill="none" stroke="#93c5fd" strokeWidth="1.5" />
        <circle cx="15" cy="14" r="1.2" fill="#bfdbfe" /><circle cx="21" cy="14" r="1.2" fill="#bfdbfe" />
        <path d="M13 21 h10" stroke="#bfdbfe" strokeWidth="1.2" />
        <text x="36" y="21" fontSize="10" fontWeight="700" fill="#ffffff">录制质量</text>
        <text x="128" y="21" fontSize="9" fill="#94a3b8">›</text>
        <circle className="tap" cx="150" cy="18" r="9" fill="#ffffff" opacity=".22" />
        <circle className="tap" cx="150" cy="18" r="4.5" fill="#ffffff" opacity=".85" />
      </g>
      <g transform="translate(10 82)" fontSize="9" fill="#cbd5e1">
        <text x="0" y="0">录制文件格式</text>
        <text x="146" y="0" textAnchor="end" fill="#64748b">›</text>
        <line x1="0" y1="10" x2="158" y2="10" stroke="#334155" strokeWidth="1" />
        <text x="0" y="28">录制帧率</text>
        <text x="146" y="28" textAnchor="end" fill="#64748b">›</text>
        <line x1="0" y1="38" x2="158" y2="38" stroke="#334155" strokeWidth="1" />
        <text x="0" y="56">照片风格</text>
        <text x="146" y="56" textAnchor="end" fill="#64748b">›</text>
        <line x1="0" y1="66" x2="158" y2="66" stroke="#334155" strokeWidth="1" />
        <text x="0" y="84">图像质量</text>
        <text x="146" y="84" textAnchor="end" fill="#64748b">›</text>
      </g>
      <rect x="10" y="184" width="158" height="10" rx="5" fill="#0b1220" />
      <text x="89" y="192" textAnchor="middle" fontSize="6.5" fill="#64748b">MENU / SET 确认 · 返回退出</text>
    </g>
    <g transform="translate(14 196)">
      <rect x="0" y="0" width="150" height="24" rx="12" fill="#ffffff" stroke="#dbe6f7" />
      <circle cx="12" cy="12" r="4" fill={G.blue} />
      <text x="22" y="16" fontSize="10" fontWeight="700" fill="#1e40af">MENU → 视频 → 录制质量</text>
    </g>
  </svg>;
}

export function ArtFinish() {
  const tiles = [
    { x: 14, label: '拔 USB', icon: 'usb' },
    { x: 100, label: '电池 5 秒', icon: 'battery' },
    { x: 186, label: '开机', icon: 'power' },
    { x: 272, label: '手册', icon: 'book' },
  ];
  return <svg className="wiz-art" viewBox="0 0 360 210" role="img" aria-label="收尾操作">
    <rect x="0" y="0" width="360" height="210" rx="20" fill="#f8fbff" />
    <g transform="translate(10 18)">
      {tiles.map((tile, index) => <g key={tile.label} transform={`translate(${tile.x} 0)`}>
        <rect x="0" y="0" width="70" height="110" rx="16" fill="#ffffff" stroke="#dbe6f7" strokeWidth="1.5" />
        <circle cx="35" cy="34" r="20" fill="#eff6ff" />
        {tile.icon === 'usb' && <g transform="translate(23 22)" fill="none" stroke={G.blue} strokeWidth="2.4" strokeLinecap="round">
          <rect x="0" y="8" width="18" height="10" rx="3" />
          <path d="M18 13 h6 M24 10 v6" />
          <path d="M9 8 v-4" />
        </g>}
        {tile.icon === 'battery' && <g transform="translate(21 24)">
          <rect x="0" y="0" width="28" height="16" rx="3" fill="none" stroke={G.blue} strokeWidth="2.2" />
          <rect x="28" y="5" width="4" height="6" rx="1.5" fill={G.blue} />
          <rect x="4" y="4" width="12" height="8" rx="1.5" fill={G.blue} opacity=".45" />
          <text x="14" y="31" textAnchor="middle" fontSize="8" fontWeight="800" fill={G.blue}>5s</text>
        </g>}
        {tile.icon === 'power' && <g transform="translate(23 22)">
          <circle cx="12" cy="13" r="11" fill="none" stroke={G.blue} strokeWidth="2.4" />
          <path d="M12 4 v9" stroke={G.blue} strokeWidth="2.6" strokeLinecap="round" />
        </g>}
        {tile.icon === 'book' && <g transform="translate(22 22)">
          <path d="M2 4 h9 a4 4 0 0 1 4 4 v13 h-9 a4 4 0 0 0 -4 4 z" fill="none" stroke={G.blue} strokeWidth="2.2" />
          <path d="M15 8 a4 4 0 0 1 4 -4 h9 v21 h-9 a4 4 0 0 0 -4 4 z" fill="none" stroke={G.blue} strokeWidth="2.2" />
          <path d="M22 15 l4 3 -4 3 z" fill={G.blue} />
        </g>}
        <text x="35" y="78" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1e293b">{tile.label}</text>
        <text x="35" y="94" textAnchor="middle" fontSize="8" fill="#94a3b8">{index + 1}</text>
      </g>)}
    </g>
    <path d="M94 34 h16" stroke="#93c5fd" strokeWidth="2" strokeDasharray="4 4" />
    <path d="M180 34 h16" stroke="#93c5fd" strokeWidth="2" strokeDasharray="4 4" />
    <path d="M266 34 h16" stroke="#93c5fd" strokeWidth="2" strokeDasharray="4 4" />
    <text x="180" y="188" textAnchor="middle" fontSize="10" fill="#64748b">SD 卡就绪后：打开一次在线手册，再按「返回」即可加载扩展</text>
  </svg>;
}

export function ArtSdCard() {
  return <svg className="wiz-art" viewBox="0 0 360 210" role="img" aria-label="准备 SD 卡">
    <rect x="0" y="0" width="360" height="210" rx="20" fill="#f8fbff" />
    <g transform="translate(26 34)">
      <rect x="0" y="0" width="150" height="120" rx="14" fill="#ffffff" stroke="#dbe6f7" strokeWidth="2" />
      <text x="14" y="24" fontSize="11" fontWeight="800" fill="#1e293b">SD 卡根目录</text>
      <g transform="translate(14 38)">
        <rect x="0" y="0" width="122" height="24" rx="6" fill="#eff6ff" />
        <path d="M8 6 h9 l4 4 v8 h-13 z" fill="#60a5fa" />
        <text x="28" y="16" fontSize="10" fontWeight="700" fill="#1e40af">S5_DK.BIN</text>
      </g>
      <g transform="translate(14 68)">
        <rect x="0" y="0" width="122" height="24" rx="6" fill="#f0fdf4" />
        <path d="M8 6 h13 v12 h-13 z" fill="#34d399" />
        <text x="28" y="16" fontSize="10" fontWeight="700" fill="#047857">MODS/</text>
        <text x="112" y="16" textAnchor="end" fontSize="8" fill="#059669">*.s5p</text>
      </g>
      <text x="14" y="110" fontSize="8.5" fill="#64748b">保持严格 FAT32 8.3 文件名</text>
    </g>
    <path className="swipe" d="M190 96 h34" stroke={G.blue} strokeWidth="4" strokeLinecap="round" />
    <path d="M222 89 l10 7 -10 7" fill="none" stroke={G.blue} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <g transform="translate(242 44)">
      <rect x="0" y="0" width="96" height="72" rx="10" fill="#1f2937" />
      <rect x="7" y="7" width="82" height="58" rx="6" fill="#0b1220" />
      <text x="48" y="30" textAnchor="middle" fontSize="9" fontWeight="700" fill="#e2e8f0">相机</text>
      <text x="48" y="44" textAnchor="middle" fontSize="8" fill="#94a3b8">SD 卡槽 1</text>
      <rect x="36" y="50" width="24" height="7" rx="2" fill="#334155" />
    </g>
    <g transform="translate(70 162)">
      <rect x="0" y="0" width="220" height="30" rx="15" fill="#ffffff" stroke="#dbe6f7" />
      <circle cx="16" cy="15" r="5" fill={G.amber} />
      <text x="28" y="19" fontSize="10.5" fontWeight="700" fill="#92400e">拷贝完成后，把 SD 卡插回相机</text>
    </g>
  </svg>;
}

export function ArtRestore() {
  return <svg className="wiz-art" viewBox="0 0 360 230" role="img" aria-label="两种救砖方式">
    <rect x="0" y="0" width="360" height="230" rx="20" fill="#f8fbff" />
    <g transform="translate(14 14)">
      <rect x="0" y="0" width="160" height="202" rx="16" fill="#ffffff" stroke="#dbe6f7" strokeWidth="2" />
      <text x="12" y="24" fontSize="11" fontWeight="800" fill="#1e293b">方式一 · 菜单更新</text>
      <g transform="translate(14 38)">
        <rect x="0" y="0" width="132" height="80" rx="8" fill="#1f2937" />
        <rect x="6" y="6" width="120" height="68" rx="5" fill="#0f172a" />
        <text x="12" y="20" fontSize="7.5" fill="#94a3b8">MENU → 设置 → 其他</text>
        <text x="12" y="34" fontSize="7.5" fill="#cbd5e1">版本显示</text>
        <rect x="10" y="42" width="112" height="14" rx="4" fill="#1d4ed8" opacity=".5" />
        <text x="16" y="52" fontSize="7.5" fontWeight="700" fill="#ffffff">固件更新</text>
        <text x="12" y="68" fontSize="6.5" fill="#64748b">使用官方 S5___Vxx.bin</text>
      </g>
      <text x="12" y="136" fontSize="8.5" fill="#64748b">适用于：能正常开机、能进入菜单</text>
      <text x="12" y="152" fontSize="8.5" fill="#64748b">需要：满电原厂电池</text>
      <rect x="12" y="166" width="136" height="24" rx="8" fill="#eff6ff" />
      <text x="20" y="182" fontSize="8.5" fontWeight="700" fill="#1e40af">官方固件 .bin</text>
    </g>
    <g transform="translate(186 14)">
      <rect x="0" y="0" width="160" height="202" rx="16" fill="#ffffff" stroke="#fecaca" strokeWidth="2" />
      <text x="12" y="24" fontSize="11" fontWeight="800" fill="#991b1b">方式二 · 通道 4 盲刷</text>
      <g transform="translate(14 38)">
        <rect x="0" y="0" width="132" height="80" rx="8" fill="#1f2937" />
        <circle cx="36" cy="40" r="20" fill="#111827" stroke="#475569" strokeWidth="2" />
        <text x="36" y="38" textAnchor="middle" fontSize="6.5" fill="#cbd5e1">自拍</text>
        <text x="36" y="47" textAnchor="middle" fontSize="6.5" fill="#cbd5e1">计时</text>
        <circle cx="84" cy="30" r="13" fill="#111827" stroke="#475569" strokeWidth="2" />
        <text x="84" y="33" textAnchor="middle" fontSize="6" fill="#cbd5e1">AF-ON</text>
        <circle cx="84" cy="58" r="13" fill="#111827" stroke="#475569" strokeWidth="2" />
        <text x="84" y="61" textAnchor="middle" fontSize="6" fill="#cbd5e1">PLAY</text>
        <text x="112" y="34" fontSize="6.5" fill="#94a3b8">+ 电池</text>
      </g>
      <text x="12" y="136" fontSize="8.5" fill="#64748b">适用于：黑屏 / 按键无响应</text>
      <text x="12" y="152" fontSize="8.5" fill="#64748b">先 OFF → 拨盘自拍 → 按两键 → 插电池</text>
      <rect x="12" y="166" width="136" height="24" rx="8" fill="#fef2f2" />
      <text x="20" y="182" fontSize="8.5" fontWeight="700" fill="#991b1b">MC801.upd（严禁 MC801e.upd）</text>
    </g>
  </svg>;
}

export function ArtRestoreSd() {
  return <svg className="wiz-art" viewBox="0 0 360 210" role="img" aria-label="准备官方固件与 MC801.upd">
    <rect x="0" y="0" width="360" height="210" rx="20" fill="#f8fbff" />
    <g transform="translate(24 28)">
      <rect x="0" y="0" width="168" height="132" rx="14" fill="#ffffff" stroke="#dbe6f7" strokeWidth="2" />
      <text x="14" y="24" fontSize="11" fontWeight="800" fill="#1e293b">SD 卡根目录</text>
      <g transform="translate(14 38)">
        <rect x="0" y="0" width="140" height="26" rx="6" fill="#eff6ff" />
        <path d="M8 6 h10 l4 4 v10 h-14 z" fill="#60a5fa" />
        <text x="30" y="17" fontSize="9.5" fontWeight="700" fill="#1e40af">S5___V30.bin</text>
      </g>
      <g transform="translate(14 70)">
        <rect x="0" y="0" width="140" height="26" rx="6" fill="#fff7ed" />
        <path d="M8 6 h14 v14 h-14 z" fill="#fbbf24" />
        <text x="30" y="17" fontSize="9.5" fontWeight="700" fill="#b45309">MC801.upd</text>
      </g>
      <text x="14" y="112" fontSize="8.2" fill="#b91c1c">不要同时放 MC801e.upd</text>
      <text x="14" y="124" fontSize="8.2" fill="#64748b">保持严格 FAT32 8.3 文件名</text>
    </g>
    <path className="swipe" d="M204 96 h30" stroke={G.blue} strokeWidth="4" strokeLinecap="round" />
    <path d="M230 89 l10 7 -10 7" fill="none" stroke={G.blue} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <g transform="translate(248 44)">
      <rect x="0" y="0" width="88" height="72" rx="10" fill="#1f2937" />
      <rect x="7" y="7" width="74" height="58" rx="6" fill="#0b1220" />
      <text x="44" y="30" textAnchor="middle" fontSize="9" fontWeight="700" fill="#e2e8f0">相机</text>
      <text x="44" y="44" textAnchor="middle" fontSize="8" fill="#94a3b8">SD 卡槽 1</text>
      <rect x="32" y="50" width="24" height="7" rx="2" fill="#334155" />
    </g>
    <g transform="translate(64 170)">
      <rect x="0" y="0" width="232" height="28" rx="14" fill="#ffffff" stroke="#dbe6f7" />
      <circle cx="15" cy="14" r="4" fill={G.amber} />
      <text x="26" y="18" fontSize="10.5" fontWeight="700" fill="#92400e">两个文件都放 SD 卡根目录</text>
    </g>
  </svg>;
}

export function ArtUninstall() {
  return <svg className="wiz-art" viewBox="0 0 360 200" role="img" aria-label="卸载恢复原厂">
    <rect x="0" y="0" width="360" height="200" rx="20" fill="#fff7f7" />
    <CameraBack x={40} y={16} scale={0.66} />
    <g transform="translate(196 34)">
      <circle cx="56" cy="56" r="44" fill="#fee2e2" />
      <path d="M56 18 a38 38 0 1 1 -27 11" fill="none" stroke={G.red} strokeWidth="5" strokeLinecap="round" />
      <path d="M22 20 l8 12 -14 3" fill="none" stroke={G.red} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="39" y="46" width="34" height="24" rx="6" fill="#ffffff" stroke={G.red} strokeWidth="2.5" />
      <text x="56" y="62" textAnchor="middle" fontSize="9" fontWeight="800" fill="#991b1b">原厂</text>
    </g>
    <g transform="translate(70 156)">
      <rect x="0" y="0" width="220" height="28" rx="14" fill="#ffffff" stroke="#fecaca" />
      <circle cx="15" cy="14" r="4" fill="#ef4444" />
      <text x="26" y="18" fontSize="10.5" fontWeight="700" fill="#991b1b">仅恢复 2 KiB postboot2，不触碰主程序</text>
    </g>
  </svg>;
}
