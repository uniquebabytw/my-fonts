const inputName = document.getElementById("nameInput");
const mainTexts = Array.from(document.querySelectorAll(".main-text"));

// 記住每一格原本的字型
const originalFonts = new Map();

function getPrimaryFontFamily(element) {
  const family = getComputedStyle(element).fontFamily.split(",")[0].trim();
  return family.replace(/^["']|["']$/g, "");
}

mainTexts.forEach((element) => {
  originalFonts.set(element, getPrimaryFontFamily(element));
});

const canvas = document.createElement("canvas");
canvas.width = 220;
canvas.height = 160;

const ctx = canvas.getContext("2d", {
  willReadFrequently: true
});

function getFontSignature(char, font) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.font = `96px ${font}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#000";

  ctx.fillText(char, 20, 120);

  const imageData =
    ctx.getImageData(0, 0, canvas.width, canvas.height).data;

  let hash = 2166136261;

  for (let i = 3; i < imageData.length; i += 4) {
    hash ^= imageData[i];
    hash = Math.imul(hash, 16777619);
  }

  const width = Math.round(
    ctx.measureText(char).width * 1000
  );

  return `${hash >>> 0}-${width}`;
}

const supportCache = new Map();

function fontHasCharacter(fontFamily, char) {

  // 空白直接允許
  if (/^\s$/u.test(char)) {
    return true;
  }

  const key = fontFamily + "|" + char;

  if (supportCache.has(key)) {
    return supportCache.get(key);
  }

  const fontName =
    `"${fontFamily.replace(/"/g, '\\"')}"`;

  // 用不同 fallback 做交叉比較
  const customSerif =
    getFontSignature(
      char,
      `${fontName}, serif`
    );

  const serif =
    getFontSignature(
      char,
      "serif"
    );

  const customSans =
    getFontSignature(
      char,
      `${fontName}, sans-serif`
    );

  const sans =
    getFontSignature(
      char,
      "sans-serif"
    );

  /*
    如果指定字型沒有這個字，
    瀏覽器就會改用 serif / sans-serif fallback。

    此時畫出來會與 fallback 完全相同。
  */

  const supported =
    !(
      customSerif === serif &&
      customSans === sans
    );

  supportCache.set(key, supported);

  return supported;
}

function fontHasAllCharacters(fontFamily, text) {

  for (const char of [...text]) {

    if (!fontHasCharacter(fontFamily, char)) {
      return false;
    }

  }

  return true;
}

let currentVersion = 0;

async function updatePreview() {

  const version = ++currentVersion;

  const text = inputName.value.trim();

  // 沒輸入文字
  if (text === "") {

    mainTexts.forEach((element) => {

      element.textContent = "預覽字型";

      element.classList.add(
        "placeholder-text"
      );

      element.style.fontFamily = "";
      element.style.fontSize = "";

    });

    return;
  }

  // 先恢復原本字型
  mainTexts.forEach((element) => {

    element.classList.remove(
      "placeholder-text"
    );

    element.style.fontFamily = "";
    element.style.fontSize = "";

    element.textContent = text;

  });

  /*
    等待自訂字型真正下載完成。
    否則字型尚未載入時可能會誤判。
  */
  if (document.fonts) {

    const fonts =
      [...new Set(originalFonts.values())];

    await Promise.all(

      fonts.map(font =>

        document.fonts
          .load(`96px "${font}"`)
          .catch(() => [])

      )

    );

  }

  if (version !== currentVersion) {
    return;
  }

  // 逐一判斷12種字型
  mainTexts.forEach((element) => {

    const font =
      originalFonts.get(element);

    const supported =
      fontHasAllCharacters(
        font,
        text
      );

    if (!supported) {

      // 有任何一字不存在於該字型
      element.textContent =
        "無法顯示";

      // 避免「無法顯示」自己也被原字型影響
      element.style.fontFamily =
        '"Microsoft JhengHei", "Noto Sans TC", Arial, sans-serif';

      element.style.fontSize =
        "20px";

    } else {

      element.textContent =
        text;

      element.style.fontFamily =
        "";

      element.style.fontSize =
        "";

    }

  });

}

let timer;

inputName.addEventListener(
  "input",
  function () {

    clearTimeout(timer);

    timer = setTimeout(
      updatePreview,
      100
    );

  }
);
