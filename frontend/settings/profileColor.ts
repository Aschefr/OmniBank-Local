// Couleur d'un profil telle qu'affichée. L'ancien indigo par défaut (#6366f1), jamais choisi exprès dans la plupart
// des cas, s'affiche désormais en or, la couleur par défaut de Sesterix.
export const DEFAULT_PROFILE_COLOR = '#e7b24f';
export function profileColor(color?:string|null):string {
    if (!color || color.toLowerCase() === '#6366f1') return DEFAULT_PROFILE_COLOR;
    return color;
}
