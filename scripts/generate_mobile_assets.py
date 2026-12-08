"""
Génère l'ensemble des icônes et splash screens natifs Android & iOS (ainsi que
les icônes Store 1024x1024 et 512x512) à partir des maîtres rendus par
scripts/render_brand_icons.cjs depuis resources/logo-sesterix*.svg (à lancer avant).
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
LOGO_PATH = ROOT / "resources" / "icon-1024.png"
ROUND_PATH = ROOT / "resources" / "icon-round-1024.png"
BG_COLOR = (22, 28, 36)  # #161c24 (--bg-base dark theme)
LAUNCHER_BG_HEX = "#161C24"


def make_squircle_mask(size: int, radius_ratio: float = 0.21875) -> Image.Image:
    s4 = size * 4
    r4 = int(round(s4 * radius_ratio))
    mask = Image.new("L", (s4, s4), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s4 - 1, s4 - 1), radius=r4, fill=255)
    return mask.resize((size, size), Image.Resampling.LANCZOS)


def make_squircle_icon(logo: Image.Image, size: int) -> Image.Image:
    resized = logo.resize((size, size), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(resized, (0, 0), make_squircle_mask(size))
    return out


def make_round_icon(logo: Image.Image, size: int) -> Image.Image:
    s4 = size * 4
    mask = Image.new("L", (s4, s4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, s4 - 1, s4 - 1), fill=255)
    mask = mask.resize((size, size), Image.Resampling.LANCZOS)
    resized = logo.resize((size, size), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(resized, (0, 0), mask)
    return out


def make_adaptive_foreground(logo: Image.Image, size: int) -> Image.Image:
    # Android adaptive icon safe zone is central 66% (72/108)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    target = int(size * 0.62)
    badge = make_squircle_icon(logo, target)
    offset = ((size - target) // 2, (size - target) // 2)
    canvas.alpha_composite(badge, offset)
    return canvas


def make_splash(logo: Image.Image, width: int, height: int) -> Image.Image:
    canvas = Image.new("RGBA", (width, height), BG_COLOR + (255,))
    min_dim = min(width, height)
    target = max(96, int(min_dim * 0.24))
    badge = make_squircle_icon(logo, target)
    offset = ((width - target) // 2, (height - target) // 2)
    canvas.alpha_composite(badge, offset)
    return canvas.convert("RGB")


def main() -> None:
    if not LOGO_PATH.exists():
        raise FileNotFoundError(f"Missing logo: {LOGO_PATH}")

    logo = Image.open(LOGO_PATH).convert("RGBA")
    round_logo = Image.open(ROUND_PATH).convert("RGBA") if ROUND_PATH.exists() else None

    # 1. Store Master Assets (resources/)
    res_dir = ROOT / "resources"
    res_dir.mkdir(exist_ok=True)
    icon_1024_rgb = logo.resize((1024, 1024), Image.Resampling.LANCZOS).convert("RGB")
    icon_1024_rgb.save(res_dir / "icon-1024.png", format="PNG", optimize=True)
    icon_512_rgb = logo.resize((512, 512), Image.Resampling.LANCZOS).convert("RGB")
    icon_512_rgb.save(res_dir / "icon-512.png", format="PNG", optimize=True)
    splash_2732 = make_splash(logo, 2732, 2732)
    splash_2732.save(res_dir / "splash-2732.png", format="PNG", optimize=True)

    # 2. iOS Assets
    ios_icon_path = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset" / "AppIcon-512@2x.png"
    if ios_icon_path.parent.exists():
        # Apple App Store requires 1024x1024 RGB with NO alpha channel
        icon_1024_rgb.save(ios_icon_path, format="PNG", optimize=True)

    ios_splash_dir = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "Splash.imageset"
    if ios_splash_dir.exists():
        for fname in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
            splash_2732.save(ios_splash_dir / fname, format="PNG", optimize=True)

    # 3. Android Mipmap Icons
    android_res = ROOT / "android" / "app" / "src" / "main" / "res"
    mipmap_specs = {
        "mipmap-mdpi": (48, 108),
        "mipmap-hdpi": (72, 162),
        "mipmap-xhdpi": (96, 216),
        "mipmap-xxhdpi": (144, 324),
        "mipmap-xxxhdpi": (192, 432),
    }
    xxx_fg = android_res / "mipmap-xxxhdpi" / "ic_launcher_foreground.png"
    fg_master = Image.open(xxx_fg).convert("RGBA") if xxx_fg.exists() else None
    xxx_mono = android_res / "mipmap-xxxhdpi" / "ic_launcher_monochrome.png"
    mono_master = Image.open(xxx_mono).convert("RGBA") if xxx_mono.exists() else None
    for folder, (launcher_px, fg_px) in mipmap_specs.items():
        target_dir = android_res / folder
        if target_dir.exists():
            make_squircle_icon(logo, launcher_px).save(target_dir / "ic_launcher.png", format="PNG", optimize=True)
            if round_logo is not None:
                round_icon = round_logo.resize((launcher_px, launcher_px), Image.Resampling.LANCZOS)
            else:
                round_icon = make_round_icon(logo, launcher_px)
            round_icon.save(target_dir / "ic_launcher_round.png", format="PNG", optimize=True)
            if fg_master is not None:
                fg_master.resize((fg_px, fg_px), Image.Resampling.LANCZOS).save(
                    target_dir / "ic_launcher_foreground.png", format="PNG", optimize=True
                )
            else:
                make_adaptive_foreground(logo, fg_px).save(
                    target_dir / "ic_launcher_foreground.png", format="PNG", optimize=True
                )
            if mono_master is not None:
                mono_master.resize((fg_px, fg_px), Image.Resampling.LANCZOS).save(
                    target_dir / "ic_launcher_monochrome.png", format="PNG", optimize=True
                )

    v24_fg = android_res / "drawable-v24" / "ic_launcher_foreground.xml"
    if v24_fg.exists():
        v24_fg.unlink()

    bg_xml = android_res / "values" / "ic_launcher_background.xml"
    if bg_xml.parent.exists():
        bg_xml.write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            "<resources>\n"
            f'    <color name="ic_launcher_background">{LAUNCHER_BG_HEX}</color>\n'
            "</resources>\n",
            encoding="utf-8",
        )

    # 4. Android Splash Screens
    for splash_file in android_res.glob("drawable*/splash.png"):
        with Image.open(splash_file) as existing:
            w, h = existing.size
        make_splash(logo, w, h).save(splash_file, format="PNG", optimize=True)

    print("[Sesterix Assets] Generated iOS, Android, and Store icons/splash screens successfully.")


if __name__ == "__main__":
    main()
