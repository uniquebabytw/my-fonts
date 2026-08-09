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
   4. 第一次輸入姓名後
      才開始載入字型
======================================== */

let fontsReadyPromise = null;


function ensureFontsLoaded() {

  if (fontsReadyPromise) {

    return fontsReadyPromise;

  }


  fontsReadyPromise = (async () => {

    /* 載入缺字偵測字型 */

    const sentinelFont =
      new FontFace(
        SENTINEL_FONT_NAME,
        `url(data:font/woff2;base64,${SENTINEL_FONT_BASE64})`
      );


    await sentinelFont.load();


    document.fonts.add(
      sentinelFont
    );


    /* 取得12個不同字型名稱 */

    const fontNames =
      [...new Set(
        originalFonts.values()
      )];


    /* 使用者輸入後才載入12個字型 */

    await Promise.all(

      fontNames.map(fontName =>

        document.fonts
          .load(
            `96px "${fontName}"`
          )
          .catch(() => [])

      )

    );


    await document.fonts.ready;

  })();


  return fontsReadyPromise;

}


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

  const sentinel =
    getGlyphSignature(
      char,
      `"${SENTINEL_FONT_NAME}"`
    );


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


/* ========================================
   10. 更新12個字型預覽
======================================== */

let updateVersion = 0;


async function updatePreview() {


  const version =
    ++updateVersion;


  const typedValue =
    inputName.value.trim();


  /* =====================================
     使用者沒有輸入姓名
  ===================================== */

  if (typedValue === "") {


    mainTexts.forEach(
      element => {


        /*
          保持空白
        */

        element.textContent =
          "";


        element.style.fontFamily =
          "";


        element.style.fontSize =
          "";


      }
    );


    return;

  }


  /* =====================================
     第一次真正輸入姓名時
     才載入字型
  ===================================== */

  try {


    await ensureFontsLoaded();


  } catch (error) {


    console.error(
      "字型載入失敗：",
      error
    );


    return;

  }


  /* =====================================
     如果載入期間
     使用者已經輸入其他內容，
     放棄舊的判斷
  ===================================== */

  if (
    version !== updateVersion
  ) {

    return;

  }


  /* =====================================
     逐一檢查12種字型
  ===================================== */

  mainTexts.forEach(
    element => {


      const fontFamily =
        originalFonts.get(
          element
        );


      /*
        檢查這個字型
        能不能完整顯示整個姓名
      */

      const supported =
        fontSupportsText(
          fontFamily,
          typedValue
        );


      /* =================================
         全部字都正常
      ================================= */

      if (supported) {


        element.textContent =
          typedValue;


        /*
          恢復原本CSS設定的字型
        */

        element.style.fontFamily =
          "";


        element.style.fontSize =
          "";


      }


      /* =================================
         只要任何一個字：

         1. 不存在
         2. fallback
         3. 空白 glyph

         都顯示「無法支援」
      ================================= */

      else {


        element.textContent =
          "無法支援";


        /*
          「無法支援」改用一般中文字型，
          不使用原本的特殊字型
        */

        element.style.fontFamily =
          '"Microsoft JhengHei", "Noto Sans TC", Arial, sans-serif';


        element.style.fontSize =
          "20px";


      }


    }
  );

}


/* ========================================
   11. 輸入延遲

   停止輸入0.15秒後
   才真正進行檢查

   避免輸入注音過程中
   一直重複運算
======================================== */

let inputTimer = null;


inputName.addEventListener(
  "input",
  function () {


    clearTimeout(
      inputTimer
    );


    /* =====================================
       如果把姓名全部刪掉

       立即清空12格，
       不需要等待0.15秒
    ===================================== */

    if (
      inputName.value.trim() === ""
    ) {


      mainTexts.forEach(
        element => {


          element.textContent =
            "";


          element.style.fontFamily =
            "";


          element.style.fontSize =
            "";


        }
      );


      return;

    }


    /* =====================================
       停止輸入150毫秒後
       才進行完整檢查
    ===================================== */

    inputTimer =
      setTimeout(
        function () {


          updatePreview();


        },
        150
      );


  }
);
