# 首次备卡免读卡器 · 通过 RAM 直写相机 SD 卡可行性调研

> 日期：2026-12-04　状态：**调研 + 真机实测（PC(Storage) 已成功）**　
> 问题：能否让相机保持 USB 连接、SD 卡留在相机里，通过 RAM payload 调用相机固件 FS，把 `S5_DK.BIN + MODS/` 写入 SD，并完成校验，从而免去“读卡器 → 手机拷贝 → 插回相机”？

> **2026-12-04 真机实测更新（决定性）**：S5 的 **PC(Storage)** 模式可用，USB PID **`04DA:2372`**，相机作为 USB 大容量存储出现为 **`G:`（LUMIX，FAT32，31 GB，slot 1；slot 2 无卡）**。  
> 1 KB 文件复制到 `G:\`：**80 ms**，读回一致，删除成功。  
> `G:\S5_DK.BIN` 的 SHA-256 与 App 内置资源**完全一致**；`MODS/` 11 个文件，仅 `LIST.TXT` 是旧版（339 B vs App 412 B）。  
> **结论：首次备卡不再需要 0x9C/RAM/服务模式——直接切 PC(Storage) 当 U 盘拷贝，180 KB 预计 <1 s。**  
> RAM/0x9C 只作为“相机没有 PC(Storage) 或手机不挂载 USB 盘”时的 fallback。  
> **注意：PC(Storage) `2372` 与服务模式 `2370` 互斥，不能同时提供；需要“正常 PC(Storage) 拷贝 → 关机 → 服务模式安装 → 正常 boot”的两阶段流程（多一次开关机）。**

## 0. 结论

**可以，而且真机已经证明最快路径不是 RAM：S5 的 PC(Storage) 直接暴露 SD 为 USB 盘，180 KB 秒级可写。** 之前分析的瓶颈（0x9C 半字写、服务模式 4 分钟自动关机）在 PC(Storage) 路径上全部不存在。

| 环节 | 结论 | 证据强度 |
| :--- | :--- | :--- |
| **相机 PC(Storage) 直接写 SD** | **能，最快**。`04DA:2372`，USB 大容量存储，盘符 `G:`，FAT32，31 GB | **真机实测**：1 KB 写入 80 ms、读回一致、删除成功；`S5_DK.BIN` SHA 匹配 |
| 相机固件能否写 SD 文件 | **能**。原厂 FS 有 `open/create/trunc/write/close/mkdir` 全套接口 | **强**：Core 已封装并在用；LUT17 / v_patch 写日志；DevLink `put` 写 `A:\S5_DK.BIN` |
| 运行中的相机能否写 SD | **能**。LUT、日志、插件都在写 | **强**：`lumixlab` 插件把 LUT 写进 `A:\LUT\`；`LUT17.LOG`、`VPAT.LOG` |
| RAM payload 能否调用 FS | **理论可以，需 POC**。Stage-1 loader 已在 key 上下文用同一套 FS 读 `A:\S5_DK.BIN` | **中强**：读已实机验证；写需 64 B 文件实验 |
| 主机如何把文件送进 RAM | **可以，但慢**。服务口只有 `0x9C` 半字写（2 B/次；实测口径 4–6 ms/写） | **强**：现有 flash staging 已经用这条路径写入 2 KB + stub |
| 服务口是否有 block write | **没有找到**。`0x9C` 是唯一写；`0x5C` 是 1 KiB **块读**；`0x4A` 未实机验证 | **强**：本地工具 + GX9/S5M2X 公开协议 |
| 能否免读卡器 | **能**。最优：PC(Storage) U 盘；fallback：RAM/0x9C 或 Wi-Fi SD/预装卡 | **强**（PC(Storage) 实测） |

**最推荐的落地路径（按实测更新）**：

1. **【首选，已实测】相机切 `PC(Storage)` → USB 当 U 盘 → 拷贝 `S5_DK.BIN + MODS/`**。  
   - Windows：直接复制到 `G:\`，180 KB 预计 <1 s；  
   - Android：若系统把相机 USB 盘挂载为 USB drive，现有 SAF `copySdPackage` 直接可用；如果不能挂载，再考虑自定义 USB mass-storage host 或 PC/桌面端；
2. **【fallback】菜单 hook + RAM prep payload / Core-only + DevLink**：仅在相机没有 PC(Storage) 或手机无法挂载 USB 盘时使用；
3. **【备选】Wi-Fi SD 卡 / 预装 SD 卡**：秒级、无 0x9C；适合产品化；
4. 全量 180 KB 走 `0x9C` 需要 6–9 分钟，S5M2X 服务模式约 4 分钟自动关机（DC-S5 待确认）——**已不是首选**；
5. PTP/WPD（PC(Tether) `04DA:2382`）实测 **WPD 根目录为空、CopyHere 1 KB 不落地**，不能作为快速路径；`PC(Storage)` 才是相机的可写 U 盘模式。

它的机制和现有 **flash staging** 完全同源，风险最低；不改 984 B Stage-1、不改 2 KB postboot2 镜像。

---

## 1. 当前痛点与目标

当前「一键SD扩展」第 5 步需要：

1. 从相机取出 SD 卡；
2. 插入手机/电脑读卡器；
3. 拷贝 `S5_DK.BIN` + `MODS/`；
4. 拔卡、插回相机。

目标：

- SD 卡**始终留在相机内**；
- 相机通过 USB 服务口连接；
- 主机把文件数据写入相机 RAM；
- 相机侧一段 RAM payload 调用原厂 FS，把文件写到 SD；
- 写完后读回/CRC 校验，主机读取状态；
- 不需要读卡器，也不需要先有 `A:\S5_DK.BIN`（解决“核心在 SD 上，但 SD 还没有核心”的鸡生蛋问题）。

---

## 2. 关键证据链

### 2.1 原厂固件 FS 写接口（最硬证据）

`Luminol/registry/s5_v29.json` 的 `s5_fw_*` 表（第 83–91 行）已经列出完整 FS API：

| 函数 | 地址 | 说明 |
| :--- | :--- | :--- |
| `s5_fw_fs_parse_path` | `0x06426DA6` | 解析 `A:\...` / `B:\...`，输出 drv / 相对路径 / flag |
| `s5_fw_fs_open` | `0x067DC0D4` | 打开文件，支持 `S5_FS_MODE_READ / TRUNC / CREATE` |
| `s5_fw_fs_seek` | `0x067ADAC8` | 文件内定位 |
| `s5_fw_fs_read` | `0x06432F00` | 读文件 |
| **`s5_fw_fs_write`** | **`0x067302D4`** | **写文件（本次关键）** |
| `s5_fw_fs_close` | `0x067DA160` | 关闭 |
| `s5_fw_fs_mkdir` | `0x065C6CFC` | 创建目录（`A:\MODS`） |
| `sd_mount_unmount_api` | `0x065D2F20` | SD 挂载/卸载 |
| `sd_file_exists_api` | `0x065C6C60` | 文件存在性检查 |

模式常量（`Luminol/sdk/include/generated/s5_fw_api.h:7-10`）：

```c
S5_FS_MODE_READ   = 0x0001
S5_FS_MODE_TRUNC  = 0x0200
S5_FS_MODE_CREATE = 0x0800
```

> 这意味着：不需要发明协议，也不需要 raw FAT 写；直接调用原厂 FS 即可。风险从“能不能写”降为“在什么上下文写、数据怎么送进去”。

### 2.2 Core 已经封装并在用完整的 SD 写路径

`Luminol/sdk/src/s5_sdk_core.c`：

- 第 4 行：`static uint8_t s_dma_buf[16384]`，64 B 对齐的 16 KiB DMA bounce；Cortex-A7 L1 D-Cache line 64 B。
- 第 229–252 行：`s5_file_stream_open()`：
  - `s5_file_mkdir_parents(path)`（可选建父目录）；
  - `s5_fw_fs_parse_path()`；
  - `s5_fw_fs_open(..., S5_FS_MODE_CREATE)`，失败再 `S5_FS_MODE_TRUNC`；
  - `s5_fw_fs_seek(fd, 0, 1)`。
- 第 254–273 行：`s5_file_stream_write()`：
  - 分块 `<= 16 KiB`；
  - `memcpy` 到 `s_dma_buf`；
  - `s5_dcache_clean()`（**写前 clean，保证 DMA 看到数据**）；
  - `s5_fw_fs_write(fd, s_dma_buf, 0, chunk, 0, stat)`；
  - 校验 `stat[1] == chunk`。
- 第 343–350 行：`s5_file_write_all()` = open + stream_write + close。
- 第 29–45 行：`fs_io_lock()` 软件锁，防止 Core 内部并发。

插件 API 也已暴露（`sdk/include/s5_plugin_abi.h:61-68, 100-101, 159-166`）：

```c
S5_FOPEN_READ  = 0
S5_FOPEN_WRITE = 1
S5_FOPEN_MKDIR = 2

