# Batch Report: karts — 2026-12-08

## Summary
4/4 ✅ │ 0 ❌ │ scripted (karts.blend, one collection per kart) │ final look per asset, no review rounds (batch mode)

## Assets
| # | Asset | Status | Method | Tris (body + fender) | Signature |
|---|-------|--------|--------|------|-----------|
| 1 | kart-plume  | ✅ | scripted | 10,496 + 684 | green bubble body, single round headlight in a yellow ring, two white feather fins tipped yellow |
| 2 | kart-bolide | ✅ | scripted | 9,896 + 684  | red wedge, long nose + front wing, side intakes, tall white rear wing on pylons, twin exhausts, white roundel |
| 3 | kart-titan  | ✅ | scripted | 9,264 + 684  | purple boxy body, twin yellow hood stripes, chrome bull bar, roll cage with 3 lights, truck exhaust stacks, big wheels |
| 4 | kart-comete | ✅ | scripted | 8,656 + 684  | gold teardrop, white trails, swept fin with a star, chrome cockpit trim, blue jet nozzle, chrome bumpers |

All share the Standard kart's rider points (seat, steering wheel) so every character fits; fenders are per kart
(body colour baked) and placed/scaled per wheel by buildKartAsset (Titan: wheels ×1.15 at x ±1.0).
Over the 8K hero top by up to 31 % (under 2×) — reported, kept. Exports: <key>/<key>{,-fender}_original.glb and
_final.glb (Draco 6); game copies assets/<key>{,-fender}.js (decode check: 0 bad refs, 0 bad normals).
Checked in game: selection portraits and preview (Titan + SweetieFox), no console error.
