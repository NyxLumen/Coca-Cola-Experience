import os
from PIL import Image, ImageDraw, ImageFont

ARTIFACT_DIR = '/home/lumen/.gemini/antigravity/brain/062d7297-e0bf-49f6-9e3c-1d9d5d8eb77a'

files = [
    ('phase3_3_01_original_dominant.png', '1. ORIGINAL_DOMINANT (Pristine Original Reality A)'),
    ('phase3_3_02_slow_reveal_diet.png', '2. REVEALING (Slow Intentional Reveal Stroke)'),
    ('phase3_3_03_diet_dominant.png', '3. DIET_DOMINANT (Alternate Reality B Dominant)'),
    ('phase3_3_04_halfway_stop.png', '4. Halfway Stop (Stationary Invariance / Zero Progress)'),
    ('phase3_3_05_reversing_to_original.png', '5. RETURNING (Natural Dissipation Towards Original)'),
    ('phase3_3_06_hysteresis_oscillation_test.png', '6. Dual-Threshold Hysteresis (Zero State Chatter)'),
    ('phase3_3_07_viewport_exit_reentry.png', '7. Viewport Exit & Re-entry (Zero DeltaX Pop)'),
    ('phase3_3_08_pause_resume_rotation_reveal.png', '8. Pause / Resume & Camera Reset Synchronization'),
    ('phase3_3_09_rotating_transition.png', '9. Simultaneous Continuous Product Rotation & Reveal'),
]

# Generate 3x3 Master Grid Board
cell_w, cell_h = 750, 470
cols, rows = 3, 3
header_h = 80
board_w = cols * cell_w
board_h = rows * cell_h + header_h

board = Image.new('RGB', (board_w, board_h), color=(14, 16, 22))
draw = ImageDraw.Draw(board)

# Draw Title Header
title = "PHASE 3.3: TRANSITION CHOREOGRAPHY VALIDATION BOARD"
subtitle = "Deterministic reveal state tracking, dual-threshold hysteresis, physical motion lock, and zero-readback performance"
draw.text((40, 20), title, fill=(240, 240, 245))
draw.text((40, 48), subtitle, fill=(160, 165, 180))

for idx, (fname, label) in enumerate(files):
    fpath = os.path.join(ARTIFACT_DIR, fname)
    if not os.path.exists(fpath):
        continue
    img = Image.open(fpath)
    img_resized = img.resize((cell_w - 20, cell_h - 40), Image.Resampling.LANCZOS)
    
    c = idx % cols
    r = idx // cols
    x = c * cell_w + 10
    y = header_h + r * cell_h + 10
    
    board.paste(img_resized, (x, y + 25))
    draw.rectangle([x, y + 25, x + cell_w - 20, y + cell_h - 15], outline=(45, 50, 65), width=1)
    draw.text((x + 10, y + 6), label, fill=(220, 225, 235))

out_board_path = os.path.join(ARTIFACT_DIR, 'phase3_3_master_choreography_board.png')
board.save(out_board_path, quality=95)
print("Saved Master Board to:", out_board_path)

# Generate 1x9 Linear Filmstrip
film_cell_w, film_cell_h = 360, 225
film_w = film_cell_w * len(files)
film_h = film_cell_h + 50
filmstrip = Image.new('RGB', (film_w, film_h), color=(14, 16, 22))
fdraw = ImageDraw.Draw(filmstrip)

for idx, (fname, label) in enumerate(files):
    fpath = os.path.join(ARTIFACT_DIR, fname)
    if not os.path.exists(fpath):
        continue
    img = Image.open(fpath)
    img_resized = img.resize((film_cell_w - 10, film_cell_h - 30), Image.Resampling.LANCZOS)
    x = idx * film_cell_w + 5
    y = 5
    filmstrip.paste(img_resized, (x, y + 20))
    fdraw.rectangle([x, y + 20, x + film_cell_w - 10, y + film_cell_h - 10], outline=(40, 45, 60), width=1)
    fdraw.text((x + 6, y + 4), f"{idx+1}. {label.split('(')[0].strip()}", fill=(200, 205, 215))

out_film_path = os.path.join(ARTIFACT_DIR, 'phase3_3_transition_filmstrip.png')
filmstrip.save(out_film_path, quality=95)
print("Saved Filmstrip to:", out_film_path)
