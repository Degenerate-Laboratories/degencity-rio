# Animation gym assets

The browser review gym uses the KinemIQ mannequin and seven KinemIQ GLB exports of the Quaternius Universal Animation Library. The rig has 66 bones, three skinned meshes, and no facial morph targets. KinemIQ distributes this mesh and the exports under CC0 1.0. Quaternius publishes the original animation library under CC0 as well.

- [KinemIQ release and license](https://huggingface.co/datasets/Kinemiq/free-game-animations)
- [Original Quaternius library](https://quaternius.com/packs/universalanimationlibrary.html)
- [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)

Files were retrieved on 2026-11-18 from KinemIQ's `KinemIQ_Free_Animations_CC0_GLB.zip` and renamed locally. The local binary files are byte-for-byte originals, with the paths and SHA-256 checksums below.

| Local file | Archive member | SHA-256 |
| --- | --- | --- |
| `kinemiq-mannequin.glb` | `KinemIQ_Mannequin.glb` | `3d1306e089f6374dc48fa6eb1354e94bd2ef4a8b1a90886ae23821cbfda93d3d` |
| `idle.glb` | `GLB/Idle_relaxed.glb` | `b17c79cd81730ac55c99d8adb53ad37d32bc270a9b7e4dd248f0d02d81add7cb` |
| `walk.glb` | `GLB/Walk_forwards.glb` | `24413d093c5affdfd60706282bcfcace7a4aa6446f8d2ccc4513d1e7e2bacc45` |
| `jog.glb` | `GLB/Run_jog_forwards.glb` | `f0c256c391a014cac5f88e0eef32d846a238697b66910621824af53c74161d90` |
| `sprint.glb` | `GLB/Run_sprint.glb` | `26a64e3b949e49565f8d89dee7af78e92e301ee54d526d2a8dc27d0c3501805e` |
| `crouch.glb` | `GLB/Idle_crouching.glb` | `a975bd615c924b49541972de76aecbcd94ae516490a5138fccbe240e31adf701` |
| `crouch-walk.glb` | `GLB/Walk_crouched_forwards.glb` | `68b13d714dfe6108d5cc1cd598c8cb2e12e9f7ffdb66837f6fc95376c83bbe43` |
| `interact.glb` | `GLB/Action_interact.glb` | `6a96164d72a8108b6243fbdb8e587556ef7f3284f8412c697af919aed5a9d676` |

The viewer clones the clips and removes net horizontal pelvis travel in world space. It preserves vertical motion and stride variation for in-place inspector playback. Source travel measures the original horizontal mean displacement per second. The Keyboard gait mode previews transition inputs on the same stage. Final human meshes, VRM facial expressions and collision checks for actual gameplay live in their own pipeline and gyms.
