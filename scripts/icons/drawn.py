"""Icons drawn for TownCoded, on a grid of 64. Flat shapes only: light, dark side and outline are added by make.py.

Key: the symbol it stands for. The same drawing is used for the symbol inside the text and for the <GameIcon> twin (see TWINS in make.py).
"""

GOLD, GOLD_D, GOLD_L = '#f0b548', '#c07c2c', '#ffe08f'
RED, RED_D, RED_L = '#d8433a', '#a32a2c', '#f27a5e'
CREAM, CREAM_D = '#fff1d2', '#e8cfa0'
INK, INK_L = '#3b2a33', '#5c4550'
TEAL, TEAL_D, TEAL_L = '#2f8a86', '#1f6167', '#7fd0c2'
WOOD, WOOD_D = '#a8683c', '#7a4527'
STEEL, STEEL_D, STEEL_L = '#b9cdd3', '#7d98a3', '#eef7f6'


def katana(turn: str) -> str:
    """A sword with the point up to the right; `turn` mirrors it."""
    return f'''<g transform="{turn}">
<path d="M55 4 58.5 5.5C57 14 50 24 40 33L25.500 46.500 20 41 34 26.500C43 17 49 9 55 4Z" fill="{STEEL}"/>
<path d="M58.500 5.500C57 14 50 24 40 33L25.500 46.500 22.800 43.800 37 30C47 20.500 54 12 58.500 5.500Z" fill="{STEEL_L}"/>
<path d="M14.500 38.500 18 35 31 48 27.500 51.500C24 51 15 42 14.500 38.500Z" fill="{GOLD}"/>
<path d="M18.500 42 24 47.500 12 59.500 6.500 54Z" fill="{RED_D}"/>
<path d="M16.500 44 22 49.500 19.800 51.700 14.300 46.200ZM12.300 48.200 17.800 53.700 15.600 55.900 10.100 50.400Z" fill="{CREAM_D}"/>
<path d="M8.500 52 14 57.500 10.800 60.700C8 61.500 4.500 58 5.300 55.200Z" fill="{GOLD}"/></g>'''



def cloud(down: int) -> str:
    return f'''<g transform="translate(0 {down})"><path d="M16 42C-1 42 1 20 15 21 17 5 40 3 44 17 62 14 66 42 48 42Z" fill="#cfe9f2"/><path d="M4 32C14 36 50 37 60 30 59 37 55 42 48 42H16C9 42 5 38 4 32Z" fill="#9cc7da"/></g>'''


