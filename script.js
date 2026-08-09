const inputName = document.getElementById("nameInput");
const mainTexts = Array.from(document.querySelectorAll(".main-text"));

/* =========================
   1. 一開始全部空白
========================= */

mainTexts.forEach(element => {
  element.textContent = "";
  element.classList.remove("placeholder-text");
});


/* =========================
   2. 記住12個欄位原本字型
========================= */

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


/* =========================
   3. 缺字偵測專用字型
========================= */

const SENTINEL_FONT_BASE64 =
  "d09GMgABAAAAAAFoAAoAAAAAA5QAAAEhAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAABmAANAogOwE2AiQDBgsGAAQgBYJ3By8b9AIAHgl2DDKHeOqLiQi+3++35973zWkeCc0s0UQjiZCI1mlaLVWGEqgkz+RnefNCEapQlExRCEn48dvtZ0NQu9gUD+a0s/T5SLqA8i5KIQ0/4DygtDYa2sb4EY4GYtMbejSPWgnHfjmjnL/jRkUh3ADXdqEs8zeky8/MgJA10dYBs4AEvJcIPuiXJQIkUCBQRR1QAKJ6PIhupb29nd7iQxcIBJun//zE+a9H/obPx7dflD87LPKHyBIIhKiXvIUIP6MJJFWe3gtA0xUCYQwBkpoxAbIJ4wIUNawez8miaAiz9k0mXecym3dtFrAaXv9m1Yg7x50ciIxnVN32qHcaviGTiWURqovgmoaKqU0oBgXrDmg21/CwhQ0WtYlI9TOB";

const SENTINEL_FONT_NAME =
  "MissingGlyphSentinel";


/* =========================
   4. 第一次輸入後才載入字型
========================= */

let fontsReadyPromise = null;

function ensureFontsLoaded() {

  if (fontsReadyPromise) {
    return fontsReadyPromise;
  }

  fontsReadyPromise = (async () => {

    /* 載入缺字偵測字型 */

    const sentinelFont = new FontFace(
      SENTINEL_FONT_NAME,
      `url(data:font/woff2;base64,${SENTINEL_FONT_BASE64})`
    );

    await sentinelFont.load();

    document.fonts.add(
      sentinelFont
    );


    /* 這時候才載入12個實際字型 */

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

  return fontsReadyPromise;
}


/* =========================
   5. 建立 Canvas
========================= */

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


/* =========================
   6. 取得字形指紋
========================= */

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

  let hash =
    2166136261;

  for (
    let i = 3;
    i < imageData.length;
    i += 4
  ) {

    hash ^= imageData[i];

    hash =
      Math.imul(
        hash,
        16777619
      );

  }

  const width =
    Math.round(
      ctx.measureText(char)
        .width * 1000
    );

  return `${hash >>> 0}:${width}`;
}


/* =========================
   7. 快取判斷結果
========================= */

const supportCache =
  new Map();


/* =========================
   8. 檢查單一文字
========================= */

function fontHasCharacter(
  fontFamily,
  char
) {

  /* 空白直接支援 */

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
    原字型存在該文字：
    → 由原字型畫

    原字型不存在：
    → 掉到 Sentinel 字型
  */

  const targetSignature =
    getGlyphSignature(
      char,
      `"${fontFamily}", "${SENTINEL_FONT_NAME}"`
    );


  const sentinelSignature =
    getGlyphSignature(
      char,
      `"${SENTINEL_FONT_NAME}"`
    );


  const supported =
    targetSignature !==
    sentinelSignature;


  supportCache.set(
    cacheKey,
    supported
  );


  return supported;
}


/* =========================
   9. 檢查整個姓名
========================= */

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


/* =========================
   10. 更新12個字型
========================= */

let updateVersion = 0;

async function updatePreview() {

  const version =
    ++updateVersion;

  const typedValue =
    inputName.value.trim();


  /* 使用者把姓名刪掉 */

  if (typedValue === "") {

    mainTexts.forEach(
      element => {

        element.textContent = "";

        element.style.fontFamily =
          "";

        element.style.fontSize =
          "";

      }
    );

    return;
  }


  /*
    第一次輸入名字時
    才開始載入12個字型
  */

  try {

    await ensureFontsLoaded();

  } catch (error) {

    console.error(
      "字型載入失敗：",
      error
    );

    return;
  }


  /*
    如果載入期間
    使用者已經輸入新內容
    就停止這次舊判斷
  */

  if (
    version !== updateVersion
  ) {

    return;

  }


  /* 檢查12個字型 */

  mainTexts.forEach(
    element => {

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

        element.textContent =
          typedValue;

        element.style.fontFamily =
          "";

        element.style.fontSize =
          "";

      } else {

        element.textContent =
          "無法支援";

        element.style.fontFamily =
          'Arial, "Noto Sans TC", sans-serif';

        element.style.fontSize =
          "20px";

      }

    }
  );

}


/* =========================
   11. 輸入停止0.15秒後再判斷
========================= */

let inputTimer = null;

inputName.addEventListener(
  "input",
  function () {

    clearTimeout(
      inputTimer
    );


    /*
      如果已經全部刪掉，
      立即清空，
      不需要等0.15秒
    */

    if (
      inputName.value.trim() === ""
    ) {

      mainTexts.forEach(
        element => {

          element.textContent = "";

          element.style.fontFamily =
            "";

          element.style.fontSize =
            "";

        }
      );

      return;

    }


    inputTimer =
      setTimeout(
        function () {

          updatePreview();

        },
        150
      );

  }
);
