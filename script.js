const inputName = document.getElementById("nameInput");
const mainTexts = Array.from(
  document.querySelectorAll(".main-text")
);


/* ========================================
   1. 網頁剛開啟時，12格全部空白
======================================== */

mainTexts.forEach(element => {

  element.textContent = "";

  element.classList.remove(
    "placeholder-text"
  );

});


/* ========================================
   2. 記住每一格原本使用的字型
======================================== */

function getPrimaryFontFamily(element) {

  const family =
    getComputedStyle(element)
      .fontFamily
      .split(",")[0]
      .trim();

  return family.replace(
    /^["']|["']$/g,
    ""
  );

}


const originalFonts = new Map();


mainTexts.forEach(element => {

  originalFonts.set(
    element,
    getPrimaryFontFamily(element)
  );

});


/* ========================================
   3. 缺字偵測專用字型
======================================== */

const SENTINEL_FONT_BASE64 =
  "d09GMgABAAAAAAFoAAoAAAAAA5QAAAEhAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAABmAANAogOwE2AiQDBgsGAAQgBYJ3By8b9AIAHgl2DDKHeOqLiQi+3++35973zWkeCc0s0UQjiZCI1mlaLVWGEqgkz+RnefNCEapQlExRCEn48dvtZ0NQu9gUD+a0s/T5SLqA8i5KIQ0/4DygtDYa2sb4EY4GYtMbejSPWgnHfjmjnL/jRkUh3ADXdqEs8zeky8/MgJA10dYBs4AEvJcIPuiXJQIkUCBQRR1QAKJ6PIhupb29nd7iQxcIBJun//zE+a9H/obPx7dflD87LPKHyBIIhKiXvIUIP6MJJFWe3gtA0xUCYQwBkpoxAbIJ4wIUNawez8miaAiz9k0mXecym3dtFrAaXv9m1Yg7x50ciIxnVN32qHcaviGTiWURqovgmoaKqU0oBgXrDmg21/CwhQ0WtYlI9TOB";


const SENTINEL_FONT_NAME =
  "MissingGlyphSentinel";


/* ========================================
   5. 建立 Canvas
======================================== */

const canvas =
  document.createElement("canvas");


canvas.width = 220;
canvas.height = 160;


const ctx =
  canvas.getContext(
    "2d",
    {
      willReadFrequently: true
    }
  );


/* ========================================
   6. 取得字形指紋
      同時檢查實際有沒有畫出筆畫
======================================== */

function getGlyphSignature(
  char,
  fontStack
) {

  ctx.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  );


  ctx.font =
    `96px ${fontStack}`;


  ctx.textBaseline =
    "alphabetic";


  ctx.textAlign =
    "left";


  ctx.fillStyle =
    "#000";


  ctx.fillText(
    char,
    20,
    120
  );


  const imageData =
    ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    ).data;


  /*
    字形雜湊值
  */

  let hash =
    2166136261;


  /*
    實際被畫出來的像素數
  */

  let visiblePixels = 0;


  for (
    let i = 3;
    i < imageData.length;
    i += 4
  ) {

    const alpha =
      imageData[i];


    /*
      有任何實際筆畫
    */

    if (alpha > 0) {

      visiblePixels++;

    }


    hash ^= alpha;


    hash =
      Math.imul(
        hash,
        16777619
      );

  }


  /*
    取得實際字寬
  */

  const width =
    Math.round(
      ctx.measureText(char)
        .width * 1000
    );


  return {

    signature:
      `${hash >>> 0}:${width}`,

    visiblePixels:
      visiblePixels

  };

}


/* ========================================
   7. 快取

   同一個：
   字型 + 字

   判斷過一次之後，
   下一次直接使用結果
======================================== */

const supportCache =
  new Map();


/* ========================================
   8. 檢查單一字
======================================== */

