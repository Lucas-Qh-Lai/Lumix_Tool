# Luminol postboot2 v3 实机「进入在线手册即卡死」根因分析（2026-12-03）

> 结论先行：v3 Thunk（`LUMINOL_PB2_B64`，镜像 SHA-256 `584a9532…15efb3`）在**运行中的 RTOS** 里
> 通过 **Uncached High-VA 别名（`0x86xxxxxx` / `0x87xxxxxx`）** 修改/恢复 **Cached Low-VA（`0x06xxxxxx` / `0x07xxxxxx`）**
> 正在执行的代码，随后只做了 `D-cache clean`（DCCSW）+ `I-cache invalidate`。由于 High-VA 写入
> **绕过 L1 D-cache 与 L2**，`0x068A35A4` 那一行代码在 **L2 中仍保留打补丁后的旧内容**；
> Thunk 尾跳回 `0x068A35A7` 时 I-Cache 已被清空，取指命中 L2 旧行 → 再次跳回 Thunk →
> Hook 校验已失败 → 走错误分支 → 再跳回 → **无限重入死循环**，表现为相机卡死。
>
> 这不是「在线手册」本身的问题，而是 **Cached/Uncached 双地址别名的缓存一致性** 问题；
> 模式 1（纯 RAM）之所以正常，是因为它在 USB 服务模式下写入后要 **断电重启（电源开关 OFF→ON）**，
> CPU 与 L1/L2 全部掉电，唤醒后取指只能从 DRAM 读，天然不存在陈旧 L2 行。
>
> **2026-12-03 实机结论（已验证）**：v4 镜像（`ba2798…`）写入并冷启后，
> 进入在线使用手册 **不再卡死**，按返回键可正常加载 Luminol。详见第六节。

---

## 一、现场与定位

| 项目 | 值 |
| :--- | :--- |
| 安装镜像 | `Lumix_Tool/app/python/s5focus.py` → `LUMINOL_PB2_B64` |
| 镜像 SHA-256 | `584a9532c1cbffeddc2c7c9748e1e26201c1686df2a2d353a7f8deed9b15efb3`（与实测一致） |
| 注入点 | `0x068A35A4..0x068A35B0` 12 B 跳板（`0x068A35A6: ldr.w pc,[pc,#4] → 0x076E702D`） |
| Thunk 位置 | `0x076E702C..0x076E716F`，324 B，纯内存、无 SD/FS I/O |
| 故障现象 | 模式 2 刷入并冷启后，`MENU → 设置 → 其他 → 在线使用手册` 一按即整机卡死（UI 不再响应） |

关键线索：**模式 1 实机长期正常**，模式 2 的 Thunk 与模式 1 的装载结果几乎完全相同
（同样 984 B Stage-1、同样两个 Hook），唯一差别是 **写入内存的地址别名** 与 **CPU 是否经历过掉电**。
QEMU `-M none` 不建模 L2/别名一致性，因此测试全绿而实机必挂。

---

## 二、证据 1：Thunk 用 High-VA 写入了 Cached 代码

对 `LUMINOL_PB2_B64` 解码后，Thunk 常量池（镜像内 `0x70FC..0x716C`，运行地址 `0x076E70FC..`）为：

| 运行地址 | v3 字面量 | 用途 | 该地址实际被谁取指/数据访问 |
| :--- | :--- | :--- | :--- |
| `0x076E70FC` | **`0x868A35A4`** | 恢复 12 B 原厂代码 | 低 VA `0x068A35A4`，**Cached** |
| `0x076E710C` | **`0x864759C6`** | Hook#1（软键 `0x064759C6`） | 低 VA `0x064759C6`，**Cached** |
| `0x076E7118` | **`0x86642F5C`** | Hook#2（物理键 `0x06642F5C`） | 低 VA `0x06642F5C`，**Cached** |
| `0x076E7124` | **`0x876E7200`** | Stage-1 源（postboot2 镜像 +0x200） | 低 VA `0x076E7200`，**Cached** |
| `0x076E7128` | `0x870FA000` | Stage-1 目的（**经 High-VA 取指执行**） | 高 VA `0x870FA000`，**Uncached，正确** |
| `0x076E7130` | **`0x870FC000`** | 清 `S5BootstrapEnv`（16 KB） | Stage-1 用低 VA `0x070FC000` 访问，**Cached** |
| `0x076E7138` | **`0x87200000`** | 清 `S5HP/SVPT` 持久化区（8 KB） | Stage-1 用低 VA `0x07200000` 访问，**Cached** |
| `0x076E7158` | **`0x876E77E0`** | 写安装状态（postboot2 `+0x7E0`） | 低 VA `0x076E77E0`，**Cached** |

