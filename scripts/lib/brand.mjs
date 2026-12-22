// 站点 logo「U 与 o」。顶栏、页脚、分享图和网页图标都从这里取：换 logo 只改这一个文件，
// 再运行 node scripts/og-images.mjs 重新生成分享图和网页图标，最后运行 node scripts/sync.mjs。
// 图形按 64×64、圆角 18 的方块设计，线条颜色由用到的地方决定。
export const LOGO_GLYPH = `<path d="M15 15.5V34a15.5 15.5 0 0 0 31 0" stroke-width="9.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="46" cy="16" r="6.85" stroke-width="5.7"/>`;

// 完整的 logo（方块加图形），用于网页图标和分享图。
export const logoSvg = (background, foreground = "#fff") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="${background}"/><g fill="none" stroke="${foreground}">${LOGO_GLYPH}</g></svg>`;

// 把几张 PNG 打包成 .ico（Windows Vista 起支持内嵌 PNG）。pngs 是 [[边长, Buffer]]。
export function icoFile(pngs) {
  const header = Buffer.alloc(6 + pngs.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(([size, png], i) => {
    const at = 6 + i * 16;
    header.writeUInt8(size % 256, at);
    header.writeUInt8(size % 256, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...pngs.map(([, png]) => png)]);
}