file_open(path, flags, &fd)
file_write(fd, data, len)
file_close(fd)
file_write_all(path, data, len)
```

**已经存在的 SD 写调用方**：

- `plugins/lut17.c` 写 `A:\LUT17.LOG`（运行中实时日志）；
- `plugins/v_patch.c` 写 `A:\VPAT.LOG`；
- `plugins/neontst.c` 写日志；
- `plugins/lumixlab_inc/s5_lab_lut.h` 写 `A:\LUT\*.CUB/.VLT` 和 `A:\LUT\LABIDX.BIN`；
- `sdk/src/s5_devlink.c:412` 在 `PUSH_PLUGIN` 持久化时调用 `s5_file_write_all(sd_path, s5p, s5p_len)`；
- `sdk/src/s5_devlink.c:471/490` 的 `FILE_WRITE` 流式写。

### 2.3 你记得的那个插件：`lumixlab.s5p`（LUMIX Lab 兼容）

**确实存在**，但不在当前本地 `Luminol` checkout 里（本地 `plugins/` 只有 10 个，没有 `lumixlab`）；它在 **LumiMod/Luminol 上游 main**：

- `plugins/lumixlab.c`：151 KB；
- `plugins/lumixlab_inc/s5_lab_lut.h`：LUT 库 ↔ `A:\LUT\` 桥；
- 可选插件 `lumixlab.s5p`：官方 LUMIX Lab v3.1.0 BLE + USB-C PTP + Wi-Fi AP，LUT 双向传输直写 `A:\LUT\`，联动 `lut17` 实时刷新。

它的 **LUT 上传写 SD** 实现（`s5_lab_lut.h`）：

```c
/* 第 5-12 行：LUT 直接映射到 A:\LUT\ 下的 .CUB / .VLT */
/* 第 156-164 行：写索引 A:\LUT\LABIDX.BIN */
if (api->file_open(LAB_LUT_IDX_PATH, S5_FOPEN_WRITE | S5_FOPEN_MKDIR, &fd) != 0) return;
api->file_write(fd, hdr, sizeof(hdr));
api->file_write(fd, st->slots, sizeof(st->slots));
api->file_close(fd);

