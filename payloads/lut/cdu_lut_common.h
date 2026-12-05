#ifndef CDU_LUT_COMMON_H
#define CDU_LUT_COMMON_H

#include <stdint.h>

#define LOG_BASE        ((volatile uint32_t *)0x8F300000u)
#define PREV_STATE_BASE ((volatile CduPrevState *)0x8F300180u)
#define CDU_PREV_SLOTS  8u /* up to four queued jobs on each CDU channel */
#define LUT_SCRATCH_VA  0x06371600u /* L1-cached RW cave: 0x06371600..0x06373FC3 (< 0x06374000), 5632 B code headroom */
#define RTOS_DLY_TSK    ((int32_t (*)(uint32_t))0x866C23E9u) /* Verified uITRON dly_tsk(ms) (Thumb) */
/* Cached word beyond the largest LUT table, zeroed before installing the hook. */
#define CDU_LUT_LOCK    ((uint32_t *)0x06373FFCu)

typedef struct {
    uint32_t y_addr;
    uint32_t uv_addr;
    uint32_t w;
    uint32_t h;
    uint32_t baked_h;
    uint32_t y_stride;
    uint32_t uv_stride;
    uint32_t row0_fp;
    uint32_t lut_sig;
    uint32_t seq_flags; /* bits 31..1: monotonic seq, bit 0: is_est */
} CduPrevState;

static inline int32_t usat8(int32_t v) {
    int32_t res;
    __asm__ ("usat %0, #8, %1" : "=r"(res) : "r"(v));
    return res;
}

static inline int32_t ssat8(int32_t v) {
    int32_t res;
    __asm__ ("ssat %0, #8, %1" : "=r"(res) : "r"(v));
    return res;
}

__attribute__((noinline))
static void dcimvac_lines(uint32_t addr, uint32_t len) {
    uint32_t p = addr & ~63u;
    uint32_t end = addr + len;
    while (p + 256u <= end) {
        uint32_t p1 = p + 64u, p2 = p + 128u, p3 = p + 192u;
        __asm__ volatile (
            "mcr p15, 0, %0, c7, c14, 1\n\t"
            "mcr p15, 0, %1, c7, c14, 1\n\t"
            "mcr p15, 0, %2, c7, c14, 1\n\t"
            "mcr p15, 0, %3, c7, c14, 1"
            :: "r"(p), "r"(p1), "r"(p2), "r"(p3) : "memory"
        );
        p += 256u;
    }
    while (p < end) {
        __asm__ volatile ("mcr p15, 0, %0, c7, c14, 1" :: "r"(p) : "memory");
        p += 64u;
    }
}

__attribute__((noinline))
static void dccmvac_lines(uint32_t addr, uint32_t len) {
    uint32_t p = addr & ~63u;
    uint32_t end = addr + len;
    while (p + 256u <= end) {
        uint32_t p1 = p + 64u, p2 = p + 128u, p3 = p + 192u;
        __asm__ volatile (
            "mcr p15, 0, %0, c7, c10, 1\n\t"
            "mcr p15, 0, %1, c7, c10, 1\n\t"
            "mcr p15, 0, %2, c7, c10, 1\n\t"
            "mcr p15, 0, %3, c7, c10, 1"
            :: "r"(p), "r"(p1), "r"(p2), "r"(p3) : "memory"
        );
        p += 256u;
    }
    while (p < end) {
        __asm__ volatile ("mcr p15, 0, %0, c7, c10, 1" :: "r"(p) : "memory");
        p += 64u;
    }
}

/* Map CDU DRAM physical/virtual address to a safe CPU VA and report whether it is cached.
 * Bank 0 (0x10000000..0x3FFFFFFF): Cached VA == PA (needs cache maintenance).
 * Bank 1 (0x40000000..0x7FFFFFFF): Uncached VA == PA + 0x80000000 (low VA is invalid).
 * >= 0x80000000: Already uncached VA. */
