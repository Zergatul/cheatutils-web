import * as FallbackLoader from '/fallback-loader.js'
import light from './light.js'
import dark from './dark.js'
import highContrastLight from './high-contrast-light.js'
import highContrastDark from './high-contrast-dark.js'
import dracula from './dracula.js'
import oneDark from './one-dark.js'
import monokai from './monokai.js'
import githubLight from './github-light.js'
import nord from './nord.js'
import tokyoNight from './tokyo-night.js'

const { computed, ref, watch } = await FallbackLoader.vue();
const monaco = await FallbackLoader.monaco();
const themes = [
    light, dark, highContrastLight, highContrastDark,
    dracula, oneDark, monokai, githubLight, nord, tokyoNight
];
const storageKey = 'cheatutils.editorTheme';

for (const { id, base, colors, syntax } of themes) {
    monaco.editor.defineTheme('scripting-language-' + id, {
        base,
        inherit: true,
        colors,
        rules: [
            { token: 'KEYWORD', foreground: syntax.keyword },
            { token: 'METHOD', foreground: syntax.method },
            { token: 'PROPERTY', foreground: syntax.property },
            { token: 'IDENTIFIER', foreground: syntax.identifier },
            { token: 'TYPE', foreground: syntax.type },
            { token: 'BRACKET' },
            { token: 'SEPARATOR', foreground: syntax.separator },
            { token: 'OPERATOR', foreground: syntax.operator },
            { token: 'NUMBER', foreground: syntax.number },
            { token: 'STRING', foreground: syntax.string },
            { token: 'COMMENT', foreground: syntax.comment },
            { token: 'KEYWORD.PREDEFINED_TYPE', foreground: syntax.builtin },
            { token: 'KEYWORD.ASYNC', foreground: syntax.builtin },
            { token: 'KEYWORD.OPERATOR_LIKE', foreground: syntax.builtin },
            { token: 'KEYWORD.VALUE', foreground: syntax.builtin },
            { token: 'IDENTIFIER.EXTERNAL', fontStyle: 'underline' },
            { token: 'IDENTIFIER.STATIC', fontStyle: 'bold' },
            { token: 'IDENTIFIER.FUNCTION', fontStyle: 'italic' }
        ]
    });
}

// Monaco shares one theme across all editors on the page.
const preference = window.matchMedia('(prefers-color-scheme: dark)');
const system = ref(preference.matches ? dark : light);
preference.addEventListener('change', event => {
    system.value = event.matches ? dark : light;
});

export const themeOptions = computed(() => [
    { ...system.value, id: 'system', name: 'System' },
    ...themes
]);
export const selectedTheme = ref('system');
export const previewTheme = ref(null);
try {
    const saved = localStorage.getItem(storageKey);
    if (themes.some(theme => theme.id === saved)) {
        selectedTheme.value = saved;
    }
} catch {
    // Storage may be disabled.
}

export const editorTheme = computed(() => {
    const id = previewTheme.value ?? selectedTheme.value;
    return 'scripting-language-' + (id === 'system' ? system.value.id : id);
});
watch(editorTheme, name => monaco.editor.setTheme(name));

export function selectTheme(id) {
    selectedTheme.value = id;
    try {
        localStorage.setItem(storageKey, id);
    } catch {
        // Keep the selection for this page when storage is unavailable.
    }
}