对应 Thunk 指令（节选，`arm-none-eabi-objdump`/Capstone 反汇编一致）：

```asm
076E7030: ldr r0,[pc,#0xc8]        ; r0 = 0x868A35A4  ← Uncached 别名
076E7032: ldr r1,[pc,#0xcc]        ; 0xB570E7D5
076E7034: ldr r2,[pc,#0xcc]        ; 0x4605460E
076E7036: ldr r3,[pc,#0xd0]        ; 0xF61B20A9
076E7038: str r1,[r0]              ; 恢复原厂 12 B（写到了 Uncached 侧）
076E703A: str r2,[r0,#4]
076E703C: str r3,[r0,#8]
...
076E70AE: strh r0,[r4]             ; Hook#1 @ 0x864759C6（Uncached）
076E70B0: strh r1,[r4,#2]
076E70B6: strh r0,[r5]             ; Hook#2 @ 0x86642F5C（Uncached）
076E70B8: strh r1,[r5,#2]
...
076E70DA: blx r3                   ; r3 = 0x0640FF77 → D-cache clean 全量（DCCSW，仅 clean）
076E70DE: blx r3                   ; r3 = 0x06410027 → I-cache invalidate（ICIALLU+BPIALL）
076E70E4: mcr p15,0,r0,c7,c1,0     ; ICIALLUIS
076E70F4: ldr.w pc,[pc,#0]         ; → 0x068A35A7（低 VA，Cached 取指）
```

`0x0640FF76` 是固件的 **clean-only** 例程（`mcr p15,0,r3,c7,c10,2` = DCCSW），
而**不是** clean+invalidate（`c7,c14,2` / DCCISW）。也就是说：

> **把新数据「洗」下去了，但没有把「别处缓存里的旧代码」作废。**
> 更糟的是：这些新数据是走 Uncached 别名写的，**根本没进 L1 D-cache，更没进 L2**，
> 因此 clean 对它们毫无作用。

---

## 三、证据 2：项目自己的硬件文档已把这条列为红线

`Luminol/docs/S5_HARDWARE_AND_FIRMWARE_ARCH.md` 第 2.1 节（4 核 L1 页表与双地址别名）：

| 虚拟地址区间 | 属性 |
| :--- | :--- |
| `0x00000000..0x3FFFFFFF` | **Cached WBWA Shareable RWX（1:1 映射）**，`03_program`/`05_postboot1`/`07_postboot3` 均运行于此 |
| `0x80000000..0xBFFFFFFF` | **Bank 0 高 VA / Uncached 别名**（`HighVA = LowVA + 0x80000000`）。**注意向 Uncached `0x87...` 写代码补丁会绕过 L2 Cache，与运行在 Cached `0x07...` 的 CPU 产生缓存不一致** |

`Luminol/docs/DEVKIT_ENGINEERING_GUIDE.md` 第 9 条同义：
**「严格区分 Cached Low-VA 与 Uncached High-VA」**。

而 Luminol Core 自己的 Hook 引擎（`Luminol/sdk/src/s5_hook.c` + `s5_sdk_core.c`）正是按正确姿势写的：

```c
/* s5_hook.c: site_retarget_head() */
volatile uint16_t *dst = (volatile uint16_t *)(uintptr_t)target_va;  /* target_va 是 Cached Low-VA */
dst[0] = hw1;
dst[1] = hw2;
s5_icache_sync_smp(target_va, s->patch_len);

/* s5_sdk_core.c: s5_icache_sync_smp() */
s5_dcache_clean(addr, bytes);            /* DCCMVAC (c7,c10,1) 按 MVA clean，写穿到 L2 */
mcr p15,0,r0,c7,c1,0                     /* ICIALLUIS */
mcr p15,0,r0,c7,c1,6                     /* BPIALLIS  */
mcr p15,0,r0,c7,c5,0                     /* ICIALLU   */
mcr p15,0,r0,c7,c5,6                     /* BPIALL    */
dsb sy; isb
```

