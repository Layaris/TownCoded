# Buildings of real wood and stone, rooms with things on the walls

Only looks: no rules, no sizes, no migration. Places, workshops and clan buildings now show grain, plaster, stone, cloth and tatami from the picture the homes
already use (`fine` in `scripts/places/models.mjs`, `matterOf()` and `lay()` in `kit.mjs`, attribute `_GRAIN`); the clan pieces are painted as one mesh.
Rooms (`rooms.py`): fans, fish prints, rods, towels, moon phases, wind chimes, brushes, rugs; the main room has a fan. Nothing new is solid.
Test island: 570 draw calls on a computer, 354 on a phone (567 and 350 before); the files of the buildings weigh about a third more. Seen in the running game by day and with snow.
Never tried on a real phone; clan page and walking in the homes seen only as single models. Next: old files (`luoghi`, `botteghe`, `clan_*`, `room_*-v2`,
`washitsu-N`) can go once no page left open asks for them.
