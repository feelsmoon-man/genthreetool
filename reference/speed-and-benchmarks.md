# ADV OU Speed Tiers & Magic Numbers

Sources: Smogon "ADV OU Speed Tiers" thread (3659653) and the Smogon RS article "Magic Stat Numbers" (older). These are reference benchmarks for the EV solver. The engine should recompute them from base stats rather than trust these numbers blindly.

Notation: `252+` = max EVs with a boosting nature, `252` = max EVs neutral, `0` = no EVs neutral, `0-` = no EVs with a hindering nature; `+1`/`+2` = boost stages. All at level 100 with 31 IVs.

## Speed tiers
| Speed | Pokemon |
|---|---|
| 524 | Metagross 252+ +2 |
| 492 | Salamence 252+ +1 |
| 486 | Tyranitar 252+ +2 |
| 478 | Metagross 252 +2 |
| 448 | Salamence 252 +1 |
| 442 | Heracross 252+ +1; Tyranitar 252 +2 |
| 430 | Gyarados 252+ +1 |
| 409 | Smeargle 252+ +1 |
| 403 | Heracross 252 +1 |
| 394 | Aerodactyl 252+; Jolteon 252+ |
| 391 | Gyarados 252 +1 |
| 372 | Dugtrio 252+ |
| 364 | Tyranitar 252+ +1 |
| 361 | Raikou 252+; Starmie 252+ |
| 360 | Swampert 252+ +1 |
| 359 | Aerodactyl 252; Jolteon 252 |
| 350 | Gengar 252+ |
| 339 | Dugtrio 252 |
| 331 | Tyranitar 252 +1 |
| 329 | Raikou 252; Starmie 252 |
| 328 | Celebi, Charizard, Flygon, Jirachi, Salamence, Zapdos 252+ |
| 319 | Gengar 252 |
| 317 | Jynx 252+; Houndoom 252+ |
| 306 | Moltres 252+ |
| 299 | Celebi, Charizard, Flygon, Jirachi, Salamence, Zapdos 252 |
| 295 | Heracross 252+; Suicune 252+ |
| 289 | Houndoom 252 |
| 287 | Gyarados 252+ |
| 284 | Venusaur 252+ |
| 279 | Moltres 252 |
| 273 | Claydol 252+; Smeargle 252+ |
| 269 | Heracross 252; Suicune 252 |
| 266 | Starmie 0 |
| 262 | Breloom, Cloyster, Magneton, Metagross, Skarmory 252+ |
| 261 | Gyarados 252 |
| 259 | Venusaur 252 |
| 256 | Gengar 0 |
| 251 | Vaporeon 252+ |
| 249 | Claydol 252 |
| 243 | Tyranitar 252+ |
| 240 | Swampert 252+; Weezing 252+ |
| 239 | Breloom, Cloyster, Magneton, Metagross, Skarmory 252 |
| 236 | Celebi, Flygon, Jirachi, Salamence, Zapdos 0 |
| 229 | Vaporeon 252 |
| 221 | Tyranitar 252 |
| 219 | Swampert 252; Weezing 252 |
| 212 | Flygon 0-; Jirachi 0- |
| 209 | Blissey 252; Machamp 252 |
| 207 | Marowak 252+ |
| 206 | Suicune 0 |
| 198 | Milotic 0 |
| 186 | Claydol 0 |
| 176 | Cloyster, Magneton, Metagross, Skarmory 0 |
| 167 | Claydol 0- |
| 166 | Vaporeon 0 |
| 158 | Cloyster 0-; Metagross 0-; Tyranitar 0 |
| 156 | Porygon2 0; Swampert 0; Weezing 0 |
| 146 | Blissey 0 |
| 142 | Tyranitar 0- |
| 140 | Porygon2 0-; Swampert 0-; Weezing 0- |
| 136 | Hariyama 0; Regice 0 |
| 122 | Regice 0- |
| 116 | Forretress 0 |
| 104 | Forretress 0- |
| 96 | Snorlax 0; Steelix 0 |
| 86 | Snorlax 0- |

