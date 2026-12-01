// 宣告全域場景、攝影機與渲染器變數
let scene, camera, renderer;
// 設定攝影機初始視角大小（用來控制滾輪縮放）
let viewSize = 26;
// 設定攝影機距離觀察中心點的半徑距離
let camRadius = 52;
// 設定攝影機水平方位角（弧度），初始在右前方斜角（約 45 度）
let camAzimuth = Math.PI / 4;
// 設定攝影機垂直仰角（角度制），限制在 15 度到 90 度之間
let camElevation = 42;
// 設定攝影機觀看的中心目標點
const camTarget = new THREE.Vector3(0, 1.5, 0);
// 存放動態角色（行人與腳踏車騎士）的陣列
let actors = [];
// 存放可點擊的地面物件（平台與橋面）供滑鼠射线偵測使用
let walkableMeshes = [];
// 存放玩家操控角色物件與移動狀態
let playerState = null;
// 存放 5 個集章物件與收集狀態的陣列
let stamps = [];

// 初始化 Three.js 場景與所有物件
function initThreeScene() {
  // 建立 Three.js 場景物件
  scene = new THREE.Scene();
  // 設定場景背景為淡藍色，營造清新水面氛圍
  scene.background = new THREE.Color(0xd0efff);
  // 加入淡藍色距離霧氣，增加空間層次感
  scene.fog = new THREE.FogExp2(0xd0efff, 0.008);

  // 計算當前視窗的長寬比
  const aspect = window.innerWidth / window.innerHeight;
  // 建立透視攝影機（FOV 初始值由 viewSize 換算）
  camera = new THREE.PerspectiveCamera(viewSize, aspect, 0.1, 1000);
  // 根據初始方位角與仰角更新攝影機位置與朝向
  updateCameraTransform();

  // 建立 WebGL 渲染器並開啟抗鋸齒
  renderer = new THREE.WebGLRenderer({ antialias: true });
  // 設定渲染器輸出尺寸為整個視窗大小
  renderer.setSize(window.innerWidth, window.innerHeight);
  // 啟用陰影貼圖功能
  renderer.shadowMap.enabled = true;
  // 設定為柔和陰影類型（PCFSoftShadowMap）
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 將渲染器的畫布（Canvas）加入網頁 body 中
  document.body.appendChild(renderer.domElement);

  // 呼叫函式設定環境光與太陽方向光
  setupLights();
  // 建立淡藍色水面
  createWater();
  // 建立三座平台與連接的黃色欄杆橋樑
  createPlatformsAndBridges();
  // 在平台上放置低多邊形樹木、長椅與路燈
  populateProps();
  // 在三座島上建立 5 個可收集的印章
  createStamps();
  // 建立會從 A 點移動到 B 點的行人與腳踏車騎士
  createActors();
}

// 依據 camAzimuth 與 camElevation 計算攝影機在 3D 空間的位置
function updateCameraTransform() {
  // 將仰角由角度（15~90 度）轉換為弧度
  const elevRad = THREE.MathUtils.degToRad(camElevation);
  // 計算水平投影半徑（仰角越接近 90 度，水平半徑越小）
  const horizDist = camRadius * Math.cos(elevRad);
  // 計算垂直高度（相對中心點）
  const yOffset = camRadius * Math.sin(elevRad);

  // 計算攝影機 X 座標
  const x = camTarget.x + horizDist * Math.sin(camAzimuth);
  // 計算攝影機 Z 座標
  const z = camTarget.z + horizDist * Math.cos(camAzimuth);
  // 計算攝影機 Y 座標
  const y = camTarget.y + yOffset;

  // 設定攝影機最新位置
  camera.position.set(x, y, z);
  // 讓攝影機始終看向中心目標點
  camera.lookAt(camTarget);
}

// 設定柔和光影的函式
function setupLights() {
  // 建立半球光，模擬天空藍光與水面反射光
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x87cefa, 0.65);
  // 設定半球光的位置在正上方
  hemiLight.position.set(0, 50, 0);
  // 將半球光加入場景
  scene.add(hemiLight);

  // 建立平行光模擬太陽光，產生主要投影
  const dirLight = new THREE.DirectionalLight(0xfff5e4, 0.85);
  // 設定太陽光從右上方斜射
  dirLight.position.set(25, 45, 20);
  // 開啟平行光的投射陰影功能
  dirLight.castShadow = true;
  // 設定陰影貼圖解析度為 2048x2048，使陰影邊緣更細膩
  dirLight.shadow.mapSize.width = 2048;
  // 設定陰影貼圖高度解析度
  dirLight.shadow.mapSize.height = 2048;
  // 設定陰影相機的近裁面
  dirLight.shadow.camera.near = 1;
  // 設定陰影相機的遠裁面
  dirLight.shadow.camera.far = 120;
  // 定義陰影計算的範圍大小
  const d = 35;
  // 設定陰影相機左邊界
  dirLight.shadow.camera.left = -d;
  // 設定陰影相機右邊界
  dirLight.shadow.camera.right = d;
  // 設定陰影相機上邊界
  dirLight.shadow.camera.top = d;
  // 設定陰影相機下邊界
  dirLight.shadow.camera.bottom = -d;
  // 微調陰影偏移量，防止產生陰影痤瘡（條紋瑕疵）
  dirLight.shadow.bias = -0.0005;
  // 將平行光加入場景
  scene.add(dirLight);
}

