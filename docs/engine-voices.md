# Engine voices — engine-sim → Rio procedural map

Reference for Rio's **procedural** engine audio (`src/gyms/driving/audio.ts`). Rio does **not** play
engine-sim's WAVs; it extracts the *firing pattern* of each engine and rebuilds it with a Web Audio
`PeriodicWave` (impulse train at the cycle rate `rpm/120` Hz). This table maps every engine-sim `.mr`
preset to its configuration, its firing character, and the `fireOrder` a Rio voice would use.

`fireOrder` = impulse phases (0..1) across one 720° four-stroke cycle. N phases ⇒ N firings/cycle,
which auto-scales the firing rate. Even spacing = smooth/scream; uneven = lope/burble.

## engine-sim presets (28 `.mr` files)

| engine-sim preset | Configuration | Firing character | `fireOrder` | Rio voice |
| --- | --- | --- | --- | --- |
| `honda_trx520` | Single | one bang/cycle, lumpy idle | `[0]` | 🆕 moto-single |
| `kohler_ch750` | V-twin (near-even) | small-engine putter | `[0, 0.5]` | 🆕 (utility) |
| `harley_shovelhead` | 45° V-twin | potato lope (uneven) | `[0, 0.4375]` | 🆕 cruiser |
| `hayabusa` | Inline-4 | superbike buzz/scream | `[0, 0.25, 0.5, 0.75]` | ✅ `bike` |
| `honda_vtec` | Inline-4 | revvy I4 | `[0, 0.25, 0.5, 0.75]` | ✅ `street` |
| `subaru_ej25` | Boxer-4 | flat-4 rumble (burble) | `[0, 0.28, 0.5, 0.78]` | 🆕 boxer 🇧🇷 |
| `subaru_ej25_eh` | Boxer-4 (equal headers) | even, cleaner | `[0, 0.25, 0.5, 0.75]` | 🆕 boxer-even |
| `subaru_ej25_uh` | Boxer-4 (unequal headers) | the classic Subaru warble | `[0, 0.28, 0.5, 0.78]` | 🆕 boxer 🇧🇷 |
| `audi_i5` / `audi/i5` | Inline-5 | 5-cyl warble | `[0, 0.2, 0.4, 0.6, 0.8]` | 🆕 warble-5 |
| `radial_5` | Radial 5 | aircraft, odd beat | `[0, 0.2, 0.4, 0.6, 0.8]` | — (novelty) |
| `2jz` | Inline-6 | smooth turbo growl | `[0, 0.167, 0.333, 0.5, 0.667, 0.833]` | ✅ `sport` |
| `bmw/M52B28` | Inline-6 | silky NA six | `[0, 0.167, 0.333, 0.5, 0.667, 0.833]` | ✅ `sport`/`diesel` |
| `60_degree_v6` | V6 60° (even) | mid-tier V6 | `[0, 0.167, 0.333, 0.5, 0.667, 0.833]` | 🆕 v6 |
| `even_fire_v6` | V6 (even) | balanced V6 | `[0, 0.167, 0.333, 0.5, 0.667, 0.833]` | 🆕 v6 |
| `odd_fire_v6` | V6 (odd-fire) | lumpy V6 lope | `[0, 0.125, 0.333, 0.458, 0.667, 0.792]` | 🆕 v6-odd |
| `gm_ls` | Cross-plane V8 | muscle rumble | `[0, 0.125, 0.375, 0.625]` | ✅ `muscle` |
| `chev_truck_454` | Big-block V8 | big-block thump | `[0, 0.125, 0.375, 0.625]` | ✅ `muscle` |
| `ferrari_f136_v8` | Flat-plane V8 | exotic scream | `[0, 0.25, 0.5, 0.75]` | ✅ `exotic` |
| `radial_9` | Radial 9 | big aircraft radial | `[0, 0.111, …, 0.889]` (9 even) | — (novelty) |
| `lfa_v10` | V10 | hypercar wail | `[0, 0.2, 0.4, 0.6, 0.8]` | ✅ `hyper` |
| `merlin_v12` | V12 (aircraft) | ultra-smooth roar | `[0, 0.167, 0.333, 0.5, 0.667, 0.833]` | 🆕 v12 |
| `ferrari_412_t2` | V12 (F1) | screaming high-order | `[0, 0.167, 0.333, 0.5, 0.667, 0.833]` | 🆕 v12-f1 |
| `engine_03_for_e1` | Demo (E1) | generic test engine | — | — |

Legend: ✅ Rio already covers this · 🆕 candidate new preset · 🇧🇷 on-theme for Rio · — skip.

## What Rio already has (`VOICES` in audio.ts)

| Rio voice | Models | `fireOrder` |
| --- | --- | --- |
| `hyper` | V10 | `[0, 0.2, 0.4, 0.6, 0.8]` |
| `exotic` | flat-plane V8 | `[0, 0.25, 0.5, 0.75]` |
| `muscle` | cross-plane V8 (uneven lope) | `[0, 0.125, 0.375, 0.625]` |
| `sport` | inline-6 | `[0, 0.167, 0.333, 0.5, 0.667, 0.833]` |
| `street` | inline-4 | `[0, 0.25, 0.5, 0.75]` |
| `diesel` | inline-6 | `[0, 0.167, 0.333, 0.5, 0.667, 0.833]` |
| `bike` | inline-4 sportbike | `[0, 0.25, 0.5, 0.75]` |

## Candidate new presets, ranked for Rio

1. 🇧🇷 **boxer** — VW Fusca/Kombi flat-4 putter (`subaru_ej25_uh`), mild uneven `[0, 0.28, 0.5, 0.78]`.
2. 🇧🇷 **moto-single** — mototaxi thumper (`honda_trx520`), `[0]`.
3. **cruiser** — 45° V-twin lope (`harley_shovelhead`), `[0, 0.4375]`.
4. **v12** — halo-car scream above `hyper` (`ferrari_412_t2`), `[0, 0.167, …, 0.833]`, higher redline.
5. **v6-odd** — lumpy SUV/old-sedan V6 (`odd_fire_v6`), `[0, 0.125, 0.333, 0.458, 0.667, 0.792]`.
6. **warble-5** — Audi 5-cyl flavor (`audi_i5`), `[0, 0.2, 0.4, 0.6, 0.8]`.

Skip: radials (aircraft, off-theme unless a plane easter egg). No rotary/Wankel ships in engine-sim.
