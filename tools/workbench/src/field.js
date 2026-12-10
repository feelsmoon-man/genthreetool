// The ladder field: the top 30 Gen 3 OU Pokémon (Smogon usage stats, Oct 2026, 1760 cutoff) with their most-used
// item, ability and spread, and moves picked from the most-used list (skipping a second attack of a type already
// covered). These are "what opponents expect" sets, assembled from the most common pieces, not real teams.
'use strict';
const FIELD = {
  source: 'Smogon usage stats, gen3ou-1760, October 2026',
  mons: [
    ['Tyranitar', 66.29, 'Leftovers', 'Sand Stream', 'Adamant', [0, 252, 0, 0, 4, 252], ['Rock Slide', 'Earthquake', 'Dragon Dance', 'Crunch']],
    ['Swampert', 50.16, 'Leftovers', 'Torrent', 'Timid', [0, 0, 4, 252, 0, 252], ['Hydro Pump', 'Ice Beam', 'Earthquake', 'Toxic']],
    ['Salamence', 35.73, 'Leftovers', 'Intimidate', 'Adamant', [8, 176, 0, 0, 188, 136], ['Brick Break', 'Dragon Dance', 'Hidden Power Flying', 'Rock Slide'], 'Most-used spread is Naive 0/4/0/252/0/252; the bulky DD spread is used here to match the DD moves'],
    ['Blissey', 31.95, 'Leftovers', 'Natural Cure', 'Modest', [0, 0, 252, 252, 0, 4], ['Soft-Boiled', 'Seismic Toss', 'Thunder Wave', 'Ice Beam']],
    ['Skarmory', 31.89, 'Leftovers', 'Keen Eye', 'Careful', [252, 0, 0, 0, 252, 4], ['Spikes', 'Roar', 'Drill Peck', 'Toxic']],
    ['Metagross', 28.82, 'Leftovers', 'Clear Body', 'Adamant', [168, 176, 16, 0, 0, 148], ['Meteor Mash', 'Earthquake', 'Explosion', 'Agility']],
    ['Zapdos', 28.04, 'Leftovers', 'Pressure', 'Modest', [216, 0, 0, 252, 0, 40], ['Thunderbolt', 'Hidden Power Grass', 'Rest', 'Roar']],
    ['Gengar', 25.64, 'Leftovers', 'Levitate', 'Timid', [168, 0, 0, 0, 164, 176], ['Ice Punch', 'Thunderbolt', 'Taunt', 'Explosion']],
    ['Forretress', 23.22, 'Leftovers', 'Sturdy', 'Careful', [248, 0, 0, 0, 248, 12], ['Spikes', 'Rapid Spin', 'Explosion', 'Hidden Power Ghost']],
    ['Suicune', 22.47, 'Leftovers', 'Pressure', 'Bold', [240, 0, 252, 0, 0, 16], ['Calm Mind', 'Surf', 'Rest', 'Roar']],
    ['Registeel', 22.18, 'Leftovers', 'Clear Body', 'Calm', [252, 20, 4, 112, 16, 104], ['Explosion', 'Seismic Toss', 'Thunder Wave', 'Counter']],
    ['Jirachi', 22.14, 'Leftovers', 'Serene Grace', 'Modest', [248, 0, 0, 220, 0, 40], ['Calm Mind', 'Fire Punch', 'Hidden Power Grass', 'Psychic']],
    ['Aerodactyl', 21.25, 'Choice Band', 'Rock Head', 'Jolly', [4, 252, 0, 0, 0, 252], ['Rock Slide', 'Earthquake', 'Double-Edge', 'Hidden Power Flying']],
    ['Dugtrio', 19.82, 'Choice Band', 'Arena Trap', 'Jolly', [0, 252, 0, 0, 4, 252], ['Earthquake', 'Hidden Power Bug', 'Aerial Ace', 'Rock Slide']],
    ['Claydol', 18.57, 'Leftovers', 'Levitate', 'Adamant', [252, 216, 0, 32, 0, 8], ['Rapid Spin', 'Earthquake', 'Psychic', 'Explosion']],
    ['Celebi', 16.97, 'Leftovers', 'Natural Cure', 'Timid', [0, 0, 140, 180, 0, 188], ['Leech Seed', 'Psychic', 'Giga Drain', 'Hidden Power Fire']],
    ['Snorlax', 15.37, 'Leftovers', 'Immunity', 'Adamant', [92, 116, 144, 0, 144, 12], ['Shadow Ball', 'Curse', 'Body Slam', 'Earthquake']],
    ['Starmie', 14.80, 'Leftovers', 'Natural Cure', 'Modest', [4, 0, 0, 252, 0, 252], ['Rapid Spin', 'Recover', 'Ice Beam', 'Surf']],
    ['Raikou', 13.50, 'Leftovers', 'Pressure', 'Timid', [0, 0, 0, 252, 4, 252], ['Thunderbolt', 'Calm Mind', 'Hidden Power Grass', 'Crunch']],
    ['Magneton', 10.24, 'Magnet', 'Magnet Pull', 'Modest', [4, 0, 0, 252, 0, 252], ['Thunderbolt', 'Hidden Power Fire', 'Thunder Wave', 'Toxic']],
    ['Breloom', 6.96, 'Leftovers', 'Effect Spore', 'Jolly', [0, 252, 4, 0, 0, 252], ['Spore', 'Focus Punch', 'Mach Punch', 'Hidden Power Ghost']],
    ['Jolteon', 6.53, 'Leftovers', 'Volt Absorb', 'Timid', [4, 0, 0, 252, 0, 252], ['Thunderbolt', 'Baton Pass', 'Roar', 'Hidden Power Ice']],
    ['Flygon', 5.62, 'Leftovers', 'Levitate', 'Jolly', [0, 252, 4, 0, 0, 252], ['Earthquake', 'Rock Slide', 'Hidden Power Bug', 'Toxic']],
    ['Moltres', 5.50, 'Leftovers', 'Pressure', 'Modest', [0, 0, 0, 252, 4, 252], ['Hidden Power Grass', 'Flamethrower', 'Will-O-Wisp', 'Roar']],
    ['Heracross', 4.56, 'Salac Berry', 'Guts', 'Adamant', [4, 252, 0, 0, 0, 252], ['Megahorn', 'Rock Slide', 'Swords Dance', 'Endure']],
    ['Gyarados', 4.47, 'Leftovers', 'Intimidate', 'Adamant', [0, 252, 0, 0, 4, 208], ['Earthquake', 'Dragon Dance', 'Hidden Power Flying', 'Double-Edge']],
    ['Cloyster', 4.30, 'Leftovers', 'Shell Armor', 'Timid', [72, 0, 0, 8, 244, 184], ['Spikes', 'Explosion', 'Surf', 'Rapid Spin']],
    ['Charizard', 3.62, 'Leftovers', 'Blaze', 'Hasty', [0, 4, 0, 252, 0, 252], ['Hidden Power Grass', 'Fire Blast', 'Substitute', 'Beat Up']],
    ['Milotic', 3.26, 'Leftovers', 'Marvel Scale', 'Bold', [252, 0, 252, 4, 0, 0], ['Recover', 'Surf', 'Toxic', 'Refresh']],
    ['Kingdra', 2.93, 'Leftovers', 'Swift Swim', 'Modest', [252, 0, 0, 252, 4, 0], ['Ice Beam', 'Rain Dance', 'Surf', 'Hidden Power Electric']],
  ].map(([name, usage, item, ability, nature, evs, moves, note]) => ({ name, usage, item, ability, nature, evs, moves, note })),
  // % of that Pokémon's sets carrying each standard move (same order as its moves), from the Oct 2026 moveset file.
  // The engine assumes opponents plan around moves on 60%+ of sets, and gamble on the rest.
  movePct: {
    Tyranitar: [66, 58, 37, 37], Swampert: [54, 53, 52, 35], Salamence: [76, 66, 61, 57], Blissey: [96, 72, 52, 45],
    Skarmory: [100, 99, 66, 44], Metagross: [99, 95, 83, 53], Zapdos: [100, 55, 41, 30], Gengar: [60, 57, 47, 43],
    Forretress: [100, 86, 84, 52], Suicune: [100, 81, 64, 54], Registeel: [99, 97, 80, 32], Jirachi: [65, 58, 43, 36],
    Aerodactyl: [100, 99, 84, 45], Dugtrio: [100, 99, 97, 40], Claydol: [100, 85, 83, 82], Celebi: [71, 65, 48, 46],
    Snorlax: [75, 62, 53, 52], Starmie: [70, 65, 64, 63], Raikou: [100, 99, 85, 57], Magneton: [100, 63, 52, 40],
    Breloom: [100, 98, 89, 26], Jolteon: [100, 66, 59, 56], Flygon: [100, 79, 48, 38], Moltres: [91, 89, 88, 39],
    Heracross: [99, 56, 55, 40], Gyarados: [98, 94, 60, 47], Cloyster: [100, 96, 93, 70], Charizard: [90, 55, 50, 49],
    Milotic: [100, 98, 84, 77], Kingdra: [100, 100, 51, 44],
  },
  // Second sets for top threats, assembled from the same usage file's item/move/spread shares (share = rough fraction of
  // that Pokémon's sets). Used by the reasoning engine for threats and stoppers, not for "what opponents expect".
  variants: [
    ['Metagross', 'CB', 0.25, 'Choice Band', 'Clear Body', 'Adamant', [168, 216, 16, 0, 0, 108], ['Meteor Mash', 'Earthquake', 'Explosion', 'Rock Slide']],
    ['Salamence', 'Mixed', 0.25, 'Leftovers', 'Intimidate', 'Naive', [0, 4, 0, 252, 0, 252], ['Fire Blast', 'Brick Break', 'Hidden Power Grass', 'Rock Slide']],
    ['Tyranitar', 'Lum DD', 0.27, 'Lum Berry', 'Sand Stream', 'Adamant', [0, 252, 0, 0, 4, 252], ['Dragon Dance', 'Rock Slide', 'Earthquake', 'Focus Punch']],
    ['Swampert', 'Bold', 0.25, 'Leftovers', 'Torrent', 'Bold', [248, 0, 228, 0, 0, 32], ['Earthquake', 'Surf', 'Toxic', 'Protect']],
    ['Blissey', 'Wish', 0.26, 'Leftovers', 'Natural Cure', 'Bold', [252, 0, 252, 0, 4, 0], ['Seismic Toss', 'Soft-Boiled', 'Wish', 'Aromatherapy']],
    ['Skarmory', 'Toxic/Protect', 0.44, 'Leftovers', 'Keen Eye', 'Careful', [248, 0, 0, 0, 248, 12], ['Spikes', 'Roar', 'Toxic', 'Protect']],
    ['Zapdos', 'Baton Pass', 0.27, 'Leftovers', 'Pressure', 'Modest', [252, 0, 0, 60, 0, 196], ['Thunderbolt', 'Hidden Power Ice', 'Baton Pass', 'Thunder Wave']],
    ['Gengar', 'WoW/Giga Drain', 0.30, 'Leftovers', 'Levitate', 'Modest', [168, 0, 0, 0, 164, 176], ['Thunderbolt', 'Ice Punch', 'Will-O-Wisp', 'Giga Drain']],
    ['Starmie', 'Offensive', 0.38, 'Leftovers', 'Natural Cure', 'Timid', [4, 0, 0, 252, 0, 252], ['Hydro Pump', 'Thunderbolt', 'Ice Beam', 'Rapid Spin']],
    ['Suicune', 'SubCM', 0.23, 'Leftovers', 'Pressure', 'Bold', [240, 0, 252, 0, 0, 16], ['Calm Mind', 'Surf', 'Substitute', 'Ice Beam']],
  ].map(([name, label, share, item, ability, nature, evs, moves]) => ({ name, label, share, item, ability, nature, evs, moves })),
  // Oct 2026 checks & counters were only published for these two
  counters: {
    Blissey: ['Metagross', 'Tyranitar'],
    Skarmory: ['Jirachi', 'Starmie', 'Zapdos'],
  },
  // top teammates (% of that Pokémon's teams), from the same file
  teammates: {
    Tyranitar: [['Swampert', 68], ['Salamence', 41], ['Skarmory', 32], ['Forretress', 31], ['Registeel', 30], ['Gengar', 30]],
    Swampert: [['Tyranitar', 90], ['Salamence', 47], ['Registeel', 35], ['Zapdos', 34], ['Forretress', 32], ['Aerodactyl', 29]],
    Salamence: [['Tyranitar', 76], ['Swampert', 65], ['Registeel', 39], ['Metagross', 34], ['Jirachi', 29], ['Blissey', 28]],
    Blissey: [['Skarmory', 55], ['Tyranitar', 46], ['Claydol', 41], ['Swampert', 37], ['Dugtrio', 35], ['Suicune', 33]],
    Skarmory: [['Tyranitar', 66], ['Blissey', 55], ['Gengar', 38], ['Swampert', 38], ['Zapdos', 30], ['Claydol', 27]],
    Metagross: [['Tyranitar', 61], ['Salamence', 42], ['Starmie', 30], ['Snorlax', 29], ['Swampert', 27], ['Aerodactyl', 26]],
    Zapdos: [['Tyranitar', 61], ['Swampert', 60], ['Skarmory', 35], ['Dugtrio', 33], ['Aerodactyl', 30], ['Forretress', 28]],
    Gengar: [['Tyranitar', 77], ['Swampert', 53], ['Skarmory', 48], ['Blissey', 31], ['Forretress', 29], ['Zapdos', 27]],
    Forretress: [['Tyranitar', 89], ['Swampert', 69], ['Salamence', 40], ['Blissey', 40], ['Zapdos', 34], ['Gengar', 32]],
    Suicune: [['Claydol', 56], ['Blissey', 47], ['Dugtrio', 44], ['Snorlax', 33], ['Salamence', 32], ['Metagross', 29]],
    Registeel: [['Tyranitar', 90], ['Swampert', 80], ['Salamence', 64], ['Raikou', 30], ['Forretress', 27]],
    Jirachi: [['Tyranitar', 74], ['Swampert', 57], ['Salamence', 46], ['Blissey', 33], ['Zapdos', 28]],
    Aerodactyl: [['Tyranitar', 80], ['Swampert', 67], ['Skarmory', 40], ['Zapdos', 39], ['Metagross', 35]],
    Dugtrio: [['Blissey', 56], ['Suicune', 49], ['Zapdos', 46], ['Claydol', 45], ['Skarmory', 37]],
    Claydol: [['Blissey', 70], ['Suicune', 67], ['Dugtrio', 49], ['Skarmory', 47], ['Snorlax', 28]],
    Celebi: [['Tyranitar', 57], ['Swampert', 50], ['Salamence', 40], ['Metagross', 38], ['Magneton', 28]],
    Snorlax: [['Metagross', 55], ['Suicune', 49], ['Salamence', 35], ['Claydol', 34], ['Magneton', 30]],
    Starmie: [['Tyranitar', 67], ['Metagross', 59], ['Skarmory', 53], ['Gengar', 35], ['Blissey', 33]],
    Raikou: [['Tyranitar', 78], ['Swampert', 68], ['Salamence', 54], ['Registeel', 50], ['Zapdos', 27]],
    Magneton: [['Salamence', 51], ['Celebi', 46], ['Snorlax', 45], ['Metagross', 44], ['Tyranitar', 43]],
  },
  // other OU usage (Oct 2026) for the speed list and reference
  more: [['Jynx', 1.37], ['Porygon2', 1.30], ['Donphan', 1.23], ['Vaporeon', 2.52], ['Camerupt', 2.27], ['Regirock', 2.16], ['Medicham', 2.07], ['Smeargle', 1.90], ['Venusaur', 1.67], ['Machamp', 1.42],
    ['Steelix', 1.13], ['Umbreon', 1.08], ['Arcanine', 1.05], ['Hariyama', 1.01], ['Regice', 0.95], ['Dusclops', 0.81], ['Armaldo', 0.72], ['Glalie', 0.69], ['Houndoom', 0.57], ['Misdreavus', 0.55]],
};
if (typeof module !== 'undefined') module.exports = FIELD;
