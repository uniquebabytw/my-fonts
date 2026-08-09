const inputName = document.getElementById("nameInput");
const mainTexts = Array.from(document.querySelectorAll(".main-text"));

/*
  這是一個專門用來偵測「缺字」的小字型。
  如果原本字型沒有某個字，瀏覽器會落到這個偵測字型，
  我們就能知道該字型其實不支援，而不是被正黑體偷偷補字。
*/
const SENTINEL_FONT_BASE64 =
  "d09GMgABAAAAAAFoAAoAAAAAA5QAAAEhAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAABmAANAogOwE2AiQDBgsGAAQgBYJ3By8b9AIAHgl2DDKHeOqLiQi+3++35973zWkeCc0s0UQjiZCI1mlaLVWGEqgkz+RnefNCEapQlExRCEn48dvtZ0NQu9gUD+a0s/T5SLqA8i5KIQ0/4DygtDYa2sb4EY4GYtMbejSPWgnHfjmjnL/jRkUh3ADXdqEs8zeky8/MgJA10dYBs4AEvJcIPuiXJQIkUCBQRR1QAKJ6PIhupb29nd7iQxcIBJun//zE+a9H/obPx7dflD87LPKHyBIIhKiXvIUIP6MJJFWe3gtA0xUCYQwBkpoxAbIJ4wIUNawez8miaAiz9k0mXecym3dtFrAaXv9m1Yg7x50ciIxnVN32qHcaviGTiWURqovgmoaKqU0oBgXrDmg21/CwhQ0WtYlI9TOB";

const SENTINEL_FONT_NAME = "MissingGlyphSentinel";

/* 取得每個欄位真正使用的第一順位字型 */
function getPrimaryFontFamily(element) {
  const family = getComputedStyle(element)
    .fontFamily
    .split(",")[0]
    .trim();

  return family.replace(/^["']|["']$/g, "");
}

const originalFonts = new Map();

mainTexts.forEach(element => {
  originalFonts.set(
    element,
    getPrimaryFontFamily(element)
  );
});

/* 建立偵測字型 */
const sentinelFont = new FontFace(
  SENTINEL_FONT_NAME,
  `url(data:font/woff2;base64,${SENTINEL_FONT_BASE64})`
);

/* 等待偵測字型與12個字型載入完成 */
const fontsReadyPromise = (async () => {

  await sentinelFont.load();
  document.fonts.add(sentinelFont);

  const fontNames =
    [...new Set(originalFonts.values())];

  await Promise.all(
    fontNames.map(fontName =>
      document.fonts
        .load(`96px "${fontName}"`)
        .catch(() => [])
    )
  );

  await document.fonts.ready;

})();

/* Canvas 用來實際比較字形 */
const canvas = document.createElement("canvas");

canvas.width = 220;
canvas.height = 160;

const ctx = canvas.getContext(
  "2d",
  { willReadFrequently: true }
);

/*
  將一個字畫出來後產生「字形指紋」
*/
function getGlyphSignature(char, fontStack) {

  ctx.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  );

  ctx.font = `96px ${fontStack}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#000";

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

  let hash = 2166136261;

  /*
    比較實際畫出的像素
  */
  for (
    let i = 3;
    i < imageData.length;
    i += 4
  ) {
    hash ^= imageData[i];
    hash = Math.imul(
      hash,
      16777619
    );
  }

  /*
    再加上字寬，
    降低不同字形剛好相同的可能性
  */
  const width =
    Math.round(
      ctx.measureText(char).width * 1000
    );

  return `${hash >>> 0}:${width}`;
}

/*
  快取判斷結果。
  同一個「字型＋文字」不用一直重新計算。
*/
const supportCache = new Map();

/*
  判斷某個字型是否真的有某一個字
*/
function fontHasCharacter(
  fontFamily,
  char
) {

  /* 空白直接視為支援 */
  if (/^\s$/u.test(char)) {
    return true;
  }

  const cacheKey =
    `${fontFamily}|${char}`;

  if (
    supportCache.has(cacheKey)
  ) {
    return supportCache.get(
      cacheKey
    );
  }

  /*
    第一張：
    原字型 + 偵測字型

    如果原字型有這個字，
    就會由原字型畫。

    如果原字型沒有，
    就會掉到偵測字型。
  */
  const targetSignature =
    getGlyphSignature(
      char,
      `"${fontFamily}", "${SENTINEL_FONT_NAME}"`
    );

  /*
    第二張：
    只有偵測字型
  */
  const sentinelSignature =
    getGlyphSignature(
      char,
      `"${SENTINEL_FONT_NAME}"`
    );

  /*
    兩張完全一樣
    ＝ 原字型沒有這個字
  */
  const supported =
    targetSignature !==
    sentinelSignature;

  supportCache.set(
    cacheKey,
    supported
  );

  return supported;
}

/*
  檢查整個姓名。

  例如：
  陳彣婷

  陳 ✅
  彣 ❌
  婷 ✅

  只要一個字不支援，
  就回傳 false。
*/
function fontSupportsText(
  fontFamily,
  text
) {

  for (const char of text) {

    if (
      !fontHasCharacter(
        fontFamily,
        char
      )
    ) {
      return false;
    }

  }

  return true;
}

let updateVersion = 0;

async function updatePreview() {

  const version =
    ++updateVersion;

  const typedValue =
    inputName.value.trim();

  /*
    沒輸入文字：
    恢復「預覽字型」
  */
  if (
    typedValue === ""
  ) {

    mainTexts.forEach(
      element => {

        element.textContent =
          "預覽字型";

        element.classList.add(
          "placeholder-text"
        );

        element.style.fontFamily =
          "";

        element.style.fontSize =
          "";

      }
    );

    return;
  }

  /*
    確認所有字型載入完成
  */
  try {

    await fontsReadyPromise;

  } catch (error) {

    console.error(
      "字型載入失敗：",
      error
    );

    return;
  }

  /*
    如果等待字型期間
    使用者又輸入了其他文字，
    就放棄舊的一次判斷。
  */
  if (
    version !== updateVersion
  ) {
    return;
  }

  /*
    逐一檢查12個欄位
  */
  mainTexts.forEach(
    element => {

      element.classList.remove(
        "placeholder-text"
      );

      const fontFamily =
        originalFonts.get(
          element
        );

      const supported =
        fontSupportsText(
          fontFamily,
          typedValue
        );

      if (supported) {

        /*
          全部字都有：
          正常顯示姓名
        */
        element.textContent =
          typedValue;

        element.style.fontFamily =
          "";

        element.style.fontSize =
          "";

      } else {

        /*
          只要有一個字不存在：
          整格顯示「無法支援」
        */
        element.textContent =
          "無法支援";

        /*
          「無法支援」本身
          改用一般系統字型
        */
        element.style.fontFamily =
          'Arial, "Noto Sans TC", sans-serif';

        element.style.fontSize =
          "20px";

      }

    }
  );
}

/*
  輸入姓名時立即判斷
*/
inputName.addEventListener(
  "input",
  updatePreview
);
