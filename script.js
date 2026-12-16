// 姓名預覽。中文在上、英文在下，保留 12 格各自的字型與預載順序。
(() => {
  'use strict';

  const input = document.getElementById('nameInput');
  const cells = [...document.querySelectorAll('.main-text')];
  if (!input || !cells.length) return;

  // 樣式只套在姓名區，每一行分別置中；不變更輸入框或字型編號。
  const style = document.createElement('style');
  style.textContent = `
    .two-col-boxes .main-text {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: minmax(0, 1fr);
      align-items: center;
      justify-items: center;
      overflow: hidden;
      container-type: inline-size;
    }
    .two-col-boxes .main-text.name-pair {
      top: 4%;
      height: 49%;
    }
    .main-text .name-line {
      display: block;
      width: 100%;
      text-align: center;
      white-space: nowrap;
      line-height: 1;
    }
    .main-text .name-note {
      font-family: system-ui, sans-serif;
      font-size: min(18px, 4.15vw);
      line-height: 1.15;
    }
  `;
  document.head.appendChild(style);
  const useContainerWidth = typeof CSS !== 'undefined' && CSS.supports('font-size', '1cqw')
    && CSS.supports('container-type', 'inline-size');

  // 相容舊版 HTML。先一次清空，再讀取樣式，避免反覆排版。
  for (const el of cells) {
    el.textContent = '';
    el.classList.remove('placeholder-text');
  }

  const previews = cells.map((el, index) => {
    const computed = getComputedStyle(el);
    const family = computed.fontFamily.split(',')[0].trim();
    const number = el.nextElementSibling?.textContent.match(/\d+/);
    return {
      el,
      order: number ? Number(number[0]) : index + 1,
      family: family.replace(/^["']|["']$/g, ''),
      known: new Map(),
      ready: false,
      pending: false,
      weight: computed.fontWeight
    };
  }).sort((a, b) => a.order - b.order);

  const fallback = 'MissingGlyphSentinel';
  const data = "d09GMgABAAAAAAFoAAoAAAAAA5QAAAEhAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAABmAANAogOwE2AiQDBgsGAAQgBYJ3By8b9AIAHgl2DDKHeOqLiQi+3++35973zWkeCc0s0UQjiZCI1mlaLVWGEqgkz+RnefNCEapQlExRCEn48dvtZ0NQu9gUD+a0s/T5SLqA8i5KIQ0/4DygtDYa2sb4EY4GYtMbejSPWgnHfjmjnL/jRkUh3ADXdqEs8zeky8/MgJA10dYBs4AEvJcIPuiXJQIkUCBQRR1QAKJ6PIhupb29nd7iQxcIBJun//zE+a9H/obPx7dflD87LPKHyBIIhKiXvIUIP6MJJFWe3gtA0xUCYQwBkpoxAbIJ4wIUNawez8miaAiz9k0mXecym3dtFrAaXv9m1Yg7x50ciIxnVN32qHcaviGTiWURqovgmoaKqU0oBgXrDmg21/CwhQ0WtYlI9TOB";
  const canvas = document.createElement('canvas');
  canvas.width = 220;
  canvas.height = 160;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#000';
  const references = new Map();
  let referenceReady;

  function loadReference() {
    if (!referenceReady) {
      const face = new FontFace(fallback, 'url(data:font/woff2;base64,' + data + ')');
      referenceReady = face.load().then(font => {
        document.fonts.add(font);
      }).catch(error => {
        referenceReady = null;
        throw error;
      });
    }
    return referenceReady;
  }

  // 只保留當頁近期查過的單字，關閉頁面即清除。
  function remember(map, key, value, limit) {
    if (map.size >= limit) map.delete(map.keys().next().value);
    map.set(key, value);
    return value;
  }

  function draw(char, family) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '96px ' + family;
    ctx.fillText(char, 20, 120);
    return {
      pixels: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      width: Math.round(ctx.measureText(char).width * 1000)
    };
  }

  function supports(preview, char) {
    if (preview.known.has(char)) return preview.known.get(char);

    // 缺字時會落到同一個後備字型。對照圖只需為每個字繪製一次。
    const ref = references.get(char) ||
      remember(references, char, draw(char, '"' + fallback + '"'), 24);
    const glyph = draw(char, '"' + preview.family + '", "' + fallback + '"');
    let different = glyph.width !== ref.width;
    let ink = 0;
    // 保留原版 5 個可見像素的門檻，確定有筆畫且不是後備字形就停止。
    for (let i = 3; i < glyph.pixels.length; i += 4) {
      const alpha = glyph.pixels[i];
      if (alpha) ink++;
      if (alpha !== ref.pixels[i]) different = true;
      if (different && ink >= 5) break;
    }
    return remember(preview.known, char, different && ink >= 5, 512);
  }

  let lines = [];
  let composing = false;
  const han = /[\p{Script=Han}\p{Script=Bopomofo}]/u;
  const latin = /\p{Script=Latin}/u;

  function nameLines(text) {
    if (!text) return [];
    const parts = [];
    if (han.test(text) && latin.test(text)) {
      // 支援連在一起的中英文、英文在前、複姓和含空格的英文名。
      const groups = ['', ''];
      let current = -1;
      let pending = '';
      for (const ch of text) {
        const next = han.test(ch) ? 0 : latin.test(ch) ? 1 : -1;
        if (next === -1) {
          pending += ch;
          continue;
        }
        if (current !== -1 && current !== next) {
          groups[current] += pending.trimEnd();
          pending = '';
        }
        groups[next] += pending + ch;
        pending = '';
        current = next;
      }
      groups[current] += pending;
      parts.push(...groups);
    } else {
      parts.push(text);
    }
    return parts.map(value => ({
      value,
      chars: [...new Set(value)].filter(ch => !/\s/u.test(ch))
    }));
  }

  function note(message) {
    const el = document.createElement('span');
    el.className = 'name-line name-note';
    el.textContent = message;
    return el;
  }

  function makeLine(preview, part, index) {
    if (!part.chars.every(ch => supports(preview, ch))) return note('無法支援');
    const pair = lines.length === 2;
    const upper = pair && index === 0;
    const maxSize = !pair ? 1 : upper ? 0.94 : 0.78;
    // 先量整行，使用字型實際寬度，長字只縮小該行。上排兩側為圓孔留白。
    ctx.font = preview.weight + ' 96px "' + preview.family + '", sans-serif';
    const size = ctx.measureText(part.value);
    const ink = Math.max(size.width, size.actualBoundingBoxLeft + size.actualBoundingBoxRight || 0);
    const fit = (upper ? 69 : 94) * 96 / Math.max(1, ink);
    const limit = useContainerWidth
      ? fit + 'cqw'
      : (fit * 0.34) + 'vw, ' + (fit * 0.34 * 5.2) + 'px';
    const span = document.createElement('span');
    span.className = 'name-line';
    span.style.fontSize = 'min(' + maxSize + 'em, ' + limit + ')';
    span.textContent = part.value;
    return span;
  }

  function render(preview) {
    const el = preview.el;
    el.classList.toggle('name-pair', preview.ready && lines.length === 2);
    if (!lines.length) {
      el.textContent = '';
      return;
    }
    if (!preview.ready) {
      el.replaceChildren(note('載入中…'));
      return;
    }
    try {
      el.replaceChildren(...lines.map((part, i) => makeLine(preview, part, i)));
    } catch (error) {
      el.classList.remove('name-pair');
      el.replaceChildren(note('載入失敗'));
      console.warn(preview.family, error);
    }
  }

  // 每款字型同時只發出一個請求。完成時只讀最新姓名，避免舊結果覆蓋。
  async function load(preview) {
    if (preview.ready || preview.pending) return;
    preview.pending = true;
    try {
      const [faces] = await Promise.all([
        document.fonts.load('96px "' + preview.family + '"'),
        loadReference()
      ]);
      if (!faces.length) throw new Error('找不到字型 ' + preview.family);
      preview.ready = true;
      if (lines.length) render(preview);
    } catch (error) {
      if (lines.length) preview.el.replaceChildren(note('載入失敗'));
      console.warn(preview.family, error);
    } finally {
      preview.pending = false;
    }
  }

  function warmUp() {
    for (const preview of previews) load(preview);
  }

  function refresh(event) {
    const value = composing || event?.isComposing ? '' : input.value.trim().replace(/\s+/gu, ' ');
    lines = nameLines(value);
    if (lines.length) warmUp();

    // 直接更新已就緒的格子，避免把輸入延到下一次動畫幀。
    for (const preview of previews) render(preview);
  }

  input.addEventListener('focus', warmUp);
  input.addEventListener('compositionstart', () => {
    composing = true;
    refresh();
  });
  input.addEventListener('compositionend', () => {
    composing = false;
    refresh();
  });
  input.addEventListener('input', refresh);
  for (const preview of previews.slice(0, 2)) load(preview);
  if (document.activeElement === input) warmUp();
  refresh();
})();