/* 第 382-468 行：多分块 LUT 上传 */
if (api->file_open(st->up_path, S5_FOPEN_WRITE | S5_FOPEN_MKDIR, &st->up_fd) != 0) ...
...
if (api->file_write(st->up_fd, st->up_wbuf, st->up_wbuf_len) != 0) ...
...
api->file_close(st->up_fd);
```

- 64 KiB 合并缓冲（`LAB_LUT_WBUF_HEAP_SZ = 65536`），把 USB/BLE 512 B 包合并成 64 KiB SD 写；
- 文件路径 `A:\LUT\LLxx.CUB` / `.VLT`，严格 FAT32 8.3；
- 写完后更新 `A:\LUT\LABIDX.BIN`，`lut17` 扫描 `A:\LUT\` 即可实时刷新；
- 触发协议：`0x9922 LumixLutStartFileData` → `0x9924` 多分块 Data-OUT → `lab_lut_upload_chunk()`（`plugins/lumixlab.c:730-732, 842, 1003-1011`）。

**这正是你说的“能把 LUT 写入内存卡”的插件。** 它属于 **S5P 注入插件**，运行在 SD Stage-2 Core（`A:\S5_DK.BIN`）里；所以：

- 它的 **FS 写序列** 可以直接参考；
- 但它**不能用于首次备卡**，因为它本身要求 Core 已经在 SD 上（鸡生蛋）。

### 2.4 Stage-1 loader 已经在 RAM 里用 FS 读，写是同一套 API 的镜像

`Luminol/loader/s5_devkit_loader.c`：

- 984 B 二进制，位于 `0x070FA000`（8 KB code cave）；
- 第 73–90 行：`ldr_fs_read_dma()`：
  - `ldr_dcache_clean_inv()`；
  - `s5_fw_fs_read(fd, io, 0, len, 0, stat)`；
  - 再 `clean_inv`；
- 第 92–170 行：`ldr_try_bootstrap()`：
  - `s5_fw_fs_parse_path`；
  - `s5_fw_fs_open(drv, &fd, rel, S5_FS_MODE_READ)`；
  - 读 `S5DevKitHeader`、校验 magic / payload_size / CRC32 / entry；
  - 分块读 payload 到 `0x07100000`；
  - 清 BSS、`ldr_icache_sync_smp`、调用 entry。
- 触发：软键 dispatch `0x064759C6` 或物理键 gate `0x06642F5C`。

**写路径几乎是对称的**：

```c
/* 伪代码，不是实现 */
ldr_dcache_clean(src, len);
s5_fw_fs_write(fd, src, 0, len, 0, stat);
```

loader 已经具备：FS open/close、DMA bounce、dcache clean/inv、CRC32、错误码、env 状态回写。缺的只是 open 的 `CREATE/TRUNC` 分支和 write 调用；代码量约 100–200 B。

**尺寸约束**：

- 当前 Stage-1：984 B；
- postboot2 v4 镜像 2,048 B，Stage-1 嵌在 `0x200`，到 `0x7E0` 共约 1,504 B；
- 当前 Stage-1 占 984 B（到 `0x5D8`），**剩余约 520 B**；
- thunk 里拷贝长度是 `0x3D8`（984）；
- 若把 prep 加进 Stage-1，需要同时改镜像布局、thunk 拷贝长度、v4 SHA/测试；
- prep 代码约 100–200 B，理论上能塞进剩余 520 B；但若超过，就要重排镜像；
- **mode 1（纯 RAM）** 的 loader 写在 8 KB cave，可以更大；**mode 2** 的嵌入 Stage-1 受剩余 520 B 限制。
- 这也是为什么推荐先走**独立 prep payload + 菜单 hook**，不碰 984 B loader / 2 KB 镜像。

### 2.5 主机 → RAM：0x9C 半字写，现有 flash staging 已证明

`Lumix_Tool/app/python/s5svc.py`：

- `build_0x9c(addr, value)`：16 B 帧，`f[3]=0x9C`，`addr` + 2 B value（第 405–414 行）；
- `Service.exchange_write()`：写后 `settle`，再 `ctrl(1)` + 读 ack（第 219–239 行）；
- `s5focus.py` 所有服务操作使用 `Service(settle=0.002)`（第 1565、1595、1655 行等）；
- `_write_bytes_with_progress()` 按 2 B 步进写（第 796–802 行）。

现有 **flash staging** 已经用这条路径完成“主机 → RAM → 菜单 hook → 持久写”：

| 常量 | 值 | 用途 |
| :--- | :--- | :--- |
| `FLASH_SRC_RAM` | `0x870F0000` | 2 KB postboot2 镜像 staging |
| `FLASH_LOADER_ADDR` | `0x870DD000` | 26 个半字的 flash stub |
| `FLASH_STATUS_ADDR` | `0x870DD100` | 状态回读 |
| `FLASH_HOOK_ADDR` | `0x866930EA` | 一次性 hook（视频菜单） |
| `FLASH_HOOK_REGION_ADDR` | `0x866930E8` | hook 区域；trampoline 字面量指向 `0x076E7029` |

`s5focus.py:993-997, 1090-1093` 写 stub + 镜像 + 状态；`stage_flash_unlock` / `verify_flash_unlock` 完成 staging/回读。**这套机制可以原样用来跑一个 SD prep payload。**

**RAM 可选 staging 区（`s5_v29.json` 内存表）**：

| 区域 | 地址 | 大小 | 说明 |
| :--- | :--- | :--- | :--- |
| `plugin_arena` | `0x07205000` | `0x62000` = 392 KB | 首选 staging，足够放 12 个文件 + manifest |
| `devlink_stage` | `0x071C0000` | `0x40000` = 256 KB | 备选 |
| `app_state` | `0x07200000` | 8 KB | 不要占用 |
| `mod_code` | `0x07100000` | 256 KB | Core 加载地址，不要占用 |

**批量写入耗时（按 0x9C 实测口径 + 2 ms settle 估算）**：

- 每次 `0x9C` 只写 **2 B**；PC 的 `s5focus` 和 Android 的 `UsbServiceTransport` 都是 **2 ms settle**（`SETTLE_MS = 2`）；
- 外部 S5M2X 实测：**181 个半字写含回读约 1 s（~5.5 ms/写）**；工具路径不做逐字回读，按 **4–6 ms/半字**估算；
- FS 写 + 回读/CRC 不是瓶颈（180 KB 在 SD 上通常 <1 s）。

| 数据 | 半字数 | 预计（PC） | 预计（手机） |
| :--- | ---: | ---: | ---: |
| 全量 12 文件（约 180 KB） | 92,160 | **6–9 分钟** | **7–10 分钟** |
| 只备 `S5_DK.BIN + LIST.TXT`（约 61.8 KB） | 30,900 | **2–3 分钟** | **2.5–3.5 分钟** |
| MODS 11 文件（约 119 KB，若也走 0x9C） | 59,500 | **4–6 分钟** | **4–7 分钟** |
| MODS 走 DevLink `put`（Core 已启动） | — | **1–3 秒**（+ 切换/重启） | **1–3 秒** |
| FS 写 + 回读 CRC（180 KB） | — | **<1 秒** | **<1 秒** |

- 2 ms settle 是理论地板：92,160 × 2 ms ≈ **3.1 分钟**；实测口径 5.5 ms/写（含回读）→ 全量约 **8.4 分钟**；
- 1 ms settle 只能优化 settle 部分，USB/ack 仍存在；乐观可到 **4–6 分钟**，需要 POC；
- **服务模式自动关机**：S5M2X 实测约 **4 分钟**（每 ~90 s 点一下触屏续命，来源 `doubleloves/lumix-s5m2x-research` docs/246a）；DC-S5 需实测。若 S5 也类似，**全量 180 KB 单次 0x9C 备卡风险很高**（6–9 分钟 > 4 分钟），只备 Core（2–3 分钟）更稳；
- 结论：**全量首次备卡 6–10 分钟；只备 Core 2–3.5 分钟；随后 MODS 用 DevLink 秒级**。**推荐只备 Core + DevLink 补 MODS**，避免长时间服务模式会话。

### 2.6 Block write 调研结果：服务模式没有，Core/插件才有

**结论：没有找到服务模式下的 block write。** 本地工具和公开协议都只确认以下写能力：

| opcode | 方向 | 语义 | 证据/状态 |
| :--- | :--- | :--- | :--- |
| `0x9B` | read | 绝对半字读 | 本地 `s5svc.py`；GX9/S5M2X 公开研究 |
| **`0x9C`** | **write** | **绝对半字写** | 本地工具唯一写 opcode；GX9/S5M2X 实测 |
| `0x5C` | read | 1 KiB 块读 | 本地 `s5svc.py`；GX9/S5M2X 实测 |
| `0x48` | read | 64-bit 地址读，4 B/次（S5M2X） | 公开研究，已验证读 |
| `0x4A` | write? | 16/32-bit 写 + ack | **GX9 模拟器验证，未实机**；S5 未验证 |
| `0x34` | write | 受限制的 settings RAM shadow word 写 | GX9，不是任意 RAM |
| `0x5D` | — | UHS-II `ioctl`，不是 USB 写 | S5M2X SD 研究 |
| `0x9D` | — | GX9 native controls 的 dispatch 目标，不是文档化 block write | GX9 native controls |

关键事实：

- 本地 `s5svc.py` 的 `READ_OPCODES = {0x35, 0x38, 0x5C, 0x75, 0x9B}`；`0x5C` 是 **1 KiB 块读**，`0x9C` 是唯一写；没有 `writeBlock`/`0x5D`/`0x9E` 实现；
- GX9 公开协议表：`0x5C` 1 KiB **读**、`0x9B` 半字读、`0x9C` 半字写；`0x48` 是读 4 B；`0x4A` 是 write-and-ack 的 **未实机验证** 路径（16/32-bit）；
- S5M2X 公开研究：`0x9B/0x9C/0x5C`，`0x48` 只读 4 B；工具明确 **不用 `0x4A`/`0x9C` 写**（只读研究）；
- **真正的 block write 都在 Core/插件层**：
  - DevLink `0x9D09 FILE_WRITE`：240 KiB/块，需要 Core 已在 SD；
  - LUMIX Lab `0x9922/0x9924`：LUT 流式上传，需要 `lumixlab.s5p`/Core；
  - 这两者都不能用于首次备卡。

唯一可能的加速线索是 **`0x4A` 的 32-bit 写**：如果 S5 的 dispatcher 支持且实机稳定，4 B/次 ≈ 2×；但它仍不是 block write，且 GX9 只做过模拟器验证。建议只在**临时 scratch RAM word** 上做一次 POC，成功后再考虑；不要作为主方案。

因此：**首次备卡只能走 `0x9C` 半字写**；速度上限约 4–6 ms/半字。真正的“秒级”只能等 Core 起来后走 DevLink。**核心结论：只备 Core（约 61.8 KB）+ DevLink 补 MODS，是当前最现实的产品路径。**

### 2.7 更快的写 SD 路径，但都要求 Core 已经在 SD 上

- **DevLink `FILE_WRITE` (`0x9D09`)**：`04DA:2382` PTP，240 KB/块，直接写 `A:\S5_DK.BIN` / `A:\MODS\*.S5P`；`s5_dev.py put` 已支持（`docs/DEVLINK_USB_PTP.md:101-110, 155-158`；`s5_devlink.c:471,490`）。  
  **前提**：Core 已在 SD 上运行 → 不能用于首次备卡。
- **LUMIX Lab 的 LUT 上传**：`0x9922/0x9924`，由 `lumixlab.s5p` 处理 → 同样要求 Core/插件已在 SD。
- **官方 PTP/mass-storage**：相机正常 USB 有两类：`PC(Tether)` `04DA:2382` 是 WPD/PTP（实测根目录空、不可写）；**`PC(Storage)` `04DA:2372` 是真正的 USB 大容量存储**，本次实测可写（`G:`，FAT32，1 KB/80 ms）。Android 的 `MtpDevice` 对 PTP 通常只读，但 PC(Storage) 是普通 USB 盘，若系统挂载即可用 SAF 拷贝。

### 2.8 PC(Storage) 真机实测：最快路径（2026-12-04）

相机切到 **PC(Storage)** 后，Windows 识别为：

| 项目 | 实测值 |
| :--- | :--- |
| USB ID | `USB\VID_04DA&PID_2372`（USB 大容量存储，不是 2382 PTP） |
| 设备名 | `MATSHITA DC-S5 USB Device` |
| 磁盘 | Disk 3：31,046,238,208 B；Disk 4：No Media（第二槽无卡） |
| 盘符/文件系统 | `G:`，卷标 **LUMIX**，**FAT32**，31 GB，剩余约 31 GB |
| 槽位 | `G:` = slot 1（loader 的 `A:`）；slot 2 无卡 |
| 1 KB 写入 | `Copy-Item` 到 `G:\S5PREP.TXT`：**80 ms**，读回一致，删除成功 |
| SD 现有文件 | `S5_DK.BIN` 61,344 B，SHA-256 **`2abfd668…` 与 App 内置资源一致** |
| MODS | 11 个文件齐全；仅 `LIST.TXT` 旧版（SD 339 B vs App 412 B） |

**结论：这是首次备卡的最快、最稳路径。**

- 180 KB 预计 **<1 s**；
- 不需要 0x9C、不需要服务模式、不需要 RAM payload、不受 4 分钟自动关机影响；
- SD 卡全程留在相机里，不需要读卡器；
- 写入后就是普通 FAT32 文件，loader / Core 直接读取。

**App 接入建议**：

1. 「一键SD扩展」第 5 步从“读卡器拷贝”改为：
   - 相机切 **PC(Storage)**；
   - 连接手机/PC；
   - 若系统把相机 USB 盘挂载为 USB drive，直接用现有 SAF `copySdPackage` 选择 SD 根目录；
   - 拷贝 `S5_DK.BIN + MODS/`；
   - 校验 SHA/存在性；
2. **Android**：如果手机系统能把相机 USB 盘挂成 USB drive（OPPO/部分机型支持），现有 `ACTION_OPEN_DOCUMENT_TREE` + `copySdPackage` 即可，不需要新原生代码；如果系统不挂载，才需要自定义 USB mass-storage host（SCSI + FAT32）或引导用户用 PC/桌面端；
3. **Windows/桌面端**：直接把 `G:` 作为目标目录复制；现有 `copySdPackage`/`copyFirmwareToSd` 的目录选择可直接用；
4. 保留 SAF/读卡器作为 fallback，但默认推荐 PC(Storage)。

**待验证**：

- 手机（Android）接相机 PC(Storage) 时，系统是否自动挂载 USB 盘；
- 相机从 PC(Storage) 切回正常拍摄/服务模式后，SD 文件是否保持；
- 相机双槽：slot 1 = `G:`/`A:`，slot 2 的 `H:`（No Media）插入卡后是否也暴露为 USB drive；
- `LIST.TXT` 旧版（339 B）建议用 App 的 412 B 覆盖（PC(Storage) 上直接复制即可）。

#### 服务模式与 PC(Storage) 不共存（实测）

刚做了对照实验：相机先设 **PC(Storage)**（USB 为 `04DA:2372`，`G:` 可写），关机后按 `PLAY + AF-ON` 进入服务模式。

结果：

- USB 变成 `USB\VID_04DA&PID_2370`（service，`USBDevice`）；
- **PC(Storage) 的 `04DA:2372` / `G:` 完全消失**；
- 只剩读卡器（No Media），没有 04DA 大容量存储。

**结论：两种 USB personality 互斥，不能共存。** 相机的 USB 控制器一次只暴露一种：服务模式 `2370` **或** PC(Storage) `2372`。进入服务模式会覆盖 PC(Storage)。

**但这不影响免读卡器**，采用**两阶段**即可：

1. 正常 boot **PC(Storage)** → `G:` 出现 → 拷贝 `S5_DK.BIN + MODS/`（秒级）；
2. 关机 → **服务模式** → 安装 postboot2 / mode 1（现有 2 KB 流程）；
3. 正常 boot → Luminol 从 SD 加载。

或者反过来：先在服务模式安装，再正常 boot 到 PC(Storage) 拷贝，最后正常 boot 加载。  
**全程不需要 0x9C 搬 180 KB，也不需要读卡器；只多一次开关机。**

**最佳顺序（推荐，避免 service→PC(Storage) 切换）**：

1. 正常 boot **PC(Storage)** → `G:` → 拷贝 SD 文件（秒级）；
2. 关机 → **服务模式** → 安装 postboot2 / mode 1；
3. 正常 boot → Luminol 从 SD 加载。

这样**不需要从 service 切回 PC(Storage)**，也不需要软件复位/自动切换；两个状态是顺序使用，不是同时使用。**这是目前最自动、最少操作的路径。**

#### 软件复位/自动切换不可行（2026-12-04 复核）

一度考虑“服务模式写 RAM 触发软件重启，自动进 PC(Storage)”。复核固件后**否定**：

- registry 里的 `hw_reset_power_ctrl`（`0x066806C0`）实际是字符串 **`fi_restore_led_ctrl`**；真实代码在 `0x066806D8`，写 **`0x7C0151F0`（LED 控制器）**，不是复位寄存器。
- registry 里的 `hw_reboot_caller`（`0x06878F60`）区域实际调用的是 LED 恢复，不是 reboot 触发。
- `s5_fw_power_off_dram_sleep`（`0x0644F9BE`）是**关机/DRAM self-refresh**，不是重启。
- 服务口 `0x9C` 只能写 RAM，不能直接执行函数；要触发重启，需要真正的 SoC reset / watchdog / PMIC 寄存器，或能执行 payload 的机制。
- 写错 reset/PMIC 可能导致挂起或砖；目前没有安全验证。

**结论：纯 RAM 写不能把相机从 service `2370` 切到 PC(Storage) `2372`；service 是 boot-bound，必须真实重启/手动开关机。**

实测补充：服务模式下**拔插 USB 后仍是 `2370`**，不会变成 `2372`；正常模式的 PC(Tether) ↔ PC(Storage) 拔插生效，但不适用于退出 service。

---

## 3. 可行架构与更快候选

### 方案 A（推荐先做 POC）：一次性菜单 hook + RAM prep payload

```
App 通过 0x9C 写:
  - prep payload (几百 B ~ 1-2 KB) -> 0x870DD000 / plugin_arena
  - manifest + 12 files (~180 KB)   -> 0x07205000
  - arm one-time hook (视频菜单)
