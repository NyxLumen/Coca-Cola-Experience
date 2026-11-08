import os
from PIL import Image, ImageDraw, ImageFont

ARTIFACT_DIR = '/home/lumen/.gemini/antigravity/brain/062d7297-e0bf-49f6-9e3c-1d9d5d8eb77a'

files = [
    ('phase3_2_01_pristine_baseline.png', '1. Pristine Baseline (Untouched Fluid)'),
    ('phase3_2_02_reentry_clean.png', '2. Viewport Re-entry (Zero False Impulse)'),
    ('phase3_2_03_pattern_slow_horizontal.png', '3. Slow Horizontal Sweep'),
    ('phase3_2_04_pattern_sudden_reversal.png', '4. Sudden 180° Direction Reversal (Clamped)'),
    ('phase3_2_05_pattern_diagonal_sweep.png', '5. Diagonal Traverse Sweep'),
    ('phase3_2_06_pattern_circular_curve.png', '6. Circular / Curved Orbit'),
    ('phase3_2_07_pattern_stop_and_go.png', '7. Sharp Stop-and-Go (Stationary Zero-Splat)'),
    ('phase3_2_08_momentum_dissipation_post_release.png', '8. Natural Momentum & Dissipation Post-Release'),
]

# Generate 2x4 Master Grid Board
cell_w, cell_h = 800, 500
cols, rows = 4, 2
header_h = 80
board_w = cols * cell_w
board_h = rows * cell_h + header_h

board = Image.new('RGB', (board_w, board_h), color=(15, 17, 23))
draw = ImageDraw.Draw(board)

# Draw Title Header
title = "PHASE 3.2: FLUID INTERACTION & RESPONSIVENESS VALIDATION BOARD"
subtitle = "Immediate responsiveness, re-entry stability, high-polling queue coalescence, and momentum preservation"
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
    draw.rectangle([x, y + 25, x + cell_w - 20, y + cell_h - 15], outline=(50, 55, 70), width=1)
    draw.text((x + 10, y + 6), label, fill=(220, 225, 235))

out_board_path = os.path.join(ARTIFACT_DIR, 'phase3_2_master_interaction_board.png')
board.save(out_board_path, quality=95)
print("Saved Master Board to:", out_board_path)

# Generate 1x8 Linear Filmstrip
film_cell_w, film_cell_h = 400, 250
film_w = film_cell_w * len(files)
film_h = film_cell_h + 50
filmstrip = Image.new('RGB', (film_w, film_h), color=(15, 17, 23))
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

out_film_path = os.path.join(ARTIFACT_DIR, 'phase3_2_patterns_filmstrip.png')
filmstrip.save(out_film_path, quality=95)
print("Saved Filmstrip to:", out_film_path)