// 動態產生黃黑斜條紋貼圖的函式
function createHazardTexture() {
  // 建立一個離屏 HTML Canvas 畫布
  const canvas = document.createElement('canvas');
  // 設定畫布寬度
  canvas.width = 128;
  // 設定畫布高度
  canvas.height = 128;
  // 取得 2D 繪圖上下文
  const ctx = canvas.getContext('2d');

  // 先將整個畫布填滿亮黃色
  ctx.fillStyle = '#facc15';
  // 繪製黃色背景矩形
  ctx.fillRect(0, 0, 128, 128);

  // 設定斜條紋顏色為深黑色
  ctx.fillStyle = '#1f2937';
  // 設定條紋寬度
  const stripeWidth = 16;
  // 使用迴圈繪製多條 45 度斜線
  for (let i = -128; i < 256; i += stripeWidth * 2) {
    // 開始繪製路徑
    ctx.beginPath();
    // 移動到斜線左上起點
    ctx.moveTo(i, 0);
    // 畫線到右上點
    ctx.lineTo(i + stripeWidth, 0);
    // 畫線到左下點
    ctx.lineTo(i + stripeWidth - 128, 128);
    // 畫線到右下點
    ctx.lineTo(i - 128, 128);
    // 封閉路徑
    ctx.closePath();
    // 填滿黑色
    ctx.fill();
  }

  // 將 Canvas 轉換為 Three.js 貼圖物件
  const texture = new THREE.CanvasTexture(canvas);
  // 設定水平方向為重複平鋪模式
  texture.wrapS = THREE.RepeatWrapping;
  // 設定垂直方向為重複平鋪模式
  texture.wrapT = THREE.RepeatWrapping;
  // 設定貼圖重複次數，讓斜條紋比例適中
  texture.repeat.set(6, 1);
  // 回傳製作好的貼圖
  return texture;
}

// 建立淡藍色水面的函式
function createWater() {
  // 建立大型平面幾何體作為水面
  const waterGeo = new THREE.PlaneGeometry(300, 300);
  // 建立帶有微光澤的淡藍色標準材質
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,     // 淡藍色水色
    roughness: 0.25,     // 較低粗糙度呈現水面微反光
    metalness: 0.1       // 輕微金屬感增加質感
  });
  // 組合幾何體與材質建立水面網格
  const water = new THREE.Mesh(waterGeo, waterMat);
  // 將平面繞 X 軸旋轉 -90 度使其水平躺平
  water.rotation.x = -Math.PI / 2;
  // 設定水面高度在 Y = 0
  water.position.y = 0;
  // 允許水面接收上方平台與橋樑的陰影
  water.receiveShadow = true;
  // 將水面加入場景
  scene.add(water);
}

// 建立三座方形平台與兩座黃色欄杆橋樑
function createPlatformsAndBridges() {
  // 取得黃黑斜條紋貼圖
  const hazardTex = createHazardTexture();
  // 建立平台頂部草地/地面材質（淺灰綠低多邊形風格）
  const topMat = new THREE.MeshStandardMaterial({ color: 0xa3e635, roughness: 0.8 });
  // 建立平台側面黃黑斜條紋材質
  const sideMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.6 });
  // 建立平台底部材質
  const bottomMat = new THREE.MeshStandardMaterial({ color: 0x475569 });

  // 定義 BoxGeometry 六個面的材質陣列（右、左、上、下、前、後）
  const platformMaterials = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];

  // 定義三塊方形平台的尺寸與中心座標（呈 L 型分佈）
  const platforms = [
    { x: -12, z: -10, w: 12, d: 12 }, // 平台 1（左後方）
    { x: 6,   z: -10, w: 12, d: 12 }, // 平台 2（右後方）
    { x: 6,   z: 10,  w: 12, d: 12 }  // 平台 3（右前方）
  ];

  // 平台高度設為 1.5 單位
  const pHeight = 1.5;

  // 逐一建立三座平台
  platforms.forEach(p => {
    // 建立長方體幾何體
    const geo = new THREE.BoxGeometry(p.w, pHeight, p.d);
    // 套用六面材質建立平台網格
    const mesh = new THREE.Mesh(geo, platformMaterials);
    // 設定平台位置（Y 設為高度一半，使底部貼齊水面 Y=0）
    mesh.position.set(p.x, pHeight / 2, p.z);
    // 開啟投射陰影
    mesh.castShadow = true;
    // 開啟接收陰影
    mesh.receiveShadow = true;
    // 將平台加入可點擊地面陣列
    walkableMeshes.push(mesh);
    // 將平台加入場景
    scene.add(mesh);
  });

  // 建立連接平台 1 (-6, -10) 與平台 2 (0, -10) 的東西向橋樑
  createBridge(-3, -10, 6, 3.6, true);
  // 建立連接平台 2 (6, -4) 與平台 3 (6, 4) 的南北向橋樑
  createBridge(6, 0, 3.6, 8, false);
}

// 建立單座附有黃色欄杆的橋樑
function createBridge(x, z, width, depth, isHorizontal) {
  // 建立橋樑群組方便統一管理
  const bridgeGroup = new THREE.Group();
  // 設定橋樑群組的中心座標（橋面高度與平台齊平為 1.5）
  bridgeGroup.position.set(x, 1.4, z);

  // 建立木頭色橋面材質
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 });
  // 建立橋面長方體幾何
  const deckGeo = new THREE.BoxGeometry(width, 0.3, depth);
  // 建立橋面網格
  const deck = new THREE.Mesh(deckGeo, deckMat);
  // 橋面投射陰影
  deck.castShadow = true;
  // 橋面接收陰影
  deck.receiveShadow = true;
  // 將橋面加入可點擊地面陣列
  walkableMeshes.push(deck);
  // 將橋面加入橋樑群組
  bridgeGroup.add(deck);

  // 建立亮黃色欄杆材質
  const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });

  // 判斷橋樑方向以正確擺放兩側欄杆
  if (isHorizontal) {
    // 東西向橋樑：前後兩側建立橫向扶手
    [-depth / 2 + 0.15, depth / 2 - 0.15].forEach(offsetZ => {
      // 建立橫向扶手長方體
      const rail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.15, 0.15), railMat);
      // 設定扶手高度與前後偏移
      rail.position.set(0, 0.85, offsetZ);
      // 扶手投射陰影
      rail.castShadow = true;
      // 加入橋樑群組
      bridgeGroup.add(rail);

      // 建立三根垂直欄杆柱子
      [-width / 2 + 0.3, 0, width / 2 - 0.3].forEach(offsetX => {
        // 建立柱子幾何
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.8, 0.15), railMat);
        // 設定柱子位置
        post.position.set(offsetX, 0.45, offsetZ);
        // 柱子投射陰影
        post.castShadow = true;
        // 加入橋樑群組
        bridgeGroup.add(post);
      });
    });
  } else {
    // 南北向橋樑：左右兩側建立縱向扶手
    [-width / 2 + 0.15, width / 2 - 0.15].forEach(offsetX => {
      // 建立縱向扶手長方體
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, depth), railMat);
      // 設定扶手高度與左右偏移
      rail.position.set(offsetX, 0.85, 0);
      // 扶手投射陰影
      rail.castShadow = true;
      // 加入橋樑群組
      bridgeGroup.add(rail);

      // 建立三根垂直欄杆柱子
      [-depth / 2 + 0.3, 0, depth / 2 - 0.3].forEach(offsetZ => {
        // 建立柱子幾何
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.8, 0.15), railMat);
        // 設定柱子位置
        post.position.set(offsetX, 0.45, offsetZ);
        // 柱子投射陰影
        post.castShadow = true;
        // 加入群組
        bridgeGroup.add(post);
      });
    });
  }

  // 將整座橋樑加入場景
  scene.add(bridgeGroup);
}

