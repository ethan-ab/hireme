"""Animate the actual two offline demo commands for GitHub. Requires Pillow."""
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
commands = ['hireme demo', 'hireme demo --signal seeking']
colors = ['#b2f786', '#83dbff', '#ffd27a', '#ff928c']
ink, text, dim, lilac = '#161422', '#f8f6ff', '#c6c1d9', '#c3a5ff'
width, height = 1200, 682


def font(size, bold=False):
    if Path('/System/Library/Fonts/Menlo.ttc').exists():
        return ImageFont.truetype('/System/Library/Fonts/Menlo.ttc', size, index=int(bold))
    return ImageFont.truetype('DejaVuSansMono-Bold.ttf' if bold else 'DejaVuSansMono.ttf', size)


mono, strong, small = font(23), font(24, True), font(19)
base = Image.new('RGB', (width, height), '#b9a2ff')
shell = ImageDraw.Draw(base)
for y in range(0, height, 12):
    for x in range(0, width, 12):
        shell.rectangle((x, y, x+2, y+2), fill='#9a80ed')
shell.rounded_rectangle((36, 36, width-21, height-21), radius=19, fill='#704cce')
shell.rounded_rectangle((28, 27, width-29, height-30), radius=18, fill=ink)
shell.line((28, 85, width-30, 85), fill='#373245', width=2)
for i, color in enumerate(['#ff968d', '#ffd582', '#acf28c']):
    shell.ellipse((56+i*27, 49, 70+i*27, 63), fill=color)
shell.text((width/2, 55), 'hireme  /  demo', font=small, fill=dim, anchor='mm')
frames, durations = [], []


def render(scene, output, letters, blocks, duration):
    image = base.copy()
    draw = ImageDraw.Draw(image)
    draw.text((1138, 55), f'{scene+1} / 2', font=small, fill=dim, anchor='rm')
    command = commands[scene][:letters]
    draw.text((66, 128), '❯', font=strong, fill=colors[0], anchor='lm')
    draw.text((102, 128), command, font=strong, fill=text, anchor='lm')
    if not blocks:
        x = round(105 + strong.getlength(command))
        draw.rectangle((x, 114, x+12, 141), fill=lilac)
    else:
        draw.text((66, 174), output[0], font=mono, fill=lilac, anchor='lm')
    for index, block in enumerate(output[1:blocks]):
        y = 232 + index*90 if scene == 0 else 247 + index*103
        if block.startswith('●'):
            name, label = block.splitlines()[0].removeprefix('●').strip().split('  ', 1)
            evidence = block.splitlines()[1].strip()
            color = colors[index]
            draw.ellipse((68, y-8, 84, y+8), fill=color)
            draw.text((106, y), name, font=strong, fill=text, anchor='lm')
            draw.text((384, y), label.strip(), font=strong, fill=color, anchor='lm')
            assert mono.getlength(evidence) < 1030
            draw.text((106, y+38), evidence, font=mono, fill=dim, anchor='lm')
        elif scene == 0:
            label, question = block.split('  ', 1)
            draw.line((66, 573, 1130, 573), fill='#373245', width=2)
            draw.text((66, 610), label, font=strong, fill=lilac, anchor='lm')
            draw.text((335, 610), question, font=mono, fill=text, anchor='lm')
        else:
            label, value = block.splitlines()
            assert mono.getlength(value.strip()) < 1030
            draw.text((106, y), label.strip(), font=strong, fill=lilac, anchor='lm')
            draw.text((106, y+38), value.strip(), font=mono, fill=text, anchor='lm')
    frames.append(image)
    durations.append(duration)


def capture(command):
    stdout = subprocess.check_output(['node', 'bin/hireme.js', *command.split()[1:]], cwd=root, text=True)
    return stdout.strip().split('\n\n')


# Start with a useful full frame even when an image viewer disables autoplay.
full, filtered = map(capture, commands)
assert len(full) == 6 and len(filtered) == 5
render(0, full, len(commands[0]), len(full), 3800)
for scene, output in [(1, filtered), (0, full)]:
    length = len(commands[scene])
    for letters in range(length+1):
        render(scene, output, letters, 0, 55 if letters else 180)
    for count in range(1, len(output)+scene):
        render(scene, output, length, count, 4300 if count == len(output) else 270)

dest = root/'docs'
dest.mkdir(exist_ok=True)
frames[0].save(dest/'demo.png', optimize=True)
frames[0].save(dest/'demo.gif', save_all=True, append_images=frames[1:],
               duration=durations, loop=0, disposal=1, optimize=True)
