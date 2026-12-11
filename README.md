# Tsensei Teleop · 双臂灵巧手遥操作软件

用 Quest 3 追踪手腕，带动天机双臂。手指目标可由 Quest 3 手部追踪或 MANUS 数据手套提供，再重定向到同侧 A3.2 灵巧手。工作站记录图像、关节状态和触觉数据。

**[打开交互演示](https://agimani.github.io/tsensei-teleop/#demo)**　·　[设备配对与操作流程](https://agimani.github.io/tsensei-teleop/#workflow)　·　[系统组成](https://agimani.github.io/tsensei-teleop/#architecture)

[![Tsensei Teleop 展示页，左侧介绍双臂灵巧手遥操作，右侧并排显示模拟手势和可拖动的 A3.2 右手](assets/overview.jpg)](https://agimani.github.io/tsensei-teleop/)

## 试一试手势映射

1. 点「播放动作演示」，观察输入手势和三维手模同步变化。也可以分别点「张开」「指向」「握合」，查看每个动作的指节姿态。
2. 在手模上拖动可上下、左右翻转。沿外圈拖动或在触摸屏上双指扭转可绕视线旋转。松手 1 秒后，模型回到默认视角。
3. 打开「操作流程」，依次查看如何选择设备并绑定左右侧、对齐手腕并开始跟随，以及在哪里查看采集记录。

演示使用模拟手势，在浏览器本地运行。下载仓库并解压后，双击 `index.html` 即可离线体验，无需连接硬件或安装依赖。

## MANUS 手套接入

工位主机安装 MANUS SDK 3.1.1 Linux x86-64 运行时及 Python 绑定。接上手套接收器，在「设备配对 → Manus 数据手套」选择 MANUS 作为手部输入，核对运行库状态，绑定左右手套并配置各自的标定文件。双腕继续使用 Quest 3 追踪。保存后执行工位预检，在诊断页检查当前输入源和骨架数据时效。

MANUS 配对和离线回放已通过软件测试。联机操作按工位配置完成现场验收后启用。

## 系统组成

| 部分 | 包含什么 | 在工位上做什么 |
| --- | --- | --- |
| 外部依赖 | 臂手 SDK、手部 URDF 与求解器、IsaacTeleop、CloudXR、RealSense、MANUS SDK（使用手套时） | 提供设备通信、关节模型、追踪、串流与相机输入 |
| 内部操作软件 | 工位安装工具、设备配对、遥操控制台、采集与记录 | 让操作者选择设备、观察跟随状态，按任务保存和查阅示范 |

本仓库提供公开展示页、浏览器演示和系统说明。交互模型来自 AGIMani 公开的 A3.2 右手几何与关节定义。[公开手模型](https://github.com/AGIMani/TsenseI_Hand_URDF) · [素材来源](ASSETS.md)