// 建立低多邊形樹木（圓柱樹幹 + 三顆大小不同的綠色或紫色多面體球）
function createLowPolyTree(x, y, z, isPurple = false) {
  // 建立樹木群組
  const tree = new THREE.Group();
  // 設定樹木在平台上的位置
  tree.position.set(x, y, z);

  // 建立低多邊形圓柱樹幹（徑向分段設為 6 呈現棱角感）
  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.38, 1.8, 6);
  // 建立深棕色樹幹材質（開啟 flatShading 強化低多邊形質感）
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, flatShading: true });
  // 建立樹幹網格
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  // 設定樹幹中心高度
  trunk.position.y = 0.9;
  // 樹幹投射陰影
  trunk.castShadow = true;
  // 樹幹接收陰影
  trunk.receiveShadow = true;
  // 將樹幹加入樹木群組
  tree.add(trunk);

  // 根據參數決定樹葉為紫色系或綠色系
  const colors = isPurple
    ? [0x9333ea, 0xa855f7, 0x7e22ce]  // 三種層次的紫色
    : [0x22c55e, 0x16a34a, 0x4ade80]; // 三種層次的綠色

  // 定義三顆大小與位置不同的多面體球參數
  const foliageSpecs = [
    { radius: 1.25, x: 0,    y: 2.3, z: 0,    color: colors[0] }, // 底部主樹冠
    { radius: 0.95, x: 0.45, y: 2.8, z: 0.3,  color: colors[1] }, // 中層側邊樹冠
    { radius: 0.70, x: -0.3, y: 3.3, z: -0.2, color: colors[2] }  // 頂部小樹冠
  ];

  // 逐一建立三顆多面體球樹冠
  foliageSpecs.forEach(spec => {
    // 使用二十面體幾何（detail 設為 0 呈現純粹低多邊形三角面）
    const geo = new THREE.IcosahedronGeometry(spec.radius, 0);
    // 建立平面著色材質
    const mat = new THREE.MeshStandardMaterial({ color: spec.color, flatShading: true });
    // 建立樹冠網格
    const puff = new THREE.Mesh(geo, mat);
    // 設定樹冠相對位置
    puff.position.set(spec.x, spec.y, spec.z);
    // 隨機旋轉一點角度讓每棵樹看起來更自然
    puff.rotation.set(Math.random(), Math.random(), 0);
    // 樹冠投射陰影
    puff.castShadow = true;
    // 樹冠接收陰影
    puff.receiveShadow = true;
    // 將樹冠加入樹木群組
    tree.add(puff);
  });

  // 將整棵樹加入場景
  scene.add(tree);
}

// 建立公園長椅（使用方塊組合）
function createBench(x, y, z, rotY = 0) {
  // 建立長椅群組
  const bench = new THREE.Group();
  // 設定長椅位置
  bench.position.set(x, y, z);
  // 設定長椅朝向角度
  bench.rotation.y = rotY;

  // 建立木頭色椅面材質
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 });
  // 建立深灰色金屬椅腳材質
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });

  // 建立椅面木板方塊
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.65), woodMat);
  // 設定椅面高度
  seat.position.set(0, 0.45, 0);
  // 椅面投射陰影
  seat.castShadow = true;
  // 椅面接收陰影
  seat.receiveShadow = true;
  // 加入群組
  bench.add(seat);

  // 建立椅背木板方塊
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 0.12), woodMat);
  // 設定椅背位置與微傾角度
  backrest.position.set(0, 0.75, -0.28);
  // 稍微向後傾斜 10 度
  backrest.rotation.x = -0.18;
  // 椅背投射陰影
  backrest.castShadow = true;
  // 加入群組
  bench.add(backrest);

  // 建立左右兩側椅腳方塊
  [-0.8, 0.8].forEach(offsetX => {
    // 建立椅腳幾何
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.6), metalMat);
    // 設定椅腳位置
    leg.position.set(offsetX, 0.225, 0);
    // 椅腳投射陰影
    leg.castShadow = true;
    // 加入群組
    bench.add(leg);
  });

  // 將長椅加入場景
  scene.add(bench);
}

// 建立路燈（使用方塊底座、圓柱燈桿與球形燈泡）
function createStreetLamp(x, y, z) {
  // 建立路燈群組
  const lamp = new THREE.Group();
  // 設定路燈位置
  lamp.position.set(x, y, z);

  // 建立深灰金屬燈桿材質
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  // 建立發光暖黃色燈罩材質
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,     // 自發光顏色
    emissiveIntensity: 0.8  // 自發光強度
  });

  // 建立方塊底座
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.5), poleMat);
  // 設定底座位置
  base.position.y = 0.15;
  // 底座投射陰影
  base.castShadow = true;
  // 加入群組
  lamp.add(base);

  // 建立圓柱燈桿（6 邊形低多邊形風格）
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 6), poleMat);
  // 設定燈桿位置
  pole.position.y = 1.7;
  // 燈桿投射陰影
  pole.castShadow = true;
  // 加入群組
  lamp.add(pole);

  // 建立頂部球形燈泡（低多邊形球體）
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), bulbMat);
  // 設定燈泡位於燈桿頂端
  bulb.position.y = 3.4;
  // 加入群組
  lamp.add(bulb);

  // 將路燈加入場景
  scene.add(lamp);
}

