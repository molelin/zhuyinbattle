# Nano Banana 全套 29 張美術素材生成指南與英文提示詞（已移除第三方商標詞）

> **使用方式**：
> 1. 所有角色立繪（Part 1 & Part 2）請**務必附上原本的待機 PNG 當參考圖**，這樣服裝、髮型、像素風格與比例才會 100% 連貫。
> 2. 所有特效圖（Part 3 ~ Part 5）**不需要參考圖**，重點是「畫面中不要出現角色或怪物，只畫純特效」。
> 3. **背景色小技巧**：若 Nano Banana 支援直接輸出透明 PNG，可把每段最後的 `solid flat ... background` 改成 `fully transparent background`；若不支援，直接照英文裡的 `#00FF00`（亮綠）或 `#FF00FF`（洋紅）生成即可，上傳後叫我幫你一鍵去背裁切！
> 4. 放進對應資料夾後，遊戲會**自動偵測並套用**，不需要改任何程式碼。

---

## Part 1：補齊最後 2 張英雄「受擊姿勢」（放進 `src/assets/sprites/`）

### 1. 聖職者受擊：`src/assets/sprites/hero_cleric_hit.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/hero_cleric.png`
- **英文提示詞**：
```text
Using the attached character sprite as reference for outfit, hair, staff, colors, and pixel art style: draw the same 32-bit fantasy RPG pixel art cleric character in a dramatic taking-damage recoil hit pose, facing right. Staggering backward to the left, eyes squeezed shut in pain, raising one arm and holy staff defensively across the chest, white-and-gold robes billowing backward from impact force, small golden light sparks scattering off the cloak. Crisp hand-crafted retro 32-bit pixel art game sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure bright green (#00FF00) background.
```

### 2. 獵人受擊：`src/assets/sprites/hero_hunter_hit.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/hero_hunter.png`
- **英文提示詞**：
```text
Using the attached character sprite as reference for outfit, hood, bow, colors, and pixel art style: draw the same 32-bit fantasy RPG pixel art forest hunter character in a dramatic taking-damage recoil hit pose, facing right. Knocked back slightly to the left, grimacing with eyes squinted, one knee bent trying to keep balance, wooden bow tilted back defensively, emerald green cloak and scarf whipping backward with a few fluttering leaves. Crisp hand-crafted retro 32-bit pixel art game sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure magenta (#FF00FF) background.
```

---

## Part 2：9 張「出招攻擊姿勢」（放進 `src/assets/sprites/`）

> **朝向規範**：6 位英雄一律**朝右攻擊（facing right）**；3 隻 Boss 一律**朝左攻擊（facing left）**。

### 3. 聖殿騎士出招：`src/assets/sprites/hero_warrior_attack.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/hero_warrior.png`
- **英文提示詞**：
```text
Using the attached character sprite as reference for armor, sword, shield, cape, colors, and pixel art style: draw the same 32-bit fantasy RPG pixel art knight warrior character in a dynamic forward-lunging sword slash attack pose, facing right. Leaning forward powerfully on the front foot, swinging the broadsword wide toward the right with a fiery crimson-gold motion arc, red cape streaming behind, determined battle expression. Crisp hand-crafted retro 32-bit pixel art game sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure bright green (#00FF00) background.
```

### 4. 星圖學者出招：`src/assets/sprites/hero_scholar_attack.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/hero_scholar.png`
- **英文提示詞**：
```text
Using the attached character sprite as reference for robes, tome, hat and hair, colors, and pixel art style: draw the same 32-bit fantasy RPG pixel art astral scholar character in a dramatic spellcasting attack pose, facing right. One hand holding open the glowing spellbook while the other arm thrusts forward to the right, channeling bright cyan-blue celestial runes and tiny starlight sparks at the fingertips, navy coat flaring dynamically. Crisp hand-crafted retro 32-bit pixel art game sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure bright green (#00FF00) background.
```

### 5. 聖職者出招：`src/assets/sprites/hero_cleric_attack.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/hero_cleric.png`
- **英文提示詞**：
```text
Using the attached character sprite as reference for robes, holy staff, hair, colors, and pixel art style: draw the same 32-bit fantasy RPG pixel art cleric character in a radiant holy casting attack pose, facing right. Raising and thrusting the golden staff forward toward the right, staff tip blazing with warm divine golden light and small cross-shaped sparkles, robes floating gently with sacred energy, serene focused expression. Crisp hand-crafted retro 32-bit pixel art game sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure bright green (#00FF00) background.
```

