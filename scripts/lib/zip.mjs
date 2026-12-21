import { crc32 } from "node:zlib";

// 不压缩、时间固定的 zip：同样的内容在任何系统和 Node 版本上都生成同样的字节，
// 同步检查和 SHA-256 才不会无故变化。files 是 [压缩包内路径, 内容] 的数组。
export function storedZip(files) {
  const UTF8 = 0x0800, DATE_1980 = 0x0021, UNIX = 3 << 8 | 20, MODE_644 = 0o100644 * 0x10000;
  const locals = [], centrals = [];
  let offset = 0;
  for (const [path, content] of files) {
    const name = Buffer.from(path), data = Buffer.from(content);
    // 本地文件头和中央目录共用的 26 字节：版本、标志、压缩方式、时间、日期、CRC、大小、文件名长度、扩展长度。
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(UTF8, 2);
    shared.writeUInt16LE(DATE_1980, 8);
    shared.writeUInt32LE(crc32(data), 10);
    shared.writeUInt32LE(data.length, 14);
    shared.writeUInt32LE(data.length, 18);
    shared.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from("PK\x03\x04"), shared, name, data]);
    const head = Buffer.alloc(6), tail = Buffer.alloc(14);
    head.write("PK\x01\x02");
    head.writeUInt16LE(UNIX, 4);
    tail.writeUInt32LE(MODE_644, 6);
    tail.writeUInt32LE(offset, 10);
    centrals.push(head, shared, tail, name);
    locals.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.write("PK\x05\x06");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