// 在三塊平台上配置所有樹木、長椅與路燈
function populateProps() {
  // 平台表面高度為 1.5
  const y = 1.5;

  // --- 平台 1（左後方：中心 -12, -10）佈置 ---
  // 放置一棵綠色低多邊形樹
  createLowPolyTree(-15.5, y, -13.5, false);
  // 放置一棵紫色低多邊形樹
  createLowPolyTree(-14.5, y, -6.5, true);
  // 放置一張長椅
  createBench(-12, y, -13.8, 0);
  // 放置一盞路燈
  createStreetLamp(-7.5, y, -13.5);

  // --- 平台 2（右後方：中心 6, -10）佈置 ---
  // 放置一棵紫色低多邊形樹
  createLowPolyTree(9.5, y, -13.5, true);
  // 放置一棵綠色低多邊形樹
  createLowPolyTree(2.5, y, -13.5, false);
  // 放置一張面向橋樑的長椅
  createBench(9.8, y, -8.5, -Math.PI / 2);
  // 放置兩盞路燈
  createStreetLamp(1.5, y, -7.5);
  createStreetLamp(9.5, y, -5.0);

  // --- 平台 3（右前方：中心 6, 10）佈置 ---
  // 放置兩棵綠色樹與一棵紫色樹
  createLowPolyTree(2.5, y, 13.5, false);
  createLowPolyTree(9.5, y, 13.5, true);
  createLowPolyTree(10.0, y, 7.0, false);
  // 放置一張長椅
  createBench(6, y, 13.8, Math.PI);
  // 放置一盞路燈
  createStreetLamp(2.0, y, 6.0);
}

// 在三座島上建立 5 個可收集的印章（Stamp）
function createStamps() {
  // 清空印章陣列以防重複初始化
  stamps = [];

  // 定義 5 個印章的名稱與所在三座島嶼的位置（Y = 1.5 為平台表面高度）
  const stampConfigs = [
    { id: 1, name: '晨曦之章', x: -16.0, y: 1.5, z: -10.0 }, // 島嶼 1 西側
    { id: 2, name: '憩息之章', x: -9.0,  y: 1.5, z: -6.0  }, // 島嶼 1 東南角
    { id: 3, name: '交匯之章', x: 6.0,   y: 1.5, z: -14.2 }, // 島嶼 2 北側
    { id: 4, name: '燈塔之章', x: 10.2,  y: 1.5, z: -6.2  }, // 島嶼 2 東南角
    { id: 5, name: '眺望之章', x: 3.2,   y: 1.5, z: 10.5  }  // 島嶼 3 西側
  ];

  // 逐一建立 5 個印章 3D 模型並加入場景
  stampConfigs.forEach(cfg => {
    // 建立單個印章群組
    const group = new THREE.Group();
    // 設定印章在平台上的位置
    group.position.set(cfg.x, cfg.y, cfg.z);

    // 建立地面發光圓環底座材質（金黃色）
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.7,
      roughness: 0.3
    });
    // 建立扁平圓柱作為印章基座光圈
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.08, 16), ringMat);
    // 稍微抬高避免與平台表面重疊閃爍
    baseRing.position.y = 0.04;
    // 基座接收陰影
    baseRing.receiveShadow = true;
    // 加入群組
    group.add(baseRing);

    // 建立懸浮旋轉印章核心材質（亮金色低多邊形）
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.6,
      flatShading: true
    });
    // 建立八面體寶石作為可收集的印章標誌
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), gemMat);
    // 設定印章懸浮在半空中
    gem.position.y = 1.05;
    // 寶石投射陰影
    gem.castShadow = true;
    // 加入群組
    group.add(gem);

    // 將印章群組加入場景
    scene.add(group);

    // 將印章狀態與物件參考存入全域 stamps 陣列
    stamps.push({
      id: cfg.id,           // 印章編號
      name: cfg.name,       // 印章名稱
      group: group,         // 印章整體群組
      baseRing: baseRing,   // 底座圓環
      gem: gem,             // 懸浮寶石
      collected: false,     // 是否已被玩家收集
      phase: cfg.id * 1.2   // 漂浮動畫相位差
    });
  });
}

// 更新 5 個印章的旋轉漂浮動畫，並檢查玩家是否走過去集章
function updateStamps(deltaTime) {
  // 取得累計時間用於漂浮計算
  const time = performance.now() * 0.004;

  // 走訪每一個印章
  stamps.forEach(stamp => {
    // 若尚未收集，持續旋轉與上下漂浮吸引玩家注意
    if (!stamp.collected) {
      // 繞 Y 軸旋轉
      stamp.gem.rotation.y += deltaTime * 2.2;
      // 上下微幅漂浮
      stamp.gem.position.y = 1.05 + Math.sin(time + stamp.phase) * 0.16;

      // 若玩家已進入場景，檢查玩家與印章的水平距離
      if (playerState && playerState.mesh) {
        // 計算 X 軸距離差
        const dx = playerState.mesh.position.x - stamp.group.position.x;
        // 計算 Z 軸距離差
        const dz = playerState.mesh.position.z - stamp.group.position.z;
        // 計算水平直線距離
        const horizDist = Math.hypot(dx, dz);
        // 計算垂直高度差（確保玩家在該島嶼高度附近）
        const dy = Math.abs(playerState.mesh.position.y - stamp.group.position.y);

        // 當玩家走到印章半徑 1.3 單位內時自動集章
        if (horizDist < 1.3 && dy < 1.5) {
          // 標記該印章為已收集
          stamp.collected = true;
          // 隱藏半空中的旋轉寶石表示已收入囊中
          stamp.gem.visible = false;
          // 將地面底座光環轉為已完成的翠綠色
          stamp.baseRing.material.color.setHex(0x10b981);
          stamp.baseRing.material.emissive.setHex(0x059669);

          // 若 sketch.js 有定義集章提示更新函式，呼叫更新畫面 HUD
          if (typeof onStampCollected === 'function') {
            onStampCollected(stamp);
          }
        }
      }
    }
  });
}

