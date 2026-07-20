const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class FakeNode {
    constructor() {
        this.children = [];
        this.style = {};
        this.classList = { add() {}, remove() {}, contains() { return false; } };
    }

    addEventListener() {}
    appendChild(node) { this.children.push(node); }
    cloneNode() { return new FakeNode(); }
    getAttribute() { return null; }
    querySelector() { return new FakeNode(); }
    querySelectorAll() { return []; }
    removeAttribute() {}
    setAttribute() {}
    replaceChildren(fragment) { this.children = fragment.children.slice(); }
}

function redirect(id, description = `Rule ${id}`) {
    return {
        description,
        id,
        exampleUrl: 'https://example.com/test',
        includePattern: 'https://example.com/*',
        excludePattern: '',
        patternDesc: '',
        redirectUrl: 'https://example.org/$1',
        patternType: 'W',
        processMatches: 'noProcessing',
        disabled: false,
        appliesTo: ['main_frame']
    };
}

(async function () {
    const rows = new FakeNode();
    const template = new FakeNode();
    template.parentNode = { removeChild() {} };
    const nodes = new Map([
        ['#redirect-row-template', template],
        ['.redirect-rows', rows]
    ]);
    const getNode = selector => {
        if (!nodes.has(selector)) nodes.set(selector, new FakeNode());
        return nodes.get(selector);
    };
    const stored = [redirect('duplicate'), redirect('duplicate'), redirect('')];

    class ImportEvent {
        constructor(target) { this.target = target; }
    }

    class FileReader {
        readAsText(file) { this.onload({ target: { result: file.contents } }); }
    }

    const context = vm.createContext({
        console,
        crypto,
        Date,
        encodeURIComponent,
        Event: ImportEvent,
        FileReader,
        JSON,
        navigator: { userAgent: 'Firefox' },
        setTimeout() {},
        Uint8Array,
        document: {
            createDocumentFragment: () => new FakeNode(),
            getElementById: id => getNode(`#${id}`),
            querySelector: getNode,
            querySelectorAll: selector => selector === '.redirect-row' ? rows.children : []
        },
        chrome: {
            runtime: {
                getManifest: () => ({ version: 'test' }),
                sendMessage(request, callback) {
                    if (request.type === 'get-redirects') {
                        setImmediate(() => callback({ redirects: stored }));
                    } else if (callback) {
                        callback({ message: 'Redirects saved' });
                    }
                }
            },
            storage: { local: { get(defaults, callback) { callback(defaults); } } }
        },
        dataBind() {},
        el: getNode,
        hide() {},
        hideMessage() {},
        show() {},
        showMessage() {}
    });
    context.window = context;
    context.window.matchMedia = () => ({ matches: false });

    for (const file of ['js/nanoid.js', 'js/redirect.js', 'js/redirectorpage.js', 'js/importexport.js']) {
        vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
    }
    await new Promise(setImmediate);

    assert.equal(new Set(context.REDIRECTS.map(r => r.id)).size, 3);
    assert.ok(context.REDIRECTS.every(r => r.id));
    assert.equal(rows.children.length, 3);

    const existingId = context.REDIRECTS[0].id;
    const importData = JSON.stringify({
        redirects: [redirect(existingId, 'Updated rule'), redirect('new-rule')]
    });
    context.processImportedData(importData);
    assert.equal(context.REDIRECTS.length, 4);
    assert.equal(context.REDIRECTS[0].description, 'Updated rule');
    assert.equal(rows.children.length, 4);

    context.processImportedData(importData);
    assert.equal(context.REDIRECTS.length, 4);
    assert.equal(rows.children.length, 4);

    const input = { files: [{ contents: importData }], value: 'same-file.json' };
    context.importRedirects(new ImportEvent(input));
    assert.equal(input.value, '');
    assert.equal(context.REDIRECTS.length, 4);

    context.duplicateRedirect(0);
    assert.equal(new Set(context.REDIRECTS.map(r => r.id)).size, 5);

    console.log('Import checks passed');
})();
