export function countdownLabel(seconds:number, showZeroMinutes=false) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    const remainder = String(Math.floor(seconds % 60));
    if (hours) return `${hours}h ${String(minutes).padStart(2,'0')}m ${remainder.padStart(2,'0')}s`;
    if (minutes || showZeroMinutes) return `${minutes}m ${remainder.padStart(2,'0')}s`;
    return remainder + 's';
}