// 建立頭頂暱稱 Sprite 標籤的函式
function createNameTagSprite(nickname) {
  // 建立離屏 Canvas 繪製暱稱文字
  const canvas = document.createElement('canvas');
  // 設定畫布寬度
  canvas.width = 512;
  // 設定畫布高度
  canvas.height = 128;
  // 取得 2D 繪圖上下文
  const ctx = canvas.getContext('2d');

  // 繪製圓角半透明深色底框
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  // 開始繪製路徑
  ctx.beginPath();
  // 繪製圓角矩形框
  ctx.roundRect(48, 24, 416, 80, 24);
  // 填滿底框
  ctx.fill();

  // 設定暱稱文字字體與大小
  ctx.font = 'bold 44px "Noto Sans TC", sans-serif';
  // 設定文字水平置中
  ctx.textAlign = 'center';
  // 設定文字垂直置中
  ctx.textBaseline = 'middle';
  // 設定文字顏色為亮白色
  ctx.fillStyle = '#ffffff';
  // 繪製暱稱文字於畫布中央
  ctx.fillText(nickname || '玩家', 256, 66);

  // 將 Canvas 轉換為 Three.js 貼圖
  const texture = new THREE.CanvasTexture(canvas);
  // 建立 Sprite 材質並套用貼圖
  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  // 建立 Sprite 物件
  const sprite = new THREE.Sprite(spriteMat);
  // 設定頭頂標籤的縮放大小
  sprite.scale.set(2.4, 0.6, 1);
  // 確保標籤渲染在最上層不被遮擋
  sprite.renderOrder = 999;
  // 回傳暱稱 Sprite
  return sprite;
}

// 建立具關節階層（Pivot）且頭身比約 1 : 1.5 的角色模型
function createPersonMesh(options = {}) {
  // 解構設定參數並提供預設值
  const {
    shirtColor = 0x3b82f6,  // 預設上衣顏色（藍色）
    hairColor = 0x292524,   // 預設頭髮顏色（深棕黑）
    hasHelmet = false,      // 預設不戴安全帽
    hasBackpack = false,    // 預設不背背包
    nickname = ''           // 選填：頭頂顯示的暱稱
  } = options;

  // 建立角色根群組（腳底貼齊 Y = 0）
  const person = new THREE.Group();

  // 定義頭身比約 1 : 1.5 的尺寸（頭球半徑 0.24 -> 頭高 0.48，身體高 0.72，比例約 1 : 1.5）
  const headRadius = 0.24;
  // 定義身體高度（約為頭直徑的 1.5 倍）
  const bodyHeight = 0.72;
  // 定義腿部高度
  const legHeight = 0.52;
  // 定義手臂長度
  const armLength = 0.48;

  // 計算各部位垂直高度座標
  const hipY = legHeight;
  const shoulderY = hipY + bodyHeight - 0.08;
  const headY = hipY + bodyHeight + headRadius + 0.04;

  // 建立膚色頭部材質
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, flatShading: true });
  // 建立頭髮材質
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, flatShading: true });
  // 建立上衣材質
  const bodyMat = new THREE.MeshStandardMaterial({ color: shirtColor, flatShading: true });
  // 建立褲子材質
  const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true });
  // 建立手臂材質
  const armMat = new THREE.MeshStandardMaterial({ color: shirtColor, flatShading: true });

  // 建立球形頭部（低多邊形球體）
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(headRadius, 1), headMat);
  // 設定頭部中心高度
  head.position.set(0, headY, 0);
  // 頭部投射陰影
  head.castShadow = true;
  // 將頭部加入角色群組
  person.add(head);

  // 若未戴安全帽，建立球形/多面體頭髮蓋在頭頂與後腦勺
  if (!hasHelmet) {
    // 建立略大於頭部的頭髮球體
    const hair = new THREE.Mesh(new THREE.IcosahedronGeometry(headRadius * 1.06, 1), hairMat);
    // 稍微往後上方偏移包覆頭髮區域
    hair.position.set(0, headY + 0.05, -0.03);
    // 頭髮投射陰影
    hair.castShadow = true;
    // 加入角色群組
    person.add(hair);
  } else {
    // 若戴安全帽，建立鮮明的安全帽外殼包覆頭部
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, flatShading: true });
    // 建立安全帽球體外殼
    const helmet = new THREE.Mesh(new THREE.IcosahedronGeometry(headRadius * 1.15, 1), helmetMat);
    // 設定安全帽位置略高並微傾
    helmet.position.set(0, headY + 0.05, -0.02);
    // 微微前傾
    helmet.rotation.x = 0.1;
    // 安全帽投射陰影
    helmet.castShadow = true;
    // 加入角色群組
    person.add(helmet);
  }

  // 建立身體方塊（高度約為頭直徑 1.5 倍）
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, bodyHeight, 0.24), bodyMat);
  // 設定身體中心高度
  body.position.set(0, hipY + bodyHeight / 2, 0);
  // 身體投射陰影
  body.castShadow = true;
  // 身體接收陰影
  body.receiveShadow = true;
  // 將身體加入角色群組
  person.add(body);

  // 若設定背背包，在身體後方（-Z 方向）加上背包模型
  if (hasBackpack) {
    // 建立背包材質（深橘棕帆布色）
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, flatShading: true });
    // 建立背包主體方塊
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.16), bagMat);
    // 設定背包位於身體背面中央偏上
    bag.position.set(0, hipY + bodyHeight * 0.55, -0.20);
    // 背包投射陰影
    bag.castShadow = true;
    // 加入角色群組
    person.add(bag);
  }

  // --- 建立左肩關節（Pivot）並將左手掛在關節底下 ---
  const leftShoulderJoint = new THREE.Group();
  // 左肩關節位於身體左側肩膀處
  leftShoulderJoint.position.set(-0.27, shoulderY, 0);
  // 建立左臂幾何體（中心往下偏移 armLength / 2，使關節成為旋轉中心）
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, armLength, 0.13), armMat);
  // 手臂掛在關節下方
  leftArm.position.set(0, -armLength / 2, 0);
  // 左臂投射陰影
  leftArm.castShadow = true;
  // 將左臂掛載到左肩關節底下
  leftShoulderJoint.add(leftArm);
  // 將左肩關節加入角色群組
  person.add(leftShoulderJoint);

  // --- 建立右肩關節（Pivot）並將右手掛在關節底下 ---
  const rightShoulderJoint = new THREE.Group();
  // 右肩關節位於身體右側肩膀處
  rightShoulderJoint.position.set(0.27, shoulderY, 0);
  // 建立右臂幾何體並往下偏移
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, armLength, 0.13), armMat);
  // 手臂掛在關節下方
  rightArm.position.set(0, -armLength / 2, 0);
  // 右臂投射陰影
  rightArm.castShadow = true;
  // 將右臂掛載到右肩關節底下
  rightShoulderJoint.add(rightArm);
  // 將右肩關節加入角色群組
  person.add(rightShoulderJoint);

  // --- 建立左髖關節（Pivot）並將左腿掛在關節底下 ---
  const leftHipJoint = new THREE.Group();
  // 左髖關節位於身體左下側
  leftHipJoint.position.set(-0.11, hipY, 0);
  // 建立左腿幾何體並往下偏移，使腿部頂端對齊關節原點
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.15, legHeight, 0.16), legMat);
  // 左腿掛在關節下方
  leftLeg.position.set(0, -legHeight / 2, 0);
  // 左腿投射陰影
  leftLeg.castShadow = true;
  // 將左腿掛載到左髖關節底下
  leftHipJoint.add(leftLeg);
  // 將左髖關節加入角色群組
  person.add(leftHipJoint);

  // --- 建立右髖關節（Pivot）並將右腿掛在關節底下 ---
  const rightHipJoint = new THREE.Group();
  // 右髖關節位於身體右下側
  rightHipJoint.position.set(0.11, hipY, 0);
  // 建立右腿幾何體並往下偏移
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.15, legHeight, 0.16), legMat);
  // 右腿掛在關節下方
  rightLeg.position.set(0, -legHeight / 2, 0);
  // 右腿投射陰影
  rightLeg.castShadow = true;
  // 將右腿掛載到右髖關節底下
  rightHipJoint.add(rightLeg);
  // 將右髖關節加入角色群組
  person.add(rightHipJoint);

  // 若有提供暱稱，在頭頂上方建立暱稱標籤
  let nameTag = null;
  if (nickname) {
    // 呼叫函式建立頭頂暱稱 Sprite
    nameTag = createNameTagSprite(nickname);
    // 設定暱稱顯示在頭頂上方
    nameTag.position.set(0, headY + headRadius + 0.55, 0);
    // 將暱稱標籤加入角色群組
    person.add(nameTag);
  }

  // 儲存四個關節參考、隨機相位差與暱稱標籤，供動畫更新使用
  person.userData = {
    leftShoulderJoint,
    rightShoulderJoint,
    leftHipJoint,
    rightHipJoint,
    nameTag,
    phase: Math.random() * Math.PI * 2
  };

  // 回傳完成的角色模型
  return person;
}