## Magic HP numbers
- **Leftovers-friendly HP:** multiples of 16 recover the most per turn: 304 (19), 320 (20), 336 (21), 352 (22), 368 (23), 384 (24), 400 (25), 416 (26), 432 (27), 448 (28), 464 (29). Numbers in brackets are HP recovered per turn.
- **Seismic Toss / Night Shade (100 dmg):** 338 HP survives 4 hits with Leftovers; 401 survives 5 with Leftovers or 4 without; 404 HP makes 101-HP Substitutes that survive a Toss.
- **Pinch berries (Salac/Petaya/Liechi):** HP divisible by 4 → activates after 3 Substitutes. HP not divisible by 4 → allows 4 Substitutes, leaving 1–3 HP for 200 BP Reversal/Flail.
- Reference HP values the article assumes: Blissey 697/714, Snorlax 480/500/501, Raikou 354, Tyranitar/Celebi/Swampert 404, Metagross 341/353, DD Mence 368/369, CB Mence 332/334, Donphan 284.

## Magic Speed numbers
- 142 beats −Spe Swampert · 156 is the minimum Weezing speed; 170 is the practical Weezing ceiling · 160 is typical TTar/Rhydon speed to beat Weezing
- 198 beats base 130s after +2 (or Agility) · 200 beats neutral base 100s after +1 · 206 is the minimum for no-Speed Kingdra/Suicune
- 208/210 are Magneton/Breloom ranges vs Agility Metagross · 220 beats all base 100s after +1 · 240 is Timid Magneton / slow Medicham
- 242 beats all base 115s after +1 · 250 beats all base 120s after +1 · 262 is max Magneton · 263 beats the base 70 group (max Magneton/Breloom)
- 264 is the minimum for Salamence, Reversal users, Salac users and DD Gyarados · 270 is DD Mence · 284–286 are max Medicham / Jolly Heracross / Jolly Medicham vs Mence
- 295–297 are max Jolly Heracross and Jolly Heracross vs Mence · 395 is the fastest speed needed in the normal metagame (beats the base 130 group) · 239 is max Adamant Breloom

## Attack / Special Attack thresholds (stat needed, from the article)
- **Focus Punch → Blissey:** 186/198/214/215/233 (average and guaranteed-KO thresholds); 288 OHKOs at +1; 367/397/432 = 1/38, 50%, guaranteed OHKO unboosted.
- **Explosion → Blissey:** 173 OHKOs at +1; 239 = 50% OHKO, 260 = guaranteed.
- **Focus Punch → Snorlax (500 HP/200 Def):** 394/427/464 OHKO thresholds; 263/285/310 at +1.
- **Focus Punch → Tyranitar (404 HP/256 Def):** 202 / 220 / 238 = 1/38, 50%, guaranteed OHKO.
- **EQ → Metagross (341–353 HP/296 Def):** 356/360/390 unboosted 2HKO; 237/240/260 STAB 2HKO; 409/444/483 STAB OHKO; 296/321 CB OHKO.
- **HP Bug → Celebi (404 HP/300 Def):** 292/322 unboosted 2HKO; 193/215 CB or STAB 2HKO; 368/396 +1 OHKO; 500+ unboosted OHKO.
- **Flamethrower/Thunderbolt → Skarmory:** 197/212/214/230 unboosted KO and 2HKO thresholds; 263/287 STAB; 365/395/431 OHKO after a CM.
- **Thunder/Fire Blast → Skarmory:** 165/182 2HKO through Leftovers; 208/227 STAB OHKO; 156/170 OHKO on a crit.
- **Ice Beam → Salamence:** 241/263 OHKO DD Mence; 217/236 OHKO CB Mence; 175 STAB OHKO; 158 STAB vs CB Mence.
- **HP Ice → Salamence:** 297/324 OHKO CB Mence; 327/357 OHKO DD Mence.
- **Thunderbolt → Gyarados:** 310/338 OHKO; 181 minimum for a 2HKO.
- **HP Grass/Leaf Blade → Swampert (404 HP/300 SpD):** 269/293 2HKO without Leftovers; 287/313 2HKO through Leftovers; 205 guaranteed 2HKO with STAB through Leftovers; 394 OHKO at +1; 293 at +2; 259 at +1 with STAB.
- **STAB special → Blissey (714 HP/320 SpD)** and **→ Snorlax (501 HP/330 SpD, Thick Fat cases):** the article has detailed Calm Mind count tables. The calc should reproduce these rather than store them.
