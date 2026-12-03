import { MenuHeading, MenuRail, MenuRows } from '../../tools/lut/LutMenuPreview';
import '../../tools/lut/LutMenuPreview.css';

const RAIL = ['camera', 'movie', 'custom', 'wrench', 'user', 'play'];
const VIDEO_ROWS = ['视频图像区域', '录制质量', '慢速和快速设置', '切换NTSC/PAL', '录制文件格式', '时间码', '亮度级别', '变形 (4:3)'];
const VIDEO_VALUES = ['FULL', '4K 8bit · 100M 30p', null, 'NTSC', 'MP4', null, '0-255', 'OFF'];
const QUALITY_ROWS = ['4K 10bit 100M 60p', '4K 8bit 100M 30p', '4K 10bit 72M 30p', '4K 8bit 100M 24p', '4K 10bit 72M 24p', 'FHD 8bit 28M 60p'];

/**
 * 录制质量 menu guide in the same dark-LCD illustration language as the LUT guide.
 * Reuses the LUT menu preview's glyph rail, row and heading primitives.
 */
export default function MenuGuideArt() {
  return <div className="rg">
    <div className="rg-main">
      <div className="s5-screen">
        <div className="s5-screen__columns" style={{ gridTemplateColumns: '1.9em minmax(0, 1fr)' }}>
          <MenuRail icons={RAIL} active="movie" />
          <div className="s5-screen__main">
            <MenuHeading>图像格式 1</MenuHeading>
            <MenuRows rows={VIDEO_ROWS} active={1} values={VIDEO_VALUES} />
          </div>
        </div>
      </div>
    </div>
    <div className="rg-keys">
      <span className="rg-key">MENU / SET</span>
      <div className="rg-steps">
        <span><i>1</i>MENU</span>
        <span><i>2</i>视频</span>
        <span><i>3</i>录制质量</span>
      </div>
    </div>
    <div className="rg-zoom">
      <div className="s5-screen rg-quality">
        <div className="s5-screen__list">
          <MenuHeading>录制质量</MenuHeading>
          <MenuRows rows={QUALITY_ROWS} active={1} />
          <span className="s5-screen__back">↶</span>
        </div>
      </div>
      <div className="rg-zoom__copy">
        <strong>看到此页即已触发</strong>
        <small>保持 USB 连接，回到本页点「我已打开录制质量」。</small>
      </div>
    </div>
  </div>;
}