即：**写必须走 Cached Low-VA，写后按 MVA clean，再对 4 核广播 I-Cache invalidate。**
v3 Thunk 恰好两条都违反了（地址用 High-VA、clean 不是 clean+invalidate）。

---

## 四、卡死机理（逐步）

1. 开机时 TID254 按 `LOAD` 头把 12 B 跳板写入 `0x068A35A4`（头里的地址是低 VA），
   然后调用 `0x066C21B6`（内部为 `0x0640FE02`：D-cache clean+invalidate 全量）+ `0x066C2226`
   （内部为 `0x06410026`：I-cache invalidate），跳板就位。
2. 用户点「在线使用手册」→ 调用点 `0x0685942A: BL 0x068A35A6` → 执行跳板
   `ldr.w pc,[pc,#4]` → `0x076E702D`（Thunk）。**这次取指把包含跳板的代码行装入了 L2（内容=跳板，clean）。**
3. Thunk 先把原厂 12 B 写回 `0x868A35A4`（**Uncached，只到 DRAM**）。
   注意：L2 里那一行仍是**跳板**，而且因为它是 clean 的，后面的 D-cache clean 不会重写它。
4. Thunk 继续：拷贝 Stage-1（High-VA，正确）、清环境区（High-VA，错误）、写两个 Hook（High-VA，错误）。
5. `0x0640FF77`（clean-only）+ `0x06410027`（I-cache invalidate）+ ICIALLUIS。
6. `ldr.w pc,[pc,#0]` 跳回 `0x068A35A7`。因为 I-Cache 刚被清空，**取指必然重新走 L2**；
   L2 里那一行仍是跳板 → 又跳到 `0x076E702D`。
7. 第二次进入 Thunk：开头仍然尝试恢复原厂 12 B，但随后校验 `0x864759C6`/`0x86642F5C`
   发现已经是 Hook 补丁（第一次写入的 DRAM 值，Uncached 读能读到）→ 不匹配 → 走错误分支
   （写状态 `LUM1/1/0xBAD1`）→ 仍然尾跳回 `0x068A35A7` → 再次命中 L2 旧行 → **无限循环**。
8. 循环里每次都要跑一遍 `clean-all`（L1 + 可能的 L2 遍历），耗时以毫秒计，UI/按键任务永远得不到返回，
   实机表现就是「一进在线手册就整机卡死」。

> **可观测旁证**：若在卡死后能读回 postboot2 RAM `0x876E77E0`（+0x7E0），
> 状态应为 `"LUM1"`、`1`、**`0x0000BAD1`**（而不是成功分支的 `1`）。
> 这正好对应「第一次成功路径写 1，第二次错误路径写 0xBAD1」。

### 4.1 为什么模式 1（纯 RAM）不挂

模式 1 的写入发生在 **USB 服务模式**（`0x9C` 半字写），之后用户按提示
**拔 USB → 电源开关 OFF→ON**。`dram_sleep` 会把 CPU 核与 L1/L2 掉电（DDR 自刷新保留），
唤醒后取指只能从 DDR 读 —— 服务模式写入的 Hook/Stage-1 天然就是 DRAM 里的最终内容，
不存在任何陈旧 L2 行。SoC 也不会把 L1/L2 的内容带过掉电。

而 v3 Thunk 是**在正常 RTOS 运行中、同一个核刚执行完跳板之后**打补丁，
必然会与「刚被取指装入 L2 的旧行」撞车。

### 4.2 为什么 QEMU 全绿

QEMU `-M none` 不实现 Cortex-A7 + PL310 的 L1/L2 分离与
`0x8xxxxxxx` Uncached 别名一致性；HLE 文件系统桩也不模拟真实 RTOS 的缓存层级。
该问题属于 **只有实机才会暴露的缓存一致性缺陷**，与 v2 的「栈深/早启动上下文」问题同类。

---