用户打开一次视频菜单
  -> payload 调 s5_fw_fs_* 写 A:\S5_DK.BIN + A:\MODS\*
  -> 读回 + CRC32
  -> 状态写 0x870DD100 / env
App 读状态，确认后走现有安装流程
```

- **优点**：不改 984 B Stage-1、不改 2 KB postboot2 镜像；payload 可做到几 KB；复用已验证的 flash staging hook；用户只需开一次菜单。
- **缺点**：需要新增 payload + hook 流程；FS 写在菜单上下文需要 POC；0x9C staging 慢。
- **适合**：首次备卡（一次性），以及“先准备 SD，再安装/加载 Core”。

### 方案 B（一键化）：Prep-enabled Stage-1

```
App 写:
  - 扩展 Stage-1 loader (984 B -> ~1.2 KB)
  - manifest + files -> plugin_arena
用户按一次键
  -> loader 检查 staging magic
  -> 写 SD + CRC
  -> 直接 ldr_try_bootstrap() 从新写的 A:\S5_DK.BIN 加载 Core
```

- **优点**：一键；不需要额外菜单；loader 已有 FS read/DMA/cache/CRC，写代码是镜像。
- **缺点**：Stage-1 变大 → 改 postboot2 镜像布局、thunk copy 长度、v4 SHA/测试；mode 2 的嵌入区只剩约 520 B；loader/key 上下文的 FS 写需要 POC。
- **适合**：A 验证 FS 写可行后，做产品级“一键首次备卡 + 加载”。

### 方案 C（不推荐首选）：RAM 加载 Core，再用 DevLink `put`

```
App 写:
  - 61 KB S5_DK.BIN -> RAM
  - 用改造 loader 从 RAM 启动 Core（不依赖 SD）