### 6. 獵人出招：`src/assets/sprites/hero_hunter_attack.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/hero_hunter.png`
- **英文提示詞**：
```text
Using the attached character sprite as reference for outfit, cloak, bow, colors, and pixel art style: draw the same 32-bit fantasy RPG pixel art hunter character in a sharp bow-drawing shooting attack pose, facing right. Front foot planted firmly in an athletic archer stance, bow raised and fully drawn aiming straight to the right with a glowing emerald-gold wind arrow nocked on the bowstring, cloak billowing backward. Crisp hand-crafted retro 32-bit pixel art game sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure magenta (#FF00FF) background.
```

### 7. 盜賊出招：`src/assets/sprites/hero_thief_attack.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/hero_thief.png`
- **英文提示詞**：
```text
Using the attached character sprite as reference for outfit, scarf, daggers, hair, colors, and pixel art style: draw the same 32-bit fantasy RPG pixel art rogue thief character in a lightning-fast low dashing twin-dagger slash pose, facing right. Body crouched low lunging forward toward the right, dual daggers slashing outward with sleek violet shadow trails, scarf whipping sharply behind, fierce confident grin. Crisp hand-crafted retro 32-bit pixel art game sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure bright green (#00FF00) background.
```

### 8. 詩人出招：`src/assets/sprites/hero_bard_attack.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/hero_bard.png`
- **英文提示詞**：
```text
Using the attached character sprite as reference for outfit, musical instrument, hair, colors, and pixel art style: draw the same 32-bit fantasy RPG pixel art bard character in an expressive musical spellcasting attack pose, facing right. Leaning forward gracefully while strumming the instrument toward the right, sending out tiny glowing rose-pink and golden musical sparkles from the strings, cape and ribbons fluttering joyfully. Crisp hand-crafted retro 32-bit pixel art game sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure bright green (#00FF00) background.
```

### 9. 苔蘚古樹王出招：`src/assets/sprites/boss_forest_treant_attack.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/boss_forest_treant.png`
- **英文提示詞**：
```text
Using the attached monster sprite as reference for bark texture, moss, glowing eyes, branches, colors, and pixel art style: draw the same colossal 32-bit fantasy RPG pixel art ancient mossy tree guardian boss in a ferocious slamming attack pose, facing LEFT. Rearing back and smashing its massive gnarled thorny branch-fists downward toward the left, glowing lime-green and purple toxic spores erupting from its bark and mouth, fierce glowing eyes. Crisp hand-crafted retro 32-bit pixel art boss sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure magenta (#FF00FF) background.
```

### 10. 熾焰石像龍出招：`src/assets/sprites/boss_ember_drake_attack.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/boss_ember_drake.png`
- **英文提示詞**：
```text
Using the attached monster sprite as reference for obsidian stone scales, magma cracks, wings, horns, colors, and pixel art style: draw the same colossal 32-bit fantasy RPG pixel art ember stone dragon boss in a terrifying roaring flame-breath attack pose, facing LEFT. Wings flared wide and chest puffed forward toward the left, jaws thrown wide open glowing intensely with molten orange-gold fire inside its throat, front claws raised to rend, volcanic embers flaring from its cracked stone body. Crisp hand-crafted retro 32-bit pixel art boss sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure bright green (#00FF00) background.
```

### 11. 星界律法巨像出招：`src/assets/sprites/boss_astral_archon_attack.png`
- **比例**：`1:1`
- **參考圖**：附上 `src/assets/sprites/boss_astral_archon.png`
- **英文提示詞**：
```text
Using the attached monster sprite as reference for floating celestial armor, halo rings, stone-gold body, colors, and pixel art style: draw the same colossal 32-bit fantasy RPG pixel art celestial stone colossus boss in a majestic divine judgment casting pose, facing LEFT. Both massive armored hands thrusting forward toward the left while its floating golden halo rings spin brightly, channeling a blazing cyan-and-violet cosmic orb between its palms, energy runes orbiting its torso. Crisp hand-crafted retro 32-bit pixel art boss sprite, sharp pixel outlines, centered full body with padding, no text, no ground shadow, isolated on a solid flat pure bright green (#00FF00) background.
```

---

## Part 3：6 張英雄「普攻投射物特效」（放進 `src/assets/vfx/`）

> **共同規範**：畫面中**不要出現任何角色或手部**，只畫純像素特效，一律**由左向右飛行（pointing/moving RIGHT）**。

