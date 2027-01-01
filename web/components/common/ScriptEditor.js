import * as FallbackLoader from '/fallback-loader.js'
import * as http from '/http.js'
import { withCss } from '/components/Loader.js'
import { editorTheme, themeOptions, selectedTheme, previewTheme, selectTheme } from './editor-themes/index.js'

const monaco = await FallbackLoader.monaco();

const languageId = 'cheatutils-scripting-language';
const map = [];

function getSettingsByModel(model) {
    return map.find(o => o.model == model);
}

function addStyleSheet(url, onSuccess, onError) {
    let link = document.createElement('link');
    link.href = url;
    link.rel = 'stylesheet';
    if (onSuccess) {
        link.addEventListener('load', onSuccess);
    }
    if (onError) {
        link.addEventListener('error', onError);
    }
    document.head.appendChild(link);
}

addStyleSheet('https://cdn.jsdelivr.net/npm/vscode-codicons@0.0.17/dist/codicon.min.css', () => {
    console.debug('Codicon has been loaded from CDN.');
}, () => {
    addStyleSheet('/local/codicon.min.css', () => {
        console.debug('Codicon has been loaded from local server.');
    }, () => {
        console.error('Failed to load Codicon from local server.', error);
    });
});

const languageSettingsConstructor = (async () => {
    monaco.languages.register({ id: languageId });

    monaco.languages.setLanguageConfiguration(languageId, {
        comments: {
            lineComment: '//',
            blockComment: ['/*', '*/']
        },
        autoClosingPairs: [
            { open: '{', close: '}' },
            { open: '[', close: ']' },
            { open: '(', close: ')' },
            { open: '"', close: '"' },
            { open: "'", close: "'" }
        ],
        colorizedBracketPairs: [
            ['{', '}'],
            ['[', ']'],
            ['(', ')']
        ],
        onEnterRules: [
            {
                /* before:
                    ... {<Enter>}
                */
                /* after:
                    ... {
                        <cursor>
                    }
                */
                beforeText: /^\s*.*{\s*$/,
                afterText: /^\s*}$/,
                action: {
                    indentAction: monaco.languages.IndentAction.IndentOutdent
                }
            },
            {
                // after: if (...)
                // after: for (...)
                // after: else
                beforeText: /^\s*(((else ?)?if|for|foreach|while)\s*\(.*\)\s*|else\s*)$/,
                action: {
                    indentAction: monaco.languages.IndentAction.Indent
                }
            }
        ],
        //wordPattern: /[A-Za-z0-9_#]+/
    });

    const tokenTypes = await http.get('/api/code/token-types');
    const tokenModifiers = await http.get('/api/code/token-modifiers');

    const setDiagnostics = async (model) => {
        let diagnostics = await http.post('/api/code/diagnostics', {
            code: model.getValue(),
            type: getSettingsByModel(model).type
        });
        let tokens = [];
        for (let diagnostic of diagnostics) {
            tokens.push({
                startLineNumber: diagnostic.range.line1,
                startColumn: diagnostic.range.column1,
                endLineNumber: diagnostic.range.line2,
                endColumn: diagnostic.range.column2,
                message: diagnostic.message,
                severity: monaco.MarkerSeverity.Error
            });
        }
        monaco.editor.setModelMarkers(model, 'owner', tokens);
    };

    monaco.languages.setMonarchTokensProvider(languageId, {
        tokenizer: {
            root: [
                // Comments (Single line)
                [/(\/\/.*$)/, 'comment'],

                // Multi-line comments
                [/\/\*/, { token: 'comment', next: '@comment' }],

                // Strings
                [/"([^"\\]|\\.)*$/, 'string.invalid'],  // Unclosed string
                [/"/, { token: 'string.quote', bracket: '@open', next: '@string' }]
            ],
    
            // Multi-line comment tokenizer
            comment: [
                [/\*\//, { token: 'comment', next: '@pop' }],
                [/./, 'comment']
            ],
    
            // String tokenizer
            string: [
                [/[^\\"]+/, 'string'],
                [/\\./, 'string.escape'],
                [/"/, { token: 'string.quote', bracket: '@close', next: '@pop' }]
            ],
        },
    });

    monaco.languages.registerDocumentSemanticTokensProvider(languageId, {
        getLegend() {
            return {
                tokenTypes: tokenTypes,
                tokenModifiers: tokenModifiers,
            };
        },
        async provideDocumentSemanticTokens(model, lastResultId, token) {
            let tokenize = http.post('/api/code/tokenize', {
                code: model.getValue(),
                type: getSettingsByModel(model).type
            });
            setDiagnostics(model);

            let tokens = await tokenize;
            let result = [];
            let prevToken = { range: { line1: 1, column1: 1, length: 0 } };
            for (let token of tokens) {
                if (token.range.length == 0) {
                    continue;
                }

                result.push(
                    token.range.line1 - prevToken.range.line1,
                    token.range.line1 == prevToken.range.line1 ? token.range.column1 - (prevToken.range.column1) : token.range.column1 - 1,
                    token.range.length,
                    token.type,
                    token.modifiers);
    
                prevToken = token;
            }
            return {
                data: result
            };
        },
        releaseDocumentSemanticTokens(resultId) {
    
        }
    });

    monaco.languages.registerHoverProvider(languageId, {
        async provideHover(model, position) {
            const hover = await http.post('/api/code/hover', {
                code: model.getValue(),
                type: getSettingsByModel(model).type,
                line: position.lineNumber,
                column: position.column
            });
            if (hover == null) {
                return null;
            }
            return {
                range: new monaco.Range(
                    hover.range.line1,
                    hover.range.column1,
                    hover.range.line2,
                    hover.range.column2),
                contents: hover.content.map(s => {
                    return {
                        value: s,
                        isTrusted: true,
                        supportHtml: true
                    };
                })
            };
        }
    });

    monaco.languages.registerDefinitionProvider(languageId, {
        async provideDefinition(model, position, token) {
            const range = await http.post('/api/code/definition', {
                code: model.getValue(),
                type: getSettingsByModel(model).type,
                line: position.lineNumber,
                column: position.column
            });
            if (range == null) {
                return null;
            }
            return {
                uri: model.uri,
                range: new monaco.Range(
                    range.line1,
                    range.column1,
                    range.line2,
                    range.column2)
            };
        }
    });

    monaco.languages.registerCompletionItemProvider(languageId, {
        triggerCharacters: ['.', '#', ':'],
        async provideCompletionItems(model, position, context, token) {
            const suggestions = await http.post('/api/code/completion', {
                code: model.getValue(),
                type: getSettingsByModel(model).type,
                line: position.lineNumber,
                column: position.column
            });

            const word = model.getWordUntilPosition(position);
            const line = model.getLineContent(position.lineNumber);
            const hasHash = word.startColumn > 1 && line[word.startColumn - 2] == '#';

            if (hasHash) {
                // '#' character is not word-like character
                // so we have to truncate it to not create '##' for #typeof/#cast/etc items
                for (const suggestion of suggestions) {
                    if (suggestion.insertText.startsWith('#')) {
                        suggestion.insertText = suggestion.insertText.substr(1);
                    }
                }
            }

            return {
                suggestions: suggestions.map(s => {
                    return {
                        ...s,
                        kind: monaco.languages.CompletionItemKind[s.kind]
                    };
                })
            };
        }
    });

    const hex = value => {
        if (value < 16) {
            return '0' + value.toString(16).toUpperCase();
        } else {
            return value.toString(16).toUpperCase();
        }
    }

    monaco.languages.registerColorProvider(languageId, {
        provideColorPresentations(model, colorInfo) {
            let color = colorInfo.color;
            let r = Math.round(color.red * 255);
            let g = Math.round(color.green * 255);
            let b = Math.round(color.blue * 255);
            if (color.alpha == 1) {
                return [{
                    label: `"#${hex(r)}${hex(g)}${hex(b)}"`
                }]
            } else {
                let a = Math.round(color.alpha * 255);
                return [{
                    label: `"#${hex(r)}${hex(g)}${hex(b)}${hex(a)}"`
                }];
            }
        },
        async provideDocumentColors(model) {
            return await http.post('/api/code/color-strings', model.getValue());
        }
    });
})();

export function createComponent(template) {
    const args = {
        template: template,
        props: [
            'modelValue',
            'type'
        ],
        emits: ['update:modelValue'],
        setup() {
            return { themeOptions, selectedTheme, previewTheme };
        },
        data() {
            return {
                themeMenuOpen: false,
                isFullscreen: false
            };
        },
        async mounted() {
            await languageSettingsConstructor;

            let settings = await http.get('/api/monaco-editor-settings');
            if (settings.json) {
                try {
                    settings = JSON.parse(settings.json);
                } catch {
                    console.error('Cannot parse monaco settings');
                    settings = {};
                }
            } else {
                settings = {};
            }

            let element = this.$refs.editor;
            this.editor = monaco.editor.create(element, {
                value: this.modelValue,
                language: languageId,
                'autoClosingBrackets': true,
                'semanticHighlighting.enabled': true,
                automaticLayout: true,       // automatically resize editor based on container size
                wordBasedSuggestions: 'off', // disable default all words from current document suggestions if API returns []
                suggest: {
                    showStatusBar: true
                },
                ...settings,
                theme: editorTheme.value
            });
            this.editor.onDidBlurEditorWidget(() => {
                this.$emit('update:modelValue', this.editor.getModel().getValue());
            });
            map.push({
                editor: this.editor,
                model: this.editor.getModel(),
                type: this.type
            });
        },
        beforeUnmount() {
            this.closeThemeMenu();
        },
        unmounted() {
            document.body.classList.remove('script-editor-fullscreen');
            this.editor.dispose();
            for (let i = 0; i < map.length; i++) {
                if (map[i].editor == this.editor) {
                    map.splice(i, 1);
                    i--;
                }
            }
        },
        methods: {
            toggleThemeMenu() {
                if (this.themeMenuOpen) {
                    this.closeThemeMenu();
                    return;
                }
                this.themeMenuOpen = true;
                document.addEventListener('pointerdown', this.onOutsidePointer, true);
                this.$nextTick(() => {
                    this.$refs.themeMenu?.querySelector('[aria-checked="true"]').focus();
                });
            },
            onOutsidePointer(event) {
                if (!this.$refs.themePicker.contains(event.target)) {
                    this.closeThemeMenu();
                }
            },
            closeThemeMenu() {
                if (this.themeMenuOpen) {
                    this.themeMenuOpen = false;
                    this.previewTheme = null;
                    document.removeEventListener('pointerdown', this.onOutsidePointer, true);
                }
            },
            onThemeFocusOut(event) {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                    this.closeThemeMenu();
                }
            },
            onThemePointerMove(event) {
                if (event.pointerType === 'mouse' && event.currentTarget !== document.activeElement) {
                    event.currentTarget.focus({ preventScroll: true });
                }
            },
            onThemeKeyDown(event) {
                const menu = this.$refs.themeMenu;
                switch (event.key) {
                    case 'ArrowDown':
                        (event.target.nextElementSibling ?? menu.firstElementChild).focus();
                        break;
                    case 'ArrowUp':
                        (event.target.previousElementSibling ?? menu.lastElementChild).focus();
                        break;
                    case 'Home':
                        menu.firstElementChild.focus();
                        break;
                    case 'End':
                        menu.lastElementChild.focus();
                        break;
                    case 'Escape':
                        this.closeThemeMenu();
                        this.$refs.themeToggle.focus();
                        break;
                    default: return;
                }
                event.preventDefault();
                event.stopPropagation();
            },
            chooseTheme(id) {
                selectTheme(id);
                this.closeThemeMenu();
                this.editor?.focus();
            },
            toggleFullscreen() {
                this.isFullscreen = !this.isFullscreen;
                document.body.classList.toggle('script-editor-fullscreen', this.isFullscreen);
                this.$nextTick(() => this.editor.focus());
            }
        },
        watch: {
            modelValue(value) {
                if (this.editor == null) {
                    return;
                }
                if (this.editor.getModel().getValue() != value) {
                    this.editor.getModel().setValue(value);
                }
            }
        }
    };
    return withCss(import.meta.url, args);
}