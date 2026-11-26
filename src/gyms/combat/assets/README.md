# Combat / Movement gym assets

The court and Bloody Mess workshop use Davi Vale and Lia Nascimento from the original DegenCity Rio `cast-v01` handoff. Davi wears buttoned linen; Lia wears oxblood garage workwear. Each outfit is part of its skinned surface and separates with the body. The two models retain all 52 humanoid roles and their source triangle counts (43,445 and 43,569). Textures are resized to 1K WebP and the transport uses Meshopt compression. The fitted organ meshes are original procedural game art. [Source and output hashes](actor-provenance.json) · [Preparation script](../../../../tools/combat/stage-actors.py)

The owner authorized these original fictional adult characters for the shooting gym. The handoff records original ImageGen concepts and prepaid Meshy API output, with [Meshy's user-content terms](https://www.meshy.ai/terms-of-use#ownership-of-user-content-rights-granted-to-meshy). Exact generation prompts, source images and receipts remain in the private authoring record. No concept boards or raw conversations ship. The court also uses the following licensed weapon art.

## Court weapon pack

The 29 hand-held models come from **Low Poly Weapon Asset Pack**, item 3596006 by r2detta. The listing identifies the Cinema 4D/OBJ release as untextured and lists the CGTrader Royalty Free License (no AI). The game incorporates the models in its player rigs. CGTrader’s terms cover game integration and restrict redistribution of the standalone collection. [Author’s listing](https://www.cgtrader.com/free-3d-models/military/gun/low-poly-weapon-pack-88cf7ded-0c53-4f91-bf06-62c7ea06e79b) · [CGTrader terms](https://www.cgtrader.com/pages/terms-and-conditions)

On 2026-11-25, the court importer triangulated the OBJ, attached magazines and other parts, placed each model on its grip and retained the minigun’s rotating front. Game materials supply the surface finishes. The static build embeds quantized grip-relative geometry in the court module. The original OBJ stays in the authoring environment. [Importer](../../../../tools/combat/pack-court-weapons.py) · [Game profiles](../weapons.ts)

| File | SHA-256 |
| --- | --- |
| Source `WeaponsOBJ.obj` | `04dd2fc2e1b0b0cabb3c0f79acda55e53933c1cb9ed451c084d648445e81adf6` |
| Court render data `court-armory.rio64` | `bc4f2e7fd3c2b104c9a2ee406e2bae15ee89a94dbe7a551f78c465c9b0258043` |

## Character interiors

`models/<id>-interior.{json,bin}` hold the Bloody Mess workshop's procedural interior (bones, organs, muscle, vessels and cavity lining), baked in bind space from `davi.glb` and `lia.glb` by [bake-combat-interior.mjs](../../../../scripts/bake-combat-interior.mjs) (`make bake-combat-interior`) on 2026-11-25. Repository code generates them. The workshop's base architecture carries its [MIT notice](../workshop/LICENSE-wumpus.txt), © 2026 winchxyz. The bake drops unused vertices and tucks the head interior about 1.1 cm under the head skin, because the workshop fits the facial bones to the face surface. What ships is a reduced bake: no feet, each part decimated with the meshoptimizer simplifier bundled with three, about 48k of the workshop's 178k triangles per body. Through the court's openings it reads like the full bake. At load the court skins it to each costume's skeleton ([interior.ts](../wounds/interior.ts)). Each JSON records the sha256 of its source glb; `make bake-combat-interior ARGS=--check` fails when the shipped files are stale. Output hashes are in [actor-provenance.json](actor-provenance.json).

`motion-rig.glb` contains transform nodes and animation only, with all donor body geometry and textures removed. It drives the new cast through humanoid role mapping. The motion and rig attribution remains below and in Credits.

Attribution is shown in the gym's Credits dialog and kept in [credits.ts](../credits.ts). Except for the stripped motion rig, the prepared files below were copied unchanged from [cktang88/3d-fps](https://github.com/cktang88/3d-fps) at `130ac2a5c856401ec36e7d35afcfefe40c5801f4` on 2026-11-19. That project has no repository-wide licence; each file is used under the licence of its original author, listed in its README credits and in ours. No code from it was copied. These files are gym stand-ins; production models, weapons and sounds will be built to the specs this gym establishes.

| File | SHA-256 |
| --- | --- |
| `audio/footstep_concrete_000.ogg` | `d7267e183067757c92c169de2a379abea592cfca6b39bb2e8feea15221ad79fe` |
| `audio/footstep_concrete_001.ogg` | `507a75eb19b897087855a3be3cf11a12d7fa37d143ad535eeebe0b8031c7325d` |
| `audio/footstep_concrete_002.ogg` | `b21fa546d74941196b25da8a20b7010abd8c05c4fcf93545d1f344e66a664e13` |
| `audio/footstep_concrete_003.ogg` | `8b513c2f0316324060b9174b8f28df6c2147418c506e6a53b77f18e149a5547b` |
| `audio/footstep_concrete_004.ogg` | `24dd8db2413e5b81ad181e1205c12a1c7801da5f85715d471b92a4b2f632e45e` |
| `audio/footstep_wood_000.ogg` | `5f1c252942a220d658121bd9417448cd19649ded9fff2ff15f6e50899373ce8e` |
| `audio/footstep_wood_001.ogg` | `e4f68e1c9fd55b4dc8ca89ed2bbab6f200171bc54bdc18aa96b80d8e7336f462` |
| `audio/footstep_wood_002.ogg` | `9ff095b05cee5eec40b081defe3f0eef7232bb16d4865ce03b9f6dbab875cfdd` |
| `audio/footstep_wood_003.ogg` | `2a68a083daa9eda08fed0ea5da5280dfbe0de226196c576be02f95259dd139d9` |
| `audio/footstep_wood_004.ogg` | `b33e0854e2b3f6b6492e25c25ef8f90447a332f7c6bb25dd02edced9581d3441` |
| `audio/impact_generic_light_000.ogg` | `f0e982611e97512fee5f777986b67e8b435434b601f94992ec044f7e89fb5acb` |
| `audio/impact_generic_light_001.ogg` | `c3cd1c073d186ae8fa35788ba94de581f1826e7427a7bb26490b2695fac18efa` |
| `audio/impact_generic_light_002.ogg` | `d0bf60905b59ff630ffe01eb0edeeacd2504eaa8fb6523aeef7d2458b78264d3` |
| `audio/impact_generic_light_003.ogg` | `0e8896706130f6bc88cdf1f0157aaacdbe88dce86cf0330f9136e44eb1209e81` |
| `audio/impact_generic_light_004.ogg` | `f906fa3a37acc4372787b496efcedefa2856045d5ec9456a3bd6c303c0eabb41` |
| `audio/impact_metal_light_000.ogg` | `33b5e6e37c6e9d54e07bf5a89b12c76e879f40c1ea83cdd82714df1d6f9fec6d` |
| `audio/impact_metal_light_001.ogg` | `fba69c467ddd85da7b1d82e259f936b876d9ba6a3d6f1b24bdd10468e46bfe08` |
| `audio/impact_metal_light_002.ogg` | `25a96f90a9a1f88a531e824e126f0519504625e5635e65a72e4f31611428db29` |
| `audio/impact_metal_light_003.ogg` | `92d5db6bfc672d9dc1b4f390b2900504f013187fa36335472554fafefa9050b1` |
| `audio/impact_metal_light_004.ogg` | `9b1c35820fba507081261f19ab5f461f69a5e2627a7d91acdb73ca3cfc997979` |
| `audio/impact_punch_medium_000.ogg` | `486988aa2d6440ffc4c62a0e8ccf3c23673ba84424bd4723378d451b7255eb5c` |
| `audio/impact_punch_medium_001.ogg` | `e71d23abcc3f10d9d6bc9615b2a431fff70b12333a5fcdd9964457564ace4349` |
| `audio/impact_punch_medium_002.ogg` | `6492f9ccbc8d24dcef607bb1b48790b7870961474561f7fe5601e1c73a3018ef` |
| `audio/impact_punch_medium_003.ogg` | `2d7c719c05999e0532f4384e1018e04cd916db715140bf16dee2dff3f820e908` |
| `audio/impact_punch_medium_004.ogg` | `4a256878a3afb994ec9a4399336687748e68c7c136872c08c9c797d8c4e2464a` |
| `audio/impact_soft_medium_000.ogg` | `7d3ba0bb5e60a11b5d3e558c141303dcf494256675fbf753c0d252d2cf0481e3` |
| `audio/impact_soft_medium_001.ogg` | `7642a4fd43e547afe4f7adfadb3dabb681c0ff512f52c1674bae30a726841faf` |
| `audio/impact_soft_medium_002.ogg` | `5069e3571a77d7f7aae9ef71d0364aa245fb7d64a7c8cc9956f221d03088c089` |
| `audio/impact_soft_medium_003.ogg` | `5c4a1f35fde7e14046931da7bc3d1b23736541b7190ba107e08a379c4ca43cd6` |
| `audio/impact_soft_medium_004.ogg` | `b0a4dea90eed47accf50b768beff1166f2f1486fb139e4d025b2427637624bca` |
| `audio/impact_wood_light_000.ogg` | `eb45e35b4bed784d3f120de4afec4b0d6ac09d9e143cce8cfcb7d739e1b1f3c3` |
| `audio/impact_wood_light_001.ogg` | `4b76bf3ccc8e60d19188f3165b778a7817786faa6887c55d9049bcbeef3b425f` |
| `audio/impact_wood_light_002.ogg` | `b183cf7a5bd783817e0e4b82af34ac6658fa1927049089dadc8b15c2ecc771dc` |
| `audio/impact_wood_light_003.ogg` | `cdfbe8af2fe7ff9ee28f337a0a989deee0f327620da456c8413644880e9d0004` |
| `audio/impact_wood_light_004.ogg` | `e10009f67ddaeb3a59a3e1129cfc1615d84ba60ab578eae07e7092ac223f099c` |
| `audio/p226_player_near.ogg` | `2cb2e3edfd512b812376b8a0bcc0c0afdd952f86231b5ab9cbabfb457a1e0b55` |
| `audio/p226_world.ogg` | `3c71bca35c83065840fb9403a6ed353b93a5ed2e8967242e4e510e7e8836ae6d` |
| `audio/pistol_dry.ogg` | `0c02e33406c37c04c0fc2283261b21516c020a9be27496f40b3807d0a9782ef6` |
| `audio/pistol_magin.ogg` | `d9d729d7e9f447ad7cb15d6dc80257d666f66e7c8a943b1a6369bd16875a218b` |
| `audio/pistol_magout.ogg` | `06caae056e01587189cc94fc40697f8342019c4d14dc6e2bab3e13e1bd367265` |
| `audio/pistol_slide.ogg` | `7cdb45fd30859bfb3e5d1a989b0122dd3e920d5eae59e22e28a9225fdf17dc57` |
| `audio/tick_001.ogg` | `9d057b918024c787bbe6c00beed13a7ef72a3fa0c259add3cef36582792f4230` |
| `models/arms_basecolor.webp` | `4657bc61099b7cf92084c5481c0c6d19a1d8219c8ee8c08e546f9f823fec6946` |
| `models/arms_normal.webp` | `0500bdd5e6045621d980105cc281312dd6d7fc66a6649ddbe632fea802dba881` |
| `models/Barrel_01.glb` | `f018bb9003390a2904df7507b031e311b52670a0916007fadcf5a69177397b2f` |
| `models/concrete_road_barrier.glb` | `e9cfeb1a2e7e6e78c2f2952b21f42dbffb81ca99b02690128344da750619cf6d` |
| `models/exterior_aircon_unit.glb` | `8e1bb1907de31a0baafb5f09349faf0191dfd003c005ebed8a226bc0eb99dca5` |
| `models/metal_trash_can.glb` | `431e7dc599b9d9d852b9c33178b1706ec843871d04ac59af1dac17f1909c838b` |
| `models/old_tyre.glb` | `a3cb716442308c365f6661a91cdfd8f64caa1e08c9a39d65065914c795be4f78` |
| `models/p226-world.glb` | `579cb38e8f861ecac5b7c7739946c4620046fffaf94ee5e073cb69b913db72fc` |
| `models/p226.glb` | `816f5aabef75c58d659728d3b8cac80ea4257475fc2dd325b00349b4fe3ab966` |
| `models/motion-rig.glb` | `67b1a33f39012cdbce890bc5eb2d7e27451592b9deb98adf8d543797a14bb849` |
| `models/street_lamp_01.glb` | `5534b0839c18377a110839107cd7dfabe1f654f5968c397e13f3bec700c6ec52` |
| `models/wooden_crate_02.glb` | `e18d97c32a228e0605575154b3eb97a395408dde4c3462326c050bff28dac636` |
| `sky/bambanani_sunset_2k.hdr` | `63ece1716a4a6f598f243efa3484b2e47773e9add9cba6d1677a5ec4b2ee6ef8` |
| `textures/Concrete034/Color.webp` | `e625f68cf31147f58e884cd894fc25aa618e2f863889bb44290550865da579f4` |
| `textures/Concrete034/NormalGL.webp` | `9000201a37d670de441cae0b5e21c1a432aac3d1abaa515da51007040ab3972c` |
| `textures/Concrete034/Roughness.webp` | `cdf3db7c67c8a4c34a7d068dc66f443e9c00ad00acbd0bb3d70fb020f860ce90` |
| `textures/Metal046B/Color.webp` | `b9ad28c578382e4e2a0c3a11c0b33b078507976bb7285bb32f21dd456e3be1e5` |
| `textures/Metal046B/NormalGL.webp` | `319ea7fd8be666655ec9a574af24524ce99ac536438800470ef92d427428f8ad` |
| `textures/Metal046B/Roughness.webp` | `a8dacd34e0549fc013054d657d62041c7149cc899b2411e92ec87e5b091d11e1` |
| `textures/PaintedPlaster015/Color.webp` | `754c5851693e1c06be44f37c743ae642de718b4200ae6a01a58cb5014cb559fd` |
| `textures/PaintedPlaster015/NormalGL.webp` | `31819a4038fa7aef0c1e9a6159429e2215c8b7c1f634bbcd964a6591edb74074` |
| `textures/PaintedPlaster015/Roughness.webp` | `ce3ae6df322619a407f164cc7b960b19b43975ad84b79160816580ab8eeffd3d` |
| `textures/PavingStones138/Color.webp` | `58297ea5dd0c8c3f71345f47c3c20306d68d68b1511ae812e14725151a90b2af` |
| `textures/PavingStones138/NormalGL.webp` | `b37f917b9506c35653a702a32f4d01a6797c7e691616f43f4d7deb9168670cce` |
| `textures/PavingStones138/Roughness.webp` | `b274db514d2c5e8a7e55b09a01b3c74d264cc9b472aa18f1fb2396d8bda8721b` |
| `textures/Tiles139/Color.webp` | `27da4800aa7fd970f8ce96258f13255bdc11be9fcd79c43391174fa6a09f2779` |
| `textures/Tiles139/NormalGL.webp` | `12105cce0b9975fb06bcd76273cf01ff2e7ad493de5fe6e86f60a932ef9c3a81` |
| `textures/Tiles139/Roughness.webp` | `609f495352f3d84f36ff2504b55aad3dffd66ac66dbfde3972f77d4ff52e1f35` |
| `textures/Wood051/Color.webp` | `fc03282ce38e8c85a4a2478f494e86e672deecef5d2ded64cdeab7b84e52c98c` |
| `textures/Wood051/NormalGL.webp` | `dbe19b496d89a46c8d15e9892d3389033b89bb35cb8382ebfc1fe9ef2a4e97a4` |
| `textures/Wood051/Roughness.webp` | `108e56510b3face7ec8ef43c9c6399addfadd5cabf12b0f2c90afcdf8d0761f0` |