## 五、修复方案（v4）

### 5.1 推荐：全部改走 Cached Low-VA（只改 7 个字面量，代码零改动）

镜像内偏移 → 新值（`HighVA - 0x80000000`）：

| 镜像偏移 | 运行地址 | v3（错） | v4（对） | 说明 |
| ---: | :--- | :--- | :--- | :--- |
| `0x0FC` | `0x076E70FC` | `0x868A35A4` | `0x068A35A4` | 恢复跳板 |
| `0x10C` | `0x076E710C` | `0x864759C6` | `0x064759C6` | Hook#1 站点 |
| `0x118` | `0x076E7118` | `0x86642F5C` | `0x06642F5C` | Hook#2 站点 |
| `0x124` | `0x076E7124` | `0x876E7200` | `0x076E7200` | Stage-1 源（改低 VA 读，避开半写回风险） |
| `0x130` | `0x076E7130` | `0x870FC000` | `0x070FC000` | Stage-1 会以低 VA 读 `S5BootstrapEnv`/Spinlock |
| `0x138` | `0x076E7138` | `0x87200000` | `0x07200000` | Stage-1 会以低 VA 读 `S5HP/SVPT/S5BG` |
| `0x158` | `0x076E7158` | `0x876E77E0` | `0x076E77E0` | 状态记录（低 VA 与实际取指一致） |

**保持 `0x076E7128 = 0x870FA000` 不变**：Stage-1 是通过 Hook 的
`BL 0x870FA000`（Uncached 别名）取指执行的，其代码必须直达 DRAM；
若改走低 VA 写入再 clean，PoC 不一定保证写到 DRAM（取决于 L2 是否为 PoC），
风险更大。**「代码在哪执行，就用哪个别名写」** 是这里的准则。

配套缓存操作（沿用现有 `0x0640FF77` clean + `0x06410027` I-cache invalidate + ICIALLUIS）：
低 VA 写会让 L1 D 行变脏，clean 会把新内容推到 PoC/L2，从而**覆盖 L2 里那行旧跳板**；
随后 I-cache invalidate 让取指重新读 L2，读到的是原厂代码，不再重入。
Hook 站点同理（它们的代码行是热行，必须走低 VA + clean）。

> 这样改与 Core Hook 引擎 `s5_hook.c` / `s5_icache_sync_smp()` 的既有范式完全一致。

### 5.2 不推荐的最小「补丁」：把 clean 换成 clean+invalidate

即把 Thunk 的 `0x0640FF77` 改成 `0x0640FE03`（固件的 DCCISW 版本）。
它只有在「L2 也会被按 set/way 清掉」时才有效；而按该例程的 CLIDR 遍历逻辑
（仅处理到 `LoUIS` 以下一层）**很可能只作用于 L1 D**，L2 旧行仍在 → 仍会重入。
即使某些固件版本会带 L2，这仍然违反项目文档红线，且全量 L2 invalidate 的副作用更大。
**因此只把它当诊断实验，不作为修复方案。**

### 5.3 已落库并实机验证的 v4

- 新镜像 SHA-256：`ba279889f9710b32f3f26c312d4b593e3969cd7a99bc704654785ae69d7ed404`；
- 长度 2048 B，`LOAD` 头与 Stage-1 嵌入段 `+0x200..+0x3D8` 均未改动；
- 仅上述 7 个字面量变化，Thunk 指令字节零改动；
- 旧 v3 的 `LOAD` 头与 v4 完全相同，`classify_pb2_bytes()` 会把它识别为
  `upgrade_luminol`，因此可以直接「升级安装」覆盖，无需先卸载。

已同步落库（两套实现 + 两处测试断言 + 回归用例）：

| 文件 | 变更 |
| :--- | :--- |
| `Lumix_Tool/app/python/s5focus.py` | `LUMINOL_PB2_B64` 替换为 v4 |
| `Lumix_Tool/android/src/main/java/tools/lumix/mobile/LumixProtocol.java` | `LUMINOL_PB2_B64` 替换为 v4 |
| `Lumix_Tool/app/python/tests/test_s5focus.py` | SHA 断言更新 + 新增低 VA 字面量回归 |
| `Lumix_Tool/android/src/test/java/tools/lumix/mobile/LumixProtocolTest.java` | SHA 断言更新 |

