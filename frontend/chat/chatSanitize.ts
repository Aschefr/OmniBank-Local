/** Balises que le Markdown du chat n'a pas à produire : styles et formulaires pourraient imiter l'interface. */
export const CHAT_SANITIZE_OPTIONS = {
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'option', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['style', 'formaction', 'action'],
};
