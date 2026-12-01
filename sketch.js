// 宣告變數記錄上一幀的時間，用於計算平滑動畫的時間差
let lastTime = 0;
// 記錄上一幀滑鼠 X 座標
let prevMouseX = null;
// 記錄上一幀滑鼠 Y 座標
let prevMouseY = null;
// 標記目前是否按住滑鼠左鍵
let isLeftMouseDown = false;
// 記錄滑鼠按下時的座標，用以區分「點擊前往」與「拖曳旋轉攝影機」
let pressStartX = 0;
let pressStartY = 0;
// 標記是否已進入遊戲操控階段（尚未進入時為角色設定面板階段）
let isGameStarted = false;
// 儲存目前按下的鍵盤按鍵狀態
const keysPressed = {};

// p5.js 的初始化函式，程式啟動時執行一次
function setup() {
  // 停用 p5.js 預設的 2D 畫布，因為我們使用 Three.js 的 WebGL 畫布
  noCanvas();
  // 呼叫 scene.js 中的函式建立整個 3D 場景與物件
  initThreeScene();
  // 綁定角色設定面板的「進入場景」按鈕事件
  setupCharacterUI();
  // 記錄初始時間戳記（毫秒）
  lastTime = millis();
  // 初始化滑鼠座標參考值
  prevMouseX = mouseX;
  prevMouseY = mouseY;
}

// 綁定 HTML 角色自訂面板與開始按鈕事件
function setupCharacterUI() {
  // 取得開始按鈕元素
  const startBtn = document.getElementById('start-game-btn');
  // 取得設定面板遮罩容器
  const modal = document.getElementById('character-setup-modal');

  // 若頁面上存在設定面板，綁定點擊進入場景事件
  if (startBtn && modal) {
    startBtn.addEventListener('click', () => {
      // 讀取玩家輸入的暱稱（去除前後空白，預設為「冒險者」）
      const nickInput = document.getElementById('player-nickname');
      const nickname = (nickInput && nickInput.value.trim()) ? nickInput.value.trim() : '冒險者';

      // 讀取上衣顏色選擇器（十六進位字串轉數值）
      const shirtInput = document.getElementById('player-shirt-color');
      const shirtColor = shirtInput ? parseInt(shirtInput.value.replace('#', ''), 16) : 0x3b82f6;

      // 讀取頭髮顏色選擇器
      const hairInput = document.getElementById('player-hair-color');
      const hairColor = hairInput ? parseInt(hairInput.value.replace('#', ''), 16) : 0x292524;

      // 讀取是否戴安全帽勾選框
      const helmetInput = document.getElementById('player-helmet');
      const hasHelmet = helmetInput ? helmetInput.checked : false;

      // 讀取是否背背包勾選框
      const backpackInput = document.getElementById('player-backpack');
      const hasBackpack = backpackInput ? backpackInput.checked : false;

      // 呼叫 scene.js 建立玩家角色並顯示頭頂暱稱
      spawnPlayerCharacter({
        nickname,
        shirtColor,
        hairColor,
        hasHelmet,
        hasBackpack
      });

      // 隱藏設定面板並啟用玩家操控模式
      modal.style.display = 'none';
      isGameStarted = true;
      // 顯示左上角集章進度 HUD 面板
      updateStampHUD();
    });
  }
}

// 當玩家走過印章並成功集章時的回呼函式
function onStampCollected(stamp) {
  // 更新左上角集章列表與進度提示
  updateStampHUD(`已獲得「${stamp.name}」！`);
}

// 更新左上角集章進度 HUD 顯示
function updateStampHUD(toastMessage = '') {
  // 取得 HUD 容器元素
  const hud = document.getElementById('stamp-hud');
  // 若元素不存在則略過
  if (!hud) return;

  // 顯示 HUD 面板
  hud.style.display = 'block';
  // 計算目前已收集的印章數量
  const collectedCount = stamps.filter(s => s.collected).length;
  // 組合每個印章的完成狀態清單 HTML
  const listHtml = stamps
    .map(s => `<div>${s.collected ? '✅' : '⬜'} #${s.id} ${s.name}</div>`)
    .join('');

  // 判斷是否已集滿全部 5 個印章
  const completeBanner = collectedCount === stamps.length
    ? '<div style="margin-top:6px;color:#facc15;font-weight:bold;">🎉 恭喜完成全部 5 個島嶼集章！</div>'
    : (toastMessage ? `<div style="margin-top:6px;color:#38bdf8;font-weight:bold;">✨ ${toastMessage}</div>` : '');

  // 寫入 HUD 面板內容
  hud.innerHTML = `
    <div style="font-weight:bold;margin-bottom:4px;">島嶼集章進度：${collectedCount} / ${stamps.length}</div>
    ${listHtml}
    ${completeBanner}
  `;
}