static inline uint32_t cdu_addr_to_cpu_va(uint32_t addr, int *is_cached) {
    if (addr < 0x10000000u) {
        *is_cached = 0;
        return 0u;
    }
    if (addr < 0x40000000u) {
        *is_cached = 1;
        return addr;
    }
    *is_cached = 0;
    if (addr < 0x80000000u) {
        return addr + 0x80000000u;
    }
    return addr;
}

/* If (coarse_ys, coarse_cs, coarse_h) is a row-decimated view of (fine_ys, fine_cs, fine_h)
 * on the same buffer -- stride * k (k in 2..8) and MCU-aligned height -- return k, else 0.
 * Matches DC-S5 V2.9 03_program.bin:
 *   0x0654B760: est_h = ((fine_h / k) + 7) & ~7  (8-row MCU align up)
 *   0x06541D46: est_h = (fine_h / k) & ~7        (8-row MCU align down)
 * Accepting +-16 rows around fine_h / k covers floor, ceil, MCU-8, and MCU-16 rounding. */
static inline uint32_t cdu_decimation_step(uint32_t coarse_ys, uint32_t coarse_cs, uint32_t coarse_h,
                                           uint32_t fine_ys, uint32_t fine_cs, uint32_t fine_h) {
    if (fine_ys == 0u || fine_cs == 0u || (coarse_ys % fine_ys) != 0u)
        return 0u;
    uint32_t k = coarse_ys / fine_ys;
    if (k < 2u || k > 8u || coarse_cs != k * fine_cs)
        return 0u;
    uint32_t base_h = fine_h / k;
    uint32_t lo_h = (base_h > 16u) ? (base_h - 16u) : 1u;
    uint32_t hi_h = ((fine_h + k - 1u) / k) + 16u;
    if (coarse_h < lo_h || coarse_h > hi_h)
        return 0u;
    return k;
}

/* Fast 4-point FNV-1a fingerprint across row 0 of Y and UV (row 0 is baked by both decimated
 * estimate passes and full passes) to detect fresh ISP DMA writes into a reused DRAM pool buffer.
 * Each sampled offset is 4-byte aligned, so a single 64-byte cache line covers each 32-bit word. */
__attribute__((noinline))
static uint32_t cdu_sample_row0_fp(uint32_t y_va, uint32_t uv_va, uint32_t w,
                                   int y_cached, int uv_cached, int do_inv) {
    uint32_t h = 0x811C9DC5u;
    uint32_t max_off = (w >= 4u) ? ((w - 4u) & ~3u) : 0u;
    for (uint32_t i = 0u; i < 4u; ++i) {
        uint32_t off = ((max_off * i) / 3u) & ~3u;
        uint32_t ya = y_va + off;
        uint32_t ua = uv_va + off;
        if (do_inv) {
            if (y_cached) {
                uint32_t yl = ya & ~63u;
                __asm__ volatile ("mcr p15, 0, %0, c7, c14, 1" :: "r"(yl) : "memory");
            }
            if (uv_cached) {
                uint32_t ul = ua & ~63u;
                __asm__ volatile ("mcr p15, 0, %0, c7, c14, 1" :: "r"(ul) : "memory");
            }
            if (y_cached || uv_cached) __asm__ volatile ("dsb sy" ::: "memory");
        }
        h = (h ^ *(const volatile uint32_t *)(uintptr_t)ya) * 0x01000193u;
        h = (h ^ *(const volatile uint32_t *)(uintptr_t)ua) * 0x01000193u;
    }
    return h;
}

/* Fingerprint active LUT slot pointer + sampled words from the 2,920-byte 0xBEEF blob so
 * switching View Assist slots or hot-uploading a new LUT via USB invalidates prior dedup state. */