DRAWN: dict[str, str] = {
    # Paper lantern of the run: ribs, light inside, black caps and a red tassel.
    '🏮': f'''<path d="M31 3h2v6h-2z" fill="{INK}" stroke="{INK}" stroke-width="2"/>
<path d="M32 9C48 9 57 18 57 29S48 50 32 50 7 40 7 29 16 9 32 9Z" fill="{RED}"/>
<path d="M32 11C40 11 45 19 45 29.500S40 48 32 48 19 40 19 29.500 24 11 32 11Z" fill="{RED_L}"/>
<path d="M32 15C36.500 15 39 21 39 29.500S36.500 44 32 44 25 38 25 29.500 27.500 15 32 15Z" fill="#ffc977"/>
<path d="M12.500 17.500C24 21 40 21 51.500 17.500M7.500 26C22 30 42 30 56.500 26M8 34.500C22 38.500 42 38.500 56 34.500M14 42.500C25 46 39 46 50 42.500" fill="none" stroke="{RED_D}" stroke-width="1.700"/>
<path d="M20 7.500h24v5.500H20z" fill="{INK}"/><path d="M20 7.500h24v2H20z" fill="{GOLD}"/>
<path d="M21 46.500h22v5.500H21z" fill="{INK}"/><path d="M21 50h22v2H21z" fill="{GOLD}"/>
<path d="M29.500 52h5l2.500 10h-10z" fill="{GOLD}"/>''',
    # Kon the fox, with the red scarf of the guide.
    '🦊': f'''<path d="M12 48C18 44 46 44 52 48L55 57C44 63 20 63 9 57Z" fill="{RED}"/>
<path d="M7 4C15 6 23 12 26 18H38C41 12 49 6 57 4 60 14 59 25 56 31 57 42 43 54 32 55 21 54 7 42 8 31 5 25 4 14 7 4Z" fill="#ee8138"/>
<path d="M10.500 9.500C16 12 20 16 22 20L12.500 27C10 22 9.500 15 10.500 9.500ZM53.500 9.500C48 12 44 16 42 20L51.500 27C54 22 54.500 15 53.500 9.500Z" fill="{INK_L}"/>
<path d="M13.500 14C17 16 19 18.500 20.500 21L14.500 25.500C13 21.500 13 17.500 13.500 14ZM50.500 14C47 16 45 18.500 43.500 21L49.500 25.500C51 21.500 51 17.500 50.500 14Z" fill="#f7b98c"/>
<path d="M8 32C15 32 24 37 27.500 43H36.500C40 37 49 32 56 32 56 42 43 54 32 55 21 54 8 42 8 32Z" fill="{CREAM}"/>
<path d="M32 19C34.500 22 35 27 32 31 29 27 29.500 22 32 19Z" fill="{RED}"/>
<path d="M16.500 33.500C20 29.500 25 31 26.500 36 22.500 37.500 18.500 37 16.500 33.500ZM47.500 33.500C44 29.500 39 31 37.500 36 41.500 37.500 45.500 37 47.500 33.500Z" fill="{INK}"/>
<path d="M20.300 32.800a1.500 1.500 0 1 0 .1 0ZM41.300 32.800a1.500 1.500 0 1 0 .1 0Z" fill="#fff"/>
<path d="M27.500 43.500C29 41.800 35 41.800 36.500 43.500 36.500 46.500 33.500 48.500 32 48.500S27.500 46.500 27.500 43.500Z" fill="{INK}"/>''',
    '⚔': katana('matrix(-1 0 0 1 64 0)') + katana('matrix(1 0 0 1 0 0)'),
    # Archery in the saddle: a long lacquered bow, drawn, with an arrow across it.
    '🏹': f'''<path d="M13 8C36 6 58 28 56 51" fill="none" stroke="{RED_D}" stroke-width="7" stroke-linecap="round"/>
<path d="M13 8C36 6 58 28 56 51" fill="none" stroke="{RED}" stroke-width="3.500" stroke-linecap="round"/>
<path d="M41 14.500 48 21.500" stroke="{CREAM}" stroke-width="8"/><path d="M13 8 24 40 56 51" fill="none" stroke="{CREAM}" stroke-width="2.200" stroke-linejoin="round"/>
<path d="M10 54 52 12" stroke="{WOOD}" stroke-width="4"/>
<path d="M60 4 57 19 50.500 13.500 45 7Z" fill="{STEEL}"/><path d="M60 4 57 19 51 13Z" fill="{STEEL_L}"/>
<path d="M4 50 14 40 23 41 12 52ZM14 60 24 50 23 41 12 52Z" fill="{GOLD_L}"/><path d="M14 60 24 50 23 41 12 52Z" fill="{GOLD}"/>''',
    # Taiko: a red barrel on its side, skin with three commas, two sticks.
    '🥁': f'''<path d="M9 26H55V46C55 57 9 57 9 46Z" fill="{RED}"/><path d="M9 38C20 46 44 46 55 38V46C55 57 9 57 9 46Z" fill="{RED_D}"/>
<path d="M9 26a23 11 0 1 0 46 0 23 11 0 1 0-46 0Z" fill="{GOLD_D}"/><path d="M13 25a19 8.500 0 1 0 38 0 19 8.500 0 1 0-38 0Z" fill="{CREAM}"/>
<path d="M26 25a6 3 0 1 0 12 0 6 3 0 1 0-12 0Z" fill="{RED_D}"/>
<path d="M11 36.500a2.200 2.200 0 1 0 .1 0ZM19.500 41a2.200 2.200 0 1 0 .1 0ZM32 42.500a2.200 2.200 0 1 0 .1 0ZM44.500 41a2.200 2.200 0 1 0 .1 0ZM53 36.500a2.200 2.200 0 1 0 .1 0Z" fill="{GOLD_L}"/>
<path d="M5 6 27 21M59 6 37 21" stroke="{WOOD}" stroke-width="5" stroke-linecap="round"/><path d="M23 18.500 27 21M41 18.500 37 21" stroke="{CREAM_D}" stroke-width="5.500" stroke-linecap="round"/>''',
    # The games of the island: a pad of lacquered wood.
    '🎮': f'''<path d="M18 15H46C56 15 60 26 61.500 40 62.500 50 59 55 54 55 48 55 46 45 41 45H23C18 45 16 55 10 55 5 55 1.500 50 2.500 40 4 26 8 15 18 15Z" fill="{TEAL}"/>
<path d="M18 15H46C52 15 55.500 19 57.500 25 51 21 45 20.500 32 20.500S13 21 6.500 25C8.500 19 12 15 18 15Z" fill="{TEAL_L}"/>
<path d="M16.500 22.500h7v5h5v7h-5v5h-7v-5h-5v-7h5z" fill="{CREAM}"/>
<circle cx="44" cy="23.500" r="3.700" fill="{GOLD_L}"/><circle cx="51.300" cy="30.500" r="3.700" fill="{RED}"/><circle cx="36.700" cy="30.500" r="3.700" fill="#8fd17a"/><circle cx="44" cy="37.500" r="3.700" fill="#f4a3bd"/>''',
    '🏳': f'''<path d="M10 6h5v54h-5z" fill="{WOOD}"/><path d="M12.500 2.500a4 4 0 1 0 .1 0Z" fill="{GOLD}"/>
<path d="M15 10C25 5 34 15 44 11 50 9 54 9 58 10.500V38C48 34 42 43 31 38 25 35.500 20 36 15 38Z" fill="{CREAM}"/>
<path d="M15 31C25 27 34 36 44 32.500 50 31 54 31 58 32V38C48 34 42 43 31 38 25 35.500 20 36 15 38Z" fill="{CREAM_D}"/>''',
    '⛩': f'''<path d="M14 20h7l-1 41H11.500ZM43 20h7L52.500 61H44Z" fill="{RED}"/>
<path d="M10 56h11.500v6H9.500ZM42.500 56H54l.5 6h-12Z" fill="{INK}"/>
<path d="M9 27h46v6.500H9z" fill="{RED}"/><path d="M27.500 17h9v11h-9z" fill="{GOLD}"/>
<path d="M4 11C20 16 44 16 60 11L57.500 21C44 23.500 20 23.500 6.500 21Z" fill="{RED_L}"/>
<path d="M2 4C20 10 44 10 62 4L60 13C44 17.500 20 17.500 4 13Z" fill="{INK_L}"/>''',
    '🏠': f'''<path d="M11 27H53V58H11Z" fill="{CREAM}"/><path d="M11 27H53V34H11Z" fill="{CREAM_D}"/>
<path d="M11 27h4.500v31H11zM48.500 27H53v31h-4.500zM11 42h42v3H11z" fill="{WOOD}"/>
<path d="M25 37H39V58H25Z" fill="{WOOD_D}"/><path d="M27.500 39.500h4v16h-4zM32.500 39.500h4v16h-4z" fill="#ffd98a"/>
<path d="M32 5C38 13 49 20 61 23.500L57.500 31C42 28 22 28 6.500 31L3 23.500C15 20 26 13 32 5Z" fill="{TEAL}"/>
<path d="M32 5C38 13 49 20 61 23.500 45 22.500 19 22.500 3 23.500 15 20 26 13 32 5Z" fill="{TEAL_L}"/>
<path d="M28.500 4h7v7h-7z" fill="{GOLD}"/><path d="M7 57h50v5H7z" fill="{STEEL_D}"/>''',
    '🏆': f'''<path d="M17 12H6V19C6 27 11 32 19.500 33M47 12H58V19C58 27 53 32 44.500 33" fill="none" stroke="{GOLD_D}" stroke-width="5" stroke-linejoin="round"/>
<path d="M15 6H49V23C49 33 43 40 32 40S15 33 15 23Z" fill="{GOLD}"/><path d="M15 6H49V12H15Z" fill="{GOLD_L}"/>
<path d="M28 39H36L37.500 51H26.500Z" fill="{GOLD_D}"/><path d="M19 50H45V60H19Z" fill="{RED_D}"/><path d="M19 50h26v3.500H19z" fill="{GOLD}"/>
<path d="M32 15.500 34.600 21.200 40.800 21.900 36.200 26.100 37.500 32.200 32 29.100 26.500 32.200 27.800 26.100 23.200 21.900 29.400 21.200Z" fill="{CREAM}"/>''',
    '💬': f'''<path d="M12 7H52C57 7 60 10.500 60 15V37C60 42 57 45 52 45H33L18 58V45H12C7 45 4 42 4 37V15C4 10.500 7 7 12 7Z" fill="{CREAM}"/>
<path d="M4 34C4 36 60 36 60 34V37C60 42 57 45 52 45H33L18 58V45H12C7 45 4 42 4 37Z" fill="{CREAM_D}"/>
<circle cx="18" cy="25" r="4.300" fill="{RED}"/><circle cx="32" cy="25" r="4.300" fill="{GOLD}"/><circle cx="46" cy="25" r="4.300" fill="{TEAL}"/>''',
    '🗺': f'''<path d="M4 14 22 7V50L4 57Z" fill="{CREAM}"/><path d="M22 7 42 14V57L22 50Z" fill="{CREAM_D}"/><path d="M42 14 60 7V50L42 57Z" fill="{CREAM}"/>
<path d="M4 39C10 34 15 36 22 40V50L4 57ZM42 44C50 38 55 40 60 37V50L42 57Z" fill="{TEAL_L}"/><path d="M22 40C30 45 36 48 42 44V57L22 50Z" fill="{TEAL}"/>
<path d="M11 28C20 20 24 34 34 30" fill="none" stroke="{RED}" stroke-width="3.200" stroke-dasharray="5 4"/>
<path d="M47 13C52.500 13 56 17 56 21.500 56 27 50 31 47 36 44 31 38 27 38 21.500 38 17 41.500 13 47 13Z" fill="{RED}"/><circle cx="47" cy="21.500" r="3.800" fill="{CREAM}"/>''',
    '🪙': f'''<circle cx="32" cy="32" r="28" fill="{GOLD}"/><circle cx="32" cy="32" r="21.500" fill="{GOLD_D}"/><circle cx="32" cy="32.800" r="20.500" fill="{GOLD_L}"/>
<path d="M24 24h16v16H24z" fill="{GOLD_D}"/><path d="M26 26.500h12v12H26z" fill="{WOOD_D}"/>
<path d="M29.500 14h5v6h-5zM29.500 44h5v6h-5zM14 29.500h6v5h-6zM44 29.500h6v5h-6z" fill="{GOLD_D}"/>''',
    # A pot of soft light for the things that are only looks.
    '🎲': f'''<path d="M32 4 57 16V45L32 60 7 45V16Z" fill="{CREAM}"/><path d="M32 30 57 16V45L32 60Z" fill="{CREAM_D}"/><path d="M7 16 32 30V60L7 45Z" fill="#f6dfb4"/>
<ellipse cx="32" cy="16.500" rx="5.500" ry="3.500" fill="{RED}"/>
<path d="M14 25C17 25.500 17.500 31 15 32 12 31.500 11.500 26.500 14 25ZM24 42.500C27 43 27.500 48.500 25 49.500 22 49 21.500 44 24 42.500Z" fill="{INK}"/>
<path d="M51 23.500C48 24 47.500 29.500 50 30.500 53 30 53.500 25 51 23.500ZM45 33C42 33.500 41.500 39 44 40 47 39.500 47.500 34.500 45 33ZM39 42.500C36 43 35.500 48.500 38 49.500 41 49 41.500 44 39 42.500Z" fill="{INK}"/>''',
}