// p5.js 的主繪圖迴圈，每秒自動執行約 60 次
function draw() {
  // 取得當前時間戳記（毫秒）
  const now = millis();
  // 計算距離上一幀經過的秒數（限制最大值避免切換分頁時角色瞬移）
  const deltaTime = Math.min((now - lastTime) / 1000, 0.1);
  // 更新上一幀時間記錄
  lastTime = now;

  // 將 viewSize 套用為透視攝影機的垂直視野角度（FOV）
  camera.fov = viewSize;
  // 更新攝影機的投影矩陣，使新的 viewSize 生效
  camera.updateProjectionMatrix();

  // 依據最新的方位角與仰角更新攝影機位置與朝向
  updateCameraTransform();

  // 若已開始遊戲，更新玩家角色移動與關節動畫
  if (isGameStarted) {
    updatePlayer(deltaTime, keysPressed);
  }

  // 更新 5 個印章的旋轉漂浮與走近集章偵測
  updateStamps(deltaTime);

  // 更新所有行人與腳踏車騎士的移動與動畫
  updateActors(deltaTime);

  // 使用 Three.js 渲染器繪製當前畫面
  renderer.render(scene, camera);
}

// p5.js 鍵盤按下事件
function keyPressed() {
  // 記錄按下的按鍵
  keysPressed[key] = true;
}

// p5.js 鍵盤放開事件
function keyReleased() {
  // 移除放開的按鍵狀態
  keysPressed[key] = false;
}

// p5.js 滑鼠按下事件函式
function mousePressed() {
  // 若尚未進入遊戲，不處理 3D 場景滑鼠互動
  if (!isGameStarted) return;

  // 判斷是否按下滑鼠左鍵
  if (mouseButton === LEFT) {
    // 設定左鍵按下狀態為 true
    isLeftMouseDown = true;
    // 記錄按下起點座標，用以判斷是否為拖曳
    pressStartX = mouseX;
    pressStartY = mouseY;
    // 同步目前滑鼠座標，避免第一幀拖曳產生跳動
    prevMouseX = mouseX;
    prevMouseY = mouseY;
  }
}

// p5.js 滑鼠放開事件函式
function mouseReleased() {
  // 若尚未進入遊戲則略過
  if (!isGameStarted) return;

  // 判斷是否放開滑鼠左鍵
  if (mouseButton === LEFT) {
    // 計算從按下到放開的滑鼠移動距離
    const moveDist = dist(pressStartX, pressStartY, mouseX, mouseY);
    // 若位移小於 5 像素，視為「點擊該區域前往」而非拖曳攝影機
    if (moveDist < 5 && window.innerWidth > 0 && window.innerHeight > 0) {
      // 計算正規化螢幕座標（0~1）
      const normX = mouseX / window.innerWidth;
      const normY = mouseY / window.innerHeight;
      // 呼叫 scene.js 設定玩家前往點擊區域
      setPlayerTargetFromScreen(normX, normY);
    }
    // 取消左鍵按下狀態
    isLeftMouseDown = false;
  }
}

// p5.js 滑鼠拖曳事件函式（按住滑鼠按鍵並移動時觸發）
function mouseDragged() {
  // 若尚未進入遊戲則略過
  if (!isGameStarted) return;

  // 僅在按住滑鼠左鍵時控制左右旋轉與上下視角
  if (isLeftMouseDown || mouseButton === LEFT) {
    // 計算滑鼠水平位移量（左右拖曳）
    const dx = mouseX - prevMouseX;
    // 計算滑鼠垂直位移量（上下拖曳）
    const dy = mouseY - prevMouseY;

    // 水平拖曳改變方位角，控制透視攝影機左右旋轉
    camAzimuth -= dx * 0.008;
    // 垂直拖曳改變仰角（滑鼠往上 dy < 0 提高視角，往下 dy > 0 降低視角）
    camElevation -= dy * 0.25;
    // 將上下視角嚴格限制在最低 15 度、最高 90 度之間
    camElevation = constrain(camElevation, 15, 90);
  }

  // 更新上一幀滑鼠 X 座標
  prevMouseX = mouseX;
  // 更新上一幀滑鼠 Y 座標
  prevMouseY = mouseY;
}

// p5.js 內建的滑鼠滾輪事件監聽函式
function mouseWheel(event) {
  // 根據滾輪滾動方向（event.delta）增減 viewSize 的數值
  viewSize += event.delta * 0.015;
  // 使用 p5.js 的 constrain 限制 viewSize 範圍（10 為放大極限，65 為縮小極限）
  viewSize = constrain(viewSize, 10, 65);
  // 回傳 false 阻止瀏覽器頁面產生預設的上下捲動行為
  return false;
}

// p5.js 內建的視窗大小改變事件監聽函式
function windowResized() {
  // 重新計算新的視窗長寬比並更新攝影機
  camera.aspect = window.innerWidth / window.innerHeight;
  // 套用新的攝影機投影矩陣
  camera.updateProjectionMatrix();
  // 同步調整 Three.js 渲染器的畫布尺寸
  renderer.setSize(window.innerWidth, window.innerHeight);
}