Core 起来后:
  - DevLink put 写 A:\S5_DK.BIN + MODS/（240 KB/块，快）
```

- **优点**：Core/DevLink 的成熟写 SD 能力；大文件快。
- **缺点**：Core 无 SD 启动的初始化、USB 模式（服务口 vs 04DA:2382 PTP）、内存布局都更复杂；首包 61 KB 仍要 0x9C 慢写；不如 A/B 直接。

### 方案 D（非 RAM 备选）：相机 USB mass-storage/MTP

- 如果 S5 有 **PC(Storage)** 模式，手机/PC 可把它当 U 盘直接拷 SD，完全不需要 RAM；
- 但 S5 正常 USB 更像 PTP（`04DA:2382`），Android MTP 写入支持有限；
- 需要实机确认菜单里是否有 Storage 模式；**不能作为确定方案**。

### 3.5 更快的候选（按“收益/可行性”排序）

| 方案 | 预期 | 证据 | 风险 |
| :--- | :--- | :--- | :--- |
| **PC(Storage) USB 大容量存储** | **秒级（已实测）** | `04DA:2372`，`G:` LUMIX FAT32 31GB；1 KB 写入 80ms；180 KB 预计 <1s | 手机需能挂载 USB 盘；相机需有 PC(Storage) |
| **正常 USB PTP/WPD 写文件**（`SendObject` / WPD CreateObject） | **实测不可写** | `PC(Tether)` `04DA:2382` WPD 根目录空；CopyHere 1 KB 不落地 | 不作为快速路径 |
| **Wi-Fi SD 卡**（FlashAir/ez Share）或**预装 SD 卡** | **秒级** | 硬件方案；卡在相机里，手机 Wi-Fi/WebDAV/HTTP 上传 | 需特殊卡/预装卡；Wi-Fi 卡速度/兼容性 |
| **Core-only 0x9C + DevLink 补 MODS** | **2–3 分钟** | 已验证接口：0x9C + DevLink `put` | 0x9C 慢；服务模式自动关机（S5M2X ~4 min） |
| **0x4A 32-bit 写** | **~2×**（仍分钟级） | GX9 模拟器验证，**未实机**；S5 未验证 | 可能不存在/不稳定；不是 block write |
| **服务口 block write** | 秒级 | **没有找到** | 不存在；RE S5 dispatcher 概率低 |

**PTP/WPD 写测试（最高 upside，最便宜）**：

1. 相机正常开机，USB 模式设为 **PC(Tether)**（`04DA:2382`），Windows 出现 `DC-S5` 便携设备；
2. 在资源管理器里把 1 KB 的 `S5PREP.TXT` 拖到相机的内部存储/`DCIM`；
3. 如果复制成功，说明 WPD 写路径存在；检查落点（根目录还是 `DCIM`）；
4. 如果 Windows 只读，再试 PTP `SendObjectInfo` + `SendObject`（标准 0x100D），看相机返回 `OK` 还是 unsupported；
5. 如果只能写 `DCIM`，可以评估把 loader 的路径改成 `A:\DCIM\S5_DK.BIN`（或 PTP 允许父对象为存储根时直接写根）。

> 注意：这一步只是**测试**，不要写大文件；PTP/WPD 写可能被相机拒绝，也可能写入后只出现在 `DCIM`。如果相机只读，立即放弃，不要反复试。

---

## 4. 推荐 POC（先测 PTP/WPD，再做 FS 写）

### POC-0A：正常 USB PTP/WPD 写测试（最快候选，先做）

- 相机正常开机，USB 模式 **PC(Tether)**（`04DA:2382`）；
- Windows 资源管理器把 1 KB `S5PREP.TXT` 拖到相机内部存储；或 PTP `SendObjectInfo` + `SendObject`；
- 成功 → 记录落点（根目录/`DCIM`）与速度；失败 → 相机只读，放弃；
- 如果只读，再考虑 Core-only + DevLink，或 Wi-Fi SD/预装卡。

### POC-0B：64 B 文件 FS 写 go/no-go（半天）

用现有 flash staging 机制，把 stub 换成一段最小 payload：

1. App 通过 0x9C 写 payload + 64 B 数据；
2. arm 视频菜单 hook；
3. 用户打开视频菜单；
4. payload 调 `s5_fw_fs_parse_path` → `s5_fw_fs_open(A:\S5PREP.TXT, CREATE)` → `s5_fw_fs_write` → `s5_fw_fs_close`；
5. payload 重新 open/read 64 B，CRC/比较；
6. 状态写 `0x870DD100`（magic / ok / err / bytes）；
7. App 通过 0x5C/0x9B 读状态。

**验收**：状态 `ok=1`，且用读卡器/PC 抽查 `A:\S5PREP.TXT` 内容正确（仅 POC 验证时用一次读卡器）。

如果 POC-0 失败，优先排查：
- FS 在菜单 hook 上下文是否被锁/重入；
- 写缓存/DMA 是否 clean；
- 路径是否严格 8.3、SD 是否写保护；
- 是否需要在 `fs_open` 前做 mount/refresh。

### POC-1：测 0x9C staging、FS 写速度与自动关机

- 1 KB / 16 KB / 64 KB / 180 KB 的 0x9C 写入耗时；
- FS 写 16 KB/64 KB chunk 的耗时；
- **DC-S5 服务模式自动关机时间**（S5M2X 是约 4 分钟；S5 需实测；期间要不要点屏续命）；
- 相机电池/USB 稳定性；
- Android 与 PC 两种 host 的差异；
- 验证 `0x4A` 只在临时 scratch word 上做一次（可选，失败即放弃）。

### POC-2：先只备 Core（推荐），再评估全量

**POC-2a（推荐）**：

- `A:\S5_DK.BIN` + `A:\MODS\LIST.TXT`（约 61.8 KB，2–3 分钟）；
- `S5_FOPEN_MKDIR` / `s5_fw_fs_mkdir("A:\\MODS")`；
- 写完 close → open/read/CRC；`S5_DK.BIN` 的 header/CRC 由 loader 再次校验；
- 之后 Core 起来，用 DevLink `put` 补 11 个 MODS（秒级）。

**POC-2b（可选，仅在全量时间/自动关机验证通过后）**：

- manifest：magic + count + 每项 `path[32]` + offset + size + CRC32；
- `A:\S5_DK.BIN` + `A:\MODS\LIST.TXT` + 11 个 `.S5P`；
- 每个文件写完 close，再 open/read/CRC；失败可重试、幂等（CREATE/TRUNC）；
- 状态回读。

### POC-3：接入「一键SD扩展」

- 把第 5 步的“读卡器拷贝”替换为：
  1. App 打包/读取内置 `S5_DK.BIN + LIST.TXT`（或全量 12 文件）；
  2. stage 到相机 RAM；
  3. 提示“打开一次视频菜单”；
  4. payload 写 SD；
  5. App 读状态，显示“SD 已准备”；
  6. 继续现有 mode 1/2 安装；
  7. 全量 MODS 走 DevLink 补（或全量 POC-2b 通过后再走 0x9C）；
- 保留 **SAF 读卡器/目录选择** 作为 fallback（Android `copySdPackage` 已有）。

### 验收标准

- 全程不拔 SD、不插读卡器；
- **POC-2a**：`S5_DK.BIN + LIST.TXT` 的 SHA-256 与内置一致；Core 能从 SD 加载；
- **POC-2b/全量**：12 个文件 SHA-256 与内置资源一致；
- `S5_DK.BIN` header/CRC 通过，Core 能从 SD 加载；
- 断电/重试后不产生“半文件”导致 Core 加载失败；
- FAT32 8.3、exFAT（如支持）、写保护、空间不足均有明确错误；
- 相机重启后 SD 文件仍在，二次启动正常。

---

## 5. 风险与未验证点

| 风险 | 说明 | 缓解 |
| :--- | :--- | :--- |
| **FS 写上下文** | loader/key 或菜单 hook 上下文写 SD 未实测；读已证明 | 先做菜单 hook POC；必要时切到 Core/worker 上下文 |
| **0x9C 吞吐** | 2 B/次；实测口径 4–6 ms/半字；180 KB 约 6–9 分钟 | 只准备 Core（约 62 KB）；MODS 后续用 DevLink；进度条/断点 |
| **服务模式自动关机** | S5M2X 实测约 4 分钟；每 ~90 s 需点触屏续命；DC-S5 待确认 | 全量 180 KB 很可能超时；优先“只备 Core + DevLink 补 MODS”；App 提示保持唤醒 |
| **Block write 不存在** | 服务口只有 0x9C 半字写；0x5C 是块读；0x4A 未实机验证 | 不要按秒级 block write 规划；0x4A 仅 scratch 测试 |
| **Cache 一致性** | 主机经 uncached High-VA 写 RAM，payload 若走 cached Low-VA 可能读到旧行 | payload 用 High-VA uncached 读 staging，或 `dcache clean/inv` |
| **FAT32 8.3** | 松下解析器不支持 LFN；超长/带 `..` 路径会失败 | 严格 8.3：`S5_DK.BIN`、`MODS`、`LIST.TXT`、`*.S5P` |
| **SD 状态** | 写保护、空间不足、卡未插/未挂载 | 写前检查/错误码；payload 返回明确状态 |
| **断电** | 写入中掉电可能留下半文件 | 每文件 close + CRC；失败重写；Core 只在完整时加载 |
| **Stage-1 尺寸** | 984 B；嵌入区约 1,504 B；thunk copy 0x3D8 | 方案 A 不改；方案 B 需改镜像/thunk/SHA/测试 |
| **模式 2 镜像** | postboot2 v4 2 KB；Stage-1 嵌入 0x200 | 方案 A 不动；方案 B 需重算镜像 |
| **相机 USB 模式** | 服务口 04DA:2370 与正常 PTP 04DA:2382 互斥 | 首次 prep 走服务口；Core 起来后再用 DevLink |
| **插件版本** | `lumixlab` 仅上游 main；本地 Luminol 落后 | 参考上游实现；不要把 upstream 插件直接当本地依赖 |

---

## 6. 证据索引

### 本地代码

| 文件 | 关键行 | 内容 |
| :--- | :--- | :--- |
| `Luminol/registry/s5_v29.json` | 83–91 | FS API 地址表 |
| `Luminol/sdk/include/generated/s5_fw_api.h` | 7–18 | FS 模式 + 函数签名 |
| `Luminol/sdk/src/s5_sdk_core.c` | 4, 229–273, 343–350 | 16 KiB DMA + open/write/close + write_all |
| `Luminol/sdk/include/s5_plugin_abi.h` | 61–68, 100–101, 159–166 | `S5_FOPEN_*` / `file_*` API |
| `Luminol/loader/s5_devkit_loader.c` | 73–90, 92–170, 225–228 | RAM loader 的 FS read / DMA / CRC / 触发 |
| `Lumix_Tool/app/python/s5focus.py` | 190–210, 315–317, 504–509, 545–593, 796–802, 1780–1792 | flash staging、Stage-1 984 B、0x9C 写、loader 安装 |
| `Lumix_Tool/app/python/s5svc.py` | 34, 219–239, 405–414 | 0x9C 半字写、settle、ack |
| `Luminol/docs/DEVLINK_USB_PTP.md` | 3, 101–110, 155–158 | DevLink `put` / `FILE_WRITE` / 240 KB 分块 |
| `Luminol/sdk/src/s5_devlink.c` | 412, 471, 490 | `s5_file_write_all` / 流式写 SD |

### 上游 Lumix Lab 插件（用户记忆中的那个）

- `https://github.com/LumiMod/Luminol/blob/main/plugins/lumixlab.c`
- `https://github.com/LumiMod/Luminol/blob/main/plugins/lumixlab_inc/s5_lab_lut.h`
  - `A:\LUT\` 映射：文件头第 5–12 行；
  - `lab_lut_save_idx()`：第 156–164 行（写 `A:\LUT\LABIDX.BIN`）；
  - `lab_lut_upload_chunk()`：第 382–468 行（`file_open(S5_FOPEN_WRITE|S5_FOPEN_MKDIR)` → 64 KiB coalesce → `file_write` → `file_close`）。

> 注：本地 `Luminol` checkout 在 `ae5bbfd`，`plugins/` 下没有 `lumixlab`；上述文件来自上游 main。该插件是**可选**的，不在当前 App 内置的 11 个 MODS 里。

### 公开协议研究（block write / 速度取证）

- `https://github.com/flickering-star/lumix-firmware-research/blob/main/docs/gx9-usb-native-protocol.md`
  - `0x9B` 绝对半字读、`0x9C` 绝对半字写；
  - `0x48/0x4A` 是 16/32-bit 读/写路径，其中 `0x4A` 只在模拟器验证，**未实机**；
  - 没有 `0x5D/0x9D/0x9E` block write。
