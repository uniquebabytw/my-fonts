// 姓名預覽。沿用 style.css 的字型名稱、字型檔與 12 格版面。
(() => {
  'use strict';

  const input = document.getElementById('nameInput');
  const cells = [...document.querySelectorAll('.main-text')];
  if (!input || !cells.length) return;

  // 相容舊版 HTML。先一次清空，再讀取樣式，避免反覆排版。
  for (const el of cells) {
    el.textContent = '';
    el.classList.remove('placeholder-text');
  }

  const previews = cells.map((el, index) => {
    const family = getComputedStyle(el).fontFamily.split(',')[0].trim();
    const number = el.nextElementSibling?.textContent.match(/\d+/);
    return {
      el,
      order: number ? Number(number[0]) : index + 1,
      family: family.replace(/^["']|["']$/g, ''),
      known: new Map(),
      ready: false,
      pending: false,
      status: false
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

  let text = '';
  let chars = [];
  let composing = false;

  function display(preview, value, status = false) {
    const el = preview.el;
    if (status !== preview.status) {
      el.style.fontFamily = status ? 'system-ui, sans-serif' : '';
      el.style.fontSize = status ? '18px' : '';
      preview.status = status;
    }
    if (el.textContent !== value) el.textContent = value;
  }

  function render(preview) {
    if (!text) return display(preview, '');
    if (!preview.ready) return display(preview, '載入中…', true);

    try {
      const ok = chars.every(char => supports(preview, char));
      display(preview, ok ? text : '無法支援', !ok);
    } catch (error) {
      display(preview, '載入失敗', true);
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
      if (text) render(preview);
    } catch (error) {
      if (text) display(preview, '載入失敗', true);
      console.warn(preview.family, error);
    } finally {
      preview.pending = false;
    }
  }

  function warmUp() {
    for (const preview of previews) load(preview);
  }

  function refresh(event) {
    text = composing || event?.isComposing ? '' : input.value.trim();
    chars = [...new Set(text)].filter(char => !/\s/u.test(char));
    if (text) warmUp();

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
