import {handleSystemBack} from './systemBack';

// iOS n'a pas de bouton retour : un balayage depuis le bord gauche de l'écran suit le même
// chemin que le retour Android (fenêtre, page « Plus », page précédente). Depuis le Cockpit,
// il ne fait rien : iOS ne réduit pas une application.
const edge = 24;       // zone de départ, en px depuis le bord gauche
const distance = 70;   // balayage horizontal minimal

export function startEdgeSwipeBack(back: () => unknown = handleSystemBack) {
    let startX = 0;
    let startY = 0;
    let touchId = -1;
    let tracking = false;

    function start(event: TouchEvent) {
        tracking = false;
        if (event.touches.length !== 1) return;
        const touch = event.touches[0];
        if (touch.clientX > edge) return;
        touchId = touch.identifier;
        startX = touch.clientX;
        startY = touch.clientY;
        tracking = true;
    }

    function move(event: TouchEvent) {
        if (!tracking) return;
        const touch = [...event.touches].find(item => item.identifier === touchId);
        if (!touch) { tracking = false; return; }
        const dx = touch.clientX - startX;
        const dy = Math.abs(touch.clientY - startY);
        // Geste trop vertical ou vers la gauche : c'est un défilement, pas un retour
        if (dy > 40 && dy > dx) tracking = false;
        else if (dx < -10) tracking = false;
    }

    function end(event: TouchEvent) {
        if (!tracking) return;
        tracking = false;
        const touch = [...event.changedTouches].find(item => item.identifier === touchId);
        if (!touch || event.type === 'touchcancel') return;
        const dx = touch.clientX - startX;
        const dy = Math.abs(touch.clientY - startY);
        if (dx >= distance && dy < dx * 0.6) back();
    }

    const passive = {passive: true} as const;
    document.addEventListener('touchstart', start, passive);
    document.addEventListener('touchmove', move, passive);
    document.addEventListener('touchend', end, passive);
    document.addEventListener('touchcancel', end, passive);
    return () => {
        document.removeEventListener('touchstart', start);
        document.removeEventListener('touchmove', move);
        document.removeEventListener('touchend', end);
        document.removeEventListener('touchcancel', end);
    };
}