# <GameIcon> pictures without a symbol of their own.
NAMED: dict[str, str] = {
    'islands': f'''<path d="M3 34C8 30 38 30 43 34L37 46 28 58 22 50 15 54 9 44Z" fill="{WOOD}"/><path d="M23 32C33 31.500 40 32.500 43 34L37 46 28 58 22 50Z" fill="{WOOD_D}"/>
<path d="M3 34C8 27 38 27 43 34 40 40 6 40 3 34Z" fill="#7cb86a"/><path d="M12 22h4v10h-4z" fill="{WOOD_D}"/><path d="M14 8C21 8 24 14 22 19 24 25 18 27 14 26 10 27 4 25 6 19 4 14 7 8 14 8Z" fill="#f29ab4"/>
<path d="M26 33V25H36V33Z" fill="{CREAM}"/><path d="M31 18 40 26H22Z" fill="{RED}"/>
<path d="M42 17C46 14 58 14 62 17L57 26 51 33 46 25Z" fill="{WOOD}"/><path d="M42 17C46 11.500 58 11.500 62 17 59 21 45 21 42 17Z" fill="#7cb86a"/><path d="M52 2 58 14H46Z" fill="{TEAL}"/>''',
    'market': f'''<path d="M9 26H55V58H9Z" fill="{CREAM}"/><path d="M36 34H49V58H36Z" fill="{WOOD_D}"/><path d="M38.500 36.500h8V58h-8z" fill="#ffd98a"/><path d="M14 34H31V47H14Z" fill="{TEAL_L}"/><path d="M12 46h21v4.500H12z" fill="{WOOD}"/>
<path d="M9 7H55L61 24C61 30 52 31 50 26 48 31 40 31 38 26 36 31 28 31 26 26 24 31 16 31 14 26 12 31 3 30 3 24Z" fill="{RED}"/>
<path d="M17.500 7H25L26 26C24 31 16 31 14 26ZM39 7H46.500L50 26C48 31 40 31 38 26Z" fill="{CREAM}"/><path d="M7 57h50v5H7z" fill="{WOOD}"/>''',
    'target': f'''<circle cx="29" cy="35" r="26" fill="{RED}"/><circle cx="29" cy="35" r="19" fill="{CREAM}"/><circle cx="29" cy="35" r="12" fill="{RED}"/><circle cx="29" cy="35" r="5.500" fill="{GOLD_L}"/>
<path d="M27.500 33.500 50 11 53 14 30.500 36.500Z" fill="{WOOD_D}"/><path d="M47 9 55 1.500 56 8 62.500 9 55 17 48.500 15.500Z" fill="{TEAL}"/>''',
    'preview': f'''<path d="M2 32C12 14 22 9 32 9S52 14 62 32C52 50 42 55 32 55S12 50 2 32Z" fill="{CREAM}"/><circle cx="32" cy="32" r="16.500" fill="{TEAL}"/><circle cx="32" cy="32" r="11.500" fill="{TEAL_L}"/><circle cx="32" cy="32" r="7.500" fill="{INK}"/><circle cx="37" cy="26.500" r="4" fill="#fff"/>''',
    'glow': f'''<path d="M27 6C29 22 34 28 50 31 34 34 29 40 27 58 25 40 20 34 4 31 20 28 25 22 27 6Z" fill="{GOLD}"/><path d="M27 18C28 26 31 29.500 38 31 31 32.500 28 36 27 44 26 36 23 32.500 16 31 23 29.500 26 26 27 18Z" fill="{GOLD_L}"/>
<path d="M50 3C51 10 53 12 60 13.500 53 15 51 17 50 24 49 17 47 15 40 13.500 47 12 49 10 50 3Z" fill="#c78be0"/><path d="M51 40C51.800 45 53.500 47 59 48 53.500 49 51.800 51 51 56 50.200 51 48.500 49 43 48 48.500 47 50.200 45 51 40Z" fill="{RED_L}"/>''',
    'chart': f'''<path d="M4 54H60V61H4Z" fill="{WOOD}"/><path d="M9 34H21V54H9Z" fill="{GOLD}"/><path d="M26 21H38V54H26Z" fill="{TEAL}"/><path d="M43 9H55V54H43Z" fill="{RED}"/>''',
    'construction': f'''<path d="M12 21h7v37h-7zM45 21h7v37h-7z" fill="{WOOD}"/><path d="M19 24 45 50V57L19 31ZM45 24 19 50V57L45 31Z" fill="{WOOD_D}"/><path d="M4 9H60V22H4Z" fill="{GOLD}"/>
<path d="M12 9H22L14 22H4ZM32 9H42L34 22H24ZM52 9H60V11.500L54 22H44Z" fill="{INK}"/><path d="M6 55h20v6H6zM38 55h20v6H38z" fill="{STEEL_D}"/>''',
    'key': f'''<path d="M32 26 38.500 32.500 17 54 20 57 15.500 61.500 12 58 9 61 3 55Z" fill="{GOLD}"/><circle cx="43" cy="21" r="18" fill="{GOLD}"/><circle cx="43" cy="21" r="11" fill="{GOLD_D}"/><circle cx="43" cy="21" r="8.500" fill="{TEAL_L}"/>''',
    'crest': f'''<path d="M9 6h5.500v55H9z" fill="{WOOD}"/><circle cx="11.700" cy="5.500" r="4.300" fill="{GOLD}"/><path d="M14.500 9H58L50 24 58 40H14.500Z" fill="{TEAL}"/><path d="M14.500 9H58L56 13H14.500ZM14.500 36H56L58 40H14.500Z" fill="{GOLD}"/>
<path d="M32 15 40 24.500 32 34 24 24.500Z" fill="{CREAM}"/><path d="M32 19.500 36.200 24.500 32 29.500 27.800 24.500Z" fill="{RED}"/>''',
    'rank': f'''<path d="M18 36 9 58 18 56 24 63 32 44ZM46 36 55 58 46 56 40 63 32 44Z" fill="{RED}"/>
<path d="M32 2 38 6.500 45.500 6.500 47.500 13.500 54 17.500 51.500 24.500 54 31.500 47.500 35.500 45.500 42.500 38 42.500 32 47 26 42.500 18.500 42.500 16.500 35.500 10 31.500 12.500 24.500 10 17.500 16.500 13.500 18.500 6.500 26 6.500Z" fill="{GOLD}"/>
<circle cx="32" cy="24.500" r="13.500" fill="{CREAM}"/><path d="M32 14.500 35 21 42 21.800 36.800 26.500 38.200 33.500 32 30 25.800 33.500 27.200 26.500 22 21.800 29 21Z" fill="{RED}"/>''',
    'boost-garden': f'''<path d="M29.500 24h5v20h-5z" fill="#4c8a4a"/><path d="M31 32C14 32 5 23 4 8 20 7 31 16 31 32ZM33 28C33 13 44 4 60 5 59 20 50 28 33 28Z" fill="#74b85f"/><path d="M10 40H54V48H10Z" fill="{RED_L}"/><path d="M14 48H50L45 62H19Z" fill="{WOOD}"/>''',
    'boost-expedition': f'''<path d="M42 16 62 54H28Z" fill="{TEAL}"/><path d="M42 16 47.500 26.500 43 30 39 27 35.500 29.500Z" fill="{CREAM}"/><path d="M24 6 50 54H2Z" fill="{TEAL_L}"/><path d="M24 6 32.500 21.500 27 26 23 21.500 17.500 25 15 22.500Z" fill="{CREAM}"/>
<path d="M12 58C22 44 32 56 44 45" fill="none" stroke="{RED}" stroke-width="4.500"/><path d="M42 36 54 39 47 50Z" fill="{RED}"/>''',
    'limited': f'''<path d="M32 3 57 17V47L32 61 7 47V17Z" fill="{GOLD}"/><path d="M32 10 51 21V43L32 54 13 43V21Z" fill="{RED_D}"/><path d="M22 20H42L48 28 32 47 16 28Z" fill="{TEAL_L}"/><path d="M22 20 26 28H16ZM42 20 38 28H48ZM26 28H38L32 47Z" fill="{CREAM}"/>''',
    'mute': f'''<path d="M4 22H16L34 8V56L16 42H4Z" fill="{TEAL_L}"/><path d="M4 22H16V42H4Z" fill="{TEAL}"/><path d="M42 24 58 40M58 24 42 40" stroke="{RED}" stroke-width="7" stroke-linecap="round"/>''',
    'sound': f'''<path d="M4 22H16L34 8V56L16 42H4Z" fill="{TEAL_L}"/><path d="M4 22H16V42H4Z" fill="{TEAL}"/><path d="M41 23C45 28 45 36 41 41M48 15C56 24 56 40 48 49" fill="none" stroke="{GOLD}" stroke-width="5.500" stroke-linecap="round"/>''',
    'rules': f'''<path d="M4 12C14 7 24 8 32 14 40 8 50 7 60 12V54C50 49 40 50 32 56 24 50 14 49 4 54Z" fill="{RED}"/><path d="M8 9.500C17 6 26 7 32 12.500V51C26 46 17 45 8 48.500ZM56 9.500C47 6 38 7 32 12.500V51C38 46 47 45 56 48.500Z" fill="{CREAM}"/>
<path d="M13 18C18 16.500 23 17 27 19M13 26C18 24.500 23 25 27 27M13 34C18 32.500 23 33 27 35M51 18C46 16.500 41 17 37 19M51 26C46 24.500 41 25 37 27M51 34C46 32.500 41 33 37 35" fill="none" stroke="{GOLD_D}" stroke-width="2.600" stroke-linecap="round"/>''',
    # Weather: one cloud for all.
    'cloudy': cloud(6),
    'rain': cloud(0) + '<path d="M17 46 12 57M32 46 27 60M47 46 42 57" stroke="#4d9fe0" stroke-width="6" stroke-linecap="round"/>',
    'storm': cloud(0) + f'<path d="M34 30H46L38 42H46L25 62 30 47H22Z" fill="{GOLD}"/>',
    'fog': cloud(-3) + f'<path d="M8 46H46M18 54H56" stroke="{STEEL}" stroke-width="6" stroke-linecap="round"/>',
    'sun': f'''<path d="M32 3V11M32 53V61M3 32H11M53 32H61M11.500 11.500 17 17M47 47 52.500 52.500M52.500 11.500 47 17M17 47 11.500 52.500" stroke="{GOLD}" stroke-width="6.500" stroke-linecap="round"/>
<circle cx="32" cy="32" r="16.500" fill="#ffc64d"/><circle cx="29" cy="29" r="9" fill="{GOLD_L}"/>''',
    'snow': '''<path d="M32 5V59M8.600 18.500 55.400 45.500M55.400 18.500 8.600 45.500M24 8 32 15 40 8M24 56 32 49 40 56M9.500 28 18 24 16 14M54.500 36 46 40 48 50M54.500 28 46 24 48 14M9.500 36 18 40 16 50" fill="none" stroke="#8fd0f0" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="32" cy="32" r="6.500" fill="#fff"/>''',
    # Rooms of the homes.
    'rooms': f'''<path d="M10 24H54V56H10Z" fill="{CREAM}"/><path d="M10 24h5v32h-5zM29.500 24h5v32h-5zM49 24h5v32h-5zM10 38h44v3.500H10z" fill="{WOOD}"/>
<path d="M32 4 62 22 60 29H4L2 22Z" fill="{TEAL}"/><path d="M32 4 62 22H2Z" fill="{TEAL_L}"/><path d="M5 55H59V61H5Z" fill="{WOOD_D}"/>''',
    'room_aquarium': f'''<path d="M5 12H59V56H5Z" fill="#5cb8d6"/><path d="M5 12H59V20H5Z" fill="#c9eef5"/><path d="M5 48C16 43 24 51 34 47 44 43 50 49 59 46V56H5Z" fill="{CREAM_D}"/><path d="M47 48C43 40 51 36 47 27 55 33 51 40 53 48Z" fill="#5fae62"/>
<path d="M12 33C18 23 30 24 34 31L43 25V41L34 35C30 42 18 43 12 33Z" fill="#f58a3c"/><path d="M24 26.500 28 26.500 26 40H22Z" fill="{CREAM}"/><circle cx="18" cy="31.500" r="2" fill="{INK}"/><path d="M2 6H62V13H2ZM2 55H62V61H2Z" fill="{WOOD}"/>''',
    'room_engawa': f'''<path d="M10 22H54V48H10Z" fill="#bfe3ee"/><path d="M10 40C20 33 30 42 40 37 48 34 52 37 54 39V48H10Z" fill="#7cb86a"/><circle cx="41" cy="31" r="8" fill="#f29ab4"/><path d="M39.500 36h3v11h-3z" fill="{WOOD_D}"/>
<path d="M10 22h5v28h-5zM49 22h5v28h-5z" fill="{WOOD}"/><path d="M32 4 62 18 60 25H4L2 18Z" fill="{RED}"/><path d="M32 4 62 18H2Z" fill="{RED_L}"/><path d="M3 47H61V54H3Z" fill="{GOLD}"/><path d="M8 54h7v7H8zM49 54h7v7h-7z" fill="{WOOD_D}"/>''',
    'room_onsen': f'''<path d="M20 4C14 11 26 15 20 23M32 2C26 10 38 14 32 23M44 4C38 11 50 15 44 23" fill="none" stroke="{STEEL_L}" stroke-width="5.500" stroke-linecap="round"/>
<path d="M4 38C4 28 60 28 60 38 60 52 50 60 32 60S4 52 4 38Z" fill="{STEEL_D}"/><ellipse cx="32" cy="38" rx="22" ry="7.500" fill="#62c5d8"/><path d="M14 36C22 32 42 32 50 36 42 34.500 22 34.500 14 36Z" fill="#d5f4f7"/>''',
    'room_sky': f'''<path d="M5 5H59V59H5Z" fill="#33407f"/><path d="M30 12C24 26 34 40 50 39 45 49 30 52 21 44 11 35 15 16 30 12Z" fill="{GOLD_L}"/><path d="M44 13 45.800 18.200 51 20 45.800 21.800 44 27 42.200 21.800 37 20 42.200 18.200Z" fill="#fff"/>
<path d="M5 50C12 43 20 50 26 47 34 43 42 52 59 46V59H5Z" fill="#7d8fd0"/><path d="M2 2H62V8H2ZM2 56H62V62H2ZM2 2H8V62H2ZM56 2H62V62H56Z" fill="{WOOD}"/>''',
    'room_study': f'''<path d="M5 40H59V47H5Z" fill="{WOOD}"/><path d="M9 47h7v14H9zM48 47h7v14h-7z" fill="{WOOD_D}"/><path d="M9 33H33V40.500H9Z" fill="{TEAL}"/><path d="M12 26H31V33.500H12Z" fill="{RED}"/><path d="M11 35h20v3H11zM14 28h15v3H14z" fill="{CREAM}"/>
<path d="M45 20h5v20h-5z" fill="{INK_L}"/><path d="M41 37h13v4H41z" fill="{INK_L}"/><path d="M40 4H55L61 22H34Z" fill="{GOLD}"/><path d="M40 4H55L56.500 8.500H38.500Z" fill="{GOLD_L}"/>''',
    'room_tea': f'''<path d="M24 3C18 10 30 13 24 20M38 3C32 10 44 13 38 20" fill="none" stroke="{STEEL_L}" stroke-width="5.500" stroke-linecap="round"/>
<path d="M8 25H56C56 42 48 53 40 55H24C16 53 8 42 8 25Z" fill="{TEAL}"/><ellipse cx="32" cy="26" rx="24" ry="6" fill="{TEAL_L}"/><ellipse cx="32" cy="26.500" rx="19" ry="4" fill="#8fbf4e"/><path d="M12 38C24 42 40 42 52 38L50 43C40 46 24 46 14 43Z" fill="{CREAM}"/><path d="M12 54H52V61H12Z" fill="{WOOD}"/>''',
    'castle': f'''<path d="M8 46H56L60 61H4Z" fill="{STEEL_D}"/><path d="M27 48H37V61H27Z" fill="{INK}"/><path d="M14 34H50V47H14ZM20 17H44V30H20Z" fill="{CREAM}"/><path d="M19 38h6v6h-6zM29 38h6v6h-6zM39 38h6v6h-6zM26 21h5v5h-5zM33 21h5v5h-5z" fill="{GOLD}"/>
<path d="M4 37C12 35 16 31 19 27H45C48 31 52 35 60 37L57 41H7Z" fill="{TEAL}"/><path d="M11 21C19 18 24 13 26 7H38C40 13 45 18 53 21L50 24.500H14Z" fill="{TEAL}"/><path d="M19 27H45L49 31.500H15ZM26 7H38L41 13H23Z" fill="{TEAL_L}"/><path d="M22 2h4l1 6h-5zM42 2h-4l-1 6h5z" fill="{GOLD}"/>''',
    'blackjack': f'''<path d="M8 12 34 4 45 45 19 53Z" fill="{RED}"/><path d="M12.500 15 31.500 9 40.500 42 21.500 48Z" fill="{RED_L}"/><path d="M24 12H56V61H24Z" fill="{CREAM}"/>
<path d="M40 22C43 29 51 32 51 39 51 44 45 46 41.700 42.500L44 50H36L38.300 42.500C35 46 29 44 29 39 29 32 37 29 40 22Z" fill="{INK}"/><circle cx="29.500" cy="17.500" r="2.500" fill="{RED}"/><circle cx="50.500" cy="55.500" r="2.500" fill="{RED}"/>''',
}