static inline uint32_t cdu_calc_lut_sig(uint32_t lut_ptr) {
    const volatile uint32_t *b = (const volatile uint32_t *)(uintptr_t)(lut_ptr | 0x80000000u);
    uint32_t h = 0x811C9DC5u;
    h = (h ^ lut_ptr) * 0x01000193u;
    h = (h ^ b[0x004u >> 2]) * 0x01000193u;
    h = (h ^ b[0x388u >> 2]) * 0x01000193u;
    h = (h ^ b[0x7E8u >> 2]) * 0x01000193u;
    h = (h ^ b[0xB64u >> 2]) * 0x01000193u;
    return h;
}

__attribute__((noinline))
static void cdu_prev_clear_addr(volatile CduPrevState *prev, uint32_t y_va, uint32_t uv_va) {
    for (uint32_t i = 0u; i < CDU_PREV_SLOTS; ++i) {
        if (prev[i].y_addr == y_va && prev[i].uv_addr == uv_va)
            prev[i].y_addr = 0u;
    }
}

__attribute__((noinline))
static uint32_t cdu_prev_pick_slot(volatile CduPrevState *prev, int matched_slot) {
    if (matched_slot >= 0)
        return (uint32_t)matched_slot;
    for (uint32_t i = 0u; i < CDU_PREV_SLOTS; ++i) {
        if (prev[i].y_addr == 0u)
            return i;
    }
    /* Evict oldest completed (!is_est) slot first so an in-flight estimate view is preserved. */
    uint32_t best_idx = 0u;
    uint32_t best_seq = 0xFFFFFFFFu;
    int      found_done = 0;
    for (uint32_t i = 0u; i < CDU_PREV_SLOTS; ++i) {
        uint32_t sf = prev[i].seq_flags;
        if ((sf & 1u) == 0u) {
            uint32_t sq = sf >> 1;
            if (!found_done || sq < best_seq) {
                found_done = 1;
                best_seq = sq;
                best_idx = i;
            }
        }
    }
    if (found_done)
        return best_idx;
    best_seq = prev[0].seq_flags >> 1;
    best_idx = 0u;
    for (uint32_t i = 1u; i < CDU_PREV_SLOTS; ++i) {
        uint32_t sq = prev[i].seq_flags >> 1;
        if (sq < best_seq) {
            best_seq = sq;
            best_idx = i;
        }
    }
    return best_idx;
}

/* Inspect previous-frame slots for (y_va, uv_va, w):
 * Returns:
 *   0 = fresh bake required (outputs matched_slot = existing slot or -1)
 *   5 = duplicate/replay -> caller should skip (st=5)
 *   6 = full frame after decimated estimate -> caller bakes remaining rows (outputs skip_step & prev_baked_h) */
__attribute__((noinline))
static uint32_t cdu_prev_classify(volatile CduPrevState *prev,
                                  uint32_t y_va, uint32_t uv_va, uint32_t w, uint32_t h,
                                  uint32_t y_stride, uint32_t uv_stride,
                                  int y_cached, int uv_cached,
                                  int hw_is_est, int decimated, int is_est,
                                  uint32_t lut_sig,
                                  int *matched_slot_out,
                                  uint32_t *skip_step_out,
                                  uint32_t *prev_baked_h_out) {
    *matched_slot_out = -1;
    *skip_step_out    = 0u;
    *prev_baked_h_out = 0u;

    for (uint32_t i = 0u; i < CDU_PREV_SLOTS; ++i) {
        volatile CduPrevState *ps = &prev[i];
        if (ps->y_addr == 0u || ps->y_addr != y_va || ps->uv_addr != uv_va)
            continue;
        if (ps->w != w) {
            ps->y_addr = 0u;
            continue;
        }

        *matched_slot_out = (int)i;
        int ps_is_est = (int)(ps->seq_flags & 1u);

        if (hw_is_est && !ps_is_est)
            return 0u; /* New shot reusing DRAM pool buffer after completed final encode */
        if (ps->lut_sig != lut_sig)
            return 0u; /* User switched LUT slot or uploaded a new LUT */

        uint32_t cur_fp = cdu_sample_row0_fp(y_va, uv_va, w, y_cached, uv_cached, 1);
        if (cur_fp != ps->row0_fp)
            return 0u; /* Fresh ISP DMA pixels overwritten into reused pool buffer */

        if (h == ps->h && y_stride == ps->y_stride && uv_stride == ps->uv_stride) {
            if (!is_est)
                ps->seq_flags &= ~1u;
            return 5u;
        }
        if (!hw_is_est && !ps_is_est &&
            cdu_decimation_step(y_stride, uv_stride, h, ps->y_stride, ps->uv_stride, ps->h) != 0u) {
            return 5u;
        }
        if (!decimated && ps_is_est) {
            uint32_t k = cdu_decimation_step(ps->y_stride, ps->uv_stride, ps->h, y_stride, uv_stride, h);
            if (k > 1u) {
                *skip_step_out    = k;
                *prev_baked_h_out = ps->baked_h;
                return 6u;
            }
        }
        return 0u;
    }
    return 0u;
}

