// Vérification synchrone conservée pour les extensions de bureau.
export const mobileOpForm = {
    isMobile: () => window.matchMedia('(max-width: 768px)').matches,
};