### 12. 聖殿騎士普攻：`src/assets/vfx/basic_warrior.png`
- **比例**：`1:1`
- **英文提示詞**：
```text
Fantasy RPG pixel art game VFX sprite only, NO character, NO sword handle, pure magic effect: a blazing crimson-orange and bright golden crescent sword-wave projectile flying horizontally to the right, sharp glowing golden leading edge with fiery pixel ember sparks trailing to the left. Crisp hand-crafted 32-bit pixel art style with luminous glow contrast, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 13. 星圖學者普攻：`src/assets/vfx/basic_scholar.png`
- **比例**：`1:1`
- **英文提示詞**：
```text
Fantasy RPG pixel art game VFX sprite only, NO character, pure magic projectile: a radiant spinning azure-blue four-pointed astral star orb comet flying to the right, surrounded by a thin glowing celestial rune ring and white-cyan pixel stardust trail streaming to the left. Crisp hand-crafted 32-bit pixel art style, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 14. 聖職者普攻：`src/assets/vfx/basic_cleric.png`
- **比例**：`1:1`
- **英文提示詞**：
```text
Fantasy RPG pixel art game VFX sprite only, NO character, pure magic projectile: a luminous golden-white holy cross light-spear bolt streaking horizontally to the right, gleaming radiant star core with delicate golden sparkles and warm halo trail fading to the left. Crisp hand-crafted 32-bit pixel art style, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 15. 獵人普攻：`src/assets/vfx/basic_hunter.png`
- **比例**：`16:9`
- **英文提示詞**：
```text
Fantasy RPG pixel art game VFX sprite only, NO character, NO bow, pure projectile effect: a sleek high-velocity emerald-green wind arrow flying horizontally to the right, glowing golden arrowhead piercing forward, swirling mint-green wind ribbons and tiny pixel leaf sparks streaming to the left. Crisp hand-crafted 32-bit pixel art style, centered with generous margin, no text, isolated on a solid flat pure magenta (#FF00FF) background.
```

### 16. 盜賊普攻：`src/assets/vfx/basic_thief.png`
- **比例**：`1:1`
- **英文提示詞**：
```text
Fantasy RPG pixel art game VFX sprite only, NO character, pure projectile effect: twin parallel razor-sharp neon-violet and magenta shadow throwing daggers streaking swiftly to the right, leaving jagged dark-purple smoke and bright lilac slash streaks trailing to the left. Crisp hand-crafted 32-bit pixel art style, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 17. 詩人普攻：`src/assets/vfx/basic_bard.png`
- **比例**：`1:1`
- **英文提示詞**：
```text
Fantasy RPG pixel art game VFX sprite only, NO character, pure magic projectile: a pair of glowing rose-pink and radiant gold musical eighth notes riding a graceful curved soundwave ribbon flying to the right, surrounded by tiny twinkling golden star pixels. Crisp hand-crafted 32-bit pixel art style, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

---

## Part 4：6 張英雄「終極奧義 VFX 特效」（放進 `src/assets/vfx/`）

> **共同規範**：請附上對應的 **Part 3 普攻特效圖（`basic_*.png`）當風格參考圖**，讓筆觸、像素顆粒與發光色調完全一致，但畫面中**不要出現角色或原本的小普攻，只畫升級版史詩大招純特效**！

### 18. 聖殿騎士奧義（誓約劍氣斬）：`src/assets/vfx/ult_warrior.png`
- **比例**：`1:1`｜**風格參考圖**：附上 `src/assets/vfx/basic_warrior.png`
- **英文提示詞**：
```text
Please name the output file ult_warrior.png. Match the exact 32-bit pixel art style, fiery crimson-orange palette, white-gold hot core, and detached pixel ember sparks of the attached flame wave VFX reference, but draw a grand ultimate attack VFX sprite only (NO character, NO sword handle): three colossal crisscrossing blazing crimson-and-gold crescent sword slashes colliding at the center with a roaring vertical golden pillar of light erupting upward and explosive diamond fire sparks scattering outward. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 19. 星圖學者奧義（真理隕星）：`src/assets/vfx/ult_scholar.png`
- **比例**：`1:1`｜**風格參考圖**：附上 `src/assets/vfx/basic_scholar.png`
- **英文提示詞**：
```text
Please name the output file ult_scholar.png. Match the exact 32-bit pixel art style, luminous azure-blue 4-pointed star core, glowing cyan celestial rune ring, and white-blue stardust trails of the attached magic comet reference, but draw a grand ultimate spell VFX sprite only (NO character): three massive blazing sapphire-blue and white-gold astral meteors streaking diagonally from upper-left to lower-right, smashing into a huge glowing cyan pixel rune magic circle at the bottom-right with dazzling starbursts and floating stardust sparks. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 20. 聖職者奧義（遙遠的聖城）：`src/assets/vfx/ult_cleric.png`
- **比例**：`16:9`｜**風格參考圖**：附上 `src/assets/vfx/basic_cleric.png`
- **英文提示詞**：
```text
Please name the output file ult_cleric.png. Match the exact 32-bit pixel art style, radiant golden-white cross star core, weaving golden light ribbons, and twinkling 4-point pixel sparkles of the attached holy spear reference, but draw a grand sanctuary barrier VFX sprite only (NO character): a majestic glowing golden half-dome protective light barrier rising from the bottom, softly revealing an ethereal golden silhouette of distant heavenly spires inside, with five vertical beams of warm golden-white dawn light ascending and tiny radiant pixel feathers and cross sparkles floating upward. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 21. 獵人奧義（星雨五連箭）：`src/assets/vfx/ult_hunter.png`
- **比例**：`1:1`｜**風格參考圖**：附上 `src/assets/vfx/basic_hunter.png`
- **英文提示詞**：
```text
Please name the output file ult_hunter.png. Match the exact 32-bit pixel art style, glowing emerald-green and mint-gold arrows, swirling turquoise wind ribbons, and tiny pixel forest leaves of the attached wind arrow reference, but draw a grand ultimate volley VFX sprite only (NO character, NO bow): a dramatic barrage of seven luminous emerald-and-gold wind arrows raining diagonally from upper-left to lower-right, trailing spiraling mint-green wind currents, fluttering pixel leaves, and bright emerald shockwave rings bursting at the lower-right impact point. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure magenta (#FF00FF) background.
```

### 22. 盜賊奧義（幻影四連斬）：`src/assets/vfx/ult_thief.png`
- **比例**：`1:1`｜**風格參考圖**：附上 `src/assets/vfx/basic_thief.png`
- **英文提示詞**：
```text
Please name the output file ult_thief.png. Match the exact 32-bit pixel art style, razor-sharp neon-violet and hot-magenta blade glow, dark-indigo wispy shadow flames, and tiny lilac sparkles of the attached twin shadow dagger reference, but draw a grand ultimate slash VFX sprite only (NO character, NO hands): four frantic crisscrossing neon-violet, magenta, and white-hot shadow slash arcs tearing a dramatic glowing purple X-shaped dimensional rift at the center, surrounded by jagged dark-purple shadow flames and flying magenta sparks. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 23. 詩人奧義（歌唱永不停）：`src/assets/vfx/ult_bard.png`
- **比例**：`16:9`｜**風格參考圖**：附上 `src/assets/vfx/basic_bard.png`
- **英文提示詞**：
```text
Please name the output file ult_bard.png. Match the exact 32-bit pixel art style, luminous rose-pink 5-line musical staff ribbon, golden spiral light trails, and colorful glowing pixel musical notes (gold, cyan, rose-pink, violet) of the attached music wave reference, but draw a grand symphony ultimate VFX sprite only (NO character, NO instrument): a sweeping majestic cresting wave of intertwined rose-pink and radiant gold musical staff ribbons surging horizontally from left to right, overflowing with dazzling glowing treble clefs, colorful dancing musical notes, expanding sonic rings, and sparkling golden starbursts. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

---

## Part 5：3 張 Boss「單體重擊 VFX 特效」（放進 `src/assets/vfx/`）

> **共同規範**：請附上對應的 **Part 2 Boss 出招立繪（`boss_*_attack.png`）當風格參考圖**，但畫面中**絕對不要畫出 Boss 本體**，只畫純招式特效！

### 24. 苔蘚古樹王單體（巨藤貫穿）：`src/assets/vfx/boss_treant_single.png`
- **比例**：`1:1`｜**風格參考圖**：附上 `src/assets/sprites/boss_forest_treant_attack.png`
- **英文提示詞**：
```text
Please name the output file boss_treant_single.png. Match the exact 32-bit pixel art style, dark-outlined gnarled brown tree bark, lush green moss, sharp wooden spikes, and glowing neon-lime bark runes of the attached tree guardian sprite, but draw an attack VFX sprite ONLY (NO monster, NO body): three massive jagged thorny ancient wooden roots and mossy vines violently erupting upward from the ground at a slight angle, tipped with razor-sharp glowing lime-green thorns and carved green runes, bursting with flying pixel leaves and bark splinters. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure magenta (#FF00FF) background.
```

### 25. 熾焰石像龍單體（熔岩裂爪）：`src/assets/vfx/boss_drake_single.png`
- **比例**：`1:1`｜**風格參考圖**：附上 `src/assets/sprites/boss_ember_drake_attack.png`
- **英文提示詞**：
```text
Please name the output file boss_drake_single.png. Match the exact 32-bit pixel art style, incandescent yellow-white flame core, fiery orange-crimson volcanic glow, and scattered hot magma droplets of the attached ember dragon sprite, but draw an attack VFX sprite ONLY (NO dragon, NO claws or limbs): three colossal savage diagonal claw-slash gouges ripping from upper-right to lower-left, blazing with searing molten white-gold cores, jagged crimson-orange lava flames, dark obsidian smoke edges, and exploding fiery embers. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 26. 星界律法巨像單體（星界裁決光束）：`src/assets/vfx/boss_archon_single.png`
- **比例**：`16:9`｜**風格參考圖**：附上 `src/assets/sprites/boss_astral_archon_attack.png`
- **英文提示詞**：
```text
Please name the output file boss_archon_single.png. Match the exact 32-bit pixel art style, dazzling cyan-white cosmic energy core, spiraling violet-indigo galaxy arcs, and golden geometric rune halo rings of the attached celestial colossus sprite, but draw an attack VFX sprite ONLY (NO colossus, NO hands): a piercing concentrated cosmic judgment laser beam blasting horizontally from right to left, white-hot cyan energy core wrapped in twisting violet-blue lightning ribbons, three spinning golden celestial rune rings spaced along the beam, and sharp starlight sparks flying outward. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

---

## Part 6：3 張 Boss「全體大招 VFX 特效」（放進 `src/assets/vfx/`）

> **共同規範**：一樣附上對應的 **Part 2 Boss 出招立繪（`boss_*_attack.png`）當風格參考圖**，畫面中**不要出現 Boss 本體**，攻擊方向一律**由右向左橫掃（sweeping/blasting RIGHT to LEFT）**！

### 27. 苔蘚古樹王全體（劇毒孢子風暴）：`src/assets/vfx/boss_treant_aoe.png`
- **比例**：`16:9`｜**風格參考圖**：附上 `src/assets/sprites/boss_forest_treant_attack.png`
- **英文提示詞**：
```text
Please name the output file boss_treant_aoe.png. Match the exact 32-bit pixel art style, glowing neon-lime spores, venomous purple spore clouds, and fluttering forest leaves seen around the mouth of the attached tree guardian sprite, but draw an AoE storm VFX sprite ONLY (NO monster): a violent swirling cyclone of glowing lime-green and toxic purple forest spores, spinning razor-sharp dark-green leaves, gnarled thorny vine tendrils, and billowing poisonous mist sweeping fiercely from right to left. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure magenta (#FF00FF) background.
```

### 28. 熾焰石像龍全體（煉獄龍炎吐息）：`src/assets/vfx/boss_drake_aoe.png`
- **比例**：`16:9`｜**風格參考圖**：附上 `src/assets/sprites/boss_ember_drake_attack.png`
- **英文提示詞**：
```text
Please name the output file boss_drake_aoe.png. Match the exact 32-bit pixel art style, roaring golden-yellow flame texture, vivid crimson-orange magma edges, and flying fire sparks of the fire breath in the attached ember dragon sprite, but draw an AoE flame breath VFX sprite ONLY (NO dragon, NO head): a massive roaring torrent of inferno fire breath blasting horizontally from right to left, narrow blinding white-gold jet on the right expanding into a colossal swirling wall of crimson-orange volcanic flames, dark charred smoke curls, and bursting magma embers on the left. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

### 29. 星界律法巨像全體（星殞律法風暴）：`src/assets/vfx/boss_archon_aoe.png`
- **比例**：`16:9`｜**風格參考圖**：附上 `src/assets/sprites/boss_astral_archon_attack.png`
- **英文提示詞**：
```text
Please name the output file boss_archon_aoe.png. Match the exact 32-bit pixel art style, starry indigo-violet galaxy wing colors, blazing cyan-white cosmic orbs, and glowing golden celestial rune halos of the attached celestial colossus sprite, but draw an AoE meteor storm VFX sprite ONLY (NO colossus): an apocalyptic cosmic starfall barrage of four blazing cyan-and-violet crystal star meteors crashing diagonally from upper-right to lower-left, shattering into concentric glowing violet void shockwaves, golden geometric rune ring fragments, and twinkling pixel starlight dust. Crisp hand-crafted 32-bit pixel art VFX, centered with generous margin, no text, isolated on a solid flat pure bright green (#00FF00) background.
```