- `https://github.com/flickering-star/lumix-firmware-research/blob/main/docs/gx9-memory-reads.md`
  - `0x5C` 是 1 KiB **块读**；`0x9C` 是 RAM 半字写；没有块写。
- `https://github.com/doubleloves/lumix-s5m2x-research/blob/main/docs/224-DRAM%E5%88%AB%E5%90%8D%E6%8E%A2%E9%92%88%E4%B8%8Edump%E5%87%86%E5%A4%87.md`
  - 外部实测 `0x9C` 181 个半字写含回读约 1 s（~5.5 ms/写）。
- `https://github.com/doubleloves/lumix-s5m2x-research/blob/main/docs/246a-%E4%B8%80%E9%A1%B5%E7%BA%B8%E9%80%9F%E6%9F%A5.md`
  - 服务模式约 **4 分钟自动关机**；每 ~90 s 点触屏续命。
- `https://github.com/doubleloves/lumix-s5m2x-research/blob/main/docs/240-0x48%E5%8D%8F%E8%AE%AE%E8%AF%AD%E4%B9%89%E8%A7%A3%E6%9E%90.md`
  - `0x48` 是 64-bit 地址读（4 B/次）；`0x4A` 不在 EL3 boot monitor 中，不能当作已验证写路径。
- `https://github.com/doubleloves/lumix-s5m2x-research/blob/main/docs/242-%E6%9C%8D%E5%8A%A1%E6%A8%A1%E5%BC%8F%E5%A4%A7%E5%9D%97%E8%AF%BB%E5%91%BD%E4%BB%A4%E8%B0%83%E7%A0%94.md`
  - 调研的是“大块**读**”；`0x5C` 250–333 KB/s；没有发现大块写。

