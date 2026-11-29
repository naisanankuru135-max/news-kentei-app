import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '..', 'public', 'og-image.png');

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#faf9f5" />
  <rect x="0" y="0" width="1200" height="10" fill="#b8331b" />
  <rect x="44" y="44" width="1112" height="542" fill="#ffffff" stroke="#c8c4b8" stroke-width="2" rx="6" />
  <rect x="64" y="64" width="1072" height="502" fill="none" stroke="#e2dfd5" stroke-width="1.5" rx="4" />

  <text x="104" y="132" font-family="Yu Gothic, Meiryo, sans-serif" font-size="22" font-weight="700" fill="#b8331b" letter-spacing="3">
    NEWS KENTEI STUDY NOTEBOOK
  </text>
  <line x1="104" y1="154" x2="1096" y2="154" stroke="#e2dfd5" stroke-width="1.5" />

  <text x="104" y="256" font-family="Yu Mincho, MS PMincho, serif" font-size="72" font-weight="700" fill="#1a1917">
    ニュース検定 総合学習帳
  </text>

  <text x="104" y="328" font-family="Yu Gothic, Meiryo, sans-serif" font-size="30" font-weight="500" fill="#68655e">
    全1,211問演習・2,120公式論点辞書・忘却曲線復習・日刊時事
  </text>

  <g font-family="Yu Gothic, Meiryo, sans-serif" font-size="24" font-weight="600" fill="#1a1917">
    <rect x="104" y="388" width="120" height="52" rx="4" fill="#f3f1ea" stroke="#c8c4b8" stroke-width="1.5" />
    <text x="164" y="422" text-anchor="middle">政治</text>

    <rect x="242" y="388" width="120" height="52" rx="4" fill="#f3f1ea" stroke="#c8c4b8" stroke-width="1.5" />
    <text x="302" y="422" text-anchor="middle">経済</text>

    <rect x="380" y="388" width="120" height="52" rx="4" fill="#f3f1ea" stroke="#c8c4b8" stroke-width="1.5" />
    <text x="440" y="422" text-anchor="middle">国際</text>

    <rect x="518" y="388" width="144" height="52" rx="4" fill="#f3f1ea" stroke="#c8c4b8" stroke-width="1.5" />
    <text x="590" y="422" text-anchor="middle">暮らし</text>

    <rect x="680" y="388" width="168" height="52" rx="4" fill="#f3f1ea" stroke="#c8c4b8" stroke-width="1.5" />
    <text x="764" y="422" text-anchor="middle">社会環境</text>
  </g>

  <line x1="104" y1="484" x2="1096" y2="484" stroke="#e2dfd5" stroke-width="1.5" />
  <text x="104" y="528" font-family="Yu Gothic, Meiryo, sans-serif" font-size="22" fill="#68655e">
    登録不要・オフラインPWA対応 ・ 本番形式45問模試 ・ クラウド同期対応
  </text>
</svg>`;

await sharp(Buffer.from(svg))
  .png({ compressionLevel: 9 })
  .toFile(OUT_PATH);

console.log(`Generated OGP image: ${OUT_PATH}`);