function fontHasCharacter(
  fontFamily,
  char
) {

  /*
    空白正常允許
  */

  if (/^\s$/u.test(char)) {

    return true;

  }


  const cacheKey =
    `${fontFamily}|${char}`;


  /*
    已經判斷過，
    直接讀取快取
  */

  if (
    supportCache.has(cacheKey)
  ) {

    return supportCache.get(
      cacheKey
    );

  }


  /*
    情況A：

    原字型 + Sentinel

    如果原字型真的有這個字，
    應該由原字型畫出。

    如果原字型沒有，
    就會掉到 Sentinel。
  */

  const target =
    getGlyphSignature(
      char,
      `"${fontFamily}", "${SENTINEL_FONT_NAME}"`
    );


  /*
    情況B：

    單獨使用 Sentinel
  */

  if (!reference.has(char)) reference.set(char, getGlyphSignature(
      char,
      `"${SENTINEL_FONT_NAME}"`
    ));
  const sentinel = reference.get(char);


  /* =====================================
     判斷第一種缺字：

     原字型完全沒有該字，
     因此兩者畫出來完全相同
  ===================================== */

  const isFallback =
    target.signature ===
    sentinel.signature;


  /* =====================================
     判斷第二種缺字：

     字型的 cmap 雖然登記有該字，
     但 glyph 本身沒有任何可見筆畫。

     例如：
     畫面上「黃育彥」
     可能只剩「育彥」或「育」
  ===================================== */

  const isBlankGlyph =
    target.visiblePixels < 5;


  /*
    只要發生其中一種，
    都視為不支援
  */

  const supported =
    !isFallback &&
    !isBlankGlyph;


  /*
    儲存結果到快取
  */

  supportCache.set(
    cacheKey,
    supported
  );


  return supported;

}


/* ========================================
   9. 檢查整個姓名
======================================== */

function fontSupportsText(
  fontFamily,
  text
) {

  /*
    for...of 會依 Unicode 字元逐字檢查
  */

  for (const char of text) {


    /*
      姓名裡只要任何一個字
      不支援
    */

    if (
      !fontHasCharacter(
        fontFamily,
        char
      )
    ) {

      /*
        整個姓名都視為不支援
      */

      return false;

    }

  }


  /*
    全部文字都正常
  */

  return true;

}



const reference = new Map();
const pending = new Map();
let sentinelReady;
function prepareReference() {
  if (!sentinelReady) {
    const face = new FontFace(SENTINEL_FONT_NAME,
      'url(data:font/woff2;base64,' + SENTINEL_FONT_BASE64 + ')');
    sentinelReady = face.load().then(f => document.fonts.add(f))
      .catch(e => { sentinelReady = null; throw e; });
  }
  return sentinelReady;
}
function prepareFont(name) {
  if (!pending.has(name)) {
    const task = document.fonts.load('96px "' + name + '"').then(faces => {
      if (!faces.length) throw Error('找不到字型 ' + name);
    }).catch(e => { pending.delete(name); throw e; });
    pending.set(name, task);
  }
  return pending.get(name);
}
// HTML 分成兩欄，依畫面由上而下排列。
const ordered = [...mainTexts].sort((a,b) =>
  parseInt(a.nextElementSibling.textContent.match(/\d+/)[0],10) -
  parseInt(b.nextElementSibling.textContent.match(/\d+/)[0],10));
function warmUp(count) {
  prepareReference().catch(console.warn);
  for (const el of ordered.slice(0,count))
    prepareFont(originalFonts.get(el)).catch(console.warn);
}
warmUp(2);
inputName.addEventListener('focus', () => warmUp(12), {once:true});

function display(el, value, status=false) {
  el.style.fontFamily = status ? 'system-ui, sans-serif' : '';
  el.style.fontSize = status ? '18px' : '';
  el.textContent = value;
}
let revision = 0;
async function render(el, text, id) {
  const name = originalFonts.get(el);
  display(el, '載入中…', true);
  try {
    await Promise.all([prepareReference(), prepareFont(name)]);
    if (revision !== id) return;
    if (fontSupportsText(name, text)) display(el, text);
    else display(el, '無法支援', true);
  } catch (error) {
    if (revision === id) display(el, '載入失敗', true);
    console.warn(name, error);
  }
}
let composing = false;
let frame;
function refresh(event) {
  const id = ++revision;
  cancelAnimationFrame(frame);
  const text = inputName.value.trim();
  if (!text || composing || event?.isComposing) {
    for (const el of ordered) display(el, '');
    return;
  }
  frame = requestAnimationFrame(() => {
    for (const el of ordered) render(el, text, id);
  });
}
inputName.addEventListener('compositionstart', () => { composing = true; refresh(); });
inputName.addEventListener('compositionend', () => { composing = false; refresh(); });
inputName.addEventListener('input', refresh);
refresh();