---

## 7. 最终判断

- **“相机写 SD”不是问题**：原厂 FS 写接口齐全，LUT 插件/DevLink/插件日志已经证明了运行中写 SD 的完整链路。
- **“首次备卡”是鸡生蛋问题**：LUT 插件和 DevLink 都要求 Core 已在 SD 上；RAM payload 是唯一能在 Core 之前写 SD 的路径。
- **服务口没有 block write**：`0x9C` 是唯一写，实测 4–6 ms/半字；`0x4A` 只是未实机验证的 2× 线索，不能当 block write。
- **速度/自动关机**：全量 180 KB 约 6–9 分钟；S5M2X 服务模式约 4 分钟自动关机（DC-S5 待确认），全量单次 0x9C 备卡风险高。**推荐只备 Core（约 62 KB，2–3 分钟）+ DevLink 补 MODS（秒级）**。
- **可行性排序**：
  1. **方案 A（菜单 hook + RAM prep payload）**：最低风险，最先做 POC；
  2. **方案 B（Prep-enabled Stage-1）**：体验最好（按键即备卡 + 加载），但要改 984 B loader / 2 KB 镜像；
  3. **方案 C（RAM 加载 Core + DevLink）**：复用成熟写 SD，但启动/USB 复杂度高；
  4. **方案 D（相机 mass-storage/MTP）**：若 S5 有 Storage 模式，是最简单的外部备选，但需实机确认。
- **建议下一步**：先做 **POC-0A（正常 USB PTP/WPD 写 1 KB 文件）**——如果相机接受，180 KB 秒级，彻底绕开 0x9C；如果只读，再做 **POC-0B（64 B 文件经菜单 hook 写入 + CRC 读回）**、**POC-1（0x9C 实测速度 + DC-S5 服务模式超时）**；产品优先验证“只备 Core + DevLink 补 MODS”，全量 180 KB 只在超时/唤醒验证通过后再做；硬件快速路径可评估 Wi-Fi SD/预装卡。