新增回归测试 `test_luminol_v4_thunk_uses_cached_low_va_except_stage1_destination`：
断言 7 个代码/状态字面量为低 VA，且 `0x128`（Stage-1 目的）保持 `0x870FA000`，防止回退。
`python -m unittest tests.test_s5focus` 共 **41 项全部通过**。

---

## 六、实机验证与回退

### 6.1 实机结果（2026-12-03，DC-S5 / MC801 V2.90）

1. `flash-stage install 0 luminol` 成功，`pb2StateBefore = upgrade_luminol`，临时 Hook 就绪；
2. 相机 `MENU → 视频 → 录制质量` 触发后，`flash-verify install 0 luminol` 回读：
   `ran=1, wrc=0, rrc=0, hdr0=0x44414F4C ("LOAD"), dst=0x068A35A4`，
   **2048/2048 字节完全一致**，临时 Hook 已卸载；
3. **拔电池 5 秒冷启后，进入 `MENU → 设置 → 其他 → 在线使用手册` 不再卡死**；
   按返回键后 `S5_DK.BIN + MODS/` 正常加载（用户确认「可以了」）。
4. 结论：v3 的卡死确由「High-VA（Uncached）写 Cached 代码 + clean-only」留下的 L2 陈旧行导致；
   v4 改为 Low-VA 写入 + clean 后，跳板恢复与两个 Hook 补丁都变为可见，重入循环消除。
5. 备注：本次测试后相机未再接入 USB 服务口，未做最终状态字段回读；如需复验，重连后读：
   - `0x876E77E0`：期望 `LUM1 / 1 / 1 / 0x070FA000`（成功路径）
   - `0x864759C6` / `0x86642F5C`：期望 `F084 D31B` / `F2B7 DA22`
   - `0x870FC000`：期望 magic `SDK3`、`loaded=1`

> 历史备选验证法（已不需要）：只把 `0x0FC` 一个字面量改成低 VA 的单变量探针，
> 预期「手册能开但 Luminol 不加载」，用于单独证明缓存一致性根因。

### 6.2 回退

- v4 只是 RAM 补丁镜像，**Flash 里仍只有 2 KiB postboot2**；
- 出问题可随时用工具执行「卸载 / 恢复原厂 postboot2」，或走 v2 归档里的
  「冷插电池 + 自拍计时拨盘 + AF-ON+PLAY 通道 4 盲刷官方 `MC801.upd`」救砖法；
- 模式 1（纯 RAM）不经过 postboot2，始终可用作临时方案。

---

## 七、后续扩展 / 备选方向（本次未触发）

1. **确认「在线手册」入口是否仍会被立即再次调用**：在 Thunk 成功返回后，
   用 Hook 计数器记录 `0x068A35A6` 的进入次数，判断是否被 UI 重入。
2. **确认 Hook#2 是否在手册 UI 内立即被调用**：若手册打开过程中 `0x06642F5C`
   已被调用（手册自身处理按键），Stage-1 会在手册初始化上下文中同步拉起 `S5_DK.BIN`，
   与手册 UI/FS 冲突。此时应把装载入口改为 **Hook#1（软键 0x064759C6）+ 一次性延迟**，
   或复用基线固件的做法：**直接 Hook 调用点 `0x0685942A`**，
   用 Luminol 替换「在线手册」菜单项，而不是先打开原厂手册再按返回键。
3. **检查 Stage-1 在模式 2 下的上下文栈深**：模式 1 的首次按键发生在
   重启后的空闲 UI 上下文；模式 2 的首次按键可能发生在手册全屏任务中。
   可在 Stage-1 入口先检查 `SP` 余量并记录（不急加载），确认是否属于 v2 同类的早启动/小栈问题。

---

## 附：v3 Thunk 的 324 B 全量反汇编（供复核）

见 `.tmp/pb2v3/`（`disasm.py` / `make_v4.py`），关键地址：
`0x076E702C` 入口、`0x076E70DA/0x70DE` 两个缓存例程调用、`0x076E70F4` 尾跳 `0x068A35A7`。
