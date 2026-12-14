# RAZER #0

张瑞泽的个人主页。使用 Vite、TypeScript、Three.js、postprocessing、N8AO、GSAP 和 Web Audio。开发目录位于冻结规范和原始素材所在目录的下一层。

## 本地开发

使用 Node.js 24 和 npm。依赖版本由 `package-lock.json` 固定。

| 命令 | 用途 |
| --- | --- |
| `npm ci` | 安装依赖，含 FFmpeg 和 FFprobe |
| `npm run dev` | 在本机启动开发服务器 |
| `npm run verify` | 检查内容、音频、隐私和类型，构建并检查产物 |
| `npm run test:browser` | 启动 Vite，用本机 Chrome 检查机位操作、语言切换、静音启动与链接，在 `artifacts/wp3/controls` 保存 3840 × 2160 截图 |
| `npm run test:arena` | 拍摄球馆、测量帧时和倒影，生成本地核验页 |
| `npm run test:final` | 在本机使用独立 Chrome 进程串行执行 WP7 的构建、4K 基准帧、真实帧时与交互检查 |
| `npm run review:final` | 复算逐帧记录，核验原图、逐帧意见和当前构建，输出 WP7 终检报告 |
| `npm run preview` | 预览构建结果 |

## 素材更新

- `npm run assets` 从上一级目录读取个人照、卡通参考、塔图姆照片，从 `../../简历` 读取 PDF。脚本逐一比对 SHA-256。个人照与卡通参考保存在忽略提交的 `.local/references`。只有塔图姆图库和原样复制的 `public/resume.pdf` 进入发布目录。
- 只替换简历时可以直接更新 `public/resume.pdf`。联系方式的唯一数据源为 `src/content/profile.json`。电话只保留在 PDF 内。
- `npm run slice` 读取同级 `../音频` 中的标准 MP3，支持 `许嵩 - 歌名.mp3` 和 `歌名.mp3`。也可以执行 `npm run slice -- "其他音频目录"`。NCM 不参与解码。脚本只更新有标准源文件的曲目，复用已验证的切片。缺少切片的曲目不会出现在 `public/audio/available.json` 中。
- 起止点来自 `src/content/music.json`。原段不足 30 秒时，按 1.2 比 1.8 分配最短补足时间。每段使用 1.2 秒淡入和 1.8 秒淡出，不变速。编码为 256 kbps MP3，不保留源文件的封面或标签。

| 曲目 | 规范时间段 | 实际裁切范围 | 时长 |
| --- | --- | --- | --- |
| 南山忆 | 01:51.5 – 02:21.0 | 01:51.3 – 02:21.3 | 30 s |
| 天龙八部之宿敌 | 00:59.5 – 01:26.5 | 00:58.3 – 01:28.3 | 30 s |
| 如果当时 | 01:14.0 – 01:52.0 | 01:14.0 – 01:52.0 | 38 s |
| 山水之间 | 01:26.5 – 01:55.5 | 01:26.1 – 01:56.1 | 30 s |

## 双语内容与字体

界面文案在 `src/content/zh.json` 和 `en.json`。各板块按字段存放中英文案。竞赛与时间线通过 ID 关联荣誉记录。首次打开显示中文，切换语言后保留偏好。

