/* ==========================================================================
   JADE_DoNa LEARNING MASTERY 360° — Bộ sinh mã QR cục bộ (Pure JS, Offline)
   Chuẩn ISO/IEC 18004 — Byte mode UTF-8, Mức sửa lỗi M, Versions 1..10
   ========================================================================== */
(function () {
  "use strict";

  // Bảng cấu hình Version 1..10 cho mức sửa lỗi M (Error Correction Level M)
  // [version, size, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignCoords]
  const VERSION_SPECS = [
    null,
    { v: 1,  size: 21, ec: 10, g1: [1, 16], g2: [0, 0],  align: [] },
    { v: 2,  size: 25, ec: 16, g1: [1, 28], g2: [0, 0],  align: [6, 18] },
    { v: 3,  size: 29, ec: 26, g1: [1, 44], g2: [0, 0],  align: [6, 22] },
    { v: 4,  size: 33, ec: 18, g1: [2, 32], g2: [0, 0],  align: [6, 26] },
    { v: 5,  size: 37, ec: 24, g1: [2, 43], g2: [0, 0],  align: [6, 30] },
    { v: 6,  size: 41, ec: 16, g1: [4, 27], g2: [0, 0],  align: [6, 34] },
    { v: 7,  size: 45, ec: 18, g1: [4, 31], g2: [0, 0],  align: [6, 22, 38] },
    { v: 8,  size: 49, ec: 22, g1: [2, 38], g2: [2, 39], align: [6, 24, 42] },
    { v: 9,  size: 53, ec: 22, g1: [3, 36], g2: [2, 37], align: [6, 26, 46] },
    { v: 10, size: 57, ec: 26, g1: [4, 43], g2: [1, 44], align: [6, 28, 50] },
  ];

  // Bảng GF(256) với đa thức nguyên thủy 0x11D
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncodeBlock(dataBytes, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const buf = new Uint8Array(dataBytes.length + ecLen);
    buf.set(dataBytes, 0);
    for (let i = 0; i < dataBytes.length; i++) {
      const coef = buf[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          buf[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return Array.from(buf.slice(dataBytes.length));
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    const out = [];
    const s = unescape(encodeURIComponent(str));
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function chooseVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      const spec = VERSION_SPECS[v];
      const totalDataBytes = spec.g1[0] * spec.g1[1] + spec.g2[0] * spec.g2[1];
      const countBits = v <= 9 ? 8 : 16;
      const capBytes = Math.floor((totalDataBytes * 8 - 4 - countBits) / 8);
      if (byteLen <= capBytes) return spec;
    }
    throw new Error("Nội dung quá dài cho QR Version 1..10 (tối đa 213 byte UTF-8).");
  }

  function pushBits(bits, val, len) {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  }

  function buildDataCodewords(bytes, spec) {
    const totalDataBytes = spec.g1[0] * spec.g1[1] + spec.g2[0] * spec.g2[1];
    const totalBits = totalDataBytes * 8;
    const countBits = spec.v <= 9 ? 8 : 16;
    const bits = [];

    pushBits(bits, 0b0100, 4); // Byte mode
    pushBits(bits, bytes.length, countBits);
    for (let i = 0; i < bytes.length; i++) {
      pushBits(bits, bytes[i], 8);
    }

    // Terminator tối đa 4 bit
    const term = Math.min(4, totalBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);

    // Làm tròn tới bội số 8 bit
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      codewords.push(b);
    }

    // Pad bytes xen kẽ 0xEC, 0x11
    let padToggle = true;
    while (codewords.length < totalDataBytes) {
      codewords.push(padToggle ? 0xec : 0x11);
      padToggle = !padToggle;
    }
    return codewords;
  }

  function buildBlocksAndInterleave(dataCodewords, spec) {
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;

    for (let i = 0; i < spec.g1[0]; i++) {
      const blk = dataCodewords.slice(offset, offset + spec.g1[1]);
      offset += spec.g1[1];
      dataBlocks.push(blk);
      ecBlocks.push(rsEncodeBlock(blk, spec.ec));
    }
    for (let i = 0; i < spec.g2[0]; i++) {
      const blk = dataCodewords.slice(offset, offset + spec.g2[1]);
      offset += spec.g2[1];
      dataBlocks.push(blk);
      ecBlocks.push(rsEncodeBlock(blk, spec.ec));
    }

    const interleaved = [];
    const maxDataLen = Math.max(spec.g1[1], spec.g2[1]);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) interleaved.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < spec.ec; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        interleaved.push(ecBlocks[b][i]);
      }
    }
    return { interleaved, dataBlocks, ecBlocks };
  }

  function computeFormatBits(maskPattern) {
    // EC Level M = 00
    const data = (0b00 << 3) | (maskPattern & 7);
    let rem = data << 10;
    const gen = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) {
        rem ^= gen << (i - 10);
      }
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function computeVersionBits(version) {
    let rem = version << 12;
    const gen = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) {
        rem ^= gen << (i - 12);
      }
    }
    return (version << 12) | rem;
  }

  function createMatrix(size) {
    const m = [];
    for (let r = 0; r < size; r++) {
      m.push(new Int8Array(size).fill(-1));
    }
    return m;
  }

  function createBaseMatrix(spec) {
    const size = spec.size;
    const m = createMatrix(size);
    const reserved = [];
    for (let r = 0; r < size; r++) reserved.push(new Uint8Array(size));

    function setFunc(r, c, val) {
      if (r < 0 || r >= size || c < 0 || c >= size) return;
      m[r][c] = val ? 1 : 0;
      reserved[r][c] = 1;
    }

    function placeFinder(top, left) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = top + dr;
          const c = left + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          if (!inOuter) {
            setFunc(r, c, 0);
            continue;
          }
          const isDark =
            dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
          setFunc(r, c, isDark ? 1 : 0);
        }
      }
    }

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    // Alignment patterns (bỏ qua 3 góc chứa Finder)
    const coords = spec.align;
    for (let i = 0; i < coords.length; i++) {
      for (let j = 0; j < coords.length; j++) {
        const cr = coords[i];
        const cc = coords[j];
        if (
          (cr === 6 && cc === 6) ||
          (cr === 6 && cc === coords[coords.length - 1]) ||
          (cr === coords[coords.length - 1] && cc === 6)
        ) {
          continue;
        }
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dist = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(cr + dr, cc + dc, dist === 2 || dist === 0 ? 1 : 0);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const bit = i % 2 === 0 ? 1 : 0;
      if (!reserved[6][i]) setFunc(6, i, bit);
      if (!reserved[i][6]) setFunc(i, 6, bit);
    }

    // Dark module
    setFunc(4 * spec.v + 9, 8, 1);

    // Reserve Format Information areas
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        if (!reserved[8][i]) { m[8][i] = 0; reserved[8][i] = 1; }
        if (!reserved[i][8]) { m[i][8] = 0; reserved[i][8] = 1; }
      }
    }
    for (let i = 0; i < 8; i++) {
      if (!reserved[8][size - 1 - i]) { m[8][size - 1 - i] = 0; reserved[8][size - 1 - i] = 1; }
    }
    for (let i = 0; i < 7; i++) {
      if (!reserved[size - 1 - i][8]) { m[size - 1 - i][8] = 0; reserved[size - 1 - i][8] = 1; }
    }

    // Version info cho Version >= 7
    if (spec.v >= 7) {
      const vbits = computeVersionBits(spec.v);
      for (let i = 0; i < 18; i++) {
        const bit = (vbits >>> i) & 1;
        const a = Math.floor(i / 3);
        const b = size - 11 + (i % 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    return { m, reserved };
  }

  function applyFormatInfo(matrix, size, maskPattern) {
    const bits = computeFormatBits(maskPattern);
    // Bit 14..0 quanh góc trên trái
    for (let i = 0; i <= 5; i++) matrix[8][i] = (bits >>> (14 - i)) & 1;
    matrix[8][7] = (bits >>> 8) & 1;
    matrix[8][8] = (bits >>> 7) & 1;
    matrix[7][8] = (bits >>> 6) & 1;
    for (let i = 0; i <= 5; i++) matrix[5 - i][8] = (bits >>> (5 - i)) & 1;

    // Bản sao dưới-trái và trên-phải
    for (let i = 0; i <= 6; i++) matrix[size - 1 - i][8] = (bits >>> (14 - i)) & 1;
    for (let i = 0; i <= 7; i++) matrix[8][size - 8 + i] = (bits >>> (7 - i)) & 1;
  }

  function maskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function placeDataBits(matrix, reserved, size, codewords, maskPattern) {
    let byteIdx = 0;
    let bitIdx = 7;
    let upward = true;
    for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
      if (rightCol === 6) rightCol = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = rightCol - dx;
          if (reserved[r][c]) continue;
          let bit = 0;
          if (byteIdx < codewords.length) {
            bit = (codewords[byteIdx] >>> bitIdx) & 1;
            bitIdx--;
            if (bitIdx < 0) {
              bitIdx = 7;
              byteIdx++;
            }
          }
          if (maskFn(maskPattern, r, c)) bit ^= 1;
          matrix[r][c] = bit;
        }
      }
      upward = !upward;
    }
  }

  function calcPenalty(matrix, size) {
    let penalty = 0;

    // Luật 1: 5+ module liên tiếp cùng màu theo hàng / cột
    for (let r = 0; r < size; r++) {
      let runColor = matrix[r][0];
      let runLen = 1;
      for (let c = 1; c < size; c++) {
        if (matrix[r][c] === runColor) {
          runLen++;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runColor = matrix[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    for (let c = 0; c < size; c++) {
      let runColor = matrix[0][c];
      let runLen = 1;
      for (let r = 1; r < size; r++) {
        if (matrix[r][c] === runColor) {
          runLen++;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runColor = matrix[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }

    // Luật 2: Khối 2x2 cùng màu
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = matrix[r][c];
        if (v === matrix[r][c + 1] && v === matrix[r + 1][c] && v === matrix[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }

    // Luật 3: Mẫu giống finder (1:1:3:1:1 kèm 4 trắng 1 bên)
    const patA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const patB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c <= size - 11; c++) {
        let mA = true;
        let mB = true;
        for (let k = 0; k < 11; k++) {
          if (matrix[r][c + k] !== patA[k]) mA = false;
          if (matrix[r][c + k] !== patB[k]) mB = false;
        }
        if (mA || mB) penalty += 40;
      }
    }
    for (let c = 0; c < size; c++) {
      for (let r = 0; r <= size - 11; r++) {
        let mA = true;
        let mB = true;
        for (let k = 0; k < 11; k++) {
          if (matrix[r + k][c] !== patA[k]) mA = false;
          if (matrix[r + k][c] !== patB[k]) mB = false;
        }
        if (mA || mB) penalty += 40;
      }
    }

    // Luật 4: Tỷ lệ module tối so với 50%
    let dark = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (matrix[r][c] === 1) dark++;
      }
    }
    const total = size * size;
    const pct = (dark * 100) / total;
    const k = Math.floor(Math.abs(pct - 50) / 5);
    penalty += k * 10;

    return penalty;
  }

  function cloneMatrix(src) {
    return src.map((row) => new Int8Array(row));
  }

  function encode(text) {
    const clean = String(text || "").trim();
    if (!clean) throw new Error("Chưa có đường dẫn để tạo mã QR.");
    const bytes = utf8Bytes(clean);
    const spec = chooseVersion(bytes.length);
    const dataCodewords = buildDataCodewords(bytes, spec);
    const { interleaved, dataBlocks, ecBlocks } = buildBlocksAndInterleave(dataCodewords, spec);
    const { m: base, reserved } = createBaseMatrix(spec);

    let bestMatrix = null;
    let bestMask = 0;
    let bestPenalty = Infinity;

    for (let mask = 0; mask < 8; mask++) {
      const candidate = cloneMatrix(base);
      placeDataBits(candidate, reserved, spec.size, interleaved, mask);
      applyFormatInfo(candidate, spec.size, mask);
      const p = calcPenalty(candidate, spec.size);
      if (p < bestPenalty) {
        bestPenalty = p;
        bestMask = mask;
        bestMatrix = candidate;
      }
    }

    return {
      version: spec.v,
      size: spec.size,
      mask: bestMask,
      matrix: bestMatrix,
      ecLevel: "M",
      dataBlocks,
      ecBlocks,
    };
  }

  function renderToCanvas(canvas, text, options) {
    const opts = Object.assign(
      {
        pixelSize: 260,
        quietZone: 4,
        fg: "#1E4D49",
        bg: "#FFFFFF",
      },
      options || {}
    );
    const qr = encode(text);
    const totalModules = qr.size + opts.quietZone * 2;
    const modPx = Math.max(2, Math.floor(opts.pixelSize / totalModules));
    const exactSize = totalModules * modPx;

    canvas.width = exactSize;
    canvas.height = exactSize;
    canvas.style.width = opts.pixelSize + "px";
    canvas.style.height = opts.pixelSize + "px";

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = opts.bg;
    ctx.fillRect(0, 0, exactSize, exactSize);
    ctx.fillStyle = opts.fg;

    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.matrix[r][c] === 1) {
          ctx.fillRect(
            (c + opts.quietZone) * modPx,
            (r + opts.quietZone) * modPx,
            modPx,
            modPx
          );
        }
      }
    }
    return qr;
  }

  const api = { encode, renderToCanvas, rsEncodeBlock, gfMul, GF_EXP };
  if (typeof window !== "undefined") window.LM360_QR = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