// 建立低多邊形腳踏車與騎士模型
function createCyclistMesh(options = {}) {
  // 建立騎士與單車根群組
  const cyclist = new THREE.Group();

  // 建立黑色輪胎材質
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, flatShading: true });
  // 建立紅色車架材質
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xef4444, flatShading: true });

  // 建立前輪（扁平圓柱體）
  const frontWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 10), wheelMat);
  // 旋轉輪胎使其直立（沿 Z 軸前進）
  frontWheel.rotation.z = Math.PI / 2;
  // 設定前輪位置
  frontWheel.position.set(0, 0.32, 0.55);
  // 前輪投射陰影
  frontWheel.castShadow = true;
  // 加入群組
  cyclist.add(frontWheel);

  // 建立後輪（扁平圓柱體）
  const backWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 10), wheelMat);
  // 旋轉輪胎使其直立
  backWheel.rotation.z = Math.PI / 2;
  // 設定後輪位置
  backWheel.position.set(0, 0.32, -0.55);
  // 後輪投射陰影
  backWheel.castShadow = true;
  // 加入群組
  cyclist.add(backWheel);

  // 建立車架主樑方塊
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 1.1), frameMat);
  // 設定車架高度
  frame.position.set(0, 0.52, 0);
  // 車架投射陰影
  frame.castShadow = true;
  // 加入群組
  cyclist.add(frame);

  // 建立車把手方塊
  const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), frameMat);
  // 設定把手位置
  handlebar.position.set(0, 0.85, 0.45);
  // 把手投射陰影
  handlebar.castShadow = true;
  // 加入群組
  cyclist.add(handlebar);

  // 建立具備關節的角色作為騎士，並傳入自訂外觀參數
  const rider = createPersonMesh(options);
  // 調整騎士坐姿高度
  rider.position.set(0, 0.36, -0.12);
  // 身體微微前傾模擬騎車姿勢
  rider.rotation.x = 0.28;
  // 騎車時雙肩關節向前抬起握住車把手
  rider.userData.leftShoulderJoint.rotation.x = -0.95;
  // 右肩關節同樣向前抬起握把
  rider.userData.rightShoulderJoint.rotation.x = -0.95;
  // 將騎士加入群組
  cyclist.add(rider);

  // 儲存車輪與騎士關節參考供動畫更新使用
  cyclist.userData = {
    frontWheel,
    backWheel,
    riderData: rider.userData
  };

  // 回傳腳踏車騎士模型
  return cyclist;
}

// 產生或更新玩家操控角色（由開始面板呼叫）
function spawnPlayerCharacter(config) {
  // 若場景中已有舊的玩家角色，先移除避免重複
  if (playerState && playerState.mesh) {
    // 從場景移除舊角色模型
    scene.remove(playerState.mesh);
  }

  // 根據玩家設定建立角色模型與頭頂暱稱
  const playerMesh = createPersonMesh({
    shirtColor: config.shirtColor,
    hairColor: config.hairColor,
    hasHelmet: config.hasHelmet,
    hasBackpack: config.hasBackpack,
    nickname: config.nickname
  });

  // 將玩家初始放置在平台 3 的中央偏前位置
  playerMesh.position.set(6, 1.5, 10);
  // 將玩家角色加入場景
  scene.add(playerMesh);

  // 初始化玩家移動與控制狀態
  playerState = {
    mesh: playerMesh,           // 玩家 3D 模型
    moveSpeed: 5.5,             // 行走移動速度（單位/秒）
    turnSpeed: 3.5,             // 左右轉向速度（弧度/秒）
    clickTarget: null,          // 滑鼠點擊指定的目標點（Vector3 或 null）
    walkCycle: 0                // 行走關節擺動計時器
  };
}