Anton 和 Inter 由 Fontsource 提供。中文字体是 Adobe [思源黑体](https://github.com/adobe-fonts/source-han-sans) 和 [思源宋体](https://github.com/adobe-fonts/source-han-serif) 的简体中文子集，许可副本在 `public/fonts`。新增汉字后，用装有 fonttools 和 Brotli 的 Python 执行 `python scripts/subset-fonts.py`。脚本从 `.local/fonts` 读取 `SourceHanSansSC-Regular.otf`、`SourceHanSansSC-Heavy.otf` 和 `SourceHanSerifSC-Regular.otf`。

## 骨骼动作库

WP1 使用 [Mixamo](https://www.mixamo.com/) 的 Bryce（Ch42，Non-PBR）作为技术基底。将带蒙皮的 T-Pose 存为 `.local/mixamo/athlete.fbx`，同一角色的动作以 FBX Binary、Without Skin、60 fps、无关键帧删减导出，保留根节点位移。

| 本地 FBX 文件名 | Mixamo 动作 | 用途 |
| --- | --- | --- |
| `swagger-walk` | Swagger Walk | 保留位移的步行 |
| `raised-left`、`raised-right` | Waving 的镜像与原版 | 左右抬掌和肩肘动作 |
| `shake` | Shaking Hands 2 | 双段招呼的上身跟随 |
| `pump` | Fist Pump · Pumping A Fist | 握拳手型、发力与收势 |
| `turn` | Right Turn 90 | 转向主看台 |
| `crowd-cheer` | Cheering · Male Cheering With Two Fists Pump | 双臂欢呼 |
| `clapping` | Clapping · Clap While Standing | 原节奏鼓掌 |
| `jog` | Jog Forward | 出通道慢跑补充动作 |

动作名和采集名分开记录。左右击掌、Star Dap、转身握拳由 `scripts/motion_library.py` 在上述实采动作上合成，含肩肘腕两段逆向运动学、五指姿势、视线与落脚高度修正。鼓掌对齐原节奏的五个拍点。左右击掌在第 26 帧接触，Star Dap 在第 26 帧击掌、第 56 帧碰拳，转身握拳在第 103 帧致意。帧号从 0 起算。两人相向时的间距、动作来源、文件摘要、每个指节主导的顶点数见本地 `.local/rig/audit.json`。这些间距按 Bryce 体型校准，正式角色换身高、手型后要重测。

`npm run rig` 使用 Blender 4.5 LTS 后台转换。默认读取本机项目内的便携版，也可用 `BLENDER_PATH` 指定可执行文件。脚本检查关节层级、指节权重和骨长，按每帧父子旋转换算不同的绑定姿势，导出后解码 Meshopt 并检查动作名与时长。输出在 `.local/rig/`，含未压缩的 `library.glb`、带蒙皮的 `library.meshopt.glb` 与仅保留骨架和动作的 `motions.meshopt.glb`。原始 FBX、基底模型和核验画面仅供本地开发。WP2 单独导出动作库供正式角色使用。

### WP1 实机复核

- `npm run dev` 后在本机访问 `/scripts/rig-preview.html`，可切换片段与景别，拖动时间轴或以 0.28 倍速查看。掌心机位单独显示一人，双人及接触核验保留两副完整蒙皮。
- `npm run test:rig` 用独立动作库驱动模型，在本机启动 Vite 和 Chrome，以 Playwright 1920 × 1080、DPR 2 截取 19 张 PNG，写入 `artifacts/wp1/`。在解码的网格上逐帧验证鞋底与地面、根节点位移，以每帧四次采样检查双手相交和误触。脚本会检查每个预定接触点小于 0.5 mm 的间隙。换模型后应重新校准。
- 双人近景 0.28 倍速、全身常速各预热 60 帧后采集 360 帧，记录 GPU、平均 FPS 和 P95 帧时。Chrome 默认使用高性能 GPU 测试，设置环境变量 `RIG_GPU=default` 可查看浏览器自动选卡情况。设置 `MEASURE_ONLY=1` 时仅输出 `measure.json`。性能只代表本地动作核验场景。
- `npm run test:rig -- --video` 在测试通过后另存一份 1080p60 无声动作视频，并生成本地 `artifacts/wp1/index.html` 核验页。视频按固定时间步长离线编码。真实性能读数在 `report.json`。额外测量另一张显卡后，可用 `node scripts/rig-review.mjs` 根据同一模型的测量结果更新核验页。
- 这些是 WP1 专项核验。冻结规范的六个场景基准帧及全场性能须在后续阶段单独验收。

单文件验收可运行 `npm run rig -- --sample <带蒙皮与动画的FBX路径>`。结果只写入 `.local/validation/`，与正式动作库分开。转换器测试采用 [Three.js 的 FBX 示例](https://threejs.org/examples/webgl_loader_fbx.html)。

## WP2 美术源文件与专项核验

工作底稿仅放在本机。`.local/wp2/images` 按同名 PNG 和 JSON 成对保存内置生图工具的原图、完整提示词、参考图相对路径和 SHA-256。三视图、生成的头雕输入和 `../角色参考核验` 中的静态参考图均不进入网站构建。唱片封面从 `src/content/music.json` 取路径。草原照只用生成图的透明层辅助定位，最终无损 WebP 的每个非透明像素都与 `.local/references/razer.jpg` 的同位置 RGB 对照。原照换图后需重新定位轮廓。

- 本地运行 `npm run art`。脚本校验原图摘要，输出四张 1024² 封面和透明球员照到 `public/img`。4K 枫木与球衣贴图存于 `.local/wp2/materials`，供角色装配和球馆接入。使用与 WP1 相同的 Blender 4.5 LTS 可执行文件。
- 地板每次平铺覆盖 4.8 × 4.8 米。颜色图使用 sRGB，切线法线采用 OpenGL 正 Y，粗糙度与法线均按线性数据读取。采样器应双轴重复。球衣前片用左半幅 UV，背片用右半幅，V 由下到上。Cycles 烘焙的展开图及刺绣法线均为 2048²，独立网眼法线用于近摄。
- `npm run test:art` 核对板材方向、纹理尺寸、跨边界差值与内部板缝差值、法线单位长度、姓名与号码。Vite 在本机回环地址启动预览，Playwright 以 1920 × 1080、DPR 2 输出 10 张美术校样和 2 张独立材质实机图。打开 `artifacts/wp2/index.html` 查看原图、`prompts.json` 与 `report.json`。帧时按预热 60 帧后连续采集的 360 帧计算。

### WP2 三维角色

Razer、塔图姆、镜框、牛仔帽和球衣从混元 3D 工作台导出。原始 GLB 存在 `.local/wp2/masters`，文件名分别为 `razer`、`tatum`、`frames`、`hat` 和 `uniform`。乔治、怀特、普里查德、豪瑟、克塔与 Lucky 使用混元 3D 2.0 生成的网格，存放在 `.local/wp2/studio/<id>/shape.glb`。本机用正侧背设定图和轮廓配准生成 4096² 贴图。球员纹身是风格化图案。

以下命令使用已保存的底稿。仅在明确需要重新请求在线生成时手动运行 `scripts/hunyuan-client.py`，它只接受六个指定角色的生成稿，并校验摘要。日常构建和测试不向外上传素材。

首次装配时先按部件执行 `npm run sculpt -- <id>`。主角装配还需要镜框、帽子和球衣，其他球员共用球衣基底。Blender 在后台处理拓扑、面部球面法线、衣料和绑定。打包脚本解码成品逐项验证关节层级、30 个指节的有效权重及法线。Lucky 单独绑定躯干与头部。以下为 PowerShell 示例。

```powershell
npm run sculpt -- george
npm run character -- george
npm run test:character -- george rig
npm run mascot
npm run test:character -- lucky mascot
$env:WP2_PARTNER = 'george'
npm run test:rig -- --headed --video
Remove-Item Env:WP2_PARTNER
```

单人检查覆盖七名球员和 Lucky。双人检查的搭档可填 `tatum`、`george`、`white`、`pritchard`、`hauser` 或 `queta`，前两位另用 `--video` 输出 1080p60 预览。使用 `--headed` 在前台 Chrome 测量帧时，测试期间保持该窗口可见。省略此参数会使用无头模式。两种模式采用相同分辨率、模型、特效与性能阈值，报告中记录浏览器模式。

启动 Vite 后在 `/scripts/rig-preview.html?partner=george` 交互查看。角色的中立姿态与动作分开加载，预览加载时隐藏 Razer 的 `CowboyHat` 节点。`scripts/character-pair.mjs` 负责脚底校准和臂长差异修正，各人身高用于场景调度，球员卡数据单独存放。

全部单人与双人检查结束后执行 `npm run review:characters` 和 `npm run test:review`，打开 `artifacts/wp2/characters/index.html` 核验实机原帧、视频和检测记录。确认后用 `npm run review:characters -- --stage` 将八个带蒙皮角色与共享动作库复制至 `public/models`。运行 `npm run verify` 检查构建及公开文件。独立角色和材质场景的指标仅对应专项测试。全场灯光、反射、性能和六个基准镜头仍需在实际页面中复核。

## WP3 球馆

使用 `/?inspect=1&view=hub` 直接检查球馆全景。底部的机位选择器提供 12 个观察位置，也可用左右方向键切换。拖动调整角度，滚轮缩放，双击复位，Esc 收起菜单或返回全景。使用 `/?view=parquet` 查看跑动倒影，`/?view=crowd` 近看看台，`/?view=face` 观察角色受光，`/?view=george` 和 `/?view=tatum` 观察双人击掌。这些固定机位用于核验布景、材质与动作采样。

生产文件已放入 `public/textures`。仅当本机具备 WP1 动作库与 WP2 原始材质且需要重新生成时执行 `npm run arena:assets`。脚本核验动作库摘要，烘焙 8 组球迷动作的 3 个网格精度与双手锚点，复制 3 张 4096 × 4096 的枫木材质图。线上加载压缩网格和贴图。场内球员与双人验证共用 `src/scene/character-pair.mjs` 的接地和手掌校准。

`npm run test:arena` 使用本机前台 Chrome 和 Playwright。保持该窗口可见，测试使用 1920 × 1080 视口，设备像素比为 2。渲染链依次采用半浮点 HDR 与 4× MSAA、N8AO、动态景深、Bloom 和 SMAA。反射在地板进入视锥时独立渲染到 3840 × 2160 半浮点目标。对照实验固定相机与时间，分别关闭镜面强度和镜面模糊，再推进 1.35 秒检查变化。每个机位预热 60 帧，随后采样 360 个动画帧间隔。脚本要求平均帧率达到 59.9 FPS，P95 不超过 16.8 毫秒。

用浏览器打开 `artifacts/wp3/index.html`，点击缩略图查看 4K 原帧。`report.json` 记录硬件、帧时、引擎参数及图片摘要，`measurements.json` 记录曝光、颜色和倒影差分。核验页展示前五个场景取景位置与专项对照。完整入场、引导牌与抽屉另见 WP4 和 WP5 的实机记录。核验材料不随站点发布。

## WP4 球员入场

访问根路径，进攻计分器随资源载入、动作校准和着色器预热从 24 减到 0。点击「入场」开始全程静音的 22.95 秒跟拍。浏览器在开始时写入 `razer.entered.v1`，再次入场时从通道出口开始播放 6.2 秒短版。右下角 SKIP 或 Esc 可随时跳过。右上角「重播入场」始终从头播放完整版。切换到后台时暂停计时。

`src/intro/tunnel-timeline.ts` 以同一模拟时钟驱动球员、球迷、灯光与火花。`steadicam-rig.ts` 以 120 Hz 预采样阻尼和 GSAP 轨道，按当前播放时间插值。`choreography.ts` 从正式角色的 65 骨骼姿态采样，校准视线、掌心和鞋底。乔治与塔图姆分别在 8.53 秒和 11.35 秒击掌，接触时速度降至 0.28×，焦距 68 mm，机位纵向距离 1.45 m，侧倾分别为 +4.5° 和 −4.5°。中圈播报在中英文界面都保留原英文。

| 命令 | 核验范围 |
| --- | --- |
| `npm run verify` | 检查两种时间轴、慢动作积分、击掌与碰拳关键帧、运镜终点、内容隐私和生产构建 |
| `npm run test:intro` | 用本机前台 Chrome 连续播放两版，验证计分器、字幕、双语、跳过、重播与静音。另用 Playwright 采集实机画面，检查接地、双人构图、八次队友接触与十四次前排连拍 |
| `npm run test:intro:dist` | 在已有生产构建上重新测量首访及重访速度。运行后用 `npm run review:intro` 刷新报告 |
| `npm run video:intro` | 在已完成入场核验后，按固定步长导出包含网页图层的 1080p60 无声视频并重建核验页 |

打开 `artifacts/wp4/index.html` 查看 29 张定时画面、中英加载页与全景操作界面。各图可打开 3840 × 2160 原帧。点击视频下的时间点停在指定镜头。实机测试采用 1920 × 1080 视口和 DPR 2，单独记录浏览器动画帧间隔、平均 FPS、P95 和长帧。视频帧率仅为编码参数。测试需避免与其他 GPU 负载同时运行。

## WP5 主导航和抽屉

入场或跳过后，镜头停在球场全景。也可以直接打开 `/?view=hub`。移动指针产生小幅视差，拖动调整视角，滚轮缩放，双击空白处或用底部复位按钮回到默认视角。核验专用的 12 个机位只在检查模式中显示。

八块引导牌和场内光环双向高亮。点击任一层，或用 Tab 选中引导牌后按 Enter，镜头用 1.5 秒飞入，右侧展开对应抽屉。点左上角 TIMEOUT 或按 Esc 沿原路径返回，完整返程 1.35 秒，途中也可以折返。科研入口在右侧禁区。右上方金旗可查七项个人荣誉，队史绿旗与技术台只作布景。

八个抽屉支持中英切换。点进音乐后才创建播放器、请求并循环播放《南山忆》片段，退出音乐即停。其他曲目按 `public/audio/available.json` 判断是否可播，待接入时保留封面、选曲及状态说明。各板块操作与彩蛋详见下方 WP6。

| 命令 | 核验范围 |
| --- | --- |
| `npm run verify` | 8,019 组投影、八条飞行路径和中途返回、内容约束、公开文件隐私检查及生产构建 |
| `npm run test:hub` | 构建后依次运行下列三个命令。需要本机 Chrome 和可用的硬件加速 |
| `npm run test:hub:frames` | Playwright 在开发服务器采集 24 张 3840 × 2160 原帧。逐项核对引导牌和三维区域，覆盖两种语言、三种视口及三个机位的倒影像素对照 |
| `npm run test:hub:perf` | 在已有生产构建上播放完整入场，单独记录 420 帧全景和八次点击飞入、停留、返回的帧间隔。每段先预热 60 帧 |
| `npm run review:hub` | 校验 PNG 尺寸、SHA-256、导航和性能记录，生成 `artifacts/wp5/index.html` |

本地核验页可在引导牌、抽屉和指定入场镜头间切换，点击预览可打开原始 PNG。性能表列出每段平均 FPS、P95、最长帧和超过 33.4 毫秒的帧数。帧率门槛为每段平均至少 59.9 FPS，P95 不超过 16.8 毫秒。截图、浏览器记录和核验页不随站点发布。

## WP6 板块与彩蛋

在 `/?view=hub` 可直接检查主导航。点击中圈引导牌直接进入球员卡。单击场地中圈时，镜头会短暂停留，给连续五击留出判断时间。

| 板块 | 可操作内容 |
| --- | --- |
| 关于我 | 移动鼠标观察球员卡倾斜与光泽，点击卡片或翻面按钮阅读自述。翻面状态随语言切换保留 |
| 科研 | 展开三项课题，点击战术板的参考模型或候选模型查看两条路径。论文信息与课题分区显示。示意图只表达研究目标 |
| 竞赛项目 | 进入鉴澜或 NTT 详情，从参赛记录定位相应荣誉。按 Esc 先返回项目列表 |
| 获奖情况 | 七面可选旗帜对应七项完整奖项，竞赛荣誉可反查具体项目 |
| 实习经历 | 从实习卡片进入相关研究或论文。时间线各年份可展开对应荣誉 |
| 关于音乐 | 点击后循环播放《南山忆》高潮段，支持暂停、继续和静音。切换界面语言保留曲目和进度。其他三首仍可换碟看封面，放入标准 MP3 后运行 `npm run slice` |
| 关于篮球 | 点击 2024 冠军专题按钮洒下彩带。打开塔图姆照片后，点「返回照片墙」、点空白背景或按 Esc 退回原板块。方向键与缩略图可切图，切换界面语言保留当前照片。个人球场照片可在 `basketball.json` 的 `moments` 中补充站内图片路径 |
| 简历 | 点击三维柜门或按钮开关更衣柜。点击内侧战术板预览 PDF，抽屉内可直接下载、复制邮箱和访问 GitHub |

Lucky 在全景停留时随机探头。连续敲击 `beatla` 触发主场绿光、彩带与 Web Audio 合成欢呼。中圈三叶草快速连点五次，Razer 戴上绑定在头部的牛仔帽，镜头推近球员卡。重播入场会暂时隐藏帽子。

`npm run test:sections` 串行运行构建、浏览器交互检查、独立性能测量与报告生成。可单独执行 `test:sections:frames`、`test:sections:perf` 和 `review:sections`。本机报告位于 `artifacts/wp6/index.html`，保留 43 张 4K 原帧和 `report.json`、`dist.json`。性能数据来自真实时间浏览器动画帧间隔，截图另行采样。测试截获复制按钮传给剪贴板的文本，避免改写本机剪贴板。

## WP7 终检

使用配有独立显卡的 Windows 桌面和已安装的 Chrome。运行 `npm run test:final` 调用 `scripts/visual-qa.mjs`。执行期间保持硬件加速开启，避免并发测量。该命令会重新构建，并重置本地 WP7 报告和审查意见。

1. 打开 `artifacts/wp7/index.html`，点击六张缩略图查看 3840 × 2160 PNG 原图。生产页面使用 1920 × 1080 的 CSS 视口，设备像素比为 2。起步、乔治、塔图姆和出通道分别截于 0、8.53、11.35 和 13.29 秒，另外采集主导航、翻面球员卡正面和播放中的唱片机。
2. 第六帧将两个互斥抽屉所在的右半幅按原像素并排，脚本逐像素核对两半。完整原图保存在 `about.png` 与 `music.png`。对照检查人物与手指、发丝、面颈阴影、观众亮度、地板反射、八个引导牌，以及中英文面板的文字和操作区。
3. 逐图复核后，在 `artifacts/wp7/inspection.json` 中保留每张图的 SHA-256，记录具体的 `note`，仅在该图通过时将 `pass` 设为 `true`。有问题时修复并重新采样。运行 `npm run review:final` 核验六份意见、图片和构建。缺项、重复意见或文件变动均使终检失败。

只有定点截图使用受控时钟。生产性能使用独立浏览器的真实动画帧间隔，分别检查完整入场与回访、九个入场子段、全景和两个面板各 420 帧、八次往返及七组交互。开发版球馆的十二个固定机位在 PNG 拍摄前各预热 60 帧、连续采集 360 帧，避免截图读回中断渲染。每项按未舍入数据要求平均至少 59.9 FPS 且 P95 不超过 16.8 毫秒。报告单列最长帧及超过 33.4 毫秒的数量。

首次访问测试直接从就绪状态进入，回访测试在刷新后立即入场。计分器拍照和语言切换放在两段实测之后，防止截图提前触发浏览器的图层合成。为防止中圈字幕首次淡入时的停顿复发，完整入场 16.49 至 16.94 秒、回访 1.98 至 2.35 秒内还会检查每帧是否超过 33.4 毫秒。

`artifacts/wp7/run.json` 保存本轮原始帧时与各阶段记录。`report.json` 和 `index.html` 分别提供机器可读结果及图文核验页。预览状态为 `pending`，完成逐图审查并通过全部检查后为 `passed`。这些文件保留在本机，发布目录仅包含站点。

## 发布

工作流 [deploy.yml](.github/workflows/deploy.yml) 在 main 推送或手动运行时执行 `npm ci` 与 `npm run verify`，只上传 `dist`。部署任务仅在 main 上执行。仓库的 Pages 发布来源应设为 GitHub Actions，参见 [GitHub Pages 工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。
