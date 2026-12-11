import {LineIcon} from './LineIcon';

// Emoji de tête (ou de fin) d'un libellé → icône au trait du sprite, même famille que le menu.
// null : l'emoji est simplement retiré, le libellé suffit.
const ICONS: Record<string, string | null> = {
    '🗑': 'trash', '✏': 'pencil-simple', '📝': 'note-pencil', '⚙': 'gear-six', '🔧': 'wrench', '🛠': 'wrench',
    '🤖': 'robot', '⚠': 'warning', '🚨': 'warning-circle', '➕': 'plus', '🔗': 'link', '🔄': 'arrows-clockwise',
    '🔁': 'repeat', '📅': 'calendar-blank', '🗓': 'calendar-blank', '🏷': 'tag', '⚡': 'lightning', '👁': 'eye',
    '🙈': 'eye-slash', '✨': 'sparkle', '🪄': 'sparkle', '🔮': 'sparkle', '🛑': 'x-circle', '🚫': 'x-circle',
    '❌': 'x', '✖': 'x', '✅': 'check-circle', '✔': 'check', '☑': 'check', '📥': 'tray', '📤': 'upload-simple',
    '⬇': 'download-simple', '💾': 'floppy-disk', '🏦': 'bank', '🏛': 'bank', '🏢': 'buildings', '🏠': 'house',
    '⏭': 'skip-forward', '⏩': 'skip-forward', '↩': 'arrow-counter-clockwise', '⏪': 'arrow-counter-clockwise',
    '🧠': 'brain', '🔓': 'lock-simple-open', '🔒': 'lock-simple', '🔐': 'lock-simple', '🔑': 'key', '🗝': 'key',
    '📎': 'paperclip', '📋': 'clipboard-text', '📑': 'file-text', '📜': 'file-text', '📄': 'file-text',
    '👤': 'user', '👥': 'users', '📊': 'chart-bar', '📈': 'chart-bar', '📉': 'chart-bar', '🥧': 'chart-pie-slice',
    '💳': 'credit-card', '💰': 'coins', '🪙': 'coins', '💶': 'coins', '🔍': 'magnifying-glass', '🔎': 'magnifying-glass',
    '🌙': 'moon', '☀': 'sun', '🚀': 'rocket-launch', '📁': 'folder-simple', '🗂': 'folder-simple', '🗄': 'folder-simple',
    '🛡': 'shield-check', '⏳': 'hourglass', '⌛': 'hourglass', '🕒': 'clock', '⏰': 'alarm', '🌐': 'globe',
    '🧪': 'flask', '🎯': 'target', '💡': 'lightbulb', '📦': 'package', '🖨': 'printer', '↔': 'arrows-left-right',
    '🔀': 'arrows-left-right', '🌓': 'sun-horizon', '⚖': 'sliders-horizontal', '🌱': 'sparkle', '⏱': 'clock', '⬅': 'caret-left', '◀': 'caret-left', '▶': 'caret-right', '▼': 'caret-down', 'ℹ': 'info', '🔔': 'bell', '💬': 'chats-circle', '🧾': 'receipt',
    '📌': 'tag', '⏸': 'pause-circle', '🔌': 'power', '❄': 'snowflake', '⭐': 'star', '🧭': 'compass', '🎛': 'sliders-horizontal',
    '📐': 'sliders-horizontal', '📱': null, '🧹': null, '👻': null, '🤝': null, '✂': null, '🎁': null, '💼': null,
    '✈': null, '🛒': null, '🦎': null, '🐙': null, '⚓': null, '🖥': null, '🗜': null, '📴': null, '😊': null, '👉': null,
    '🟢': null, '🔴': null, '🟡': null, '⚪': null,
};

const LEAD = /^\s*([\p{Extended_Pictographic}▼])️?‍?\s*/u;
const TRAIL = /\s*([\p{Extended_Pictographic}▼])️?\s*$/u;

/** Nom d'icône pour un emoji, undefined si l'emoji n'est pas connu (il est alors laissé tel quel). */
export function iconForEmoji(emoji: string): string | null | undefined {
    return ICONS[emoji.replace(/️/g, '')];
}

/** Retire l'emoji de tête ou de fin d'un libellé et donne l'icône qui le remplace. */
export function splitEmoji(text: string): {icon: string | null; text: string; trailing: boolean} {
    for (const [rx, trailing] of [[LEAD, false], [TRAIL, true]] as const) {
        const m = text.match(rx);
        if (!m) continue;
        const icon = iconForEmoji(m[1]);
        if (icon === undefined) continue;
        return {icon, text: text.replace(rx, ''), trailing};
    }
    return {icon: null, text, trailing: false};
}

/** Libellé dont l'emoji décoratif devient une icône au trait. */
export function IconText({text, size}: {text: string; size?: number}) {
    const part = splitEmoji(text ?? '');
    if (!part.icon) return <>{part.text}</>;
    const icon = <LineIcon name={part.icon} size={size} />;
    return part.trailing ? <>{part.text} {icon}</> : <>{icon} {part.text}</>;
}

/** Emoji seul tenant lieu d'icône (table d'états, prop icon) → icône au trait ; inconnu : laissé tel quel. */
export function EmojiIcon({emoji, size}: {emoji: string; size?: number}) {
    const icon = iconForEmoji(emoji);
    if (icon === undefined) return <>{emoji}</>;
    return icon ? <LineIcon name={icon} size={size} /> : null;
}