// 透過滑鼠螢幕座標（0~1 正規化）進行射线投射，設定玩家前往目標點
function setPlayerTargetFromScreen(normX, normY) {
  // 若尚未建立玩家角色則不處理
  if (!playerState || !playerState.mesh) return;

  // 建立射线投射器
  const raycaster = new THREE.Raycaster();
  // 轉換為 Three.js 設備座標系（NDC: -1 到 +1）
  const pointer = new THREE.Vector2(normX * 2 - 1, -(normY * 2 - 1));
  // 從攝影機射出穿過滑鼠位置的射线
  raycaster.setFromCamera(pointer, camera);

  // 優先偵測是否點擊到平台或橋面
  const hits = raycaster.intersectObjects(walkableMeshes, false);
  if (hits.length > 0) {
    // 取得交點座標
    const pt = hits[0].point;
    // 設定點擊前往目標點（Y 高度貼合交點表面高度）
    playerState.clickTarget = new THREE.Vector3(pt.x, Math.max(1.5, pt.y), pt.z);
    return;
  }

  // 若點擊在水面上（Y = 0 平面），建立水平地面平面計算交點
  const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  // 存放與水面交點的向量
  const waterHit = new THREE.Vector3();
  // 計算射线與水面的交點
  if (raycaster.ray.intersectPlane(waterPlane, waterHit)) {
    // 設定前往該水面上目標點（Y = 0）
    playerState.clickTarget = new THREE.Vector3(waterHit.x, 0, waterHit.z);
  }
}

// 套用關節擺動到一般行走角色
function applyWalkingJointSwing(userData, swingAmount) {
  // 左肩關節前後擺動
  userData.leftShoulderJoint.rotation.x = swingAmount;
  // 右肩關節反向擺動
  userData.rightShoulderJoint.rotation.x = -swingAmount;
  // 左髖關節反向擺動
  userData.leftHipJoint.rotation.x = -swingAmount;
  // 右髖關節同向擺動
  userData.rightHipJoint.rotation.x = swingAmount;
}

// 更新玩家角色移動、轉向與關節動畫（每幀呼叫）
function updatePlayer(deltaTime, keysPressed) {
  // 若玩家尚未進入場景則略過
  if (!playerState || !playerState.mesh) return;

  // 取得玩家模型與關節資料
  const mesh = playerState.mesh;
  const joints = mesh.userData;
  // 記錄本幀是否有移動
  let isMoving = false;

  // 讀取 WASD 按鍵狀態（支援大小寫）
  const forwardKey = keysPressed['w'] || keysPressed['W'];
  const backwardKey = keysPressed['s'] || keysPressed['S'];
  const turnLeftKey = keysPressed['a'] || keysPressed['A'];
  const turnRightKey = keysPressed['d'] || keysPressed['D'];

  // 若玩家按下 WASD 控制鍵，取消先前的滑鼠點擊目標點，改由鍵盤主導
  if (forwardKey || backwardKey || turnLeftKey || turnRightKey) {
    // 清除滑鼠點擊目標點
    playerState.clickTarget = null;

    // A 鍵向左轉動角色朝向
    if (turnLeftKey) {
      mesh.rotation.y += playerState.turnSpeed * deltaTime;
    }
    // D 鍵向右轉動角色朝向
    if (turnRightKey) {
      mesh.rotation.y -= playerState.turnSpeed * deltaTime;
    }

    // 計算角色目前朝向的前進單位向量（Three.js 預設局部 +Z 為前方）
    const forwardVec = new THREE.Vector3(0, 0, 1).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      mesh.rotation.y
    );

    // W 鍵向前移動
    if (forwardKey) {
      mesh.position.addScaledVector(forwardVec, playerState.moveSpeed * deltaTime);
      isMoving = true;
    }
    // S 鍵向後移動
    if (backwardKey) {
      mesh.position.addScaledVector(forwardVec, -playerState.moveSpeed * 0.75 * deltaTime);
      isMoving = true;
    }
  } else if (playerState.clickTarget) {
    // 若沒有按 WASD 且存在滑鼠點擊目標點，計算往目標點移動的向量
    const toTarget = new THREE.Vector3().subVectors(playerState.clickTarget, mesh.position);
    // 忽略 Y 軸高度差計算水平距離
    const horizVec = new THREE.Vector3(toTarget.x, 0, toTarget.z);
    // 計算剩餘距離
    const dist = horizVec.length();

    // 若已非常接近目標點（小於 0.2 單位），停止移動並清除目標點
    if (dist < 0.2) {
      playerState.clickTarget = null;
    } else {
      // 正規化水平方向向量
      horizVec.normalize();
      // 計算目標朝向角度
      const targetYaw = Math.atan2(horizVec.x, horizVec.z);
      // 平滑轉向目標方向
      mesh.rotation.y = targetYaw;
      // 朝目標方向前進
      mesh.position.addScaledVector(horizVec, playerState.moveSpeed * deltaTime);
      // 平滑調整 Y 高度至目標表面高度
      mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, playerState.clickTarget.y, 0.2);
      // 標記正在移動
      isMoving = true;
    }
  }

  // 根據是否正在移動更新關節擺動（四肢以關節為中心前後擺動）
  if (isMoving) {
    // 累加行走步頻
    playerState.walkCycle += deltaTime * 11;
    // 計算正弦擺動角度
    const swing = Math.sin(playerState.walkCycle) * 0.6;
    // 套用至肩關節與髖關節
    applyWalkingJointSwing(joints, swing);
  } else {
    // 靜止時讓四肢關節平滑回到自然垂放角度（0 弧度）
    joints.leftShoulderJoint.rotation.x = THREE.MathUtils.lerp(joints.leftShoulderJoint.rotation.x, 0, 0.2);
    joints.rightShoulderJoint.rotation.x = THREE.MathUtils.lerp(joints.rightShoulderJoint.rotation.x, 0, 0.2);
    joints.leftHipJoint.rotation.x = THREE.MathUtils.lerp(joints.leftHipJoint.rotation.x, 0, 0.2);
    joints.rightHipJoint.rotation.x = THREE.MathUtils.lerp(joints.rightHipJoint.rotation.x, 0, 0.2);
  }
}