typedef int32_t (*cdu_apply_view_fn)(uint32_t y_va, uint32_t uv_va,
                                     uint32_t w, uint32_t h,
                                     uint32_t y_stride, uint32_t uv_stride,
                                     int y_cached, int uv_cached,
                                     uint32_t is_bw, const uint32_t *lut_table);

typedef uint32_t (*cdu_prepare_lut_fn)(uint32_t lut_ptr, uint32_t *lut_table);

static void cdu_lut_process(uint32_t *p, uint32_t caller_lr,
                             uint32_t magic, uint32_t *lut_table,
                             cdu_prepare_lut_fn prepare_fn,
                             cdu_apply_view_fn apply_fn) {
    volatile uint32_t *hdr = LOG_BASE;
    volatile CduPrevState *prev = PREV_STATE_BASE;

    if (hdr[0] != magic) {
        for (uint32_t i = 0u; i < CDU_PREV_SLOTS; ++i)
            prev[i].y_addr = 0u;
        hdr[1] = 0u;
        hdr[2] = 0u;
        hdr[3] = 0u;
        hdr[4] = 0u;
        hdr[5] = 0u;
        hdr[6] = 0u;
        hdr[7] = 0u;
        hdr[0] = magic;
    }
    hdr[1] = hdr[1] + 1u;

    uint32_t y_addr    = p[1];
    uint32_t uv_addr   = p[2];
    uint32_t w         = p[8];
    uint32_t h         = p[9];
    uint32_t y_stride  = (p[10] + 127u) & ~127u;
    uint32_t uv_stride = (p[11] + 127u) & ~127u;
    uint32_t packed    = p[15];
    uint32_t fmt_44    = p[17];
    uint32_t fmt_48    = p[18]; /* 1=4:2:2 (NV16), 0=4:2:0 (NV12) */
    /* +0x58 also enables size limits on final encodes. Only the unbounded
     * bit-count pass (+0x74 == UINT32_MAX) identifies a hardware estimate. */
    int      hw_is_est = (p[29] == 0xFFFFFFFFu);

    /* Filter: semi-planar NV16 (4:2:2), valid geometry.
     * Stride cap 65408 (max 128B-aligned uint16_t) covers 24MP 6000x4000 k=3 (18048).
     * NV12 (fmt_48 == 0) is left untouched. */
    if (packed != 0u || fmt_44 != 1u || fmt_48 == 0u ||
        w < 16u || w > 8192u || (w & 3u) != 0u ||
        h < 16u || h > 6144u ||
        y_stride < w || y_stride > 65408u ||
        uv_stride < w || uv_stride > 65408u) {
        return;
    }

    int y_cached = 0, uv_cached = 0;
    uint32_t y_va  = cdu_addr_to_cpu_va(y_addr,  &y_cached);
    uint32_t uv_va = cdu_addr_to_cpu_va(uv_addr, &uv_cached);
    if (y_va == 0u || uv_va == 0u) {
        return;
    }

    uint32_t nat_stride = (w + 127u) & ~127u;
    int      decimated  = (y_stride >= 2u * nat_stride && uv_stride >= 2u * nat_stride);
    int      is_est     = hw_is_est || decimated;

    uint32_t bake_h   = h;
    uint32_t row_span = (w + 63u) & ~63u;

    /* If a decimated estimate pass rounded height UP to an 8-row MCU boundary past a tightly
     * packed plane (zero-padding fallback @ 0x0654A778), clamp bake_h strictly before the next plane. */
    if (decimated) {
        if (y_va < uv_va && (uv_va - y_va) >= row_span) {
            uint32_t gap = uv_va - y_va;
            if ((bake_h - 1u) * y_stride + row_span > gap) {
                uint32_t max_rows = ((gap - row_span) / y_stride) + 1u;
                if (max_rows < bake_h && max_rows >= 16u && (bake_h - max_rows) <= 16u)
                    bake_h = max_rows;
            }
        } else if (uv_va < y_va && (y_va - uv_va) >= row_span) {
            uint32_t gap = y_va - uv_va;
            if ((bake_h - 1u) * uv_stride + row_span > gap) {
                uint32_t max_rows = ((gap - row_span) / uv_stride) + 1u;
                if (max_rows < bake_h && max_rows >= 16u && (bake_h - max_rows) <= 16u)
                    bake_h = max_rows;
            }
        }
    }

    uint32_t y_bytes  = (bake_h - 1u) * y_stride + row_span;
    uint32_t uv_bytes = (bake_h - 1u) * uv_stride + row_span;
    if (y_va + y_bytes < y_va || uv_va + uv_bytes < uv_va ||
        !(y_va + y_bytes <= uv_va || uv_va + uv_bytes <= y_va)) {
        return;
    }

    uint32_t va_mon = *(const volatile uint32_t *)0x08BDC310u;
    uint32_t va_id  = *(const volatile uint32_t *)0x08BDC330u;
    if (va_mon != 1u || va_id >= 5u) {
        cdu_prev_clear_addr(prev, y_va, uv_va);
        return;
    }

    uint32_t lut_ptr = ((const volatile uint32_t *)0x08A9D47Cu)[va_id];
    if (!lut_ptr || *(const volatile uint32_t *)(uintptr_t)(lut_ptr | 0x80000000u) != 0x0001BEEFu) {
        cdu_prev_clear_addr(prev, y_va, uv_va);
        return;
    }

    uint32_t lut_sig = cdu_calc_lut_sig(lut_ptr);

    uint32_t skip_step    = 0u;
    uint32_t prev_baked_h = 0u;
    int      matched_slot = -1;
    uint32_t cls = cdu_prev_classify(prev, y_va, uv_va, w, h, y_stride, uv_stride,
                                     y_cached, uv_cached, hw_is_est, decimated, is_est,
                                     lut_sig, &matched_slot, &skip_step, &prev_baked_h);
    if (cls == 5u) {
        hdr[2] = hdr[2] + 1u;
        hdr[7] = 5u;
        return;
    }

    uint32_t is_bw = prepare_fn(lut_ptr, lut_table);
    int32_t dly_rc = 0x7FFFu;

    if (skip_step > 1u) {
        /* (c): bake remaining row phases (ph = 1..k-1), plus any phase-0 tail rows if Pass 1
         * rounded est_h down (0x06541D46) or clamped before tightly-packed UV. */
        for (uint32_t ph = 1u; ph < skip_step && ph < bake_h; ++ph) {
            uint32_t sub_h = (bake_h - ph + skip_step - 1u) / skip_step;
            dly_rc = apply_fn(y_va + ph * y_stride, uv_va + ph * uv_stride,
                              w, sub_h, y_stride * skip_step, uv_stride * skip_step,
                              y_cached, uv_cached, is_bw, lut_table);
        }
        uint32_t ph0_total = (bake_h + skip_step - 1u) / skip_step;
        if (prev_baked_h < ph0_total) {
            uint32_t tail_h  = ph0_total - prev_baked_h;
            uint32_t r_phys0 = prev_baked_h * skip_step;
            dly_rc = apply_fn(y_va + r_phys0 * y_stride, uv_va + r_phys0 * uv_stride,
                              w, tail_h, y_stride * skip_step, uv_stride * skip_step,
                              y_cached, uv_cached, is_bw, lut_table);
        }
    } else {
        dly_rc = apply_fn(y_va, uv_va, w, bake_h, y_stride, uv_stride,
                          y_cached, uv_cached, is_bw, lut_table);
    }

    uint32_t post_fp = cdu_sample_row0_fp(y_va, uv_va, w, y_cached, uv_cached, 0);
    uint32_t seq = hdr[4] + 1u;
    hdr[4] = seq;

    uint32_t dst_idx = cdu_prev_pick_slot(prev, matched_slot);
    volatile CduPrevState *ps = &prev[dst_idx];
    ps->y_addr    = y_va;
    ps->uv_addr   = uv_va;
    ps->w         = w;
    ps->h         = h;
    ps->baked_h   = bake_h;
    ps->y_stride  = y_stride;
    ps->uv_stride = uv_stride;
    ps->row0_fp   = post_fp;
    ps->lut_sig   = lut_sig;
    ps->seq_flags = (seq << 1) | (uint32_t)(is_est ? 1u : 0u);

    uint32_t status = (skip_step > 1u) ? 6u : (decimated ? 1u : 0u);
    hdr[7] = status;
    if (decimated) {
        hdr[5] = hdr[5] + 1u;
    } else {
        hdr[3] = hdr[3] + 1u;
        if (skip_step > 1u)
            hdr[6] = hdr[6] + 1u;
    }

    uint32_t log_seq = hdr[3] + hdr[5];
    uint32_t slot = (log_seq - 1u) & 7u;
    volatile uint32_t *rec = LOG_BASE + 16u + slot * 8u;
    rec[0] = log_seq;
    rec[1] = w;
    rec[2] = (h & 0xFFFFu) | ((bake_h & 0xFFFFu) << 16);
    rec[3] = y_va;
    rec[4] = (va_mon & 0xFFu) | ((status & 0xFFu) << 8) | (((uint32_t)dly_rc & 0xFFFFu) << 16);
    rec[5] = (va_id & 0xFFu) | ((skip_step & 0xFFu) << 8) |
             ((uint32_t)(is_est ? 1u : 0u) << 16) | ((uint32_t)(decimated ? 1u : 0u) << 24);
    rec[6] = (y_stride & 0xFFFFu) | ((uv_stride & 0xFFFFu) << 16);
    rec[7] = caller_lr;
}

static void cdu_lut_dispatch(uint32_t *p, uint32_t caller_lr,
                             uint32_t magic, uint32_t *lut_table,
                             cdu_prepare_lut_fn prepare_fn, cdu_apply_view_fn apply_fn) {
    if (!p || p[0] > 1u) return;
    /* Open CH 1 only to the two DC-S5 V2.9 still-JPEG call sites (Thumb LR,
     * either DRAM alias). Preserve existing CH 0 callers. */
    uint32_t lr = caller_lr & 0x7FFFFFFFu;
    if (p[0] == 1u && lr != 0x0677A6EBu && lr != 0x06890D3Du) return;

    /* Both CDU tasks share the LUT scratch table and in-place frame history.
     * Let the owner run even if the waiting task has higher RTOS priority. */
    while (__atomic_exchange_n(CDU_LUT_LOCK, 1u, __ATOMIC_ACQUIRE))
        RTOS_DLY_TSK(1u);
    cdu_lut_process(p, caller_lr, magic, lut_table, prepare_fn, apply_fn);
    __atomic_store_n(CDU_LUT_LOCK, 0u, __ATOMIC_RELEASE);
}

#endif /* CDU_LUT_COMMON_H */
