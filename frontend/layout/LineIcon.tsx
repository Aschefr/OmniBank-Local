// Icône au trait du sprite Phosphor (#ni-…), la même famille que le menu et les onglets du bas.
// Sa taille suit le texte qui l'entoure (texte agrandi du téléphone compris) ; size ne sert que de repli.
export function LineIcon({name, size = 16, className}: {name: string; size?: number; className?: string}) {
    return <svg className={className ? 'ico line-ico ' + className : 'ico line-ico'} width={size} height={size} aria-hidden="true"><use href={'#ni-' + name} /></svg>;
}