// 初始化所有在平台上與橋上移動的路人與騎士
function createActors() {
  // 定義多條路徑與每位角色的自訂外觀
  const routes = [
    {
      type: 'cyclist',                            // 腳踏車騎士 1：跨過東西向橋樑
      appearance: {
        shirtColor: 0x3b82f6,                     // 藍色上衣
        hairColor: 0x1c1917,                      // 黑髮
        hasHelmet: true,                        // 戴安全帽
        hasBackpack: true                       // 背背包
      },
      start: new THREE.Vector3(-12, 1.5, -10),    // 起點：平台 1 中心
      end: new THREE.Vector3(6, 1.5, -10),        // 終點：平台 2 中心
      speed: 4.5                                  // 移動速度（單位/秒）
    },
    {
      type: 'cyclist',                            // 腳踏車騎士 2：跨過南北向橋樑
      appearance: {
        shirtColor: 0xf97316,                     // 橘色上衣
        hairColor: 0x92400e,                      // 棕髮
        hasHelmet: true,                        // 戴安全帽
        hasBackpack: false                      // 不背背包
      },
      start: new THREE.Vector3(6, 1.5, -10),      // 起點：平台 2 中心
      end: new THREE.Vector3(6, 1.5, 10),         // 終點：平台 3 中心
      speed: 4.2                                  // 移動速度
    },
    {
      type: 'person',                             // 行人 1：在平台 1 散步
      appearance: {
        shirtColor: 0xec4899,                     // 粉紅色上衣
        hairColor: 0x451a03,                      // 深棕髮
        hasHelmet: false,                       // 不戴安全帽
        hasBackpack: true                       // 背背包
      },
      start: new THREE.Vector3(-15, 1.5, -8),     // 起點
      end: new THREE.Vector3(-8, 1.5, -12),       // 終點
      speed: 1.8                                  // 步行速度
    },
    {
      type: 'person',                             // 行人 2：走過南北向橋樑
      appearance: {
        shirtColor: 0x14b8a6,                     // 青色上衣
        hairColor: 0xd97706,                      // 琥珀金髮
        hasHelmet: false,                       // 不戴安全帽
        hasBackpack: false                      // 不背背包
      },
      start: new THREE.Vector3(5.2, 1.5, 8),      // 起點：平台 3
      end: new THREE.Vector3(5.2, 1.5, -7),       // 終點：平台 2
      speed: 2.0                                  // 步行速度
    },
    {
      type: 'person',                             // 行人 3：在平台 3 散步
      appearance: {
        shirtColor: 0xeab308,                     // 黃色上衣
        hairColor: 0x312e81,                      // 深靛髮
        hasHelmet: false,                       // 不戴安全帽
        hasBackpack: true                       // 背背包
      },
      start: new THREE.Vector3(2.5, 1.5, 11),     // 起點
      end: new THREE.Vector3(9.5, 1.5, 11),       // 終點
      speed: 1.6                                  // 步行速度
    }
  ];

  // 依據路徑設定建立實體並加入 actors 陣列
  routes.forEach(r => {
    // 根據類型建立腳踏車或行人網格並套用外觀設定
    const mesh = r.type === 'cyclist'
      ? createCyclistMesh(r.appearance)
      : createPersonMesh(r.appearance);

    // 將角色初始位置設在起點
    mesh.position.copy(r.start);
    // 讓角色面向終點方向
    mesh.lookAt(r.end);
    // 將角色加入 Three.js 場景
    scene.add(mesh);

    // 將角色與其路徑狀態存入全域陣列
    actors.push({
      mesh: mesh,                   // 3D 模型物件
      type: r.type,                 // 角色類型
      start: r.start.clone(),       // 起點座標
      end: r.end.clone(),           // 終點座標
      speed: r.speed,               // 移動速度
      forward: true                 // 目前是否正從起點前往終點
    });
  });
}

// 更新所有路人與騎士位置與關節擺動動畫的函式（每幀呼叫）
function updateActors(deltaTime) {
  // 取得當前累計時間用於關節擺動計算
  const time = performance.now() * 0.008;

  // 走訪每一位動態角色
  actors.forEach(actor => {
    // 決定當前的目標點（去程往 end，回程往 start）
    const target = actor.forward ? actor.end : actor.start;
    // 計算角色當前位置到目標點的向量
    const direction = new THREE.Vector3().subVectors(target, actor.mesh.position);
    // 計算距離目標點的剩餘長度
    const distance = direction.length();

    // 若距離小於單幀移動步長，代表已抵達目標點
    if (distance < actor.speed * deltaTime) {
      // 將位置精準對齊目標點
      actor.mesh.position.copy(target);
      // 反轉行進方向（實現 A 點到 B 點往返循環）
      actor.forward = !actor.forward;
      // 計算下一個新目標點
      const nextTarget = actor.forward ? actor.end : actor.start;
      // 轉身面向新目標點
      actor.mesh.lookAt(nextTarget);
    } else {
      // 正規化方向向量（長度變為 1）
      direction.normalize();
      // 依據速度與時間差推進角色位置
      actor.mesh.position.addScaledVector(direction, actor.speed * deltaTime);
    }

    // 播放關節擺動或車輪滾動動畫
    if (actor.type === 'person') {
      // 取得行人的四個關節與相位差
      const { phase } = actor.mesh.userData;
      // 計算擺動幅度
      const swing = Math.sin(time + phase) * 0.55;
      // 呼叫共用函式轉動肩關節與髖關節
      applyWalkingJointSwing(actor.mesh.userData, swing);
    } else if (actor.type === 'cyclist') {
      // 取得單車前後輪與騎士關節資料
      const { frontWheel, backWheel, riderData } = actor.mesh.userData;
      // 讓前後輪隨移動速度向前滾動
      frontWheel.rotation.x += actor.speed * deltaTime * 3;
      backWheel.rotation.x += actor.speed * deltaTime * 3;
      // 讓騎士雙腿隨踩踏節奏擺動，雙手維持握把角度並微調
      const pedalSwing = Math.sin(time * 1.4) * 0.35;
      // 左髖關節踩踏擺動
      riderData.leftHipJoint.rotation.x = -0.8 + pedalSwing;
      // 右髖關節踩踏擺動
      riderData.rightHipJoint.rotation.x = -0.8 - pedalSwing;
      // 左肩關節保持握把並微幅緩衝
      riderData.leftShoulderJoint.rotation.x = -0.95 - pedalSwing * 0.15;
      // 右肩關節保持握把並微幅緩衝
      riderData.rightShoulderJoint.rotation.x = -0.95 + pedalSwing * 0.15;
    }
  });
}